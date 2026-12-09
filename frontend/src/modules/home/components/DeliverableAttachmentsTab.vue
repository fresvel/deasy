<template>
<div class="flex flex-col gap-4">
  <section class="deasy-card p-4">
    <div class="flex flex-col gap-2">
      <h3 class="deasy-title deasy-title--section">Anexos del entregable</h3>
      <p class="m-0 text-xs font-medium text-muted">Archivos auxiliares (evidencias, soportes) adicionales al documento principal.</p>
    </div>

    <!-- EMPIEZA SÓLO CON LA ZONA DE SOLTAR (F36.P5.T7). Antes el tipo y el botón «Agregar anexo»
         estaban siempre a la vista, y elegir el archivo lo subía en el acto con el tipo que hubiera
         puesto: había que acordarse de elegir el tipo ANTES que el archivo. Ahora el archivo se
         elige primero, queda a la vista con su nombre, y sólo entonces aparecen el tipo y el botón
         que lo sube. -->
    <PdfDropField
      v-if="!soloLectura"
      class="mt-4"
      accept=""
      action-text="Arrastra o elige el archivo"
      help-text="Cualquier archivo: una evidencia, un soporte o la fuente del documento."
      input-id="deliverable-attachment-file"
      :selected-file="archivo"
      :disabled="attachmentsState.uploading"
      @files-selected="archivo = $event[0] || null"
      @clear="archivo = null"
    />
    <div v-if="archivo && !soloLectura" class="mt-3 flex flex-wrap items-end gap-3">
      <label class="flex flex-col gap-2">
        <span class="deasy-form-label">Tipo</span>
        <select v-model="attachmentUploadKind" class="deasy-control deasy-control--select">
          <option v-for="(rotulo, clave) in attachmentKindLabels" :key="clave" :value="clave">{{ rotulo }}</option>
        </select>
      </label>
      <AppButton variant="primary-outline" :disabled="attachmentsState.uploading" @click="subir">
        <IconUpload class="h-4 w-4" />
        <span>{{ attachmentsState.uploading ? 'Subiendo...' : 'Agregar anexo' }}</span>
      </AppButton>
    </div>

    <AppAlert class="mt-3" v-if="attachmentsState.error">{{ attachmentsState.error }}</AppAlert>

    <AppEmpty v-if="attachmentsState.loading" :icon="false" class="mt-4 animate-pulse">Cargando anexos...</AppEmpty>
    <ul v-else-if="attachmentsState.items.length" class="mt-4 flex flex-col gap-2">
      <li
        v-for="attachment in attachmentsState.items"
        :key="`attachment-${attachment.id}`"
        class="deasy-card flex items-center gap-3 px-3 py-2.5"
      >
        <span class="deasy-icon-box deasy-icon-box--md deasy-icon-box--neutral"><IconFileDescription class="h-4.5 w-4.5" /></span>
        <div class="min-w-0 flex-1">
          <p class="m-0 truncate text-sm font-semibold text-strong" :title="attachment.file_name">{{ attachment.file_name }}</p>
          <p class="m-0 mt-0.5 flex items-center gap-2 text-theme-xs font-medium text-muted">
            <span class="rounded bg-brand-50 px-1.5 py-0.5 font-semibold text-primary">{{ attachmentKindLabels[attachment.kind] || attachment.kind }}</span>
            <span v-if="formatAttachmentSize(attachment.size_bytes)">{{ formatAttachmentSize(attachment.size_bytes) }}</span>
            <span v-if="attachment.description" class="truncate">· {{ attachment.description }}</span>
          </p>
        </div>
        <AppButton variant="info-soft" icon-only title="Descargar anexo" aria-label="Descargar anexo" @click="handleAttachmentDownload(attachment)"><IconDownload class="h-5 w-5" /></AppButton>
        <AppDeleteButton v-if="!soloLectura" label="Eliminar anexo" @click="handleAttachmentDelete(attachment)" />
      </li>
    </ul>
    <AppEmpty v-else-if="soloLectura" :icon="false" class="mt-4">Este documento no tiene anexos.</AppEmpty>
  </section>
</div>
</template>

<script setup>
import AppEmpty from "@/shared/components/feedback/AppEmpty.vue";
// Pestaña ANEXOS del modal de detalle del entregable: subir, listar, descargar y borrar
// archivos auxiliares (evidencias, soportes) del documento principal.
// Extraída de HomeView.vue en la Fase C. La subida, la lista y el borrado siguen en HomeView; aquí
// sólo vive el archivo ELEGIDO y todavía no subido, que es estado de esta pestaña y de nadie más.
//
// formatAttachmentSize se importa del módulo de helpers, no se recibe.
import { ref } from 'vue';
import AppButton from "@/shared/components/buttons/AppButton.vue";
import PdfDropField from "@/shared/components/forms/PdfDropField.vue";
import AppDeleteButton from "@/shared/components/buttons/AppDeleteButton.vue";
import { IconUpload, IconDownload, IconFileDescription } from '@tabler/icons-vue';
import { formatAttachmentSize } from '@/modules/home/views/homeView.helpers.js';
import AppAlert from "@/shared/components/feedback/AppAlert.vue";

const attachmentUploadKind = defineModel('attachmentUploadKind', { type: String, default: 'annex' });

const props = defineProps({
  attachmentsState: { type: Object, required: true },
  attachmentKindLabels: { type: Object, required: true },
  handleAttachmentUpload: { type: Function, required: true },
  handleAttachmentDownload: { type: Function, required: true },
  handleAttachmentDelete: { type: Function, required: true },
  // El archivo de lo cerrado (D-57): se ven y se descargan, no se suben ni se borran.
  soloLectura: { type: Boolean, default: false },
});

const archivo = ref(null);

// El archivo se suelta sólo si la subida salió bien: si falla, sigue elegido para reintentar.
const subir = async () => {
  if (!archivo.value) return;
  if (await props.handleAttachmentUpload(archivo.value)) archivo.value = null;
};
</script>
