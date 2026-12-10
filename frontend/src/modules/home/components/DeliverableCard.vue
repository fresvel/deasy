<script setup>
import { computed } from 'vue';
import AppBotonImagen from '@/shared/components/buttons/AppBotonImagen.vue';
import AppTag from '@/shared/components/data/AppTag.vue';
import PdfDropField from '@/shared/components/forms/PdfDropField.vue';
import { ilustracionDe } from '@/shared/components/ilustraciones/index.js';

const UPLOAD_ACCEPT = [
  '.pdf', '.doc', '.docx', '.xls', '.xlsx',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
].join(',');

const props = defineProps({
  // { key, item, task }
  deliverable: { type: Object, required: true },
  // Bundle of pure helper functions defined in the parent (HomeView).
  helpers: { type: Object, required: true },
  processingFillItemId: { type: [Number, String, null], default: null },
  fillWorkflowSubmitting: { type: Boolean, default: false },
  isUploadingDeliverable: { type: Boolean, default: false },
});

const emit = defineEmits([
  'toggle', 'open', 'start', 'upload', 'sign',
  'approve', 'download', 'template', 'preview', 'chat',
]);

const h = props.helpers;

/* LA TARJETA, SÓLO CON LO ESENCIAL (dueño, 2026-12-04): el nombre, quién la tiene ahora y para
   cuándo, la barra de estado y los botones, que son imágenes de la colección (`deasy-ilustraciones`).
   Salió lo que ya dicen el tablero o el detalle: la unidad (el carril), el estado con su icono (la
   columna), el periodo, los anexos, la versión, las instrucciones y la pastilla «Recorrido · futura
   implementación». Todo eso sigue en el detalle, que se abre pulsando la tarjeta.

   UNA sola evaluación de la cascada por tarjeta: el estado da el color (`deasy-deliverable-card--*`). */
const estado = computed(() => h.getDeliverableCardState(props.deliverable.item));
const item = computed(() => props.deliverable.item);
const nombre = computed(() => item.value.template_artifact_name || `Entregable #${item.value.id}`);
const progreso = computed(() => h.getDeliverableProgress(item.value));
const plazo = computed(() => h.getDeliverableDueState(item.value));
const responsable = computed(() => h.getDeliverableCurrentResponsibility(item.value).name);
const identidad = computed(() => h.getDeliverableIdentidad(item.value));
const sujeto = computed(() => h.getDeliverableSubject(item.value));
/* «INICIAR» SÓLO A QUIEN TIENE EL TURNO (F36.P6.T12). La columna ya lo sabía: «Por iniciar» es
   `start` sólo si el turno es tuyo, y todo lo que espera a otra persona cae en «En espera». El botón
   preguntaba otra cosa —«¿está sin iniciar?»—, así que el coordinador veía en «En espera» las
   tarjetas de sus 8 docentes con «Iniciar» deshabilitado y sin explicación. Ahora el botón sigue a
   la columna, y la tarjeta de quien no tiene turno abre el detalle, como la de «Terminado». */
const iniciar = computed(() => estado.value === 'start');
/* LA SERIE de una obligación de emisión múltiple (D-48, D-54): la misma obligación repetida en el
   periodo, «2 de 3». Qué lleva serie lo decide el servidor (`serie_posicion`, `serie_total`, sólo en
   emisión múltiple con recorrido fijo): aquí no se vuelve a deducir de `emision`, que también es
   múltiple en un memorando (F36.P10.T1). */
const serie = computed(() => (
  Number(item.value.serie_total) > 0
    ? `${Number(item.value.serie_posicion)} de ${Number(item.value.serie_total)}`
    : ''
));

/* Una acción secundaria como mucho, como antes, y el chat siempre. */
const secundaria = computed(() => {
  if (iniciar.value) return null;
  if (h.canApproveFillRequestForPayload(item.value)) {
    return { evento: 'approve', imagen: 'aprobar', etiqueta: h.getFillApproveActionLabelForPayload(item.value), deshabilitada: props.fillWorkflowSubmitting };
  }
  if (sujeto.value.preloadFilePath) return { evento: 'download', imagen: 'descargar', etiqueta: 'Descargar PDF' };
  if (h.shouldShowTemplateDownload(item.value)) return { evento: 'template', imagen: 'plantillas', etiqueta: 'Descargar plantilla' };
  return null;
});
const verPdf = computed(() => !iniciar.value && Boolean(sujeto.value.preloadPdfPath));

// Pulsar la tarjeta abre el detalle, salvo si el clic fue en un control: ésos hacen lo suyo.
const onCardClick = (event) => {
  if (event.target.closest('button, input, label, a, .deliverable-inline-upload')) return;
  emit('open', props.deliverable);
};
</script>

<template>
  <article
    class="deasy-card deasy-entregable deasy-deliverable-card__shell"
    :class="`deasy-deliverable-card--${estado}`"
    @click="onCardClick"
  >
    <h4
      class="deasy-entregable__titulo"
      role="button"
      tabindex="0"
      :title="nombre"
      :aria-label="`Abrir detalle: ${nombre}`"
      @keydown.enter.prevent="emit('open', deliverable)"
      @keydown.space.prevent="emit('open', deliverable)"
    >{{ nombre }}</h4>
    <p v-if="identidad" class="deasy-entregable__identidad" :title="identidad">{{ identidad }}</p>
    <!-- Por qué está «En espera» (D-60, F42.P2.T1): es tuyo y le toca a otro, o te llega después. -->
    <p v-if="deliverable.motivo" class="deasy-entregable__motivo" :title="deliverable.motivo">{{ deliverable.motivo }}</p>

    <div v-show="!h.isDeliverableCollapsed(item)" class="deasy-entregable__cuerpo">
      <div v-if="progreso" class="deasy-entregable__estado">
        <!-- La serie va en SU línea (F36.P2.T4): junto a quién la tiene y la fecha no cabía en una
             tarjeta de 222 px. Sin serie esta fila no existe y la tarjeta es la de siempre. -->
        <div v-if="serie" class="deasy-entregable__fila">
          <span class="deasy-entregable__serie">
            <span class="inline-flex shrink-0" role="img" aria-label="Una de varias entregas de la misma obligación" title="Una de varias entregas de la misma obligación">
              <component :is="ilustracionDe('una-de-varias')" class="h-8 w-8" />
            </span>
            <AppTag variant="info" class-name="shrink-0" :title="`Entrega ${serie} de la misma obligación`">{{ serie }}</AppTag>
          </span>
        </div>
        <div class="deasy-entregable__fila">
          <span class="deasy-entregable__quien" :title="responsable">{{ responsable }}</span>
          <AppTag :variant="plazo.variant" class-name="shrink-0">{{ plazo.value }}</AppTag>
        </div>
        <div class="deasy-entregable__fila">
          <div class="deasy-progress flex-1">
            <div class="deasy-progress__bar deasy-entregable__barra" :style="{ width: `${progreso.percent}%` }"></div>
          </div>
          <span class="deasy-entregable__paso">{{ progreso.label }} {{ progreso.current }}/{{ progreso.total }}</span>
        </div>
      </div>

      <div class="deasy-entregable__acciones">
        <button v-if="iniciar" type="button" class="deasy-deliverable-action deasy-deliverable-action--start" :disabled="processingFillItemId === item.id || !h.canStartDeliverableAction(item)" @click="emit('start', item)">
          <component :is="ilustracionDe('iniciar')" class="deasy-deliverable-action__imagen" aria-hidden="true" />
          <span class="deasy-rotulo">{{ processingFillItemId === item.id ? 'Iniciando...' : 'Iniciar' }}</span>
        </button>
        <PdfDropField v-else-if="h.shouldShowUploadDeliverable(item)" class="h-full" :input-id="`deliverable-upload-${item.id}`" variant="inline" :disabled="!item.actions?.can_upload_deliverable || isUploadingDeliverable" :action-text="h.getUploadActionLabel(item)" :accept="UPLOAD_ACCEPT" @files-selected="emit('upload', { item, files: $event })" />
        <button v-else-if="h.shouldShowSign(item)" type="button" class="deasy-deliverable-action deasy-deliverable-action--sign" :disabled="!item.actions?.implemented?.sign" @click="emit('sign', item)">
          <component :is="ilustracionDe('firmas')" class="deasy-deliverable-action__imagen" aria-hidden="true" />
          <span class="deasy-rotulo">Firmar</span>
        </button>
        <button v-else type="button" class="deasy-deliverable-action deasy-deliverable-action--open" @click="emit('open', deliverable)">
          <component :is="ilustracionDe('ver-detalle')" class="deasy-deliverable-action__imagen" aria-hidden="true" />
          <span class="deasy-rotulo">Abrir</span>
        </button>

        <div class="deasy-entregable__secundarias">
          <AppBotonImagen v-if="secundaria" :imagen="ilustracionDe(secundaria.imagen)" :label="secundaria.etiqueta" :disabled="secundaria.deshabilitada" @click="emit(secundaria.evento, item)" />
          <AppBotonImagen v-if="verPdf" :imagen="ilustracionDe('archivo-pdf')" label="Ver PDF" @click="emit('preview', item)" />
          <AppBotonImagen :imagen="ilustracionDe('chat')" label="Abrir chat" :disabled="!item.actions?.can_open_process_chat" @click="emit('chat', item)" />
        </div>
      </div>
    </div>
  </article>
</template>
