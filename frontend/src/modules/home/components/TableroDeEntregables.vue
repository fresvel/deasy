<script>
// Los eventos de DeliverableCard: el tablero los reemite tal cual, con su mismo payload.
const EVENTOS = [
  'toggle', 'open', 'start', 'upload', 'sign',
  'approve', 'download', 'template', 'preview', 'chat',
];
</script>

<script setup>
import DeliverableCard from '@/modules/home/components/DeliverableCard.vue';
import { ilustracionDe } from '@/shared/components/ilustraciones/index.js';

/* EL TABLERO DE «MIS PROCESOS»: columnas por lo que toca hacer y, si se pide, carriles por unidad o
   por cargo. Las columnas y los carriles los arma `armarTablero` (tableroMisProcesos.js); aquí sólo
   se pintan. Cada tarjeta es la DeliverableCard de siempre, con sus acciones: no se arrastra. */
defineProps({
  columnas: { type: Array, required: true },
  // [{ clave, nombre, total, columnas: [{ clave, titulo, items }] }]
  carriles: { type: Array, required: true },
  // { start: n, upload: n, … }
  porColumna: { type: Object, required: true },
  helpers: { type: Object, required: true },
  processingFillItemId: { type: [Number, String, null], default: null },
  fillWorkflowSubmitting: { type: Boolean, default: false },
  isUploadingDeliverable: { type: Boolean, default: false },
});

const emit = defineEmits(EVENTOS);
const reemitir = Object.fromEntries(EVENTOS.map((evento) => [evento, (payload) => emit(evento, payload)]));
</script>

<template>
  <div class="deasy-tablero">
    <div class="deasy-tablero__lienzo">
      <div class="deasy-tablero__columnas deasy-tablero__columnas--cabecera" role="presentation">
        <div v-for="columna in columnas" :key="columna.clave" class="deasy-tablero__cabecera">
          <component :is="ilustracionDe(columna.ilustracion)" class="deasy-ilus deasy-tablero__imagen" />
          <span class="deasy-tablero__titulo">{{ columna.titulo }}</span>
          <span class="deasy-tablero__cuenta">{{ porColumna[columna.clave] || 0 }}</span>
        </div>
      </div>

      <section
        v-for="carril in carriles"
        :key="carril.clave"
        class="deasy-tablero__carril"
        :aria-label="carril.nombre || 'Entregables'"
      >
        <h3 v-if="carril.nombre" class="deasy-tablero__carril-titulo">
          {{ carril.nombre }}
          <span class="deasy-tablero__carril-cuenta">{{ carril.total }}</span>
        </h3>
        <div class="deasy-tablero__columnas">
          <div
            v-for="columna in carril.columnas"
            :key="columna.clave"
            class="deasy-tablero__celda"
            :aria-label="columna.titulo"
          >
            <DeliverableCard
              v-for="deliverable in columna.items"
              :key="deliverable.key"
              :deliverable="deliverable"
              :helpers="helpers"
              :processing-fill-item-id="processingFillItemId"
              :fill-workflow-submitting="fillWorkflowSubmitting"
              :is-uploading-deliverable="isUploadingDeliverable"
              v-on="reemitir"
            />
          </div>
        </div>
      </section>
    </div>
  </div>
</template>
