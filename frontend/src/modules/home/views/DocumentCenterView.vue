<template>
  <AppWorkspaceShell
    :photo="userPhoto"
    :username="userFullName"
  >
    <template #header>
      <AppContextHeader title="Centro documental" />
    </template>

    <section class="flex flex-col gap-6">
      <!-- Fallos de descarga/vista previa. Mismo patrón que HomeView: aviso inline, no toast. -->
      <AppAlert v-if="actionError">
        {{ actionError }}
      </AppAlert>

      <!-- ⚠️ AQUI HABIA UN `deasy-card p-5 md:p-6` ENVOLVIENDO FILTRO Y TABLA: la misma caja
           doble que F13.5 retiro de admin, en la ultima vista donde quedaba. La pagina no lleva
           caja y la tabla ya trae la suya. -->
      <section class="flex flex-col gap-4">
        <!-- ⚠️ MISMO MECANISMO QUE ADMIN Y NO UN MODAL, por decision del dueño (2026-08-21).
             Su primera idea fue abrir los filtros en un modal; admin ya resuelve lo mismo con un
             panel desplegable (`showAdvancedFilters`), y elegir modal aqui daria **DOS patrones
             para el mismo trabajo** — justo lo que este frente lleva trece fases quitando.
             El buscador se queda en la fila; los CUATRO desplegables bajan al panel. -->
        <!-- El buscador y los filtros son del archivo: en «Atascados» no filtran nada. -->
        <AppTableToolbar v-if="vista === 'archivo'" title="Centro documental">
          <template #filtro>
            <input aria-label="Buscar" v-model="filters.query" type="text" placeholder="Documento, proceso, unidad o periodo" class="deasy-control" />
          </template>
          <template #actions>
            <AppButton variant="neutral-outline" icon-only @click="resetFilters" title="Limpiar filtros" aria-label="Limpiar filtros"><font-awesome-icon icon="times" /></AppButton>
            <AppButton
              variant="neutral-outline"
              icon-only
              :title="showAdvancedFilters ? 'Ocultar filtros' : 'Mostrar filtros'"
              :aria-label="showAdvancedFilters ? 'Ocultar filtros' : 'Mostrar filtros'"
              @click="showAdvancedFilters = !showAdvancedFilters"
            >
              <IconChevronDown class="h-4 w-4 transition-transform" :class="showAdvancedFilters ? 'rotate-180' : ''" />
            </AppButton>
            <AppButton variant="primary-outline" icon-only @click="load" title="Actualizar" aria-label="Actualizar"><font-awesome-icon icon="rotate-right" /></AppButton>
          </template>
        </AppTableToolbar>

        <!-- Los filtros de siempre menos «Pendiente» (D-57): en el archivo no queda nada pendiente. -->
        <div v-if="vista === 'archivo' && showAdvancedFilters" class="deasy-filter-shell">
          <div class="deasy-filter-grid">
            <label class="deasy-filter-field">
            <span class="sr-only">Año</span>
            <select v-model="filters.year" class="deasy-control">
            <option value="all">Año</option>
            <option v-for="option in filterYears" :key="option" :value="option">{{ option }}</option>
            </select>
            </label>
            <label class="deasy-filter-field">
            <span class="sr-only">Tipo de periodo</span>
            <select v-model="filters.termType" class="deasy-control">
            <option value="all">Tipo de periodo</option>
            <option v-for="option in filterTermTypes" :key="option" :value="option">{{ option }}</option>
            </select>
            </label>
            <label class="deasy-filter-field">
            <span class="sr-only">Unidad</span>
            <select v-model="filters.unit" class="deasy-control">
            <option value="all">Unidad</option>
            <option v-for="option in filterUnits" :key="option" :value="option">{{ option }}</option>
            </select>
            </label>
            <label class="deasy-filter-field">
            <span class="sr-only">Proceso</span>
            <select v-model="filters.process" class="deasy-control">
            <option value="all">Proceso</option>
            <option v-for="option in filterProcesses" :key="option" :value="option">{{ option }}</option>
            </select>
            </label>
          </div>
        </div>

        <!-- LO TERMINADO Y LO RECHAZADO, SEPARADOS (D-57): las pestañas con cifra de «Bandejas». -->
        <div class="deasy-inline-tabs" role="tablist" aria-label="Terminados o rechazados">
          <button
            v-for="pestana in pestanas"
            :key="pestana.clave"
            type="button"
            role="tab"
            class="deasy-inline-tab"
            :class="vista === 'archivo' && cierre === pestana.clave ? 'deasy-inline-tab--active' : ''"
            :aria-selected="vista === 'archivo' && cierre === pestana.clave"
            :title="pestana.descripcion"
            @click="verArchivo(pestana.clave)"
          >
            <component :is="ICONOS_DE_CIERRE[pestana.clave]" class="deasy-inline-tab__icon" />
            {{ pestana.titulo }}
            <span
              class="deasy-inline-tab__badge"
              :class="vista === 'archivo' && cierre === pestana.clave ? 'deasy-inline-tab__badge--active' : ''"
            >{{ pestana.cifra }}</span>
          </button>
          <!-- LA SUPERVISIÓN, EN SU PESTAÑA (F36.P9.T7): es trabajo vivo de jefatura y no archivo
               (D-57), así que deja de ir encima de la tabla. «Por ahora», dijo el dueño: puede irse
               a otro sitio en otro frente. Sólo existe para quien encabeza alguna unidad. -->
          <button
            v-if="supervision.isSupervisor.value"
            type="button"
            role="tab"
            class="deasy-inline-tab"
            :class="vista === 'supervision' ? 'deasy-inline-tab--active' : ''"
            :aria-selected="vista === 'supervision'"
            title="Entregables abiertos de tus unidades sin responsable o cuyo titular ya no ocupa el puesto"
            @click="vista = 'supervision'"
          >
            <IconAlertTriangle class="deasy-inline-tab__icon" />
            Atascados
            <span
              class="deasy-inline-tab__badge"
              :class="vista === 'supervision' ? 'deasy-inline-tab__badge--active' : ''"
            >{{ supervision.items.value.length }}</span>
          </button>
        </div>

        <SupervisorStuckPanel v-if="vista === 'supervision'" :supervision="supervision" />

        <section v-else-if="loading" class="deasy-card p-5 text-sm font-bold text-icon">
          Cargando centro documental...
        </section>
        <AppAlert v-else-if="error">
          {{ error }}
        </AppAlert>
        <AppDataTable
          v-else
          :fields="DOCUMENT_FIELDS"
          :rows="filteredItems"
          :row-key="(row) => `document-center-${row.document_id}`"
          actions-label="Acciones"
        >
          <template #empty>
            <AppEmpty :imagen="ilustracionDe('centro-documental')" :title="vacio.titulo">{{ vacio.texto }}</AppEmpty>
          </template>
          <template #cell="{ row, field }">
            <template v-if="field.name === 'document'">
              <div class="flex flex-col gap-2">
                <strong class="text-sm font-bold text-strong">{{ row.template_artifact_name || row.definition_name || `Documento #${row.document_id}` }}</strong>
                <span class="text-xs font-medium text-muted">{{ row.document_version ? `v${row.document_version}` : 'Sin versión' }}</span>
              </div>
            </template>
            <template v-else-if="field.name === 'process'">{{ procesoQueSeLee(row) }}</template>
            <template v-else-if="field.name === 'unit'">{{ row.unit_label || 'Sin unidad' }}</template>
            <template v-else-if="field.name === 'period'">{{ row.term_name || 'Sin periodo' }}</template>
            <template v-else-if="field.name === 'closed'">{{ formatearFecha(row.cerrado_el, 'diaMesAnio') }}</template>
          </template>
          <template #actions="{ row }">
            <div class="flex flex-wrap justify-end gap-2">
              <AppBotonImagen :imagen="ilustracionDe('ver-detalle')" label="Ver detalle" @click="detalle?.abrir(row)" />
              <AppBotonImagen v-if="row.preloadPdfPath" :imagen="ilustracionDe('archivo-pdf')" label="Ver PDF" @click="previewFile(toPayload(row))" />
              <AppBotonImagen v-if="row.preloadFilePath" :imagen="ilustracionDe('descargar')" label="Descargar" @click="downloadFile(toPayload(row))" />
            </div>
          </template>
        </AppDataTable>
      </section>
    </section>

    <DetalleDeLoCerrado
      ref="detalle"
      :user-id="currentUserId"
      :user-full-name="userFullName"
      @ver-pdf="previewFile(toPayload($event))"
      @descargar="downloadFile(toPayload($event))"
    />

    <!-- Sin slot #actions: esta pantalla no tiene el flujo de llenado a mano, así que el modal sale como
         vista previa + descarga. Es lo que ya ocurría --las filas no traen `actions` ni `workflow`--,
         pero ahora por construcción en vez de por casualidad. -->
    <DeliverablePreviewModal
      ref="previewModal"
      :name="previewName"
      :url="previewUrl"
      :is-pdf="previewIsPdf"
      @download="downloadPreviewed"
    />

  </AppWorkspaceShell>
</template>

<script setup>
import AppTableToolbar from "@/shared/components/layout/AppTableToolbar.vue";
import { IconAlertTriangle, IconChevronDown, IconCircleCheck, IconCircleX } from "@tabler/icons-vue";

/* El panel de filtros avanzados, igual que en admin: el buscador se queda en la barra y los
   desplegables se muestran bajo demanda. */
const showAdvancedFilters = ref(false);
/**
 * Centro documental: /home/documentos.
 *
 * Era una rama `v-if` dentro de HomeView, que servia tres rutas con un solo componente de 5500 lineas.
 * Con esto HomeView deja de saber en que ruta esta.
 *
 * `buildDeliverableSubject` se llama SIN fallbacks a proposito: esta pantalla no tiene proceso
 * seleccionado, asi que processId y scopeUnitId se quedan en null. Antes heredaba los del proceso que
 * HomeView tuviera abierto --funcionaba de casualidad porque las filas traen su propio process_id--.
 */
import { computed, onMounted, ref } from "vue";
import AppContextHeader from "@/shared/components/layout/AppContextHeader.vue";
import AppWorkspaceShell from "@/layouts/workspace/AppWorkspaceShell.vue";
import AppButton from "@/shared/components/buttons/AppButton.vue";
import AppDataTable from "@/shared/components/data/AppDataTable.vue";
import SupervisorStuckPanel from "@/modules/home/components/SupervisorStuckPanel.vue";
import DeliverablePreviewModal from "@/modules/home/components/DeliverablePreviewModal.vue";
import { useDocumentCenter } from "@/modules/home/composables/useDocumentCenter.js";
import { useSupervision } from "@/modules/home/composables/useSupervision.js";
import { procesoQueSeLee } from "@/modules/home/composables/encargoLibre.js";
import DetalleDeLoCerrado from "@/modules/home/components/DetalleDeLoCerrado.vue";
import AppBotonImagen from "@/shared/components/buttons/AppBotonImagen.vue";
import AppEmpty from "@/shared/components/feedback/AppEmpty.vue";
import { ilustracionDe } from "@/shared/components/ilustraciones/index.js";
import { formatearFecha } from "@/shared/utils/fecha.js";
import { useDeliverableFilePreview } from "@/modules/home/composables/useDeliverableFilePreview.js";
import { buildDeliverableSubject } from "@/shared/utils/deliverableSubject.js";
import { useCurrentUser } from "@/shared/composables/useCurrentUser.js";
import ProcessDefinitionPanelService from "@/core/services/ProcessDefinitionPanelService";
import AppAlert from "@/shared/components/feedback/AppAlert.vue";

const DOCUMENT_FIELDS = [
  { name: "document", label: "Documento" },
  { name: "process", label: "Proceso" },
  { name: "unit", label: "Unidad" },
  { name: "period", label: "Periodo" },
  { name: "closed", label: "Cerrado el" }
];

// Icono de trazo en la pestaña, como las de «Bandejas»: el visto para lo terminado y el aspa para lo
// rechazado.
const ICONOS_DE_CIERRE = { terminado: IconCircleCheck, rechazado: IconCircleX };

const processPanelService = new ProcessDefinitionPanelService();

const { currentUserId, userPhoto, userFullName } = useCurrentUser();

const actionError = ref("");

const detalle = ref(null);

const {
  filters, cierre, pestanas, elegirCierre, filteredItems, items,
  filterYears, filterTermTypes, filterUnits, filterProcesses, loading, error, resetFilters, load,
} =
  useDocumentCenter({
    fetchDocuments: (userId) => processPanelService.getDocumentCenter(userId),
    userId: currentUserId
  });

/** La fila del centro ya trae todo lo que la descarga necesita: itemId, definicion y documento. */
const toPayload = (item = {}) => ({
  id: item.task_item_id,
  itemId: item.task_item_id,
  task_id: item.task_id,
  process_definition_id: item.process_definition_id,
  process_id: item.process_id,
  document_id: item.document_id,
  document_version_id: item.document_version_id,
  document_version: item.document_version,
  document_status: item.document_status || item.document_version_status,
  working_file_path: item.working_file_path,
  final_file_path: item.final_file_path,
  template_artifact_name: item.template_artifact_name || item.definition_name,
  title: item.template_artifact_name || item.definition_name || `Documento #${item.document_id}`
});

const {
  previewModal,
  previewUrl,
  previewName,
  previewIsPdf,
  previewFile,
  downloadFile,
  downloadPreviewed
} = useDeliverableFilePreview({
  getSubject: (payload) => buildDeliverableSubject(payload),
  fetchBlob: (payload, kind) => {
    const subject = buildDeliverableSubject(payload);
    return processPanelService.downloadDeliverableFile(
      currentUserId.value,
      Number(subject.processDefinitionId),
      subject.itemId,
      kind,
      { documentId: subject.documentId || null }
    );
  },
  onError: (message) => {
    actionError.value = message;
  }
});

/* El vacío dice qué falta: el archivo entero, lo de esta pestaña o lo que dejan los filtros. */
const vacio = computed(() => {
  if (!items.value.length) {
    return {
      titulo: "Aún no hay documentos cerrados",
      texto: "Aquí quedan los documentos terminados y rechazados. Lo que está en curso se atiende en «Mis procesos» y «Bandejas».",
    };
  }
  const pestana = pestanas.value.find((p) => p.clave === cierre.value);
  return pestana?.cifra === 0 && pestanas.value.some((p) => p.cifra > 0)
    ? { titulo: `Sin ${pestana.titulo.toLowerCase()}`, texto: "No hay documentos en esta pestaña con estos filtros." }
    : { titulo: "Sin resultados", texto: "Ningún documento coincide con estos filtros." };
});

/* Qué enseña la página: el archivo (sus dos pestañas de cierre) o la supervisión de atascados. */
const vista = ref("archivo");
const verArchivo = (clave) => {
  vista.value = "archivo";
  elegirCierre(clave);
};
const supervision = useSupervision();

// El aside es del shell desde F33.P3.T4 (la navegación común): aquí estaban sus cuatro destinos.
onMounted(() => {
  load();
  supervision.load();
});
</script>
