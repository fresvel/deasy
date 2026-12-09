<template>
  <AppModalShell
    ref="modalRef"
    labelled-by="processDefinitionVersioningModalLabel"
    title="Crear nueva versión" :imagen="ilustracionDe('advertencia')"
    size="xl"
    close-action
    @close="$emit('close')"
  >
    <p class="mb-2">La configuración activa no puede modificarse directamente en sus campos funcionales.</p>
    <p class="mb-0 text-sm text-muted">Puedes cancelar esta edición o convertir el formulario actual en una nueva versión en borrador.</p>
    <template #footer>
      <AdminButton variant="danger-outline" @click="$emit('cancel-edit')">Cancelar edición</AdminButton>
      <AdminButton variant="primary-outline" @click="$emit('promote')">Crear nueva versión</AdminButton>
    </template>
  </AppModalShell>
</template>

<script setup>
import { ilustracionDe } from "@/shared/components/ilustraciones/index.js";
import { ref } from "vue";
import AdminButton from "@/shared/components/buttons/AppButton.vue";
import AppModalShell from "@/shared/components/modals/AppModalShell.vue";
defineEmits(["close", "cancel-edit", "promote"]);
const modalRef = ref(null);
defineExpose({
  get el() {
    return modalRef.value?.el ?? null;
  }
});
</script>
