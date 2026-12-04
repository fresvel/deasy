<template>
  <!-- LOS PASOS DE UNA SECUENCIA, con su indicador numerado. Es la fila de `deasy-stepper` que
       tenía el asistente de procesos y que el modal de encargo copió; aquí vive una sola vez.
       Marca en qué punto se está y qué pasos están completos; no decide qué se pinta debajo ni
       bloquea ninguno: eso es de quien lo usa. -->
  <div class="deasy-card flex items-stretch gap-2 overflow-x-auto p-2">
    <button
      v-for="(paso, index) in pasos"
      :key="paso.key"
      type="button"
      class="deasy-stepper__step group"
      :class="{ 'deasy-stepper__step--active': paso.key === modelValue, 'deasy-stepper__step--complete': paso.completo }"
      @click="$emit('update:modelValue', paso.key)"
    >
      <span class="deasy-icon-box deasy-icon-box--sm deasy-icon-box--round" :class="clasesPaso(paso)">
        <IconCheck v-if="paso.completo" class="h-4 w-4" />
        <template v-else>{{ index + 1 }}</template>
      </span>
      <span class="flex flex-col">
        <span class="text-sm font-bold leading-tight">{{ paso.label }}</span>
        <span class="deasy-stepper__hint">{{ paso.completo ? "Completo" : "Pendiente" }}</span>
      </span>
    </button>
  </div>
</template>

<script setup>
import { IconCheck } from "@tabler/icons-vue";

const props = defineProps({
  // [{ key, label, completo }]
  pasos: { type: Array, required: true },
  modelValue: { type: String, required: true }
});
defineEmits(["update:modelValue"]);

// Sale un NOMBRE DE TONO, no un color: el mismo criterio que `AdminProcessWizardShell`. El paso
// completo gana al actual, para que el número y el rótulo digan siempre lo mismo.
const clasesPaso = (paso) => {
  if (paso.completo) return "deasy-icon-box--success deasy-icon-box--solid";
  return paso.key === props.modelValue ? "deasy-icon-box--primary deasy-icon-box--solid" : "deasy-icon-box--neutral";
};
</script>
