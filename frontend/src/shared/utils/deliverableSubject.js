import { canPreviewInline } from "@/shared/utils/filePath.js";
import { esFechaCentinela } from "@/shared/utils/fecha.js";

// Los extremos del periodo «Permanente» no son un plazo: salen como «sin fecha» (F25.P9.T27).
const fechaReal = (valor) => (valor && !esFechaCentinela(valor) ? valor : null);

/**
 * Normaliza el payload de un entregable a una forma estable.
 *
 * Existe porque el mismo entregable llega con tres formas distintas segun de donde venga: envuelto en
 * `document`, plano, y en snake_case o camelCase segun el endpoint. Toda esa cadena de `||` es la
 * traduccion, y por eso hay tanta.
 *
 * Vivia dentro de useDeliverableView (1062 L) y admitia dos respaldos --`processId` y `scopeUnitId`--
 * que HomeView rellenaba con «el proceso seleccionado», es decir, el primer panel cargado. Con varios
 * procesos en pantalla ese respaldo era el dato de OTRO entregable, y dio tres defectos: el 404 de
 * cinco acciones (2026-12-04), el 403 del chat (F36.P1.T2) y el detalle que decia otro proceso
 * (F36.P6.T9). Ya no hay respaldos: lo que el payload no trae queda en null, y quien arma el payload
 * lo escribe (`tareasDeLosPaneles`, en el tablero).
 *
 * @param {object} payload Entregable tal como lo devuelve el backend (o el que arma una pantalla).
 */
export const buildDeliverableSubject = (payload = {}) => {
  const documentPayload = payload?.document || payload;
  const workingFilePath = documentPayload?.working_file_path || documentPayload?.workingFilePath || payload?.workingFilePath || '';
  const finalFilePath = documentPayload?.final_file_path || documentPayload?.finalFilePath || payload?.finalFilePath || '';
  const preloadFilePath = finalFilePath || workingFilePath;
  const preloadPdfPath = [finalFilePath, workingFilePath].find((value) => canPreviewInline(value)) || '';
  return {
    id: payload?.id || documentPayload?.id || documentPayload?.task_item_id || null,
    itemId: payload?.id || payload?.itemId || documentPayload?.task_item_id || documentPayload?.itemId || null,
    taskId: payload?.task_id || payload?.taskId || documentPayload?.task_id || documentPayload?.taskId || null,
    processDefinitionId:
      payload?.process_definition_id
      || payload?.processDefinitionId
      || documentPayload?.process_definition_id
      || documentPayload?.processDefinitionId
      || null,
    documentId: documentPayload?.document_id || documentPayload?.documentId || payload?.documentId || null,
    documentVersionId: documentPayload?.document_version_id || documentPayload?.documentVersionId || payload?.documentVersionId || null,
    documentVersion: documentPayload?.document_version || documentPayload?.documentVersion || payload?.documentVersion || null,
    processId:
      payload?.process_id
      || payload?.processId
      || payload?.workflow?.process_id
      || payload?.workflow?.processId
      || null,
    scopeUnitId:
      payload?.scope_unit_id
      || documentPayload?.scope_unit_id
      || payload?.scopeUnitId
      || documentPayload?.scopeUnitId
      || null,
    originUnitId:
      payload?.origin_unit_id
      || documentPayload?.origin_unit_id
      || payload?.originUnitId
      || documentPayload?.originUnitId
      || null,
    title: payload?.title || payload?.template_artifact_name || documentPayload?.title || documentPayload?.template_artifact_name || `Entregable #${payload?.id || documentPayload?.document_id || 's/n'}`,
    templateArtifactName: payload?.template_artifact_name || payload?.templateArtifactName || documentPayload?.template_artifact_name || documentPayload?.templateArtifactName || '',
    actions: payload?.actions || documentPayload?.actions || {},
    // Recorrido libre que nadie ha trazado (F36.P8.T12): lo traza quien lo recibe al iniciarlo.
    recorridoPorTrazar: Boolean(payload?.recorrido_por_trazar || documentPayload?.recorrido_por_trazar),
    // A qué bandeja lo manda el servidor (D-55), o null si es del tablero. Sin esta clave el detalle
    // no sabía que venía de una bandeja y ofrecía «Encargar» también allí (F36.P5.T3).
    bandeja: payload?.bandeja || documentPayload?.bandeja || null,
    workflow: payload?.workflow || documentPayload?.workflow || {},
    status: payload?.status || payload?.statusName || documentPayload?.status || documentPayload?.statusName || '',
    // Si está cerrado y cómo, `terminado` o `rechazado` (D-57, F36.P6.T13). Lo decide el servidor con
    // una sola regla, la misma que llena el centro documental: el cliente no la repite.
    cierre: payload?.cierre || documentPayload?.cierre || null,
    documentStatus: payload?.document_status || payload?.documentStatus || documentPayload?.document_status || documentPayload?.documentStatus || '',
    pendingFillCount: payload?.pending_fill_count || payload?.pendingFillCount || documentPayload?.pending_fill_count || documentPayload?.pendingFillCount || 0,
    pendingSignatureCount: payload?.pending_signature_count || payload?.pendingSignatureCount || documentPayload?.pending_signature_count || documentPayload?.pendingSignatureCount || 0,
    itemStartDate: fechaReal(
      payload?.item_start_date
      || payload?.itemStartDate
      || documentPayload?.item_start_date
      || documentPayload?.itemStartDate
      || payload?.start_date
      || payload?.startDate
      || documentPayload?.start_date
      || documentPayload?.startDate
      || null
    ),
    itemEndDate: fechaReal(
      payload?.item_end_date
      || payload?.itemEndDate
      || documentPayload?.item_end_date
      || documentPayload?.itemEndDate
      || payload?.end_date
      || payload?.endDate
      || documentPayload?.end_date
      || documentPayload?.endDate
      || null
    ),
    userStartedAt:
      payload?.user_started_at
      || payload?.userStartedAt
      || documentPayload?.user_started_at
      || documentPayload?.userStartedAt
      || null,
    taskStartDate: fechaReal(payload?.task_start_date || payload?.taskStartDate || documentPayload?.task_start_date || documentPayload?.taskStartDate || null),
    taskEndDate: fechaReal(payload?.task_end_date || payload?.taskEndDate || documentPayload?.task_end_date || documentPayload?.taskEndDate || null),
    periodLabel: payload?.period_label || payload?.periodLabel || '',
    unitLabel:
      payload?.unit_label
      || payload?.unitLabel
      || payload?.origin_unit_label
      || payload?.originUnitLabel
      || documentPayload?.unit_label
      || documentPayload?.unitLabel
      || documentPayload?.origin_unit_label
      || documentPayload?.originUnitLabel
      || '',
    processLabel: payload?.process_label || payload?.processLabel || '',
    // Lo que quien encarga pide de este entregable (D-42). Sólo lo trae el encargo sin archivo.
    instructions: String(payload?.instructions || '').trim(),
    description:
      payload?.template_artifact_description
      || payload?.templateArtifactDescription
      || payload?.description
      || documentPayload?.template_artifact_description
      || documentPayload?.templateArtifactDescription
      || documentPayload?.description
      || '',
    workingFilePath,
    finalFilePath,
    preloadFilePath,
    preloadPdfPath
  };
};
