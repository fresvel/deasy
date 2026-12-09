<script setup>
import { IconPlus } from '@tabler/icons-vue';
import AppButton from '@/shared/components/buttons/AppButton.vue';
import AppTag from '@/shared/components/data/AppTag.vue';
import { ilustracionDe } from '@/shared/components/ilustraciones/index.js';

/* LAS OBLIGACIONES DE VARIAS ENTREGAS de «Mis procesos» (D-48, F36.P2.T3): una fila por obligación
   de emisión múltiple que la persona puede emitir, encima del tablero. Con cero entregas es lo único
   que la enseña —el tablero pinta entregables y todavía no hay ninguno—; con n, cada entrega es su
   tarjeta de abajo y aquí queda la acción de enviar otra.
   Es presentacional: las filas las arma `filasDeObligaciones` (obligacionesMultiples.js) con lo que
   dice el servidor, y el formulario vive en HomeView. */
defineProps({
  // [{ clave, ilustracion, nombre, detalle, cuenta, sinEntregas, contexto }]
  filas: { type: Array, default: () => [] },
});

defineEmits(['nueva']);
</script>

<template>
  <section v-if="filas.length" class="deasy-card deasy-obligaciones" aria-label="Obligaciones con varias entregas">
    <div v-for="fila in filas" :key="fila.clave" class="deasy-fila-imagen deasy-obligaciones__fila">
      <component :is="ilustracionDe(fila.ilustracion)" class="deasy-ilus deasy-fila-imagen__imagen" />
      <div class="deasy-fila-imagen__texto">
        <span class="deasy-obligaciones__titulo">
          <span class="deasy-fila-imagen__nombre" :title="fila.nombre">{{ fila.nombre }}</span>
          <AppTag :variant="fila.sinEntregas ? 'warning' : 'info'" class-name="shrink-0">{{ fila.cuenta }}</AppTag>
        </span>
        <span class="deasy-fila-imagen__detalle" :title="fila.detalle">{{ fila.detalle }}</span>
      </div>
      <AppButton variant="primary-outline" class="shrink-0" @click="$emit('nueva', fila)">
        <IconPlus class="h-4 w-4" />
        <span>Nueva entrega</span>
      </AppButton>
    </div>
  </section>
</template>
