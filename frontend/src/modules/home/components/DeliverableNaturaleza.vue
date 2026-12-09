<script setup>
import AppBotonImagen from '@/shared/components/buttons/AppBotonImagen.vue';
import { ilustracionDe } from '@/shared/components/ilustraciones/index.js';

/* LO QUE ESTE ENTREGABLE HACE DISTINTO (F36.P5.T8), bajo «Qué te toca» en el detalle: la serie de
   una emisión múltiple, el origen de un encargo, o el envío y el recorrido de lo permanente. Es
   presentacional: el bloque lo arma `naturalezaDelEntregable` y abrir otro detalle lo hace HomeView.
   Las filas son la receta de imágenes (`deasy-ilustraciones` §6): imagen de 40 px, texto en dos
   líneas y la acción en su hueco. */
defineProps({
  // { clave, titulo, filas: [{ clave, ilustracion, nombre, detalle, abrir, etiqueta }] }
  naturaleza: { type: Object, required: true },
});

defineEmits(['abrir']);
</script>

<template>
  <section class="deasy-card p-4" aria-labelledby="deliverable-naturaleza-title">
    <h3 id="deliverable-naturaleza-title" class="deasy-title deasy-title--section">{{ naturaleza.titulo }}</h3>
    <ul class="mt-3 flex list-none flex-col gap-3 border-t border-line p-0 pt-3">
      <li v-for="fila in naturaleza.filas" :key="fila.clave" class="deasy-fila-imagen">
        <component :is="ilustracionDe(fila.ilustracion)" class="deasy-ilus deasy-fila-imagen__imagen" aria-hidden="true" />
        <div class="deasy-fila-imagen__texto">
          <span class="deasy-fila-imagen__nombre" :title="fila.nombre">{{ fila.nombre }}</span>
          <span class="deasy-fila-imagen__detalle" :title="fila.detalle">{{ fila.detalle }}</span>
        </div>
        <div v-if="fila.abrir" class="deasy-fila-imagen__acciones">
          <AppBotonImagen :imagen="ilustracionDe('ver-detalle')" :label="fila.etiqueta" @click="$emit('abrir', fila.abrir)" />
        </div>
      </li>
    </ul>
  </section>
</template>
