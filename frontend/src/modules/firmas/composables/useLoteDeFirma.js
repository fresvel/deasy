/* EL LOTE DEL MULTIFIRMADOR: arrancarlo, seguir su avance y descargar lo firmado.
 *
 * Vivía dentro de `FirmarPdf.vue`, y por eso `ModalMultifirmador` montaba `FirmarPdf` con
 * `multi-only` sólo para llegar a `MultiSignerPanel`: el firmador entero hacía de intermediario.
 * Desde 2026-12-02 el modal monta el panel directamente y el lote vive aquí.
 *
 *   lote:  lo que emite `MultiSignerPanel` en `start-batch` ({ mode, documents, sharedFields, documentFields })
 *   firma: lo que emite `ModalCertificadoDeFirma` ({ certificateId, password, stampText, allowUntrusted })
 */
import { onBeforeUnmount, ref } from "vue";
import { API_ROUTES } from "@/core/config/apiConfig";
import { guardarBlob, nombreDeContentDisposition } from "@/shared/utils/descarga.js";
import {
  cabecerasDeAutorizacion,
  fallaAlIniciarLote,
  leerRespuesta,
  mensajeDeError
} from "@/modules/firmas/utils/respuestasDeFirma.js";

const ESPERA_ENTRE_CONSULTAS = 1500;

/* El cuerpo de `POST /sign/batch/start`. Va aparte para poder probarlo sin red. */
export const formularioDelLote = (lote, firma, marcador = "") => {
  const formulario = new FormData();
  const esToken = lote.mode === "token";
  lote.documents.forEach((doc) => formulario.append("pdf", doc.file));
  formulario.append("certificate_id", String(firma.certificateId));
  formulario.append("password", firma.password);
  formulario.append("stampText", firma.stampText.trim());
  formulario.append("sign_mode", esToken ? "token" : "coordinates");
  /* El marcador viaja EXPLÍCITO, igual que en la firma de a uno: sin él el servidor contestaba «no
     tiene token de firma configurado» a quien sí lo tiene. */
  if (esToken) formulario.append("token", marcador);
  if (lote.mode === "shared-coordinates" && lote.sharedFields?.length) {
    formulario.append("fields", JSON.stringify(lote.sharedFields.map((campo) => ({
      page: campo.page,
      pageReference: campo.pageReference || "start",
      pageValue: campo.pageValue || campo.page,
      pageOffset: Number(campo.pageOffset || 0),
      x: Math.round(campo.x1),
      y: Math.round(campo.y1)
    }))));
  }
  if (lote.mode === "per-document" && lote.documentFields?.length) {
    formulario.append("document_fields", JSON.stringify(lote.documentFields.map((doc) => ({
      id: doc.id,
      name: doc.name,
      fields: Array.isArray(doc.fields)
        ? doc.fields.map((campo) => ({ page: campo.page, x: Math.round(campo.x1), y: Math.round(campo.y1) }))
        : []
    }))));
  }
  formulario.append("document_contexts", JSON.stringify(lote.documents.map((doc) => ({
    id: doc.id,
    name: doc.name,
    relativePath: doc.relativePath || doc.name,
    metadata: {
      turnoId: Number(doc?.metadata?.turnoId || 0) || null,
      documentVersionId: Number(doc?.metadata?.documentVersionId || 0) || null,
      documentId: Number(doc?.metadata?.documentId || 0) || null,
      processName: doc?.metadata?.processName || "",
      unitLabel: doc?.metadata?.unitLabel || "",
      termName: doc?.metadata?.termName || "",
      termYear: doc?.metadata?.termYear || "",
      termTypeName: doc?.metadata?.termTypeName || "",
      stepName: doc?.metadata?.stepName || "",
      requestedAt: doc?.metadata?.requestedAt || ""
    }
  }))));
  formulario.append("allow_untrusted_signer", firma.allowUntrusted ? "true" : "false");
  return formulario;
};

export const useLoteDeFirma = ({ alTerminar } = {}) => {
  const trabajo = ref(null);
  const idDelTrabajo = ref("");
  const iniciando = ref(false);
  const descargando = ref(false);
  const error = ref("");
  let temporizador = null;

  const detener = () => {
    clearTimeout(temporizador);
    temporizador = null;
  };

  const consultar = async (id) => {
    detener();
    try {
      const respuesta = await fetch(API_ROUTES.SIGN_BATCH_STATUS(id), { headers: cabecerasDeAutorizacion() });
      const datos = await respuesta.json();
      if (!respuesta.ok) throw new Error(datos?.error || datos?.message || "No se pudo consultar el lote.");
      trabajo.value = datos;
      if (["completed", "error"].includes(datos.status)) {
        alTerminar?.(datos);
        return;
      }
      temporizador = setTimeout(() => consultar(id), ESPERA_ENTRE_CONSULTAS);
    } catch (fallo) {
      error.value = mensajeDeError(fallo, "No se pudo consultar el avance de la firma masiva.");
    }
  };

  /* Devuelve true si el lote arrancó. Si no, el motivo queda en `error`. */
  const iniciar = async (lote, firma, marcador = "") => {
    error.value = "";
    if (lote.mode === "token" && !marcador) {
      error.value = "El usuario actual no tiene token de firma configurado.";
      return false;
    }
    iniciando.value = true;
    try {
      const bytes = lote.documents.reduce((suma, doc) => suma + Number(doc.file?.size || 0), 0);
      const respuesta = await fetch(API_ROUTES.SIGN_BATCH_START, {
        method: "POST",
        headers: cabecerasDeAutorizacion(),
        body: formularioDelLote(lote, firma, marcador)
      });
      /* `leerRespuesta` y no `respuesta.json()`: si contesta el proxy (413, 502, 504) el cuerpo es
         HTML, y el 2026-11-10 un lote de 74 documentos (36,1 MB) se rechazó por tamaño sin que la
         pantalla lo nombrara. */
      const datos = await leerRespuesta(respuesta);
      if (!respuesta.ok) throw new Error(fallaAlIniciarLote(respuesta, datos, bytes));
      idDelTrabajo.value = datos.jobId || "";
      trabajo.value = {
        jobId: datos.jobId,
        status: "processing",
        total: Number(datos.total || lote.documents.length),
        processed: 0,
        successCount: 0,
        failedCount: 0,
        results: lote.documents.map((doc) => ({ fileName: doc.name, status: "pending" }))
      };
      await consultar(idDelTrabajo.value);
      return true;
    } catch (fallo) {
      error.value = mensajeDeError(fallo, "No se pudo iniciar la firma masiva.");
      return false;
    } finally {
      iniciando.value = false;
    }
  };

  /* El lote baja como ZIP, salvo con un solo documento firmado: entonces es ese PDF (2026-12-01).
     El nombre lo dice el servidor en `Content-Disposition`. */
  const descargar = async () => {
    if (!idDelTrabajo.value) {
      error.value = "No hay un lote disponible para descargar.";
      return;
    }
    descargando.value = true;
    try {
      const respuesta = await fetch(API_ROUTES.SIGN_BATCH_DOWNLOAD(idDelTrabajo.value), { headers: cabecerasDeAutorizacion() });
      if (!respuesta.ok) {
        const datos = await respuesta.json().catch(() => ({}));
        throw new Error(datos?.error || datos?.message || "No se pudo descargar el lote firmado.");
      }
      guardarBlob(await respuesta.blob(), nombreDeContentDisposition(
        respuesta.headers.get("Content-Disposition"),
        `firmas-lote-${idDelTrabajo.value}.zip`
      ));
    } catch (fallo) {
      error.value = mensajeDeError(fallo, "No se pudo descargar el lote firmado.");
    } finally {
      descargando.value = false;
    }
  };

  const reiniciar = () => {
    detener();
    trabajo.value = null;
    idDelTrabajo.value = "";
    iniciando.value = false;
    descargando.value = false;
    error.value = "";
  };

  onBeforeUnmount(detener);

  return { trabajo, iniciando, descargando, error, iniciar, descargar, reiniciar };
};
