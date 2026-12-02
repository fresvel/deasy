<template>
  <AppModalShell
    controlled
    :open="open"
    :labelled-by="labelledBy"
    :imagen="ilustracionDe('multifirmador')"
    rotulo="Multifirmador"
    size="xl"
    dialog-class="max-w-[108rem]"
    content-class="flex max-h-[calc(100vh-4rem)] flex-col"
    body-class="flex-1 min-h-0 overflow-y-auto p-0"
    footer-class="justify-center"
    @close="emit('close')"
  >
    <template #title>
      <span class="block truncate" :title="cabecera.documentName">{{ cabecera.documentName || "Firmar varios documentos" }}</span>
    </template>
    <div class="flex min-h-0 flex-col px-4 pb-4 pt-2">
      <AppAlert class="mb-4" v-if="aviso">
        {{ aviso }}
      </AppAlert>
      <div v-if="preparando" class="deasy-card p-5 text-sm font-bold text-icon">
        Preparando documentos del lote...
      </div>
      <div v-else class="flex min-h-0 flex-1 flex-col">
        <MultiSignerPanel
          v-if="open || mantenerMontado"
          :key="montaje"
          ref="panel"
          :batch-job="lote.trabajo.value"
          :is-batch-submitting="lote.iniciando.value"
          :is-downloading-batch="lote.descargando.value"
          :initial-files="semillaArchivos"
          :initial-documents="semillaDocumentos"
          :allow-manual-upload="permitirSubida"
          :enable-document-filters="conFiltros"
          @header-update="actualizarCabecera"
          @start-batch="pedirCertificado"
          @download-batch="lote.descargar"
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
          @previous="panel?.prevDocument()"
          @next="panel?.nextDocument()"
          @submit="panel?.goToDocument(cabecera.documentInput)"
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
          @previous="panel?.prevPage()"
          @next="panel?.nextPage()"
          @submit="panel?.goToPage(cabecera.pageInput)"
        />
      </div>
    </template>
  </AppModalShell>

  <ModalCertificadoDeFirma
    :open="certificadoAbierto"
    titulo="Iniciar firma masiva"
    :ocupado="lote.iniciando.value"
    :error="lote.error.value"
    @confirmar="iniciarLote"
    @close="certificadoAbierto = false"
  >
    <AppAlert v-if="loteEnEspera" variant="info">
      Se firmarán {{ loteEnEspera.documents.length }} documento(s) {{ modoLegible(loteEnEspera.mode) }}.
    </AppAlert>
  </ModalCertificadoDeFirma>
</template>

<script setup>
/* EL MODAL DEL MULTIFIRMADOR. `HomeSignatureEntry` lo abre desde dos orígenes —los PDF que el
 * usuario suelta en la tarjeta «Multifirmador» y los documentos pendientes que trae de la base— y
 * lo que de verdad difiere entra por props:
 *
 * - `error` y `preparando`: sólo el origen de pendientes los usa (falla al preparar el lote, o lo
 *   está preparando). El otro no los pasa y no se pintan.
 * - `mantenerMontado`: el panel de pendientes vive montado (oculto) con el modal cerrado y su
 *   padre lo devuelve al inicio al cerrar; el general sólo existe mientras el modal está abierto.
 *
 * DESDE 2026-12-02 MONTA `MultiSignerPanel` DIRECTAMENTE. Antes montaba `FirmarPdf` con `multi-only`,
 * que a su vez montaba el panel: el firmador entero hacía de intermediario sólo porque guardaba el
 * estado del lote y el modal del certificado. El lote es ahora `useLoteDeFirma` y el certificado
 * `ModalCertificadoDeFirma`. Volver al inicio es montar el panel de nuevo (`montaje`), que es lo que
 * hacía `FirmarPdf` al cambiar de modo.
 *
 * La cabecera (nombre del documento y los dos contadores del pie) la alimenta el panel con
 * `header-update`; `flush: "sync"` la vacía en el mismo instante en que cambia `open`, antes de que
 * el padre llame a `resetToStart`. */
import { ref, watch } from "vue";
import AppModalShell from "@/shared/components/modals/AppModalShell.vue";
import AppAlert from "@/shared/components/feedback/AppAlert.vue";
import AppCounterNavigator from "@/shared/components/widgets/AppCounterNavigator.vue";
import { ilustracionDe } from "@/shared/components/ilustraciones/index.js";
import { API_ROUTES } from "@/core/config/apiConfig";
import { getStoredUser, storeUser } from "@/core/utils/accessControl.js";
import { signatureMarkerOf } from "@/shared/composables/useCurrentUser.js";
import MultiSignerPanel from "@/modules/firmas/components/MultiSignerPanel.vue";
import ModalCertificadoDeFirma from "@/modules/firmas/components/ModalCertificadoDeFirma.vue";
import { useLoteDeFirma } from "@/modules/firmas/composables/useLoteDeFirma.js";
import { cabecerasDeAutorizacion } from "@/modules/firmas/utils/respuestasDeFirma.js";

const props = defineProps({
  open: { type: Boolean, default: false },
  labelledBy: { type: String, required: true },
  error: { type: String, default: "" },
  preparando: { type: Boolean, default: false },
  mantenerMontado: { type: Boolean, default: false }
});

const emit = defineEmits(["close", "batch-finished"]);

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

const panel = ref(null);
const cabecera = ref(cabeceraVacia());
const montaje = ref(0);
const semillaArchivos = ref([]);
const semillaDocumentos = ref([]);
const permitirSubida = ref(true);
const conFiltros = ref(false);
const certificadoAbierto = ref(false);
const loteEnEspera = ref(null);
const aviso = ref("");

const lote = useLoteDeFirma({ alTerminar: (trabajo) => emit("batch-finished", trabajo) });

watch(() => props.open, () => { cabecera.value = cabeceraVacia(); }, { flush: "sync" });
watch(
  () => [props.error, lote.error.value, certificadoAbierto.value],
  () => {
    /* Mientras el modal del certificado está abierto, el fallo del lote se lee allí. */
    aviso.value = props.error || (certificadoAbierto.value ? "" : lote.error.value);
  },
  { immediate: true }
);

const actualizarCabecera = (payload = {}) => {
  cabecera.value = { ...cabeceraVacia(), ...payload };
};

const modoLegible = (modo) => ({
  token: "por token",
  "per-document": "con coordenadas por documento",
  "shared-coordinates": "con la misma ubicación en todos"
})[modo] || "";

/* El marcador del usuario, para el modo token. Si la sesión guardada no lo trae, se pide el perfil. */
const marcadorDeFirma = async () => {
  const guardado = signatureMarkerOf(getStoredUser());
  if (guardado) return guardado;
  try {
    const respuesta = await fetch(API_ROUTES.USERS_ME, { headers: cabecerasDeAutorizacion() });
    const datos = await respuesta.json().catch(() => ({}));
    if (!respuesta.ok || !datos?.user) return "";
    storeUser(datos.user);
    return signatureMarkerOf(datos.user);
  } catch {
    return "";
  }
};

const pedirCertificado = (pedido) => {
  loteEnEspera.value = pedido;
  lote.error.value = "";
  certificadoAbierto.value = true;
};

const iniciarLote = async (firma) => {
  if (!loteEnEspera.value) return;
  const marcador = loteEnEspera.value.mode === "token" ? await marcadorDeFirma() : "";
  const arrancado = await lote.iniciar(loteEnEspera.value, firma, marcador);
  if (!arrancado) return;
  certificadoAbierto.value = false;
  loteEnEspera.value = null;
};

const resetToStart = () => {
  lote.reiniciar();
  certificadoAbierto.value = false;
  loteEnEspera.value = null;
  semillaArchivos.value = [];
  semillaDocumentos.value = [];
  permitirSubida.value = true;
  conFiltros.value = false;
  montaje.value += 1;
};

const openMultiSignerWithFiles = (files = [], opciones = {}) => {
  resetToStart();
  semillaArchivos.value = Array.from(files || []);
  semillaDocumentos.value = Array.isArray(opciones.documents) ? [...opciones.documents] : [];
  permitirSubida.value = opciones.allowManualUpload !== false;
  conFiltros.value = Boolean(opciones.enableDocumentFilters);
};

defineExpose({ openMultiSignerWithFiles, resetToStart });
</script>
