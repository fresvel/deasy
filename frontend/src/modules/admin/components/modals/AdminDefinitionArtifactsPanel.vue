<template>
  <div class="flex flex-col gap-4">
    <AppAlert variant="success" v-if="!embedded && context">
      <div class="flex flex-wrap items-center gap-2">
        <strong class="text-sm text-success">{{ context.name || `Configuración #${context.id}` }}</strong>
        <span class="inline-flex items-center rounded-xl bg-white/80 px-2 py-0.5 text-xs font-semibold text-icon ring-1 ring-line">
          {{ context.linea_nombre || "—" }}
        </span>
        <span class="inline-flex items-center rounded-xl bg-white/80 px-2 py-0.5 text-xs font-semibold text-icon ring-1 ring-line">
          {{ context.version || "—" }}
        </span>
      </div>
    </AppAlert>

    <AppAlert v-if="error">{{ error }}</AppAlert>
    <AppAlert v-if="context && !canManage" variant="info">
      Esta configuración no está en borrador. Solo puedes gestionar plantillas cuando la configuración esté en borrador.
    </AppAlert>

    <div class="flex items-center justify-between gap-3">
      <h6 class="deasy-title deasy-title--section">Plantillas del proceso</h6>
      <AdminButton
        v-if="canManage"
        variant="primary-outline"
        @click="$emit('open-fk-search')"
      >
        <font-awesome-icon icon="search" class="mr-2" />
        Agregar plantilla
      </AdminButton>
    </div>

    <div v-if="loading" class="text-sm text-muted">Cargando plantillas vinculadas...</div>
    <AppDataTable
      v-else
      :fields="displayTableFields"
      :rows="rows"
      :row-key="(row) => row.id"
      empty-text="Sin plantillas vinculadas."
      table-class="min-w-full border-separate border-spacing-0 text-sm"
      responsive-class="mt-3 overflow-x-auto deasy-card"
      scroll-class=""
      body-cell-class="align-top"
    >
      <template #cell="{ row, field }">
        <template v-if="field.name === 'edicion_id'">
          {{ formatCell(row.edicion_id, { name: 'edicion_id' }) }}
        </template>
        <template v-else-if="field.name === 'emision'">
          <select v-if="canManage" aria-label="Emisión de la plantilla" :value="emisionDe(row)" class="deasy-control deasy-control--select" @change="$emit('set-ejes', { row, ejes: { emision: $event.target.value } })">
            <option v-for="opcion in emisiones" :key="opcion.value" :value="opcion.value" :disabled="opcion.disabled">{{ opcion.label }}</option>
          </select>
          <span v-else class="text-xs font-semibold text-icon">{{ rotuloDeEmision(row) }}</span>
          <p v-if="canManage" class="mt-1 m-0 text-theme-xs leading-tight text-muted">{{ motivoDeLosEjes(procesoPermanente) }}</p>
        </template>
        <template v-else-if="field.name === 'recorrido'">
          <select v-if="canManage" aria-label="Recorrido de la plantilla" :value="recorridoDe(row)" class="deasy-control deasy-control--select" @change="$emit('set-ejes', { row, ejes: { recorrido: $event.target.value } })">
            <option v-for="opcion in recorridos" :key="opcion.value" :value="opcion.value" :disabled="opcion.disabled">{{ opcion.label }}</option>
          </select>
          <span v-else class="text-xs font-semibold text-icon">{{ rotuloDeRecorrido(row) }}</span>
          <p class="mt-1 m-0 text-theme-xs leading-tight text-muted">{{ ayudaDeRecorrido(row) }}</p>
        </template>
        <template v-else>
          {{ row[field.name] ?? "—" }}
        </template>
      </template>
      <template #actions="{ row }">
        <AdminTableActions
          edit-tooltip="Editar plantilla"
          delete-message="Eliminar plantilla"
          :show-edit="canManage"
          :show-delete="canManage"
          @view="$emit('view-row', row)"
          @edit="$emit('edit-row', row)"
          @delete="$emit('delete-row', row)"
 />
      </template>
    </AppDataTable>
  </div>
</template>

<script setup>
import { computed } from "vue";
import AppAlert from "@/shared/components/feedback/AppAlert.vue";
import AppDataTable from "@/shared/components/data/AppDataTable.vue";
import AdminTableActions from "@/modules/admin/components/tables/AdminTableActions.vue";
import AdminButton from "@/shared/components/buttons/AppButton.vue";
import {
  motivoDeLosEjes,
  recorridosPara,
  ayudaDeRecorrido,
  emisionDe,
  emisionesPara,
  esProcesoPermanente,
  recorridoDe,
  rotuloDeEmision,
  rotuloDeRecorrido
} from "@/modules/admin/services/ejesDelVinculo";

const props = defineProps({
  context: { type: Object, default: null },
  error: { type: String, default: "" },
  canManage: { type: Boolean, default: false },
  loading: { type: Boolean, default: false },
  rows: { type: Array, default: () => [] },
  tableFields: { type: Array, default: () => [] },
  embedded: { type: Boolean, default: false },
  formatCell: { type: Function, required: true }
});

defineEmits(["open-fk-search", "view-row", "edit-row", "delete-row", "set-ejes"]);

// En un proceso permanente «Única» sale deshabilitada (F36.P8.T7). Lo dice el servidor en la
// versión que se está configurando, releída cada vez que se cargan sus plantillas.
const procesoPermanente = computed(() => esProcesoPermanente(props.context));
const emisiones = computed(() => emisionesPara(procesoPermanente.value));
const recorridos = computed(() => recorridosPara(procesoPermanente.value));

// El orden (sort_order) es interno y creates_task es siempre "sí"; no se muestran como columnas.
const HIDDEN_ARTIFACT_COLUMNS = new Set(["creates_task", "sort_order"]);
const displayTableFields = computed(() =>
  props.tableFields
    .filter((field) => !HIDDEN_ARTIFACT_COLUMNS.has(field.name))
    .map((field) =>
      field.name === "edicion_id"
        ? { ...field, label: "Plantilla" }
        : field
    )
);
</script>
