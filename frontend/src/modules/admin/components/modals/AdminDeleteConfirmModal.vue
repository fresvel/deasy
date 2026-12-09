<template>
  <AppModalShell ref="modalRef" labelled-by="sqlDeleteModalLabel" title="Eliminar registro" :imagen="ilustracionDe('advertencia')">
    <p>Confirma la eliminación del registro seleccionado.</p>
    <template #footer>
      <AdminButton variant="danger-outline" data-modal-dismiss>Cancelar</AdminButton>
      <AdminButton variant="danger-outline" @click="$emit('confirm')">Eliminar</AdminButton>
    </template>
  </AppModalShell>
</template>

<script setup>
import { ilustracionDe } from "@/shared/components/ilustraciones/index.js";
import { ref } from "vue";
import AdminButton from "@/shared/components/buttons/AppButton.vue";
import AppModalShell from "@/shared/components/modals/AppModalShell.vue";
defineEmits(["confirm"]);
const modalRef = ref(null);
defineExpose({
  get el() {
    return modalRef.value?.el ?? null;
  }
});
</script>
