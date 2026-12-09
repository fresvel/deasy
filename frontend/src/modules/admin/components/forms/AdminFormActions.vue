<template>
  <div>
    <AdminButton
      v-if="showPrimary"
      :variant="primaryVariant"
      :disabled="primaryDisabled"
      @click="$emit('primary')"
    >
      {{ primaryLabel }}
    </AdminButton>
    <AdminButton
      v-if="showCancel"
      variant="danger-outline"
      :disabled="cancelDisabled"
      @click="$emit('cancel')"
    >
      {{ cancelLabel }}
    </AdminButton>
    <slot />
  </div>
</template>

<script setup>
import AdminButton from "@/shared/components/buttons/AppButton.vue";

defineProps({
  primaryLabel: {
    type: String,
    default: ""
  },
  // Una variante de `AppButton`, con su nombre de hoy. Aquí seguía `outlinePrimary`, el nombre de
  // antes del 2026-08-16: `AppButton` no lo conoce, avisaba por consola y el botón salía sin
  // variante (F36.P6.T11). `check:variants` no lo veía porque sólo lee literales de plantilla.
  primaryVariant: {
    type: String,
    default: "primary-outline"
  },
  primaryDisabled: {
    type: Boolean,
    default: false
  },
  showPrimary: {
    type: Boolean,
    default: true
  },
  cancelLabel: {
    type: String,
    default: "Cancelar"
  },
  cancelDisabled: {
    type: Boolean,
    default: false
  },
  showCancel: {
    type: Boolean,
    default: false
  }
});

defineEmits(["primary", "cancel"]);
</script>
