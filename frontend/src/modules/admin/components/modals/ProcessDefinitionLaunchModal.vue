<template>
  <AppModalShell
    controlled
    :open="open"
    labelled-by="processDefinitionLaunchModalLabel"
    title="Lanzar la versión vigente"
    size="lg"
    @close="close"
  >
    <div class="flex flex-col gap-4">
      <div v-if="definition" class="deasy-card px-4 py-3 text-sm">
        <span class="font-semibold text-body">Línea y versión:</span>
        <span class="ml-1 text-icon">{{ definition.name || `#${definition.id}` }}</span>
      </div>

      <AvisoProcesoSinVigor :rige="procesoRige" />

      <div v-if="loading" class="text-sm text-muted">Cargando información de lanzamiento...</div>

      <template v-else>
        <!-- LO PERMANENTE SE LANZA SIN PERIODO (D-58): no hay periodo que elegir. -->
        <div v-if="esPermanente" class="flex flex-col gap-2 deasy-card px-4 py-3">
          <span class="text-sm" :class="corridaActiva ? 'text-warning font-medium' : 'text-muted font-medium'">
            {{ corridaActiva ? "Este proceso permanente ya está lanzado." : "Proceso permanente: se lanza sin periodo." }}
          </span>
          <div v-if="corridaActiva" class="flex flex-col">
            <label :for="fieldId('relaunchreasonperm')" class="deasy-form-label">Motivo del relanzamiento (opcional)</label>
            <input :id="fieldId('relaunchreasonperm')" v-model="relaunchReason" type="text" class="deasy-control" placeholder="Ej. se agregaron nuevos destinatarios" />
          </div>
          <div class="flex justify-end">
            <AppButton v-if="!corridaActiva" variant="success-outline" :disabled="busy" @click="launch(false)">
              Lanzar
            </AppButton>
            <AppButton
              v-else
              variant="neutral-outline" icon-only title="Relanzar" aria-label="Relanzar"
              :disabled="busy"
              @click="launch(true)"
            ><IconRotateClockwise class="h-5 w-5" /></AppButton>
          </div>
        </div>

        <div v-else-if="!periodTypes.length" class="text-sm text-muted italic">
          Esta versión no corre en ningún tipo de periodo. Márcalos en la versión siguiente de la línea antes de lanzar.
        </div>

        <template v-else>
          <div class="flex flex-col">
            <label :for="fieldId('selectedtermid')" class="deasy-form-label">Periodo</label>
            <select :id="fieldId('selectedtermid')" v-model="selectedTermId" class="deasy-control deasy-control--select">
              <option value="" disabled>Selecciona un periodo</option>
              <option v-for="t in terms" :key="t.id" :value="String(t.id)">
                {{ t.name }}{{ t.launched ? " — ya lanzado" : "" }}
              </option>
            </select>
            <AppEmpty v-if="!terms.length">
              No hay periodos activos de los tipos en que corre este proceso.
            </AppEmpty>
          </div>

          <div v-if="selectedTerm" class="flex flex-col gap-2 deasy-card px-4 py-3">
            <span class="text-sm" :class="selectedTerm.launched ? 'text-warning font-medium' : 'text-muted font-medium'">
              {{ selectedTerm.launched ? "Este proceso ya está lanzado en el periodo seleccionado." : "Pendiente de lanzar en este periodo." }}
            </span>
            <div v-if="selectedTerm.launched" class="flex flex-col">
              <label :for="fieldId('relaunchreason')" class="deasy-form-label">Motivo del relanzamiento (opcional)</label>
              <input :id="fieldId('relaunchreason')" v-model="relaunchReason" type="text" class="deasy-control" placeholder="Ej. se agregaron nuevos destinatarios" />
            </div>
            <div class="flex justify-end">
              <AppButton
                v-if="!selectedTerm.launched"
                variant="success-outline"
                :disabled="busy"
                @click="launch(false)"
              >
                Lanzar en este periodo
              </AppButton>
              <AppButton
                v-else
                variant="neutral-outline" icon-only title="Relanzar en este periodo" aria-label="Relanzar en este periodo"
                :disabled="busy"
                @click="launch(true)"
              ><IconRotateClockwise class="h-5 w-5" /></AppButton>
            </div>
          </div>
        </template>

        <div class="flex flex-col gap-2">
          <span class="deasy-overline">Lanzamientos anteriores</span>
          <AppEmpty v-if="!runs.length">Sin lanzamientos registrados.</AppEmpty>
          <ul v-else class="flex flex-col gap-2 m-0 p-0 list-none">
            <li
              v-for="run in runs"
              :key="run.id"
              class="deasy-card flex items-center justify-between gap-3 px-3 py-2 text-sm"
            >
              <span class="text-icon">
                #{{ run.id }} · {{ run.term_name || "sin periodo" }}
                <span class="text-muted">({{ origenDeLaCorrida(run.run_mode) }}{{ run.source_run_id ? `, relanzó #${run.source_run_id}` : "" }})</span>
              </span>
              <span :class="runStatusClass(run.status)">{{ etiquetaCorrida(run.status) }}</span>
            </li>
          </ul>
        </div>
      </template>
    </div>

    <template #footer>
      <AppCloseButton label="Cerrar" :disabled="busy" @click="close" />
    </template>
  </AppModalShell>
</template>

<script setup>
import AppCloseButton from "@/shared/components/buttons/AppCloseButton.vue";
import { IconRotateClockwise } from "@tabler/icons-vue";
import AppEmpty from "@/shared/components/feedback/AppEmpty.vue";
import { computed, ref, useId } from "vue";
import AppModalShell from "@/shared/components/modals/AppModalShell.vue";
import AppButton from "@/shared/components/buttons/AppButton.vue";
import { adminSqlService } from "@/modules/admin/services/AdminSqlService";
import AvisoProcesoSinVigor from "@/modules/admin/components/modals/AvisoProcesoSinVigor.vue";
import { etiquetaCorrida } from "@/shared/utils/estadoTono";
import { adminPresentationService } from "@/modules/admin/services/AdminPresentationService";


// Enlaza cada <label for> con su control. useId() da un prefijo distinto por
// instancia, para que dos montajes simultaneos no compartan el mismo id.
const uid = useId();
const fieldId = (name) => `${uid}-${name}`;
const emit = defineEmits(["notify", "changed", "close"]);

const open = ref(false);
const loading = ref(false);
const busy = ref(false);
const definition = ref(null);
const periodTypes = ref([]);
const terms = ref([]);
const runs = ref([]);
// Lo dice el servidor con la versión (`definition.proceso_rige`); `null` mientras no se ha leído.
const procesoRige = ref(null);
const selectedTermId = ref("");
const relaunchReason = ref("");

const selectedTerm = computed(() => terms.value.find((t) => String(t.id) === String(selectedTermId.value)) || null);
// Lo dice el servidor con la versión (`definition.proceso_es_permanente`, D-58).
const esPermanente = ref(false);
const corridaActiva = computed(() => runs.value.some((run) => run.status === "active"));

/* EL HISTORIAL EN ESPAÑOL (F36.P6.T15): decía «(manual)» y «active», los códigos de
   `process_runs.run_mode` y `.status`. Los rótulos son los que ya usa la tabla de corridas:
   `etiquetaCorrida` y el diccionario `run_mode` del servicio de presentación. */
const origenDeLaCorrida = (modo) => adminPresentationService.formatSelectOptionLabel({ name: "run_mode" }, modo);

const runStatusClass = (status) => {
  if (status === "active") return "text-success font-medium";
  if (status === "cancelled") return "text-danger font-medium";
  return "text-muted font-medium";
};

const loadInfo = async () => {
  if (!definition.value?.id) return;
  loading.value = true;
  try {
    const response = await adminSqlService.getProcessDefinitionLaunchInfo(definition.value.id);
    const data = response?.data || {};
    periodTypes.value = data.period_types || [];
    terms.value = data.terms || [];
    runs.value = data.runs || [];
    procesoRige.value = data.definition?.proceso_rige ?? null;
    esPermanente.value = Boolean(data.definition?.proceso_es_permanente);
    if (selectedTermId.value && !terms.value.some((t) => String(t.id) === String(selectedTermId.value))) {
      selectedTermId.value = "";
    }
  } catch (error) {
    emit("notify", {
      kind: "error",
      title: "No se pudo cargar",
      message: error?.response?.data?.error || error?.response?.data?.message || "Error al cargar la información de lanzamiento."
    });
    periodTypes.value = [];
    terms.value = [];
    runs.value = [];
    procesoRige.value = null;
    esPermanente.value = false;
  } finally {
    loading.value = false;
  }
};

const openModal = async (definitionRow) => {
  definition.value = definitionRow || null;
  selectedTermId.value = "";
  relaunchReason.value = "";
  procesoRige.value = null;
  esPermanente.value = false;
  open.value = true;
  await loadInfo();
};

const close = () => {
  open.value = false;
  emit("close");
};

const launch = async (relaunch) => {
  if (!definition.value?.id || busy.value) return;
  if (!esPermanente.value && !selectedTerm.value) return;
  busy.value = true;
  try {
    const response = await adminSqlService.launchProcessDefinition(definition.value.id, {
      // Sin periodo si el proceso es permanente (D-58).
      term_id: esPermanente.value ? null : Number(selectedTerm.value.id),
      relaunch,
      reason: relaunch ? (relaunchReason.value || null) : null
    });
    const result = response?.data || {};
    relaunchReason.value = "";
    emit("notify", {
      kind: "success",
      title: relaunch ? "Proceso relanzado" : "Proceso lanzado",
      message: `${definition.value.name}: ${result.tasks_created ?? 0} tarea(s), ${result.task_items_created ?? 0} entregable(s).`
    });
    emit("changed");
    await loadInfo();
  } catch (error) {
    emit("notify", {
      kind: "error",
      title: relaunch ? "No se pudo relanzar" : "No se pudo lanzar",
      message: error?.response?.data?.error || error?.response?.data?.message || "No se pudo lanzar la versión."
    });
  } finally {
    busy.value = false;
  }
};

defineExpose({ openModal, close });
</script>
