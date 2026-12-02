<template>
  <AppAlert v-if="lineas.length" variant="warning">
    <p class="m-0 text-sm font-semibold">{{ titulo }}</p>
    <p class="m-0 mt-1 text-xs">
      La edición anterior queda retirada, así que cada una pasa sola a su versión siguiente con la edición nueva. Lo que ya se lanzó sigue con la versión con la que se lanzó.
    </p>
    <ul class="m-0 mt-2 flex list-none flex-col gap-2 p-0 text-xs">
      <li v-for="linea in lineas" :key="`${linea.linea_id}-${linea.formato_nombre}`">
        <strong>{{ linea.linea_nombre }}</strong>
        <span> · {{ linea.proceso_nombre }}</span>
        <span> — v{{ linea.de_version }} → <strong>v{{ linea.a_version }}</strong></span>
        <span> («{{ linea.formato_nombre }}» v{{ linea.de_edicion }} → v{{ linea.a_edicion }})</span>
      </li>
    </ul>
  </AppAlert>
</template>

<script setup>
/*
 * El aviso del arrastre (frente 25, D-28): publicar una edición saca la versión siguiente de cada
 * línea que tenía vigente la edición anterior. Aquí se dice a cuáles alcanza ANTES de publicar.
 * Lo pintan los dos sitios que publican: la confirmación de publicar una edición y el resumen de
 * «qué cambia al activar» (activar una versión publica sus plantillas en borrador).
 */
import { computed } from "vue";
import AppAlert from "@/shared/components/feedback/AppAlert.vue";
import { tituloDelArrastre } from "@/modules/admin/components/modals/avisoDeArrastre.js";

const props = defineProps({
  lineas: { type: Array, default: () => [] },
  // Verdadero cuando el aviso acompaña a la activación de una línea: éstas son las demás.
  ademas: { type: Boolean, default: false }
});

const titulo = computed(() => tituloDelArrastre(props.lineas, { ademas: props.ademas }));
</script>
