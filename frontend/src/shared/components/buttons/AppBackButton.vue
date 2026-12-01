<template>
  <button type="button" class="deasy-volver" :aria-label="label" @click="$emit('click', $event)">
    <span class="deasy-volver__flecha" aria-hidden="true"><IconArrowLeft class="h-4 w-4" stroke-width="2.5" /></span>
    <span>{{ label }}</span>
  </button>
</template>

<script setup>
/* EL «VOLVER» — un componente, como la ✕ de cerrar (dueño, 2026-12-01).
 *
 * Había nueve en la aplicación con dos formas: siete `AppButton neutral-outline` con la flecha
 * escrita a mano, gris sobre el blanco de la cabecera, y dos `primary-soft` sin flecha. Volver
 * no es una acción sobre los datos: es navegación, y por eso no lleva la forma de los botones de
 * acción sino una píldora con la flecha en su propio círculo, en la familia azul de las tarjetas.
 * Como la ✕, no admite variante ni tamaño: siempre es el mismo botón.
 *
 * La forma y los colores los pone `.deasy-volver` en `buttons.css`.
 */
import { IconArrowLeft } from "@tabler/icons-vue";

defineProps({
  label: { type: String, default: "Volver" }
});

defineEmits(["click"]);
</script>
