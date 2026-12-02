<template>
  <button
    type="button"
    class="deasy-btn-imagen"
    :class="{ 'deasy-btn-imagen--peligro': tono === 'peligro' }"
    :aria-label="label"
    :title="label"
    :disabled="disabled"
    @click="$emit('click', $event)"
  >
    <component :is="imagen" class="deasy-btn-imagen__imagen" aria-hidden="true" />
  </button>
</template>

<script setup>
/* UN BOTÓN QUE ES SÓLO UNA IMAGEN (dueño, 2026-12-01) — la familia de `AppBackButton`, para las
 * acciones de una fila: una ilustración a color de 32 px en un área de 40, sin rótulo. Lo que hace
 * lo dicen el `aria-label` y el `title`, que son obligatorios.
 *
 * `tono="peligro"` es el de lo que borra algo guardado: lleva un marco rojo sobre blanco (desde
 * 2026-12-02; antes, un fondo rosa que el dueño encontró demasiado suave), y la
 * puerta `check:destructive-actions` exige ese tono a todo `AppBotonImagen` que destruye.
 * Empezó en la fila de un certificado de firma (descargar, eliminar, usar por defecto).
 */
defineProps({
  imagen: { type: [Object, Function], required: true },
  label: { type: String, required: true },
  tono: { type: String, default: "neutro", validator: (v) => ["neutro", "peligro"].includes(v) },
  disabled: { type: Boolean, default: false }
});

defineEmits(["click"]);
</script>
