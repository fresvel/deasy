// LA SUBIDA DEL ARCHIVO DE UN ENTREGABLE: su número de corrección y su asiento en la bitácora.
//
// ⚠️ ESTO VIVÍA EN `controllers/users/user_controler.js` HASTA EL 2026-10-07 (F7.2), con sus tres
// consultas y su transacción abierta a mano. Y una de esas tres escrituras era la que
// `_deuda_escritura` señalaba por fichero y línea: «controllers/users/user_controler.js:727 hace un
// UPDATE que corresponde a services/documents. Un controller es transporte no por norma, sino porque
// la regla queda fuera del sitio por donde pasan los demás caminos».
//
// Lo que NO está aquí, a propósito: resolver el entregable accesible, construir la ruta del objeto y
// subirlo al almacén. Eso pasa ANTES y FUERA de la transacción, porque una transacción de base de datos
// no puede deshacer un objeto ya escrito en el almacén: abarcarla sería prometer una atomicidad que no
// existe.
import { conTransaccion } from "../../config/postgres.js";
import { transitionDocumentVersionState } from "./DocumentStateService.js";
import { actualizarArchivoVigente } from "../../dominios/tareas/index.js";
import path from "node:path";
import { getAccessibleTaskItemDocumentForUser } from "../users/UserWorkspaceRepository.js";
import { avisoDeFormatoParaLaFirma } from "./FillRequestWorkflowService.js";
import { ensureBucketExists, uploadFileToAlmacen } from "../storage/almacen_service.js";
import {
  buildCanonicalDocumentVersionBasePath,
  buildWorkingObjectPathForUpload,
} from "../../dominios/identidad/controllers/user_controler.primitives.js";
import {
  ALMACEN_DOCUMENTS_BUCKET,
  ALMACEN_DOCUMENTS_PREFIX,
} from "../../dominios/identidad/controllers/user_controler.storage.js";

// Los estados desde los que una subida ARRANCA el llenado. Era una condición suelta en el controller.
const ESTADOS_QUE_PASAN_A_EN_LLENADO = new Set(["Borrador", "Pendiente de llenado", "Observado"]);

// CADA SUBIDA ES UNA CORRECCION, y tiene su numero (2026-08-23). El siguiente menor se calcula ANTES
// de subir porque forma parte de la ruta del objeto: `…/v0001/m0003/working/pdf/…`, que se lee
// «ronda 1, correccion 3» sin consultar nada. Por eso esta lectura va fuera de la transacción.
export const nextUploadMinor = async (ejecutor, documentVersionId) => {
  const [rows] = await ejecutor.query(
    `SELECT COALESCE(MAX(minor), 0) + 1 AS siguiente
       FROM document_version_uploads
      WHERE document_version_id = ?`,
    [Number(documentVersionId)]
  );
  return Number(rows?.[0]?.siguiente || 1);
};

export const registrarSubidaDelEntregable = async ({
  documentVersionId,
  minor,
  filePath,
  fileName,
  mimeType,
  sizeBytes,
  uploadedByPersonId,
  currentStatus,
}) =>
  conTransaccion(async (conexion) => {
    // La BITACORA. Es lo que hasta el 2026-08-23 no existia: quien elaboro el documento no constaba
    // en ninguna parte, mientras que un ANEXO —material de apoyo— si guardaba quien lo subio.
    await conexion.query(
      `INSERT INTO document_version_uploads
         (document_version_id, minor, file_path, file_name, mime_type, size_bytes, uploaded_by_person_id)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [Number(documentVersionId), minor, filePath, fileName, mimeType, sizeBytes, uploadedByPersonId]
    );

    // `working_file_path` sigue siendo EL ARCHIVO VIGENTE y no se mueve de sitio: son 74 lecturas en
    // el backend, y ninguna necesita saber de la bitacora. Lo que se sobrescribia y se perdia era el
    // puntero al anterior; ahora ese puntero vive en la bitacora, con su autor y su fecha.
    await actualizarArchivoVigente(conexion, documentVersionId, filePath, minor);

    if (ESTADOS_QUE_PASAN_A_EN_LLENADO.has(String(currentStatus || "").trim())) {
      await transitionDocumentVersionState(conexion, Number(documentVersionId), "En llenado");
    }
  });

// ── SUBIR EL ARCHIVO DE UN ENTREGABLE, ENTERO ───────────────────────────────────────────────────
// Lo que hacía `uploadDeliverablePdf` en el controller entre recibir el fichero y contestar: resolver
// el entregable al que la persona tiene acceso, calcular su corrección y su ruta, subir al almacén y
// asentar la subida. Vive aquí desde el 2026-12-09 porque hay un segundo llamador, la actividad de
// ejemplo del bootstrap (`services/system/actividadDeEjemplo.js`), que tiene que subir por el MISMO
// camino que una persona: un archivo puesto a mano en el almacén no pasaría por la bitácora ni por
// la transición a «En llenado».
//
// `file` tiene la forma de multer (`path`, `originalname`, `mimetype`, `size`). El fichero temporal
// NO se borra aquí: es de quien lo creó.
//
// Los errores de negocio salen con `statusCode` (404, 409, 400) y el controller los traduce; el 409
// de «elige la instancia» lleva además `requiresDocumentSelection`. Los marca `deNegocio`.
//
// ⚠️ Importa las rutas y el bucket de `dominios/identidad/controllers/`, como `LimpiezaDeVersion.js`:
// es la misma deuda de capas, no una nueva, y se paga moviendo esos dos módulos a `services/`.
export const FRASE_PUERTA_SIN_SUBIDA =
  "Es la puerta para encargar: no se entrega ni admite archivos. Desde ella encargas un trabajo a otra persona.";

export const subirArchivoDelEntregable = async (pool, {
  personId, definitionId, taskItemId, documentId = null, file,
}) => {
  // LA PUERTA NO SE ENTREGA (D-59): no lleva documento, así que caería en el 404 de abajo con una
  // frase que no explica nada. Se dice qué es.
  const [puerta] = await pool.query(
    `SELECT es_puerta FROM plantilla_del_entregable WHERE task_item_id = ? LIMIT 1`,
    [taskItemId]
  );
  if (puerta?.[0]?.es_puerta) {
    throw conCodigo(new Error(FRASE_PUERTA_SIN_SUBIDA), 409);
  }
  const target = await getAccessibleTaskItemDocumentForUser(pool, personId, definitionId, taskItemId, { documentId });
  if (!target?.document_version_id) {
    throw conCodigo(new Error("No se encontró un documento activo para ese entregable."), 404);
  }
  if (target.requires_document_selection) {
    const error = conCodigo(new Error("Debes seleccionar la instancia documental sobre la que deseas cargar el archivo."), 409);
    error.requiresDocumentSelection = true;
    throw error;
  }
  // usage_role deprecado: todo entregable de proceso (siempre 'primary') admite carga manual.
  if (!target.scope_unit_id || !target.process_id || (target.term_id && !target.term_type_id) || !target.task_id || !target.document_id) {
    throw conCodigo(new Error("No se pudo determinar la ruta documental canónica para este entregable."), 400);
  }

  const originalName = String(file.originalname || "entregable.pdf");
  const extension = path.extname(originalName).replace(/^\./, "").toLowerCase() || "pdf";

  const minor = await nextUploadMinor(pool, target.document_version_id);
  const relativeObjectPath = buildWorkingObjectPathForUpload({
    basePath: buildCanonicalDocumentVersionBasePath(target),
    originalName,
    extension,
    minor
  });
  const almacenObjectName = `${ALMACEN_DOCUMENTS_PREFIX}/${relativeObjectPath}`;

  // Fuera de la transacción a propósito: una transacción de base de datos no deshace un objeto ya
  // escrito en el almacén, así que abarcarla sería prometer una atomicidad que no existe.
  await ensureBucketExists(ALMACEN_DOCUMENTS_BUCKET);
  await uploadFileToAlmacen(ALMACEN_DOCUMENTS_BUCKET, almacenObjectName, file.path, {
    "Content-Type": file.mimetype || "application/octet-stream",
    "Original-Name": originalName
  });

  await registrarSubidaDelEntregable({
    documentVersionId: target.document_version_id,
    minor,
    filePath: relativeObjectPath,
    fileName: originalName,
    mimeType: file.mimetype || null,
    sizeBytes: file.size ?? null,
    uploadedByPersonId: personId,
    currentStatus: target.document_version_status,
  });
  const aviso = await avisoDeFormatoParaLaFirma(pool, {
    taskItemId: target.task_item_id,
    filePath: relativeObjectPath,
  });

  return {
    aviso,
    task_item_id: Number(target.task_item_id),
    document_id: Number(target.document_id),
    document_version_id: Number(target.document_version_id),
    working_file_path: relativeObjectPath,
    file_extension: extension,
    template_artifact_name: target.template_artifact_name || `Entregable #${target.task_item_id}`
  };
};

// `deNegocio` distingue estos de un error del almacén que traiga su propio `statusCode`: ésos siguen
// saliendo como 500, igual que antes de mover el código.
const conCodigo = (error, statusCode) => Object.assign(error, { statusCode, deNegocio: true });
