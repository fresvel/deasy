<template>
  <button type="button" class="deasy-volver" :aria-label="label" :title="label" @click="$emit('click', $event)">
    <IlusUpLeft class="deasy-volver__imagen" />
  </button>
</template>

<script setup>
/* EL «VOLVER» — un componente, como la ✕ de cerrar (dueño, 2026-12-01).
 *
 * Había nueve en la aplicación con dos formas: siete `AppButton neutral-outline` con la flecha
 * escrita a mano y dos `primary-soft` sin flecha. La primera unificación fue una píldora blanca
 * con la flecha en un círculo azul; el dueño la descartó entera salvo el color. Queda sólo una
 * imagen: la flecha de regreso de la colección de ilustraciones (`up_left`), en el azul de marca,
 * sin caja ni rótulo. Lo que dice el botón lo dicen el `aria-label` y el `title`.
 *
 * Como la ✕, no admite variante ni tamaño: siempre es el mismo botón. Su forma está en
 * `.deasy-volver` (`buttons.css`).
 */
import IlusUpLeft from "@/shared/components/ilustraciones/IlusUpLeft.vue";

defineProps({
  label: { type: String, default: "Volver" }
});

defineEmits(["click"]);
</script>
