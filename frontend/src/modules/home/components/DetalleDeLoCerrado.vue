<template>
  <!-- EL DETALLE DE UN DOCUMENTO CERRADO, EN MODO LECTURA (D-57, F36.P9.T3). Las mismas cuatro
       pestañas que el detalle del tablero —General, Recorrido, Anexos, Historial— y sus mismos
       componentes, sin ninguna acción de trabajo: el entregable llega del panel pedido con
       `solo_lectura`, que apaga en el servidor todo `can_*` (el mismo `soloLectura` que ve quien mira
       el trabajo de otra persona), y aquí no se pinta ni «Qué te toca» ni el pie de acciones. Sólo
       queda ver y descargar. -->
  <AppModalShell
    ref="modal"
    labelled-by="detalle-de-lo-cerrado-title"
    :title="titulo"
    :imagen="imagenDelCierre"
    :rotulo="rotuloDelCierre"
    size="xl"
    content-class="shadow border-0"
    body-class="pt-4"
  >
    <div class="flex flex-col gap-6">
      <AppEmpty v-if="cargando" :icon="false" class="animate-pulse">Cargando el documento...</AppEmpty>
      <AppAlert v-else-if="error">{{ error }}</AppAlert>
      <template v-else-if="entregable">
        <p class="m-0 text-sm text-muted">{{ lineaDelDetalle }}</p>
        <div class="deasy-inline-tabs" role="tablist" aria-label="Secciones del documento">
          <button
            v-for="pestana in pestanas"
            :key="pestana.clave"
            type="button"
            role="tab"
            :aria-selected="tab === pestana.clave"
            :tabindex="tab === pestana.clave ? 0 : -1"
            class="deasy-inline-tab"
            :class="{ 'deasy-inline-tab--active': tab === pestana.clave }"
            @click="tab = pestana.clave"
          >
            <component :is="pestana.icono" class="deasy-inline-tab__icon" />
            {{ pestana.titulo }}
          </button>
        </div>

        <div v-if="tab === 'summary'" class="flex flex-col gap-6">
          <section class="deasy-card p-4" aria-labelledby="detalle-de-lo-cerrado-cierre">
            <h3 id="detalle-de-lo-cerrado-cierre" class="deasy-title deasy-title--section">Cómo se cerró</h3>
            <div class="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
              <p class="m-0 text-sm text-body">{{ fraseDelCierre }}</p>
              <div class="flex gap-2">
                <AppBotonImagen v-if="fila?.preloadPdfPath" :imagen="ilustracionDe('archivo-pdf')" label="Ver PDF" @click="$emit('ver-pdf', fila)" />
                <AppBotonImagen v-if="fila?.preloadFilePath" :imagen="ilustracionDe('descargar')" label="Descargar" @click="$emit('descargar', fila)" />
              </div>
            </div>
          </section>
          <section v-if="sujeto.instructions" class="deasy-card p-4">
            <h3 class="deasy-title deasy-title--section">Instrucciones</h3>
            <p class="m-0 mt-3 whitespace-pre-line border-t border-line pt-3 text-sm text-body">{{ sujeto.instructions }}</p>
          </section>
        </div>

        <DeliverableRecorridoTab
          v-else-if="tab === 'recorrido'"
          :fill-workflow-state="{ subject: entregable, request: null }"
          :signature-flow-state="firma"
          :mostrar-firmas="mostrarFirmas"
          :fill-observations="observaciones.filter((o) => o.phase !== 'signature')"
          :signature-observations="observaciones.filter((o) => o.phase === 'signature')"
          :observations-loading="cargandoObservaciones"
          :get-current-signature-step-order="getCurrentSignatureStepOrder"
          :get-signature-step-assigned-summary="getSignatureStepAssignedSummary"
        />

        <DeliverableAttachmentsTab
          v-else-if="tab === 'attachments'"
          solo-lectura
          :attachments-state="anexos"
          :attachment-kind-labels="ATTACHMENT_KIND_LABELS"
          :handle-attachment-upload="sinEscritura"
          :handle-attachment-download="descargarAnexo"
          :handle-attachment-delete="sinEscritura"
        />

        <DeliverableHistoryTab
          v-else-if="tab === 'history'"
          :user-id="userId"
          :definition-id="fila?.edicion_de_proceso_id"
          :task-item-id="fila?.task_item_id"
        />
      </template>
    </div>
    <template #footer>
      <AppCloseButton label="Cerrar" data-modal-dismiss />
    </template>
  </AppModalShell>
</template>

<script setup>
import { computed, ref, watch } from "vue";
import { IconHistory, IconInfoCircle, IconPaperclip, IconRoute } from "@tabler/icons-vue";
import AppModalShell from "@/shared/components/modals/AppModalShell.vue";
import AppCloseButton from "@/shared/components/buttons/AppCloseButton.vue";
import AppBotonImagen from "@/shared/components/buttons/AppBotonImagen.vue";
import AppEmpty from "@/shared/components/feedback/AppEmpty.vue";
import AppAlert from "@/shared/components/feedback/AppAlert.vue";
import DeliverableRecorridoTab from "@/modules/home/components/DeliverableRecorridoTab.vue";
import DeliverableAttachmentsTab from "@/modules/home/components/DeliverableAttachmentsTab.vue";
import DeliverableHistoryTab from "@/modules/home/components/DeliverableHistoryTab.vue";
import { ilustracionDe } from "@/shared/components/ilustraciones/index.js";
import { useDeliverableView } from "@/modules/home/composables/useDeliverableView.js";
import { tareasDeLosPaneles } from "@/modules/home/composables/tableroMisProcesos.js";
import { Modal } from "@/shared/utils/modalController";
import { guardarBlob } from "@/shared/utils/descarga.js";
import { formatearFecha } from "@/shared/utils/fecha.js";
import { resolveApiErrorMessage } from "@/shared/utils/apiError.js";
import ProcessDefinitionPanelService from "@/core/services/ProcessDefinitionPanelService.js";
import SignatureFlowService from "@/modules/firmas/services/SignatureFlowService.js";

const props = defineProps({
  userId: { type: [Number, String], default: null },
  userFullName: { type: String, default: "" },
});
defineEmits(["ver-pdf", "descargar"]);

const ATTACHMENT_KIND_LABELS = { annex: "Anexo", evidence: "Evidencia", source: "Fuente", other: "Otro" };
const PESTANAS = [
  { clave: "summary", titulo: "General", icono: IconInfoCircle },
  { clave: "recorrido", titulo: "Recorrido", icono: IconRoute },
  { clave: "attachments", titulo: "Anexos", icono: IconPaperclip },
  { clave: "history", titulo: "Historial", icono: IconHistory },
];

const panelService = new ProcessDefinitionPanelService();
const firmaService = new SignatureFlowService();

// Las funciones de vista del tablero, sin su estado de trabajo: aquí no se inicia nada.
const {
  getDeliverableSubject,
  getDeliverableProcessLabel,
  getDeliverableUnitLabel,
  getDeliverableWorkspacePayload,
  getCurrentSignatureStepOrder,
  getSignatureStepAssignedSummary,
  hasFillWorkflowActivity,
  hasSignatureWorkflowActivity,
  shouldShowSignatureFlow,
} = useDeliverableView({
  currentUserId: computed(() => props.userId),
  startedDeliverableIds: ref(new Set()),
  unitGroups: ref([]),
  userFullName: computed(() => props.userFullName),
  userUnits: ref([]),
});

const modal = ref(null);
const fila = ref(null);
const entregable = ref(null);
const cargando = ref(false);
const error = ref("");
const tab = ref("summary");
const firma = ref({ loading: false, error: "", subject: null, documentVersionId: null, snapshot: null });
const observaciones = ref([]);
const cargandoObservaciones = ref(false);
const anexos = ref({ loading: false, uploading: false, error: "", items: [] });
let recorridoCargado = false;

const sujeto = computed(() => (entregable.value ? getDeliverableSubject(entregable.value) : {}));
// Sólo si hubo tramo de firma: un documento rechazado en la entrega no lo tiene, y pedirlo daba 403.
const mostrarFirmas = computed(() => Boolean(entregable.value)
  && shouldShowSignatureFlow(entregable.value) && hasSignatureWorkflowActivity(entregable.value));
const pestanas = computed(() => PESTANAS.filter((p) =>
  p.clave !== "recorrido" || hasFillWorkflowActivity(entregable.value) || mostrarFirmas.value));

const titulo = computed(() =>
  fila.value?.template_artifact_name || fila.value?.definition_name || "Documento");
const rechazado = computed(() => fila.value?.cierre === "rechazado");
const imagenDelCierre = computed(() => (fila.value ? ilustracionDe(rechazado.value ? "rechazar" : "columna-done") : null));
const rotuloDelCierre = computed(() => (fila.value ? (rechazado.value ? "Rechazado" : "Terminado") : ""));
const fraseDelCierre = computed(() => {
  const cuando = formatearFecha(fila.value?.cerrado_el, "diaMesAnioHora");
  return rechazado.value
    ? `Se rechazó el ${cuando}; el motivo está en «Recorrido»`
    : `Se terminó el ${cuando}`;
});
const lineaDelDetalle = computed(() => [
  getDeliverableProcessLabel(null, entregable.value),
  getDeliverableUnitLabel(entregable.value),
  fila.value?.term_name,
].filter(Boolean).join(" · "));

const sinEscritura = async () => false;

const contexto = () => ({
  userId: props.userId,
  definitionId: Number(fila.value?.edicion_de_proceso_id),
  taskItemId: Number(fila.value?.task_item_id),
});

const cargarAnexos = async () => {
  const { userId, definitionId, taskItemId } = contexto();
  anexos.value = { loading: true, uploading: false, error: "", items: [] };
  try {
    const data = await panelService.listDeliverableAttachments(userId, definitionId, taskItemId, {
      documentId: fila.value?.document_id || null,
    });
    anexos.value = { loading: false, uploading: false, error: "", items: Array.isArray(data?.attachments) ? data.attachments : [] };
  } catch (err) {
    anexos.value = { loading: false, uploading: false, error: resolveApiErrorMessage(err, "No se pudieron cargar los anexos."), items: [] };
  }
};

const descargarAnexo = async (anexo) => {
  const { userId, definitionId, taskItemId } = contexto();
  try {
    const { blob, fileName } = await panelService.downloadDeliverableAttachment(userId, definitionId, taskItemId, anexo.id);
    guardarBlob(blob, fileName || anexo.file_name || "anexo.bin");
  } catch (err) {
    anexos.value = { ...anexos.value, error: resolveApiErrorMessage(err, "No se pudo descargar el anexo.") };
  }
};

// «Recorrido» carga al abrirse, como en el tablero (F36.P5.T6). Las observaciones llegan con lo que
// el servidor permite; en el archivo no se añade ni se resuelve ninguna.
const cargarRecorrido = async () => {
  if (recorridoCargado || !entregable.value) return;
  recorridoCargado = true;
  const { userId, definitionId, taskItemId } = contexto();
  cargandoObservaciones.value = true;
  panelService.listTaskItemObservations(userId, definitionId, taskItemId)
    .then((data) => {
      observaciones.value = (Array.isArray(data?.observations) ? data.observations : [])
        .map((o) => ({ ...o, can_resolve: false }));
    })
    .catch((err) => {
      console.error("Error al cargar las observaciones del documento:", err);
      observaciones.value = [];
    })
    .finally(() => { cargandoObservaciones.value = false; });

  if (!mostrarFirmas.value) return;
  const documentVersionId = sujeto.value.documentVersionId;
  firma.value = { loading: true, error: "", subject: sujeto.value, documentVersionId, snapshot: null };
  try {
    firma.value.snapshot = await firmaService.getSignatureFlow(documentVersionId);
  } catch (err) {
    const sinAcceso = err?.response?.status === 403;
    firma.value.sinAcceso = sinAcceso;
    firma.value.error = resolveApiErrorMessage(err, sinAcceso
      ? "No participas en el recorrido de firmas de este entregable."
      : "No se pudo cargar el recorrido de firmas.");
  } finally {
    firma.value.loading = false;
  }
};
watch(tab, (valor) => { if (valor === "recorrido") cargarRecorrido(); });
watch(tab, (valor) => { if (valor === "attachments" && !anexos.value.items.length && !anexos.value.loading) cargarAnexos(); });

/* Abre el detalle de una fila del centro. El entregable sale del panel de su configuración, pedido
   en modo lectura, y por la misma función que lo prepara para el tablero (`tareasDeLosPaneles`). */
const abrir = async (filaDelCentro) => {
  fila.value = filaDelCentro;
  entregable.value = null;
  error.value = "";
  tab.value = "summary";
  recorridoCargado = false;
  observaciones.value = [];
  anexos.value = { loading: false, uploading: false, error: "", items: [] };
  firma.value = { loading: false, error: "", subject: null, documentVersionId: null, snapshot: null };
  Modal.getOrCreateInstance(modal.value?.el)?.show();

  cargando.value = true;
  try {
    const definitionId = Number(filaDelCentro.edicion_de_proceso_id);
    const panel = await panelService.getPanel(props.userId, definitionId, null, { soloLectura: true });
    const delPanel = tareasDeLosPaneles([{ definitionId, process: null, panel }])
      .flatMap((task) => (task.items || []).map((item) => ({ task, item })))
      .find(({ item }) => Number(item.id) === Number(filaDelCentro.task_item_id));
    // La misma forma que el tablero entrega a su detalle (`getDeliverableWorkspacePayload`).
    entregable.value = delPanel ? getDeliverableWorkspacePayload(delPanel) : null;
    if (!entregable.value) error.value = "Este documento ya no está en el panel de su proceso.";
  } catch (err) {
    error.value = resolveApiErrorMessage(err, "No se pudo abrir el documento.");
  } finally {
    cargando.value = false;
  }
};

defineExpose({ abrir });
</script>
