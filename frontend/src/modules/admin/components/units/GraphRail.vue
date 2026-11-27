<template>
  <!-- LA COLUMNA DE CONTROLES DE UN MAPA (dueño, 2026-11-27). Sustituye a la fila de botones que el
       organigrama y el mapa de procesos llevaban encima del lienzo: aquella mezclaba cinco clases de
       control —icono, botón con texto, interruptor, desplegable y caja de búsqueda— y le quitaba
       alto al mapa. Aquí TODO es un botón de icono del mismo tamaño, y lo que cambia es el estado:
       gris la acción, azul claro el interruptor encendido, y el que abre un panel lo abre al costado
       (`GraphRailMenu`). Va DENTRO del lienzo, arriba a la izquierda, pero fuera de `.vue-flow`,
       que es lo que se exporta a PNG. -->
  <div class="graph-rail" role="toolbar" aria-orientation="vertical" :aria-label="label">
    <slot />
  </div>
</template>

<script setup>
defineProps({
  /* Para qué mapa son: lo lee un lector de pantalla. */
  label: { type: String, required: true }
});
</script>
