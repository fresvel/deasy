<script>
// Los eventos de DeliverableCard: la rejilla los reemite tal cual, con su mismo payload.
// Viven fuera de <script setup> para que defineEmits pueda leerlos (no admite variables del setup).
const EVENTOS = [
  'toggle', 'open', 'start', 'upload', 'sign',
  'approve', 'download', 'template', 'preview', 'chat',
];
</script>

<script setup>
import DeliverableCard from '@/modules/home/components/DeliverableCard.vue';

/* La rejilla de entregables de HomeView: filas de hasta tres tarjetas. HomeView la monta en la vista
   consolidada (una por grupo de proceso) y en la de un solo proceso; lo que rodea a las filas
   (encabezado de grupo, contenedor, vacío) se queda en cada caso. Devuelve varias <section> sin
   envoltorio, así que el DOM es el mismo que cuando las filas iban escritas en HomeView. */
defineProps({
  // [{ id, items: [{ key, item, task }] }], tal como las arma buildDeliverableRows.
  rows: { type: Array, required: true },
  helpers: { type: Object, required: true },
  processingFillItemId: { type: [Number, String, null], default: null },
  fillWorkflowSubmitting: { type: Boolean, default: false },
  isUploadingDeliverable: { type: Boolean, default: false },
});

const emit = defineEmits(EVENTOS);

const reemitir = Object.fromEntries(EVENTOS.map((evento) => [evento, (payload) => emit(evento, payload)]));
</script>

<template>
  <section v-for="row in rows" :key="row.id" class="flex flex-col gap-3">
    <div class="grid grid-cols-1 gap-x-6 gap-y-0 md:grid-cols-2 xl:grid-cols-3">
      <DeliverableCard
        v-for="deliverable in row.items"
        :key="deliverable.key"
        :deliverable="deliverable"
        :helpers="helpers"
        :processing-fill-item-id="processingFillItemId"
        :fill-workflow-submitting="fillWorkflowSubmitting"
        :is-uploading-deliverable="isUploadingDeliverable"
        v-on="reemitir"
      />
    </div>
  </section>
</template>
