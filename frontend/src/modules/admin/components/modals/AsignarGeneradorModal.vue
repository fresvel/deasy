<template>
  <!-- ASIGNAR EL GENERADOR DE UNA PLANTILLA (D-41, F25.P9.T12). Sólo lo abre quien tiene
       `generadores.editar`, el administrador: una plantilla subida nace sin generador, y el generador
       aparece cuando un servicio produce el documento. «Sin generador» lo quita. -->
  <AppModalShell
    controlled
    :open="open"
    labelled-by="asignarGeneradorModalLabel"
    title="Asignar generador"
    :rotulo="edicion?.display_name || edicion?.template_code || ''"
    :imagen="ilustracionDeTabla('generadores_de_documento')"
    content-class="max-w-lg"
    @close="$emit('close')"
  >
    <div class="flex flex-col gap-3">
      <AppAlert v-if="error" variant="danger">{{ error }}</AppAlert>
      <AdminFieldGroup label="Generador" :label-for="idDelCampo">
        <AdminSelectField :id="idDelCampo" v-model="elegido" :disabled="cargando || guardando">
          <option value="">Sin generador: quien entrega sube el documento</option>
          <option v-for="g in generadores" :key="g.id" :value="String(g.id)">{{ g.nombre }} · {{ g.code }}</option>
        </AdminSelectField>
      </AdminFieldGroup>
      <AppEmpty v-if="!cargando && !generadores.length" :icon="false">
        No hay generadores activos. Se declaran en la pestaña «Generadores».
      </AppEmpty>
    </div>
    <template #footer>
      <AdminButton variant="danger-outline" :disabled="guardando" @click="$emit('close')">Cancelar</AdminButton>
      <AdminButton variant="success-outline" :disabled="cargando || guardando || !cambia" @click="guardar">Guardar</AdminButton>
    </template>
  </AppModalShell>
</template>

<script setup>
import { computed, ref, useId, watch } from "vue";
import AppModalShell from "@/shared/components/modals/AppModalShell.vue";
import AppAlert from "@/shared/components/feedback/AppAlert.vue";
import AppEmpty from "@/shared/components/feedback/AppEmpty.vue";
import AdminButton from "@/shared/components/buttons/AppButton.vue";
import AdminFieldGroup from "@/modules/admin/components/forms/AdminFieldGroup.vue";
import AdminSelectField from "@/modules/admin/components/forms/AdminSelectField.vue";
import { ilustracionDeTabla } from "@/shared/components/ilustraciones/index.js";
import { adminSqlService } from "@/modules/admin/services/AdminSqlService";

const props = defineProps({
  open: { type: Boolean, default: false },
  edicion: { type: Object, default: null }
});
const emit = defineEmits(["close", "asignado"]);

const idDelCampo = `generador-${useId()}`;
const generadores = ref([]);
const elegido = ref("");
const cargando = ref(false);
const guardando = ref(false);
const error = ref("");
const actual = computed(() => (props.edicion?.generador_id ? String(props.edicion.generador_id) : ""));
const cambia = computed(() => elegido.value !== actual.value);

watch(() => [props.open, props.edicion?.id], async ([abierto]) => {
  if (!abierto) return;
  error.value = "";
  elegido.value = actual.value;
  cargando.value = true;
  try {
    const { data } = await adminSqlService.list("generadores_de_documento", { filter_is_active: 1, orderBy: "nombre", order: "asc", limit: 200 });
    generadores.value = Array.isArray(data) ? data : data?.rows || data?.data || [];
  } catch (e) {
    error.value = e?.response?.data?.message || "No se pudieron cargar los generadores.";
  } finally {
    cargando.value = false;
  }
}, { immediate: true });

const guardar = async () => {
  guardando.value = true;
  error.value = "";
  try {
    await adminSqlService.asignarGenerador(props.edicion.id, elegido.value ? Number(elegido.value) : null);
    emit("asignado");
  } catch (e) {
    error.value = e?.response?.data?.message || "No se pudo asignar el generador.";
  } finally {
    guardando.value = false;
  }
};
</script>
