<template>
  <div class="flex h-full w-full flex-col gap-6">
    <div class="grid h-full grid-cols-1 gap-6 xl:grid-cols-[17rem_minmax(0,1fr)_18rem] 2xl:grid-cols-[17.5rem_minmax(0,1fr)_19rem]">
      <aside class="deasy-card flex h-full min-h-[70vh] flex-col overflow-hidden">
        <div class="flex h-full flex-col gap-6 overflow-y-auto p-5 custom-scrollbar">
          <AppAlert v-if="uploadError">{{ uploadError }}</AppAlert>

          <!-- Con documentos, la zona de soltar va aquí para añadir más; sin ninguno, ocupa el centro. -->
          <PdfDropField
            v-if="allowManualUpload && documents.length"
            action-text="Añadir PDF o carpetas"
            help-text="Se conserva la estructura de las carpetas"
            input-id="multisigner-input-rail"
            multiple
            @files-selected="onFilesSelected"
          />

          <div
            v-if="showDocumentFilters"
            class="deasy-filter-shell"
          >
            <div class="grid grid-cols-1 gap-3">
              <label class="deasy-filter-field">
                <span class="sr-only">
                  Buscar
                </span>
                <div class="deasy-filter-search-row">
                  <input
                    v-model="filters.query"
                    type="text"
                    placeholder="Buscar por documento, proceso, unidad o periodo"
                    class="deasy-control"
                  />
                  <AppButton
                    variant="neutral-outline"
                    icon-only
                    title="Limpiar filtros"
                    aria-label="Limpiar filtros"
                    class-name="shrink-0"
                    @click="resetFilters"
                  >
                    <IconX class="h-4 w-4" stroke-width="2.5" />
                  </AppButton>
                </div>
              </label>

              <div class="grid grid-cols-1 gap-3">
                <label class="deasy-filter-field">
                  <span class="sr-only">Unidad</span>
                  <select v-model="filters.unit" class="deasy-control">
                    <option value="all">Unidad: Todas</option>
                    <option v-for="option in unitOptions" :key="option" :value="option">{{ option }}</option>
                  </select>
                </label>
                <label class="deasy-filter-field">
                  <span class="sr-only">Proceso</span>
                  <select v-model="filters.process" class="deasy-control">
                    <option value="all">Proceso: Todos</option>
                    <option v-for="option in processOptions" :key="option" :value="option">{{ option }}</option>
                  </select>
                </label>
                <label class="deasy-filter-field">
                  <span class="sr-only">Año</span>
                  <select v-model="filters.year" class="deasy-control">
                    <option value="all">Año: Todos</option>
                    <option v-for="option in yearOptions" :key="option" :value="option">{{ option }}</option>
                  </select>
                </label>
                <label class="deasy-filter-field">
                  <span class="sr-only">Periodo</span>
                  <select v-model="filters.period" class="deasy-control">
                    <option value="all">Periodo: Todos</option>
                    <option v-for="option in periodOptions" :key="option" :value="option">{{ option }}</option>
                  </select>
                </label>
              </div>
            </div>
          </div>

          <section v-if="documents.length" class="flex flex-col gap-3" :aria-labelledby="`${uid}-cola`">
            <div class="flex items-center justify-between gap-2">
              <h6 :id="`${uid}-cola`" class="deasy-title deasy-title--block m-0">
                Documentos
                <span class="ml-1 text-xs font-semibold text-muted">({{ currentDocumentIndex + 1 }} de {{ Math.max(filteredDocuments.length, 1) }})</span>
              </h6>
              <AppBotonImagen
                :imagen="ilustracionDe('eliminar')"
                tono="peligro"
                label="Quitar todos los documentos"
                @click="clearQueue"
              />
            </div>

            <AppEmpty v-if="!filteredDocuments.length" :imagen="ilustracionDe('buscar')" title="Ningún documento coincide">
              Cambia o quita los filtros.
            </AppEmpty>

            <ul v-else class="m-0 flex max-h-96 list-none flex-col gap-2 overflow-y-auto p-0 pr-1 custom-scrollbar">
              <li v-for="(doc, index) in filteredDocuments" :key="doc.id">
                <div
                  class="deasy-elegible deasy-fila-imagen rounded-xl p-2"
                  :class="{ 'deasy-elegible--activa': index === currentDocumentIndex }"
                >
                  <button
                    type="button"
                    class="flex min-w-0 flex-1 items-center gap-3 text-left"
                    :title="doc.relativePath"
                    :aria-current="index === currentDocumentIndex ? 'true' : undefined"
                    @click="selectDocument(index)"
                  >
                    <component :is="ilustracionDe(imagenDeEstado(doc))" class="deasy-fila-imagen__imagen" aria-hidden="true" />
                    <span class="deasy-fila-imagen__texto">
                      <span class="deasy-fila-imagen__nombre">{{ doc.name }}</span>
                      <span class="deasy-fila-imagen__detalle" :class="{ 'text-danger': doc.error }">
                        {{ doc.error || formatRelativeDir(doc) || doc.status }}
                      </span>
                    </span>
                  </button>
                  <AppBotonImagen
                    :imagen="ilustracionDe('eliminar')"
                    tono="peligro"
                    :label="`Quitar ${doc.name}`"
                    @click="removeDocument(index)"
                  />
                </div>
              </li>
            </ul>
          </section>

          <AppButton
            variant="primary-outline"
            :disabled="!canRequestStart"
            class-name="w-full justify-center"
            @click="requestBatchStart"
          >
            {{ isBatchSubmitting ? 'Preparando...' : isBatchRunning ? 'Procesando...' : 'Firmar lote masivo' }}
          </AppButton>
        </div>
      </aside>

      <section class="deasy-card flex min-h-[70vh] flex-col overflow-hidden">
        <div
          class="relative grow overflow-hidden bg-gray-200"
          :class="isCoordinateMode ? 'cursor-crosshair' : 'cursor-default'"
        >
          <div
            id="pdf-scroll-container"
            class="h-full w-full overflow-auto p-6 pb-28 custom-scrollbar"
            @click.self="selectedFieldId = null"
          >
          <div ref="contenedor" class="flex w-full justify-center" @click.self="selectedFieldId = null">
            <div
              v-if="currentDocument"
              ref="viewerRef"
              class="relative mb-6 border border-line-strong bg-white shadow-md transition-all duration-300"
              @mousedown="handlePointerDown"
              @mousemove="handlePointerMove"
              @mouseleave="alSalir"
            >
              <canvas ref="pdfCanvas" class="z-(--z-capa-fondo) block h-auto w-full bg-white"></canvas>

              <SignatureBox
                v-if="punteroDentro && isCoordinateMode && !isHoveringField"
                :is-preview="true"
                :left="parseFloat(vistaPrevia.left)"
                :top="parseFloat(vistaPrevia.top)"
                :width="parseFloat(vistaPrevia.width)"
                :height="parseFloat(vistaPrevia.height)"
                :label="currentUserLabel"
              />

              <SignatureBox
                v-for="field in currentPageFields"
                :key="field.id"
                :field="field"
                :is-active="field.id === selectedFieldId"
                :pdf-scale="escalaPdf"
                :display-scale="escalaPantalla"
                :page-height-pdf="altoPaginaPdf"
                :page-width-pdf="anchoPaginaPdf"
                :label="currentUserLabel"
                @select="selectedFieldId = field.id"
                @delete="removeField(field.id)"
                @update:position="updateFieldCoordinates"
                @hover-enter="isHoveringField = true"
                @hover-leave="isHoveringField = false"
              >
                <template #actions>
                  <button
                    type="button"
                    class="deasy-pdf-action"
                    title="Iniciar firma masiva"
                    aria-label="Iniciar firma masiva"
                    :disabled="!canRequestStart"
                    @click.stop="requestBatchStart"
                  >
                    <IconSignature class="w-3.5 h-3.5" />
                  </button>
                </template>

                <template #navigation>
                  <div class="grid w-full grid-cols-2 gap-2">
                    <AppCounterNavigator
                      size="sm"
                      tone="floating"
                      :value-label="`D ${currentDocumentIndex + 1}/${filteredDocumentCount}`"
                      :previous-disabled="!canPrevDocument"
                      :next-disabled="!canNextDocument"
                      previous-title="Documento anterior"
                      next-title="Siguiente documento"
                      @previous="prevDocument"
                      @next="nextDocument"
                    />

                    <AppCounterNavigator
                      size="sm"
                      tone="floating"
                      :value-label="`P ${currentPage}/${Math.max(totalPages, 1)}`"
                      :previous-disabled="!canPrevPage"
                      :next-disabled="!canNextPage"
                      previous-title="Página anterior"
                      next-title="Página siguiente"
                      @previous="prevPage"
                      @next="nextPage"
                    />
                  </div>
                </template>
              </SignatureBox>

            </div>

            <!-- Sin documentos, el centro es la zona de soltar: es la única decisión posible. -->
            <div v-if="!currentDocument" class="relative z-(--z-capa-base) w-full max-w-md self-center">
              <PdfDropField
                v-if="allowManualUpload && !documents.length"
                action-text="Arrastra PDF o carpetas"
                help-text="Se conserva la estructura de las carpetas"
                input-id="multisigner-input-centro"
                multiple
                @files-selected="onFilesSelected"
              />
              <AppEmpty v-else-if="!documents.length" :imagen="ilustracionDe('multifirmador')" title="El lote está vacío">
                No llegó ningún documento para firmar.
              </AppEmpty>
            </div>
          </div>
          </div>

          <div
            v-if="currentDocument"
            class="border-t border-line/80 bg-white/90 px-5 py-3 backdrop-blur supports-[backdrop-filter]:bg-white/80"
          >
            <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div class="text-xs font-medium text-muted">
                {{ isCoordinateMode ? 'Usa el visor para ubicar la firma en el documento actual.' : 'Revisa el PDF antes de iniciar el lote.' }}
              </div>
              <AppCounterNavigator
                label="Página"
                v-model="pageInput"
                editable
                :min="1"
                :current="currentPage"
                :total="totalPages"
                :previous-disabled="!canPrevPage"
                :next-disabled="!canNextPage"
                previous-title="Página anterior"
                next-title="Página siguiente"
                @previous="prevPage"
                @next="nextPage"
                @submit="goToPage"
              />
            </div>
          </div>
        </div>
      </section>

      <aside class="deasy-card flex h-full min-h-[70vh] flex-col overflow-hidden">
        <MultiSignerBatchStatusPanel
          :batch-error="batchError"
          :batch-job="batchJob"
          :can-clear-current-mode-fields="isCoordinateMode && currentModeFields.length > 0"
          :current-batch-mode-label="currentBatchModeOption.label"
          :current-mode-fields-count="currentModeFields.length"
          :current-page-reference-label="currentPageReferenceOption.label"
          :documents-count="documents.length"
          :failed-count="failedCount"
          :is-downloading-batch="isDownloadingBatch"
          :pending-count="pendingCount"
          :progress-percent="progressPercent"
          :show-field-controls="true"
          :show-page-reference="batchMode === 'shared-coordinates'"
          :success-count="successCount"
          @clear-fields="clearCurrentModeFields"
          @download-batch="emit('download-batch')"
          @next-batch-mode="selectNextBatchMode"
          @next-page-reference="selectNextPageReference"
          @previous-batch-mode="selectPreviousBatchMode"
          @previous-page-reference="selectPreviousPageReference"
        />
      </aside>
    </div>

    <AppModalShell
      :open="showBatchProgressModal"
      body-class="p-0"
      content-class="max-h-[calc(100vh-4rem)]"
      controlled
      labelled-by="multi-signer-progress-modal-title"
      :imagen="ilustracionDe('multifirmador')"
      rotulo="Multifirmador"
      size="md"
      :title="batchProgressModalTitle"
      @close="closeBatchProgressModal"
    >

      <MultiSignerBatchStatusPanel
        :batch-error="batchError"
        :batch-job="batchJob"
        :can-clear-current-mode-fields="false"
        :current-batch-mode-label="currentBatchModeOption.label"
        :current-mode-fields-count="currentModeFields.length"
        :current-page-reference-label="currentPageReferenceOption.label"
        :documents-count="documents.length"
        :failed-count="failedCount"
        :is-downloading-batch="isDownloadingBatch"
        :pending-count="pendingCount"
        :progress-percent="progressPercent"
        :show-field-controls="false"
        :show-page-reference="batchMode === 'shared-coordinates'"
        :success-count="successCount"
        @download-batch="emit('download-batch')"
      />
    </AppModalShell>
  </div>
</template>

<script setup>
import AppEmpty from "@/shared/components/feedback/AppEmpty.vue";
import { computed, ref, useId, watch } from "vue";
import SignatureBox from "@/modules/firmas/components/SignatureBox.vue";
import { IconSignature, IconX } from "@tabler/icons-vue";
import AppButton from "@/shared/components/buttons/AppButton.vue";
import AppBotonImagen from "@/shared/components/buttons/AppBotonImagen.vue";
import { useVisorPdf } from "@/modules/firmas/composables/useVisorPdf.js";
import PdfDropField from "@/shared/components/forms/PdfDropField.vue";
import AppCounterNavigator from "@/shared/components/widgets/AppCounterNavigator.vue";
import AppModalShell from "@/shared/components/modals/AppModalShell.vue";
import { ilustracionDe } from "@/shared/components/ilustraciones/index.js";
import MultiSignerBatchStatusPanel from "@/modules/firmas/components/MultiSignerBatchStatusPanel.vue";
import AppAlert from "@/shared/components/feedback/AppAlert.vue";
const props = defineProps({
  batchJob: {
    type: Object,
    default: null
  },
  initialFiles: {
    type: Array,
    default: () => []
  },
  isBatchSubmitting: {
    type: Boolean,
    default: false
  },
  isDownloadingBatch: {
    type: Boolean,
    default: false
  },
  initialDocuments: {
    type: Array,
    default: () => []
  },
  allowManualUpload: {
    type: Boolean,
    default: true
  },
  enableDocumentFilters: {
    type: Boolean,
    default: false
  }
});
const emit = defineEmits(["back", "start-batch", "download-batch", "header-update"]);

let inputSequence = 0;
const documents = ref([]);
const currentDocumentId = ref("");
const documentInput = ref(1);
const batchMode = ref("per-document");
const sharedPageReference = ref("start");
const uid = useId();
const pdfCanvas = ref(null);
const contenedor = ref(null);
const viewerRef = ref(null);
const batchError = ref("");
const uploadError = ref("");
/* El visor (página, escala, vista previa y colocación) es el común de `useVisorPdf`, el mismo que
   usa la solicitud de firmas. Los nombres de antes se conservan como alias para no tocar el resto. */
const {
  paginaActual: currentPage,
  totalPaginas: totalPages,
  paginaEscrita: pageInput,
  altoPaginaPdf,
  anchoPaginaPdf,
  escalaPdf,
  escalaPantalla,
  cargar,
  vaciar,
  pintarPagina,
  vistaPrevia,
  punteroDentro,
  alMover,
  alSalir,
  seleccionEn
} = useVisorPdf({ contenedor, visor: viewerRef, lienzo: pdfCanvas });
const BATCH_MODE_OPTIONS = [
  { value: "token", label: "Firma por token" },
  { value: "shared-coordinates", label: "Misma ubicación" },
  { value: "per-document", label: "Por documento" }
];
const PAGE_REFERENCE_OPTIONS = [
  { value: "start", label: "Contar desde el inicio" },
  { value: "end", label: "Contar desde el final" }
];
const sharedFields = ref([]);
const perDocumentFields = ref({});
const selectedFieldId = ref(null);

const normalizeJobStatus = (status) => {
  if (status === "processing") return "Procesando";
  if (status === "success") return "Firmado";
  if (status === "error") return "Fallido";
  return "Pendiente";
};

/* La imagen de cada documento de la cola: su estado si ya pasó por el lote, el PDF si no.
   ⚠️ Antes se comparaba `doc.status` con 'completed' y 'failed', pero el estado se guarda en
   castellano («Firmado», «Fallido»): esos iconos no se pintaron nunca. */
const imagenDeEstado = (doc) => {
  if (doc.status === "Firmado") return "firma-valida";
  if (doc.status === "Fallido") return "firma-invalida";
  return "archivo-pdf";
};

const selectPreviousBatchMode = () => {
  const currentIndex = BATCH_MODE_OPTIONS.findIndex((option) => option.value === batchMode.value);
  const safeIndex = currentIndex < 0 ? 0 : currentIndex;
  const nextIndex = (safeIndex - 1 + BATCH_MODE_OPTIONS.length) % BATCH_MODE_OPTIONS.length;
  batchMode.value = BATCH_MODE_OPTIONS[nextIndex].value;
};

const selectNextBatchMode = () => {
  const currentIndex = BATCH_MODE_OPTIONS.findIndex((option) => option.value === batchMode.value);
  const safeIndex = currentIndex < 0 ? 0 : currentIndex;
  const nextIndex = (safeIndex + 1) % BATCH_MODE_OPTIONS.length;
  batchMode.value = BATCH_MODE_OPTIONS[nextIndex].value;
};

const selectPreviousPageReference = () => {
  const currentIndex = PAGE_REFERENCE_OPTIONS.findIndex((option) => option.value === sharedPageReference.value);
  const safeIndex = currentIndex < 0 ? 0 : currentIndex;
  const nextIndex = (safeIndex - 1 + PAGE_REFERENCE_OPTIONS.length) % PAGE_REFERENCE_OPTIONS.length;
  sharedPageReference.value = PAGE_REFERENCE_OPTIONS[nextIndex].value;
};

const selectNextPageReference = () => {
  const currentIndex = PAGE_REFERENCE_OPTIONS.findIndex((option) => option.value === sharedPageReference.value);
  const safeIndex = currentIndex < 0 ? 0 : currentIndex;
  const nextIndex = (safeIndex + 1) % PAGE_REFERENCE_OPTIONS.length;
  sharedPageReference.value = PAGE_REFERENCE_OPTIONS[nextIndex].value;
};

const successCount = computed(() => documents.value.filter((doc) => doc.status === "Firmado").length);
const failedCount = computed(() => documents.value.filter((doc) => doc.status === "Fallido").length);
const pendingCount = computed(() =>
  documents.value.filter((doc) => ["Pendiente", "Procesando"].includes(doc.status)).length
);
const filteredDocumentCount = computed(() => Math.max(filteredDocuments.value.length, 1));
const progressPercent = computed(() => {
  const total = Number(props.batchJob?.total || documents.value.length || 0);
  const processed = Number(props.batchJob?.processed || 0);
  if (!total) return 0;
  return Math.max(0, Math.min(100, Math.round((processed / total) * 100)));
});
const canPrevDocument = computed(() => currentDocumentIndex.value > 0);
const canNextDocument = computed(() => currentDocumentIndex.value < filteredDocuments.value.length - 1);
const canPrevPage = computed(() => currentPage.value > 1);
const canNextPage = computed(() => currentPage.value < totalPages.value);
const isBatchRunning = computed(() => ["queued", "processing"].includes(props.batchJob?.status || ""));
const isCoordinateMode = computed(() => ["shared-coordinates", "per-document"].includes(batchMode.value));
const currentBatchModeOption = computed(() =>
  BATCH_MODE_OPTIONS.find((option) => option.value === batchMode.value) || BATCH_MODE_OPTIONS[0]
);
const currentPageReferenceOption = computed(() =>
  PAGE_REFERENCE_OPTIONS.find((option) => option.value === sharedPageReference.value) || PAGE_REFERENCE_OPTIONS[0]
);
const currentUserLabel = computed(() => "Firma");

const isHoveringField = ref(false);
const filters = ref({
  query: "",
  unit: "all",
  process: "all",
  year: "all",
  period: "all"
});
const showBatchProgressModal = ref(false);

const currentModeFields = computed(() => {
  if (batchMode.value === "shared-coordinates") return sharedFields.value;
  if (batchMode.value === "per-document" && currentDocument.value) {
    return perDocumentFields.value[currentDocument.value.id] || [];
  }
  return [];
});
const resolveFieldPage = (field) => {
  if (batchMode.value !== "shared-coordinates") {
    return field.page;
  }
  if (field.pageReference === "end") {
    return Math.max(1, totalPages.value - Number(field.pageOffset || 0));
  }
  return Number(field.pageValue || field.page || 1);
};
const currentPageFields = computed(() =>
  currentModeFields.value.filter((field) => resolveFieldPage(field) === currentPage.value)
);
const unitOptions = computed(() => getUniqueMetadataValues("unitLabel"));
const processOptions = computed(() => getUniqueMetadataValues("processName"));
const yearOptions = computed(() => getUniqueMetadataValues("termYear").sort((a, b) => Number(b) - Number(a)));
const periodOptions = computed(() => getUniqueMetadataValues("termName"));
const showDocumentFilters = computed(() =>
  props.enableDocumentFilters && documents.value.some((doc) => hasDocumentMetadata(doc))
);
const filteredDocuments = computed(() => {
  if (!showDocumentFilters.value) return documents.value;

  const query = String(filters.value.query || "").trim().toLowerCase();
  return documents.value.filter((doc) => {
    const metadata = doc.metadata || {};
    if (filters.value.unit !== "all" && String(metadata.unitLabel || "") !== String(filters.value.unit)) return false;
    if (filters.value.process !== "all" && String(metadata.processName || "") !== String(filters.value.process)) return false;
    if (filters.value.year !== "all" && String(metadata.termYear || "") !== String(filters.value.year)) return false;
    if (filters.value.period !== "all" && String(metadata.termName || "") !== String(filters.value.period)) return false;
    if (query) {
      const haystack = [
        doc.name,
        metadata.processName,
        metadata.unitLabel,
        metadata.termName,
        metadata.stepName
      ].filter(Boolean).join(" ").toLowerCase();
      if (!haystack.includes(query)) return false;
    }
    return true;
  });
});
const currentDocument = computed(() =>
  filteredDocuments.value.find((doc) => doc.id === currentDocumentId.value)
  || filteredDocuments.value[0]
  || null
);
const currentDocumentIndex = computed(() => {
  const index = filteredDocuments.value.findIndex((doc) => doc.id === currentDocument.value?.id);
  return index < 0 ? 0 : index;
});
const canRequestStart = computed(() =>
  documents.value.length &&
  !props.isBatchSubmitting &&
  !isBatchRunning.value &&
  (
    batchMode.value === "token" ||
    (batchMode.value === "shared-coordinates" && sharedFields.value.length > 0) ||
    (
      batchMode.value === "per-document" &&
      documents.value.length > 0 &&
      documents.value.every((doc) => (perDocumentFields.value[doc.id] || []).length > 0)
    )
  )
);
const batchProgressModalTitle = computed(() => {
  if (props.isDownloadingBatch) return "Descargando documentos firmados";
  if (props.batchJob?.status === "completed") return "Firma masiva completada";
  if (props.isBatchSubmitting || isBatchRunning.value) return "Firma masiva en progreso";
  return "Resumen del lote";
});

const closeBatchProgressModal = () => {
  showBatchProgressModal.value = false;
};

const emitHeaderState = () => {
  emit("header-update", {
    documentName: currentDocument.value?.name || "",
    documentInput: documentInput.value,
    documentCurrent: currentDocument.value ? currentDocumentIndex.value + 1 : 1,
    documentTotal: Math.max(filteredDocuments.value.length, 1),
    canPrevDocument: canPrevDocument.value,
    canNextDocument: canNextDocument.value,
    pageInput: pageInput.value,
    pageCurrent: currentPage.value,
    pageTotal: Math.max(totalPages.value, 1),
    canPrevPage: canPrevPage.value,
    canNextPage: canNextPage.value
  });
};

const normalizeMetadata = (metadata = {}) => ({
  turnoId: metadata.turnoId || null,
  documentId: metadata.documentId || null,
  documentVersionId: metadata.documentVersionId || null,
  processName: metadata.processName || "",
  unitLabel: metadata.unitLabel || "",
  termName: metadata.termName || "",
  termYear: metadata.termYear ? String(metadata.termYear) : "",
  termTypeName: metadata.termTypeName || "",
  stepName: metadata.stepName || "",
  requestedAt: metadata.requestedAt || ""
});

// Ruta relativa multinivel del archivo: webkitRelativePath (carpeta vía input) o relativePathOverride
// (carpeta vía drag&drop); cae al nombre plano para archivos sueltos.
const resolveRelativePath = (file) => {
  const relative = String(file?.webkitRelativePath || file?.relativePathOverride || "").trim();
  return relative || file.name;
};

const buildDocumentItem = (file, metadata = {}) => {
  const relativePath = resolveRelativePath(file);
  return {
    id: `multi-doc-${inputSequence += 1}`,
    file,
    fingerprint: `${relativePath}-${file.size}-${file.lastModified}`,
    name: file.name,
    relativePath,
    status: "Pendiente",
    progressLabel: "Sin procesar",
    metadata: normalizeMetadata(metadata)
  };
};

// Devuelve solo la porcion de directorio de la ruta relativa (sin el nombre del archivo).
const formatRelativeDir = (doc) => {
  const relative = String(doc?.relativePath || "");
  const lastSlash = relative.lastIndexOf("/");
  return lastSlash > 0 ? relative.slice(0, lastSlash) : "";
};

const loadCurrentDocument = async () => {
  const selected = currentDocument.value;
  documentInput.value = selected ? currentDocumentIndex.value + 1 : 1;
  if (!selected) {
    vaciar();
    return;
  }
  try {
    await cargar(selected.file);
  } catch (error) {
    console.error("No se pudo cargar el PDF del lote:", error);
    uploadError.value = `No se pudo abrir ${selected.name}.`;
  }
};

const clearCurrentModeFields = () => {
  if (batchMode.value === "shared-coordinates") {
    sharedFields.value = [];
  } else if (batchMode.value === "per-document" && currentDocument.value) {
    perDocumentFields.value = {
      ...perDocumentFields.value,
      [currentDocument.value.id]: []
    };
  }
  selectedFieldId.value = null;
};

const updateFieldCoordinates = (updatedField) => {
  if (batchMode.value === "shared-coordinates") {
    const idx = sharedFields.value.findIndex(f => f.id === updatedField.id);
    if (idx !== -1) sharedFields.value[idx] = updatedField;
  } else if (batchMode.value === "per-document" && currentDocument.value) {
    const docFields = perDocumentFields.value[currentDocument.value.id] || [];
    const idx = docFields.findIndex(f => f.id === updatedField.id);
    if (idx !== -1) {
      docFields[idx] = updatedField;
      perDocumentFields.value = {
        ...perDocumentFields.value,
        [currentDocument.value.id]: [...docFields]
      };
    }
  }
};

// Secuencia monotona para los ids de campo. Sustituye a Math.random: aqui solo hace falta unicidad
// dentro de la sesion, y un contador la garantiza sin depender del azar ni de crypto (que no existe
// fuera de contexto seguro).
let fieldSequence = 0;

const appendField = (selection) => {
  if (!selection) return;
  const field = {
    id: `multi-field-${Date.now()}-${(fieldSequence += 1)}`,
    page: selection.page,
    pageReference: batchMode.value === "shared-coordinates" ? sharedPageReference.value : "start",
    // Página absoluta: se guarda siempre, la lea o no `pageReference` (ver resolveFieldPage).
    pageValue: selection.page,
    pageOffset: batchMode.value === "shared-coordinates" ? Math.max(0, totalPages.value - selection.page) : 0,
    x1: Number(selection.x1.toFixed(2)),
    y1: Number(selection.y1.toFixed(2)),
    x2: Number(selection.x2.toFixed(2)),
    y2: Number(selection.y2.toFixed(2))
  };
  if (batchMode.value === "shared-coordinates") {
    sharedFields.value = [...sharedFields.value, field];
  } else if (batchMode.value === "per-document" && currentDocument.value) {
    perDocumentFields.value = {
      ...perDocumentFields.value,
      [currentDocument.value.id]: [...(perDocumentFields.value[currentDocument.value.id] || []), field]
    };
  }
  selectedFieldId.value = field.id;
};

const handlePointerDown = (event) => {
  if (!isCoordinateMode.value) return;
  appendField(seleccionEn(event));
};

const handlePointerMove = (event) => {
  if (!isCoordinateMode.value) return;
  alMover(event);
};

const isPdfFile = (file) =>
  file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");

const appendNewDocuments = async (candidateFiles) => {
  const existingFingerprints = new Set(documents.value.map((doc) => doc.fingerprint));
  const newDocuments = candidateFiles
    .map((file) => buildDocumentItem(file))
    .filter((doc) => !existingFingerprints.has(doc.fingerprint));

  if (!newDocuments.length) return;
  const shouldAutoload = !documents.value.length;
  documents.value = [...documents.value, ...newDocuments];
  if (shouldAutoload) {
    currentDocumentId.value = newDocuments[0]?.id || "";
    await loadCurrentDocument();
  }
};

// Maneja tanto PDFs sueltos (clic o arrastre) como una carpeta multinivel (arrastre). Cuando la
// seleccion proviene de una carpeta exige que TODAS sus rutas internas sean PDFs; con archivos sueltos
// simplemente conserva los PDFs.
const onFilesSelected = async (files) => {
  uploadError.value = "";
  const allFiles = Array.from(files || []).filter((file) => {
    // Ignora artefactos del sistema de archivos (p. ej. .DS_Store, Thumbs.db) que no son contenido real.
    const base = file.name.toLowerCase();
    return base !== ".ds_store" && base !== "thumbs.db";
  });
  if (!allFiles.length) return;

  // Una carpeta arrastrada produce rutas multinivel; en ese caso validamos estrictamente solo-PDF.
  const isFromFolder = allFiles.some((file) => resolveRelativePath(file).includes("/"));
  if (isFromFolder) {
    const nonPdfFiles = allFiles.filter((file) => !isPdfFile(file));
    if (nonPdfFiles.length) {
      const sample = nonPdfFiles
        .slice(0, 3)
        .map((file) => resolveRelativePath(file))
        .join(", ");
      const extra = nonPdfFiles.length > 3 ? ` y ${nonPdfFiles.length - 3} más` : "";
      uploadError.value = `La carpeta contiene archivos que no son PDF (${sample}${extra}). Solo se permiten PDFs.`;
      return;
    }
    await appendNewDocuments(allFiles);
    return;
  }

  const pdfFiles = allFiles.filter(isPdfFile);
  if (!pdfFiles.length) return;
  await appendNewDocuments(pdfFiles);
};

const hasDocumentMetadata = (doc) => Boolean(
  doc?.metadata?.processName
  || doc?.metadata?.unitLabel
  || doc?.metadata?.termName
  || doc?.metadata?.termYear
  || doc?.metadata?.stepName
);

const getUniqueMetadataValues = (key) => {
  const values = new Set(
    documents.value
      .map((doc) => String(doc?.metadata?.[key] || "").trim())
      .filter(Boolean)
  );
  return Array.from(values).sort((a, b) => a.localeCompare(b));
};

const resetFilters = () => {
  filters.value = {
    query: "",
    unit: "all",
    process: "all",
    year: "all",
    period: "all"
  };
};

const addInitialDocuments = async (seedDocuments = []) => {
  const normalizedDocuments = Array.isArray(seedDocuments) ? seedDocuments : [];
  if (!normalizedDocuments.length) return;

  const existingFingerprints = new Set(documents.value.map((doc) => doc.fingerprint));
  const newDocuments = normalizedDocuments
    .filter((entry) => entry?.file instanceof File)
    .map((entry) => buildDocumentItem(entry.file, entry.metadata))
    .filter((doc) => !existingFingerprints.has(doc.fingerprint));

  if (!newDocuments.length) return;
  const shouldAutoload = !documents.value.length;
  documents.value = [...documents.value, ...newDocuments];
  if (shouldAutoload) {
    currentDocumentId.value = newDocuments[0]?.id || "";
    await loadCurrentDocument();
  }
};

watch(
  () => props.initialFiles,
  async (files) => {
    const normalizedFiles = Array.isArray(files) ? files : [];
    if (!normalizedFiles.length) return;
    await onFilesSelected(normalizedFiles);
  },
  { immediate: true }
);

watch(
  () => props.initialDocuments,
  async (seedDocuments) => {
    if (!Array.isArray(seedDocuments) || !seedDocuments.length) return;
    await addInitialDocuments(seedDocuments);
  },
  { immediate: true }
);

const selectDocument = async (index) => {
  if (index < 0 || index >= filteredDocuments.value.length) return;
  currentDocumentId.value = filteredDocuments.value[index]?.id || "";
  await loadCurrentDocument();
};

const prevDocument = async () => {
  if (!canPrevDocument.value) return;
  await selectDocument(currentDocumentIndex.value - 1);
};

const nextDocument = async () => {
  if (!canNextDocument.value) return;
  await selectDocument(currentDocumentIndex.value + 1);
};

const prevPage = async () => {
  if (!canPrevPage.value) return;
  await pintarPagina(currentPage.value - 1);
};

const nextPage = async () => {
  if (!canNextPage.value) return;
  await pintarPagina(currentPage.value + 1);
};

const goToDocument = async (value = documentInput.value) => {
  const parsed = Number.parseInt(value, 10);
  if (Number.isNaN(parsed)) {
    documentInput.value = currentDocumentIndex.value + 1;
    return;
  }
  const target = Math.min(Math.max(parsed, 1), filteredDocuments.value.length || 1);
  documentInput.value = target;
  await selectDocument(target - 1);
};

const goToPage = async (value = pageInput.value) => {
  const parsed = Number.parseInt(value, 10);
  if (Number.isNaN(parsed)) {
    pageInput.value = currentPage.value;
    return;
  }
  const target = Math.min(Math.max(parsed, 1), totalPages.value || 1);
  pageInput.value = target;
  await pintarPagina(target);
};

watch(
  [
    currentDocument,
    currentDocumentIndex,
    filteredDocuments,
    currentPage,
    totalPages,
    documentInput,
    pageInput,
    canPrevDocument,
    canNextDocument,
    canPrevPage,
    canNextPage
  ],
  () => {
    emitHeaderState();
  },
  { immediate: true, deep: true }
);

const removeDocument = async (index) => {
  const target = filteredDocuments.value[index];
  documents.value = documents.value.filter((doc) => doc.id !== target?.id);
  if (!documents.value.length) {
    vaciar();
    documentInput.value = 1;
    currentDocumentId.value = "";
    sharedFields.value = [];
    perDocumentFields.value = {};
    selectedFieldId.value = null;
    return;
  }
  if (!filteredDocuments.value.some((doc) => doc.id === currentDocumentId.value)) {
    currentDocumentId.value = filteredDocuments.value[0]?.id || documents.value[0]?.id || "";
  }
  await loadCurrentDocument();
};

const clearQueue = () => {
  documents.value = [];
  vaciar();
  documentInput.value = 1;
  currentDocumentId.value = "";
  sharedFields.value = [];
  perDocumentFields.value = {};
  selectedFieldId.value = null;
};

const removeField = (fieldId) => {
  if (batchMode.value === "shared-coordinates") {
    sharedFields.value = sharedFields.value.filter((field) => field.id !== fieldId);
  } else if (batchMode.value === "per-document" && currentDocument.value) {
    perDocumentFields.value = {
      ...perDocumentFields.value,
      [currentDocument.value.id]: (perDocumentFields.value[currentDocument.value.id] || []).filter((field) => field.id !== fieldId)
    };
  }
  if (selectedFieldId.value === fieldId) {
    selectedFieldId.value = null;
  }
};

const requestBatchStart = async () => {
  if (!canRequestStart.value) return;
  batchError.value = "";
  showBatchProgressModal.value = true;
  emit("start-batch", {
    mode: batchMode.value,
    documents: documents.value.map((doc) => ({
      id: doc.id,
      name: doc.name,
      relativePath: doc.relativePath || doc.name,
      file: doc.file,
      metadata: { ...(doc.metadata || {}) }
    })),
    sharedFields: sharedFields.value.map((field) => ({
      page: field.page,
      pageReference: field.pageReference || "start",
      pageValue: field.pageValue || field.page,
      pageOffset: Number(field.pageOffset || 0),
      x1: field.x1,
      y1: field.y1,
      x2: field.x2,
      y2: field.y2
    })),
    documentFields: documents.value.map((doc) => ({
      id: doc.id,
      name: doc.name,
      fields: (perDocumentFields.value[doc.id] || []).map((field) => ({
        page: field.page,
        x1: field.x1,
        y1: field.y1,
        x2: field.x2,
        y2: field.y2
      }))
    }))
  });
};

watch(
  () => props.batchJob,
  (job) => {
    if (!job?.results?.length) return;
    documents.value = documents.value.map((doc, index) => {
      const result = job.results[index];
      if (!result) return doc;
      return {
        ...doc,
        status: normalizeJobStatus(result.status),
        progressLabel:
          result.status === "processing"
            ? "Firmando..."
            : result.status === "success"
              ? "Documento firmado"
              : result.status === "error"
                ? "Proceso fallido"
                : "Sin procesar",
        error: result.error || ""
      };
    });
  },
  { deep: true }
);

watch(
  () => props.isBatchSubmitting,
  (value) => {
    if (value) {
      showBatchProgressModal.value = true;
    }
  }
);

watch(
  () => props.batchJob?.status,
  (status) => {
    if (["queued", "processing", "completed"].includes(status || "")) {
      showBatchProgressModal.value = true;
    }
  }
);

watch(batchMode, () => {
  batchError.value = "";
  selectedFieldId.value = null;
  if (batchMode.value !== "shared-coordinates") {
    sharedPageReference.value = "start";
  }
});

// La referencia de pagina (inicio/ultima) se captura al colocar cada sello. Si el usuario la
// cambia DESPUES de haber ubicado sellos, propagala a los campos ya colocados: pageOffset (distancia
// al final) y pageValue (pagina absoluta) ya quedaron calculados al colocar el sello, de modo que el
// backend resuelve la pagina por documento contando en reversa sin necesidad de recolocar el sello.
watch(sharedPageReference, (reference) => {
  if (!sharedFields.value.length) return;
  sharedFields.value = sharedFields.value.map((field) => ({
    ...field,
    pageReference: reference
  }));
});

watch(currentDocumentIndex, async () => {
  if (filteredDocuments.value.length) {
    await loadCurrentDocument();
  }
});

watch(
  filteredDocuments,
  async (nextDocuments) => {
    if (!nextDocuments.length) {
      currentDocumentId.value = "";
      vaciar();
      documentInput.value = 1;
      return;
    }
    if (!nextDocuments.some((doc) => doc.id === currentDocumentId.value)) {
      currentDocumentId.value = nextDocuments[0]?.id || "";
      await loadCurrentDocument();
    }
  },
  { deep: true }
);

defineExpose({
  prevDocument,
  nextDocument,
  prevPage,
  nextPage,
  goToDocument,
  goToPage
});
</script>
