<template>
  <!-- En escritorio la aside está siempre abierta (F33.P3.T15): ya no hay rail plegado de 88 px.
       El estado sólo mueve la aside en móvil, donde entra y sale tras un velo. -->
  <aside
    class="fixed left-0 top-(--alto-barra-superior) z-(--z-menu-lateral) flex h-[calc(100vh-var(--alto-barra-superior))] w-(--ancho-barra-lateral) shrink-0 flex-col overflow-y-auto bg-chrome transition-all duration-300 [scrollbar-width:none] xl:sticky xl:top-(--alto-barra-superior) xl:h-[calc(100vh-var(--alto-barra-superior))] xl:translate-x-0 xl:overflow-visible [&::-webkit-scrollbar]:hidden"
    :class="show
      ? 'translate-x-0 shadow-[18px_0_36px_rgba(var(--elev-ink-rgb),0.24)] xl:shadow-none'
      : '-translate-x-[110%] xl:translate-x-0'"
  >
    <slot></slot>
  </aside>

  <div
    v-if="show"
    class="fixed inset-0 top-(--alto-barra-superior) z-(--z-velo-menu-lateral) bg-navy/28 transition-opacity duration-300 xl:hidden"
    @click="$emit('close-mobile')"
    aria-hidden="true"
  ></div>
</template>

<script setup>
import { defineProps, defineEmits } from "vue";

defineProps({
  show: {
    type: Boolean,
    default: true
  }
});

defineEmits(["close-mobile"]);
</script>
