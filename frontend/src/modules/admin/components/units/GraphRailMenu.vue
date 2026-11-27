<template>
  <!-- UN BOTÓN DE LA COLUMNA QUE ABRE UN PANEL AL COSTADO: buscar, elegir qué se ve, marcar casillas.
       El disparador es un `AppButton` de icono, como sus vecinos. Se cierra al pulsar fuera y con
       Escape, igual que `AppCheckMenu`; NO al tocar dentro —se suelen cambiar varias cosas—, salvo
       que el contenido llame a `cerrar`. -->
  <div ref="raiz" class="graph-rail__menu">
    <AppButton
      :variant="abierto ? 'primary-soft' : 'neutral-outline'"
      icon-only
      :title="title"
      :aria-label="title"
      aria-haspopup="true"
      :aria-expanded="abierto"
      @click="abierto = !abierto"
    >
      <slot name="icon" />
    </AppButton>
    <div v-if="abierto" class="graph-rail__panel" role="group" :aria-label="title">
      <p class="graph-rail__titulo">{{ title }}</p>
      <slot :cerrar="cerrar" />
    </div>
  </div>
</template>

<script setup>
import { onBeforeUnmount, onMounted, ref } from "vue";
import AppButton from "@/shared/components/buttons/AppButton.vue";

defineProps({
  /* Lo que hace el botón: su texto de ayuda, su nombre accesible y el título del panel. */
  title: { type: String, required: true }
});

const abierto = ref(false);
const raiz = ref(null);
const cerrar = () => { abierto.value = false; };

const alPulsarFuera = (evento) => {
  if (abierto.value && raiz.value && !raiz.value.contains(evento.target)) cerrar();
};
const alTeclear = (evento) => {
  if (evento.key === "Escape") cerrar();
};

onMounted(() => {
  document.addEventListener("mousedown", alPulsarFuera);
  document.addEventListener("keydown", alTeclear);
});
onBeforeUnmount(() => {
  document.removeEventListener("mousedown", alPulsarFuera);
  document.removeEventListener("keydown", alTeclear);
});
</script>
