<template>
  <AppModalShell
    controlled
    :open="true"
    :title="definitionId ? 'Publicar la plantilla y activar la versión' : 'Publicar la edición'" :imagen="ilustracionDe('advertencia')"
    content-class="max-w-md"
    @close="$emit('close')"
  >
    <p class="m-0 text-sm text-icon">
      Una edición publicada ya no se edita: para cambiarla se saca una edición nueva. Al publicar, la edición publicada anterior de esta plantilla queda retirada.
    </p>

    <!-- La actualización guiada activa además una versión: su resumen ya trae el aviso del arrastre. -->
    <AdminConfigActivationDiff v-if="definitionId" :definition-id="definitionId" class="mt-3" />
    <template v-else>
      <p v-if="cargando" class="m-0 mt-3 text-xs text-muted">Buscando las líneas que usan esta plantilla…</p>
      <AppAlert v-else-if="error" variant="danger" class="mt-3">{{ error }}</AppAlert>
      <AvisoDeArrastre v-else-if="lineas.length" :lineas="lineas" class="mt-3" />
      <p v-else class="m-0 mt-3 text-xs text-muted">Ninguna línea tiene vigente otra edición de esta plantilla: publicar no cambia la versión de ninguna.</p>
    </template>

    <template #footer>
      <AppButton variant="danger-outline" :disabled="ocupado" @click="$emit('close')">Cancelar</AppButton>
      <AppButton variant="primary-outline" :disabled="ocupado || cargando || Boolean(error)" @click="$emit('confirm')">
        {{ ocupado ? "Publicando…" : "Publicar" }}
      </AppButton>
    </template>
  </AppModalShell>
</template>

<script setup>
import { ilustracionDe } from "@/shared/components/ilustraciones/index.js";
/*
 * La advertencia antes de publicar (frente 25, D-28). Publicar una edición arrastra a las líneas
 * que tenían vigente la anterior, y eso se dice aquí, con la lista, antes de hacerlo.
 *
 * Sirve a los dos botones que publican desde el editor de plantillas:
 *  - «Publicar» a secas: recibe `edicionId` y pregunta al servidor a qué líneas alcanza;
 *  - el cierre de la actualización guiada: recibe además `definitionId`, la versión que se activa
 *    en el mismo acto, y enseña el resumen de esa activación, que ya incluye el arrastre.
 */
import { ref, watch } from "vue";
import AppModalShell from "@/shared/components/modals/AppModalShell.vue";
import AppAlert from "@/shared/components/feedback/AppAlert.vue";
import AppButton from "@/shared/components/buttons/AppButton.vue";
import AdminConfigActivationDiff from "@/modules/admin/components/modals/AdminConfigActivationDiff.vue";
import AvisoDeArrastre from "@/modules/admin/components/modals/AvisoDeArrastre.vue";
import { adminSqlService } from "@/modules/admin/services/AdminSqlService";

const props = defineProps({
  edicionId: { type: [String, Number], default: null },
  definitionId: { type: [String, Number], default: null },
  ocupado: { type: Boolean, default: false }
});
defineEmits(["close", "confirm"]);

const cargando = ref(false);
const error = ref("");
const lineas = ref([]);

const cargar = async () => {
  lineas.value = [];
  error.value = "";
  if (props.definitionId || !props.edicionId) return;
  cargando.value = true;
  try {
    const { data } = await adminSqlService.alcanceDePublicar(props.edicionId);
    lineas.value = Array.isArray(data?.lineas) ? data.lineas : [];
  } catch (err) {
    error.value = err?.response?.data?.message || "No se pudo comprobar a qué líneas alcanza publicar.";
  } finally {
    cargando.value = false;
  }
};

watch(() => [props.edicionId, props.definitionId], cargar, { immediate: true });
</script>
