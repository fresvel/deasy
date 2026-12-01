<template>
  <AppModalShell
    controlled
    :open="open"
    :labelled-by="labelledBy"
    :imagen="ilustracionDe('multifirmador')"
    rotulo="Previsualizando PDF"
    size="xl"
    dialog-class="max-w-[108rem]"
    content-class="flex max-h-[calc(100vh-4rem)] flex-col"
    body-class="flex-1 min-h-0 overflow-y-auto p-0"
    footer-class="justify-center"
    @close="emit('close')"
  >
    <template #title>
      <span :title="cabecera.documentName">{{ nombreCorto(cabecera.documentName) }}</span>
    </template>
    <div class="flex min-h-0 flex-col px-4 pb-4 pt-2">
      <AppAlert class="mb-4" v-if="error">
        {{ error }}
      </AppAlert>
      <div v-if="preparando" class="deasy-card p-5 text-sm font-bold text-icon">
        Preparando documentos del lote...
      </div>
      <div v-else class="flex min-h-0 flex-1 flex-col">
        <FirmarPdf
          v-if="open || mantenerMontado"
          ref="firmador"
          embedded
          multi-only
          @close-multi="emit('close')"
          @batch-finished="emit('batch-finished')"
          @multi-header-update="actualizarCabecera"
        />
      </div>
    </div>
    <template #footer>
      <div class="flex w-full flex-wrap items-center justify-center gap-3">
        <AppCounterNavigator
          label="Documento"
          editable
          :model-value="cabecera.documentInput"
          :min="1"
          :current="cabecera.documentCurrent"
          :total="cabecera.documentTotal"
          :previous-disabled="!cabecera.canPrevDocument"
          :next-disabled="!cabecera.canNextDocument"
          previous-title="Documento anterior"
          next-title="Siguiente documento"
          @update:modelValue="cabecera.documentInput = $event"
          @previous="firmador?.multiPrevDocument?.()"
          @next="firmador?.multiNextDocument?.()"
          @submit="firmador?.multiGoToDocument?.(cabecera.documentInput)"
        />
        <AppCounterNavigator
          label="Página"
          editable
          :model-value="cabecera.pageInput"
          :min="1"
          :current="cabecera.pageCurrent"
          :total="cabecera.pageTotal"
          :previous-disabled="!cabecera.canPrevPage"
          :next-disabled="!cabecera.canNextPage"
          previous-title="Página anterior"
          next-title="Página siguiente"
          @update:modelValue="cabecera.pageInput = $event"
          @previous="firmador?.multiPrevPage?.()"
          @next="firmador?.multiNextPage?.()"
          @submit="firmador?.multiGoToPage?.(cabecera.pageInput)"
        />
      </div>
    </template>
  </AppModalShell>
</template>

<script setup>
/* EL MODAL DEL MULTIFIRMADOR. `HomeSignatureEntry` lo abre desde dos orígenes —los PDF que el
 * usuario suelta en la tarjeta «Multifirmador» y los documentos pendientes que trae de la base— y
 * antes escribía el modal dos veces, igual salvo los nombres. Lo que de verdad difiere entra por
 * props:
 *
 * - `error` y `preparando`: sólo el origen de pendientes los usa (falla al preparar el lote, o lo
 *   está preparando). El otro no los pasa y no se pintan.
 * - `mantenerMontado`: el firmador de pendientes vive montado (oculto) con el modal cerrado y su
 *   padre lo devuelve al inicio al cerrar; el general sólo existe mientras el modal está abierto.
 *   Se conserva tal cual estaba.
 *
 * La cabecera (nombre del documento y los dos contadores del pie) la alimenta el propio firmador
 * con `multi-header-update`; nadie fuera la lee, así que vive aquí y se vacía al abrir y al cerrar,
 * como hacía el padre. `flush: "sync"` mantiene el orden de antes: se vacía en el mismo instante en
 * que cambia `open`, antes de que el padre llame a `resetToStart`. */
import { ref, watch } from "vue";
import AppModalShell from "@/shared/components/modals/AppModalShell.vue";
import AppAlert from "@/shared/components/feedback/AppAlert.vue";
import AppCounterNavigator from "@/shared/components/widgets/AppCounterNavigator.vue";
import { ilustracionDe } from "@/shared/components/ilustraciones/index.js";
import FirmarPdf from "@/modules/firmas/components/FirmarPdf.vue";

const props = defineProps({
  open: { type: Boolean, default: false },
  labelledBy: { type: String, required: true },
  error: { type: String, default: "" },
  preparando: { type: Boolean, default: false },
  mantenerMontado: { type: Boolean, default: false }
});

const emit = defineEmits(["close", "batch-finished"]);

const LIMITE_NOMBRE = 20;

const cabeceraVacia = () => ({
  documentName: "",
  documentInput: 1,
  documentCurrent: 1,
  documentTotal: 1,
  canPrevDocument: false,
  canNextDocument: false,
  pageInput: 1,
  pageCurrent: 1,
  pageTotal: 1,
  canPrevPage: false,
  canNextPage: false
});

const firmador = ref(null);
const cabecera = ref(cabeceraVacia());

watch(() => props.open, () => { cabecera.value = cabeceraVacia(); }, { flush: "sync" });

const actualizarCabecera = (payload = {}) => {
  cabecera.value = { ...cabeceraVacia(), ...payload };
};

const nombreCorto = (value = "") => {
  const normalized = String(value || "");
  if (normalized.length <= LIMITE_NOMBRE) return normalized;
  return `${normalized.slice(0, LIMITE_NOMBRE)}...`;
};

defineExpose({
  openMultiSignerWithFiles: (...args) => firmador.value?.openMultiSignerWithFiles?.(...args),
  resetToStart: () => firmador.value?.resetToStart?.()
});
</script>
