import { Router } from "express";
import multer from "multer";
import {
  adjuntarFicheroAlActo,
  corregirFicheroDelActo,
  descargarFicheroDelActo,
  buscarDocumentosFirmadosParaActo,
  desenlazarDocumentoDeActo,
  enlazarDocumentoDelActo,
  listarActosDocumentos,
  listarVidasConSuNodo,
  quitarFicheroDelActo,
  quitarFicheroDelActoComoCorreccion
} from "../dominios/organizacion/index.js";
import {
  getSqlMeta,
  getOperationStats,
  syncTemplateSeeds,
  getTemplateSeedPreview,
  downloadTemplateArtifactArchive,
  downloadTemplateSeedArchive,
  downloadTemplateArtifactSource,
  applyTemplateArtifactSource,
  createTemplateArtifactDraft,
  updateTemplateArtifactDraft,
  getTemplateArtifactSchema,
  setTemplateArtifactActive,
  createTemplateArtifactVersion,
  publishTemplateArtifact,
  retireTemplateArtifact,
  getTemplateVersions,
  getConfigActivationDiff,
  getAlcanceDePublicar,
  useTemplateVersionInConfig,
  startGuidedTemplateUpdate,
  finishGuidedTemplateUpdate,
  getProcessTargetScope,
  listResolvableCargos,
  listCargosConPuesto,
  getUnitGraph,
  createUnitWithParent,
  setUnitParent,
  corregirEstructura,
  getEfectosDeSuprimir,
  suprimirPuestosDeUnidad,
  getPuestosCandidatosASuceder,
  getPuestosDeOrigen,
  getUnitDetail,
  getUnitProcesses,
  getUnitAttachableProcesses,
  getProcessGraph,
  getProcessDetail,
  getLineaDetail,
  createProcessWithParent,
  setProcessParent,
  addUnitPosition,
  updateUnitPosition,
  removeUnitPosition,
  assignUnitPosition,
  unassignUnitPosition,
  listSqlRows,
  createSqlRow,
  updateSqlRow,
  deleteSqlRow
} from "../controllers/admin/sql_admin_controller.js";
import { requirePerfilDeGestion, requireSqlAdminPermission } from "../middlewares/rbac.js";
import { handleUploadError } from "../middlewares/uploadError.js";
import { badRequest } from "../errors/HttpError.js";
import { describeRejectedDraftArtifactFile } from "../services/admin/templates/artifacts.js";

const router = new Router();
// memoryStorage sin límites deja que una subida grande agote la RAM del proceso.
// 30 MB por fichero es el mismo tope que usa `uploadDeliverable` en user_router.
//
// Y `fileFilter`, que ANTES NO EXISTÍA (§0.4 S3). Sin él la extensión que escribe el cliente
// decidía el nombre del objeto en el almacén: medido, un `payload.sh` por el campo `pdf_file` daba 200 y
// acababa en `template/pdf/payload.sh` — y el ZIP de descarga le pone modo 0755. La política vive en
// `services/admin/templates/artifacts.js` porque es del dominio de plantillas y así tiene test
// unitario; aquí sólo queda el enganche, que es transporte.
//
// `badRequest(...)` y NO `new Error(...)`: es la lección del defecto 1.1 (`040a9d0`).
// `describeUploadError` convierte cualquier error SIN `statusCode` en un 500 genérico y se traga el
// motivo — correcto para un fallo del servidor, mentira para un fichero con el tipo equivocado.
const draftArtifactUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 30 * 1024 * 1024, files: 4 },
  fileFilter: (req, file, cb) => {
    const motivo = describeRejectedDraftArtifactFile(file);
    return motivo ? cb(badRequest(motivo)) : cb(null, true);
  }
});

// El fichero de un acto: un PDF, en memoria (se calcula su huella antes de subirlo al almacén).
const actoUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 30 * 1024 * 1024, files: 1 } });

// La misma regla que `/:tabla` (F33.P2.T4): perfil de gestion = algun permiso de configuracion.
// Hasta el 2026-12-01 decidia una lista de codigos de rol. `meta` ademas filtra las tablas por el
// permiso de leer cada una (`tablasLegibles`).
router.get("/meta", requirePerfilDeGestion, getSqlMeta);
router.get("/stats/operation", requirePerfilDeGestion, getOperationStats);
// Las tres rutas del CATALOGO DE GENERADORES. Llevaban `/template_seeds/` hasta el frente 23 (F3.1):
// el segmento es el nombre de la tabla —el CRUD generico sirve `/admin/sql/:table` con el mismo
// nombre—, asi que renombrar la tabla y dejar la ruta vieja habria dejado el nombre muerto en el
// espacio de URLs y dos nombres para la misma cosa.
router.post("/generadores_de_documento/sync", requireSqlAdminPermission({ resource: "plantillas", action: "editar" }), syncTemplateSeeds);
router.get("/generadores_de_documento/:id/preview", requireSqlAdminPermission({ resource: "plantillas", action: "leer" }), getTemplateSeedPreview);
router.get("/generadores_de_documento/:id/download", requireSqlAdminPermission({ resource: "plantillas", action: "leer" }), downloadTemplateSeedArchive);
router.get("/ediciones/:id/download", requireSqlAdminPermission({ resource: "plantillas", action: "leer" }), downloadTemplateArtifactArchive);
router.get("/ediciones/:id/schema", requireSqlAdminPermission({ resource: "plantillas", action: "leer" }), getTemplateArtifactSchema);
router.patch("/ediciones/:id/active", requireSqlAdminPermission({ resource: "plantillas", action: "editar" }), setTemplateArtifactActive);
router.post("/ediciones/:id/version", requireSqlAdminPermission({ resource: "plantillas", action: "crear" }), createTemplateArtifactVersion);
router.get("/ediciones/:id/alcance-de-publicar", requireSqlAdminPermission({ resource: "plantillas", action: "leer" }), getAlcanceDePublicar);
router.patch("/ediciones/:id/publish", requireSqlAdminPermission({ resource: "plantillas", action: "editar" }), publishTemplateArtifact);
router.patch("/ediciones/:id/retire", requireSqlAdminPermission({ resource: "plantillas", action: "editar" }), retireTemplateArtifact);
router.get("/ediciones/versions", requireSqlAdminPermission({ resource: "plantillas", action: "leer" }), getTemplateVersions);
router.post("/ediciones/use-in-config", requireSqlAdminPermission({ resource: "plantillas", action: "editar" }), useTemplateVersionInConfig);
router.post("/ediciones/guided-update", requireSqlAdminPermission({ resource: "plantillas", action: "editar" }), startGuidedTemplateUpdate);
router.post("/ediciones/guided-update/finish", requireSqlAdminPermission({ resource: "plantillas", action: "editar" }), finishGuidedTemplateUpdate);
router.get("/process_definitions/:id/activation-diff", requireSqlAdminPermission({ resource: "plantillas", action: "leer" }), getConfigActivationDiff);
router.get("/process_definitions/:id/target-scope", requireSqlAdminPermission({ resource: "plantillas", action: "leer" }), getProcessTargetScope);
router.get("/process_definitions/:id/resolvable-cargos", requireSqlAdminPermission({ resource: "plantillas", action: "leer" }), listResolvableCargos);
router.get("/cargos-con-puesto", requireSqlAdminPermission({ resource: "plantillas", action: "leer" }), listCargosConPuesto);
// Edición de código LaTeX: descarga/re-subida del contrato. Es código que se ejecuta, y por eso tiene
// su acción propia, `plantillas.codigo`, que el rol Procesos no tiene (D-25).
router.get("/ediciones/:id/source", requireSqlAdminPermission({ resource: "plantillas", action: "codigo" }), downloadTemplateArtifactSource);
router.post(
  "/ediciones/:id/source",
  requireSqlAdminPermission({ resource: "plantillas", action: "codigo" }),
  draftArtifactUpload.single("source"),
  applyTemplateArtifactSource
);
router.post(
  "/ediciones/draft",
  requireSqlAdminPermission({ resource: "plantillas", action: "crear" }),
  draftArtifactUpload.fields([
    { name: "pdf_file", maxCount: 1 },
    { name: "docx_file", maxCount: 1 },
    { name: "xlsx_file", maxCount: 1 },
    { name: "pptx_file", maxCount: 1 }
  ]),
  createTemplateArtifactDraft
);
router.put(
  "/ediciones/draft/:id",
  requireSqlAdminPermission({ resource: "plantillas", action: "editar" }),
  draftArtifactUpload.fields([
    { name: "pdf_file", maxCount: 1 },
    { name: "docx_file", maxCount: 1 },
    { name: "xlsx_file", maxCount: 1 },
    { name: "pptx_file", maxCount: 1 }
  ]),
  updateTemplateArtifactDraft
);
router.get("/processes/graph", requireSqlAdminPermission({ table: "processes", action: "leer" }), getProcessGraph);
router.post("/processes/with-parent", requireSqlAdminPermission({ table: "processes", action: "crear" }), createProcessWithParent);
router.get("/processes/:id/detail", requireSqlAdminPermission({ table: "processes", action: "leer" }), getProcessDetail);
// La linea abierta en el mapa de procesos: ella, sus versiones y lo que cada una entrega.
router.get("/lineas/:id/detail", requireSqlAdminPermission({ table: "lineas", action: "leer" }), getLineaDetail);
router.patch("/processes/:id/parent", requireSqlAdminPermission({ table: "processes", action: "editar" }), setProcessParent);
router.get("/units/graph", requireSqlAdminPermission({ resource: "estructura", action: "leer" }), getUnitGraph);
router.post("/units/with-parent", requireSqlAdminPermission({ resource: "estructura", action: "crear" }), createUnitWithParent);
router.get("/estructura/efectos-de-suprimir/:clase/:id", requireSqlAdminPermission({ resource: "estructura", action: "leer" }), getEfectosDeSuprimir);
router.get("/estructura/puestos-de-origen", requireSqlAdminPermission({ resource: "estructura", action: "leer" }), getPuestosDeOrigen);
router.get("/estructura/puestos-candidatos-a-suceder", requireSqlAdminPermission({ resource: "estructura", action: "leer" }), getPuestosCandidatosASuceder);
router.post("/estructura/correcciones", requireSqlAdminPermission({ resource: "correcciones", action: "crear" }), corregirEstructura);
// EL FICHERO DE UN ACTO EXTERNO (F27.P4.T11). Cuatro rutas normales y dos de corrección: lo que
// separa cambiar un fichero «sin trámite» de corregirlo es el PERMISO, y el permiso lo pone la ruta.
router.get("/estructura/vidas/:clase", requireSqlAdminPermission({ resource: "estructura", action: "leer" }), listarVidasConSuNodo);
router.get("/estructura/actos/documentos-firmados", requireSqlAdminPermission({ resource: "estructura", action: "leer" }), buscarDocumentosFirmadosParaActo);
router.post("/estructura/actos/:id/documento", requireSqlAdminPermission({ resource: "estructura", action: "editar" }), enlazarDocumentoDelActo);
router.delete("/estructura/actos/:id/documento", requireSqlAdminPermission({ resource: "estructura", action: "editar" }), desenlazarDocumentoDeActo);
router.get("/estructura/actos/documentos", requireSqlAdminPermission({ resource: "estructura", action: "leer" }), listarActosDocumentos);
router.get("/estructura/actos/:id/adjunto", requireSqlAdminPermission({ resource: "estructura", action: "leer" }), descargarFicheroDelActo);
router.post("/estructura/actos/:id/adjunto", requireSqlAdminPermission({ resource: "estructura", action: "editar" }), actoUpload.single("archivo"), adjuntarFicheroAlActo);
router.delete("/estructura/actos/:id/adjunto", requireSqlAdminPermission({ resource: "estructura", action: "editar" }), quitarFicheroDelActo);
router.post("/estructura/actos/:id/adjunto/correccion", requireSqlAdminPermission({ resource: "correcciones", action: "crear" }), actoUpload.single("archivo"), corregirFicheroDelActo);
router.post("/estructura/actos/:id/adjunto/correccion/quitar", requireSqlAdminPermission({ resource: "correcciones", action: "crear" }), quitarFicheroDelActoComoCorreccion);
router.patch("/units/:id/parent", requireSqlAdminPermission({ resource: "estructura", action: "editar" }), setUnitParent);
router.get("/units/:id/detail", requireSqlAdminPermission({ resource: "estructura", action: "leer" }), getUnitDetail);
router.get("/units/:id/processes", requireSqlAdminPermission({ resource: "estructura", action: "leer" }), getUnitProcesses);
router.get("/units/:id/attachable-processes", requireSqlAdminPermission({ resource: "estructura", action: "leer" }), getUnitAttachableProcesses);
router.post("/units/:id/positions", requireSqlAdminPermission({ resource: "puestos", action: "crear" }), addUnitPosition);
router.post("/units/:id/positions/suprimir", requireSqlAdminPermission({ resource: "puestos", action: "editar" }), suprimirPuestosDeUnidad);
router.put("/units/positions/:positionId", requireSqlAdminPermission({ resource: "puestos", action: "editar" }), updateUnitPosition);
router.delete("/units/positions/:positionId", requireSqlAdminPermission({ resource: "puestos", action: "borrar" }), removeUnitPosition);
router.post("/units/positions/:positionId/assign", requireSqlAdminPermission({ resource: "puestos", action: "editar" }), assignUnitPosition);
router.post("/units/positions/:positionId/unassign", requireSqlAdminPermission({ resource: "puestos", action: "editar" }), unassignUnitPosition);
// El CRUD genérico exige además PERFIL DE GESTIÓN (F32.P1.T3): el permiso del recurso solo no
// separa al usuario, que tiene `documents`/`process_execution` para lo suyo, de quien gestiona todo.
router.get("/:table", requirePerfilDeGestion, requireSqlAdminPermission(), listSqlRows);
router.post("/:table", requirePerfilDeGestion, requireSqlAdminPermission(), createSqlRow);
router.put("/:table", requirePerfilDeGestion, requireSqlAdminPermission(), updateSqlRow);
router.delete("/:table", requirePerfilDeGestion, requireSqlAdminPermission(), deleteSqlRow);

// AL FINAL y DESPUÉS de las rutas: Express reconoce los manejadores de error por su aridad de
// cuatro argumentos, así que esto no intercepta ninguna petición normal.
//
// Este router NO lo tenía montado, y ya le hacía falta antes del `fileFilter`: los límites de multer
// (`LIMIT_FILE_SIZE` de 30 MB, `LIMIT_FILE_COUNT`) sí se disparaban, nadie los recogía, y Express
// contestaba su página HTML con el stack trace completo — rutas absolutas del contenedor incluidas.
// Es el mismo defecto 1.1 que `040a9d0` cerró en `user_router` y `dossier_router`.
router.use(handleUploadError);

export default router;
