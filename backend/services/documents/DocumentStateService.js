import { actualizarEstado } from "../../dominios/tareas/index.js";
// ⚠️ ÚNICO import de este fichero, y es el del `datos/` de `tareas`: la máquina de estados
// DECIDE la transición, pero no la escribe. Lo escribía con su propio `UPDATE`, y eso dejaba
// `document_versions` con dos escritores — lo destapó la comprobación C al integrar el piloto.
export const DOCUMENT_STATUSES = Object.freeze([
  "Inicial",
  "Pendiente de llenado",
  "En proceso",
  "Observado",
  "Listo para firma",
  "Pendiente de firma",
  "Firmado parcial",
  "Firmado completo",
  "Final",
  "Archivado",
  "Cancelado",
]);

export const DOCUMENT_VERSION_STATUSES = Object.freeze([
  "Borrador",
  "Pendiente de llenado",
  "En llenado",
  "En revisión de llenado",
  "Observado",
  "Listo para firma",
  "Pendiente de firma",
  "Firmado parcial",
  "Firmado completo",
  "Final",
  "Archivado",
  "Cancelado",
]);

const DOCUMENT_STATUS_TRANSITIONS = Object.freeze({
  Inicial: ["Pendiente de llenado", "Listo para firma", "Cancelado", "Archivado"],
  "Pendiente de llenado": ["En proceso", "Observado", "Listo para firma", "Cancelado", "Archivado"],
  "En proceso": ["Pendiente de llenado", "Observado", "Listo para firma", "Cancelado", "Archivado"],
  Observado: ["En proceso", "Pendiente de llenado", "Cancelado", "Archivado"],
  // «Final» directo: un entregable sin pasos de firma termina al aprobarse su entrega (F25.P9.T45).
  "Listo para firma": ["Pendiente de firma", "Final", "Cancelado", "Archivado"],
  // ⚠️ «Pendiente de firma» -> «Observado» ES LA SALIDA DE UN RECHAZO, y hasta el 2026-10-08 no
  // existia. Al rechazar una firma, la INSTANCIA pasaba a `rechazado` y el DOCUMENTO no se movia:
  // el bloque que lo transiciona solo tenia tres ramas --«Firmado completo», «Firmado parcial» y
  // «Pendiente de firma»--, ninguna para el rechazo. Y como `resolveCurrentSignatureStep` devuelve
  // el primer paso no aprobado, el paso rechazado se quedaba de ACTUAL PARA SIEMPRE. La unica
  // salida era `rehacerDocumento`, que cancela la ronda entera.
  //
  // SOLO DESDE «Pendiente de firma», y el motivo es criptografico: ahi todavia no hay ninguna firma
  // estampada, asi que el documento se puede corregir sin invalidar nada. En cuanto hay una
  // --«Firmado parcial»-- volver atras significaria que esa firma firmo OTRO documento, y lo que
  // corresponde entonces es una RONDA NUEVA. Por eso «Firmado parcial» NO gana esta salida.
  "Pendiente de firma": ["Firmado parcial", "Firmado completo", "Observado", "Cancelado", "Archivado"],
  "Firmado parcial": ["Pendiente de firma", "Firmado completo", "Cancelado", "Archivado"],
  "Firmado completo": ["Final", "Archivado"],
  Final: ["Archivado"],
  Archivado: [],
  Cancelado: [],
});

// Estados en los que ya NO queda trabajo por hacer.
//
// ⚠️ NO se deriva de la matriz de transiciones, y se intentó: «estado del que no sale ninguna
// transición» da `Archivado` y `Cancelado` pero deja fuera `Final`, que sí tiene salida hacia
// `Archivado` aunque el documento esté terminado. Con esa derivación, TODO documento acabado
// habría seguido contando como pendiente.
//
// «Sin salidas» es una propiedad del grafo; «ya no hay trabajo» es una propiedad del negocio, y
// no coinciden. Así que la lista es explícita — y el `assert` de abajo impide que un nombre mal
// escrito se quede callado.
//
// Nace el 2026-08-23 al retirar `task_items.status`, que tenía CERO escritores y se quedaba en
// 'pendiente' para siempre. Lo pendiente pasa a leerse del documento, que es quien de verdad avanza.
export const DOCUMENT_TERMINAL_STATUSES = Object.freeze(["Final", "Archivado", "Cancelado"]);

for (const estado of DOCUMENT_TERMINAL_STATUSES) {
  if (!DOCUMENT_STATUSES.includes(estado)) {
    throw new Error(`Estado terminal desconocido en el catálogo de documentos: ${estado}`);
  }
}

// Estados en los que un entregable TODAVÍA SE PUEDE RELEVAR SOLO.
//
// Decisión del dueño (2026-08-23, D1). El corte está **al entrar en la fase de firma**, no al
// estamparse la primera firma: a partir de «Pendiente de firma» hay gente convocada con solicitudes
// abiertas a su nombre, y cambiarles el responsable del documento por debajo es confuso. «Listo para
// firma» todavía entra: significa que el llenado terminó, no que se haya convocado a nadie.
//
// ⚠️ ES UNA LISTA EXPLÍCITA, Y NO SE DERIVA. Se podría escribir como «ni en fase de firma ni
// terminal», pero eso son dos propiedades del grafo y esto es una regla de NEGOCIO: el día que
// alguien añada un estado nuevo, tiene que decidir a mano de qué lado cae. El `assert` de abajo
// impide que un nombre mal escrito se quede callado — misma lección que `DOCUMENT_TERMINAL_STATUSES`,
// donde derivar de la matriz dejó fuera a `Final` y habría contado todo lo acabado como pendiente.
//
// ⚠️ Y ESTÁ DUPLICADA EN `postgres_schema.sql`, dentro de los triggers de relevo, porque el SQL no
// puede leer esta constante. La duplicación NO se vigila sola: la vigila `DocumentStateService.test.js`,
// que lee el fichero del esquema y compara las dos listas.
export const DOCUMENT_RELAYABLE_STATUSES = Object.freeze([
  "Inicial",
  "Pendiente de llenado",
  "En proceso",
  "Observado",
  "Listo para firma",
]);

for (const estado of DOCUMENT_RELAYABLE_STATUSES) {
  if (!DOCUMENT_STATUSES.includes(estado)) {
    throw new Error(`Estado relevable desconocido en el catálogo de documentos: ${estado}`);
  }
}

/** ¿Se puede relevar solo este entregable? Sin estado todavía, sí: aún no ha empezado nada. */
export const isDocumentRelayable = (status) =>
  DOCUMENT_RELAYABLE_STATUSES.includes(String(status || "Inicial").trim());

/** ¿Este documento sigue pendiente? Sin documento todavía, también: aún hay trabajo por hacer. */
export const isDocumentPending = (status) =>
  !DOCUMENT_TERMINAL_STATUSES.includes(String(status || "").trim());

const DOCUMENT_VERSION_STATUS_TRANSITIONS = Object.freeze({
  Borrador: ["Pendiente de llenado", "Listo para firma", "Cancelado", "Archivado"],
  "Pendiente de llenado": ["En llenado", "En revisión de llenado", "Observado", "Listo para firma", "Cancelado", "Archivado"],
  "En llenado": ["En revisión de llenado", "Observado", "Listo para firma", "Cancelado", "Archivado"],
  "En revisión de llenado": ["Pendiente de llenado", "En llenado", "Observado", "Listo para firma", "Cancelado", "Archivado"],
  Observado: ["En llenado", "Pendiente de llenado", "Cancelado", "Archivado"],
  // «Final» directo: un entregable sin pasos de firma termina al aprobarse su entrega (F25.P9.T45).
  "Listo para firma": ["Pendiente de firma", "Final", "Cancelado", "Archivado"],
  // La misma salida de rechazo que arriba, en la matriz de la RONDA, que es quien de verdad avanza.
  "Pendiente de firma": ["Firmado parcial", "Firmado completo", "Observado", "Cancelado", "Archivado"],
  "Firmado parcial": ["Pendiente de firma", "Firmado completo", "Cancelado", "Archivado"],
  "Firmado completo": ["Final", "Archivado"],
  Final: ["Archivado"],
  Archivado: [],
  Cancelado: [],
});

export const normalizeDocumentStatus = (status) => {
  const value = String(status || "").trim();
  if (!value) return "Inicial";
  const normalizedLegacy = value.toLowerCase();
  if (normalizedLegacy === "rechazado") return "Observado";
  if (normalizedLegacy === "aprobado") return "Final";
  if (DOCUMENT_STATUSES.includes(value)) return value;
  return "Inicial";
};

export const normalizeDocumentVersionStatus = (status) => {
  const value = String(status || "").trim();
  if (!value) return "Borrador";
  const normalizedLegacy = value.toLowerCase();
  if (normalizedLegacy === "rechazado") return "Observado";
  if (normalizedLegacy === "aprobado") return "Final";
  if (DOCUMENT_VERSION_STATUSES.includes(value)) return value;
  return "Borrador";
};

export const assertDocumentStatusValue = (status) => {
  const normalized = normalizeDocumentStatus(status);
  if (!DOCUMENT_STATUSES.includes(normalized)) {
    throw new Error(`Estado de documento inválido: ${status}`);
  }
  return normalized;
};

export const assertDocumentVersionStatusValue = (status) => {
  const normalized = normalizeDocumentVersionStatus(status);
  if (!DOCUMENT_VERSION_STATUSES.includes(normalized)) {
    throw new Error(`Estado de versión documental inválido: ${status}`);
  }
  return normalized;
};

export const canTransitionDocumentStatus = (fromStatus, toStatus) => {
  const from = normalizeDocumentStatus(fromStatus);
  const to = assertDocumentStatusValue(toStatus);
  if (from === to) return true;
  return (DOCUMENT_STATUS_TRANSITIONS[from] || []).includes(to);
};

export const canTransitionDocumentVersionStatus = (fromStatus, toStatus) => {
  const from = normalizeDocumentVersionStatus(fromStatus);
  const to = assertDocumentVersionStatusValue(toStatus);
  if (from === to) return true;
  return (DOCUMENT_VERSION_STATUS_TRANSITIONS[from] || []).includes(to);
};

export const deriveDocumentStatusFromVersionStatus = (versionStatus) => {
  const normalized = normalizeDocumentVersionStatus(versionStatus);
  switch (normalized) {
    case "Borrador":
      return "Inicial";
    case "Pendiente de llenado":
      return "Pendiente de llenado";
    case "En llenado":
    case "En revisión de llenado":
      return "En proceso";
    case "Observado":
      return "Observado";
    case "Listo para firma":
      return "Listo para firma";
    case "Pendiente de firma":
      return "Pendiente de firma";
    case "Firmado parcial":
      return "Firmado parcial";
    case "Firmado completo":
      return "Firmado completo";
    case "Final":
      return "Final";
    case "Archivado":
      return "Archivado";
    case "Cancelado":
      return "Cancelado";
    default:
      return "Inicial";
  }
};

export const transitionDocumentVersionState = async (connection, documentVersionId, nextStatus) => {
  const targetStatus = assertDocumentVersionStatusValue(nextStatus);
  const [rows] = await connection.query(
    `SELECT id, task_item_id, status
     FROM document_versions
     WHERE id = ?
     LIMIT 1`,
    [documentVersionId]
  );
  const current = rows?.[0];
  if (!current) {
    throw new Error(`No existe la document_version ${documentVersionId}.`);
  }
  const currentStatus = normalizeDocumentVersionStatus(current.status);
  if (!canTransitionDocumentVersionStatus(currentStatus, targetStatus)) {
    throw new Error(`Transición inválida de versión documental: ${currentStatus} -> ${targetStatus}`);
  }

  await actualizarEstado(connection, documentVersionId, targetStatus);

  const documentStatus = deriveDocumentStatusFromVersionStatus(targetStatus);
  await transitionDocumentState(connection, Number(current.task_item_id), documentStatus, { allowDirect: true });

  return {
    documentVersionId: Number(documentVersionId),
    previousStatus: currentStatus,
    nextStatus: targetStatus,
    documentId: Number(current.task_item_id),
    documentStatus,
  };
};

export const transitionDocumentState = async (
  connection,
  documentId,
  nextStatus,
  { allowDirect = false } = {},
) => {
  const targetStatus = assertDocumentStatusValue(nextStatus);
  // ⚠️ `documentId` ES EL ID DEL ENTREGABLE desde el 2026-08-23. La tabla `documents` se retiro —era
  // una cascara 1:1 sin ni una columna propia— y el nombre del parametro se conserva porque lo
  // usan cinco llamadores; lo que identifica a un documento es su entregable.
  const [rows] = await connection.query(
    `SELECT ti.id, ti.document_status AS status
     FROM task_items ti
     WHERE ti.id = ?
     LIMIT 1`,
    [documentId]
  );
  const current = rows?.[0];
  if (!current) {
    throw new Error(`No existe el documento ${documentId}.`);
  }
  const currentStatus = normalizeDocumentStatus(current.status);
  if (!allowDirect && !canTransitionDocumentStatus(currentStatus, targetStatus)) {
    throw new Error(`Transición inválida de documento: ${currentStatus} -> ${targetStatus}`);
  }

  await connection.query(
    `UPDATE task_items
     SET document_status = ?
     WHERE id = ?`,
    [targetStatus, documentId]
  );

  return {
    documentId: Number(documentId),
    previousStatus: currentStatus,
    nextStatus: targetStatus,
  };
};
