<script setup>
import { computed } from 'vue';
import AppButton from '@/shared/components/buttons/AppButton.vue';
import AppTag from '@/shared/components/data/AppTag.vue';
import PdfDropField from '@/shared/components/forms/PdfDropField.vue';
import {
  IconEye,
  IconPlayerPlayFilled,
  IconSignature,
  IconChecklist,
  IconCircleCheck,
  IconDownload,
  IconFileDescription,
  IconMessages,
  IconPaperclip,
} from '@tabler/icons-vue';

const UPLOAD_ACCEPT = [
  '.pdf', '.doc', '.docx', '.xls', '.xlsx',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
].join(',');

const props = defineProps({
  // { key, item, task }
  deliverable: { type: Object, required: true },
  // Bundle of pure helper functions defined in the parent (HomeView).
  helpers: { type: Object, required: true },
  processingFillItemId: { type: [Number, String, null], default: null },
  fillWorkflowSubmitting: { type: Boolean, default: false },
  isUploadingDeliverable: { type: Boolean, default: false },
});

const emit = defineEmits([
  'toggle', 'open', 'start', 'upload', 'sign',
  'approve', 'download', 'template', 'preview', 'chat',
]);

const h = props.helpers;

/* UNA sola evaluacion de la cascada por tarjeta. Antes el template llamaba siete veces a
   `getDeliverableCardTone` —una por cada campo de color que devolvia— y cada llamada rehacia
   las comprobaciones de negocio enteras. */
const estado = computed(() => h.getDeliverableCardState(props.deliverable.item));

// Click en el header o el cuerpo de la tarjeta abre el modal de detalle, EXCEPTO si el clic fue sobre un control
// interactivo (botones de acción, campo de subida, enlaces): esos conservan su propio comportamiento.
const onCardClick = (event) => {
  if (event.target.closest('button, input, label, a, .deliverable-inline-upload')) return;
  emit('open', props.deliverable);
};
</script>

<template>
  <article
    class="deasy-card group/card relative flex cursor-pointer flex-col overflow-hidden transition duration-200 hover:-translate-y-0.5 hover:shadow-[0_4px_8px_rgba(var(--elev-ink-rgb),0.06),0_16px_32px_-16px_rgba(var(--elev-ink-rgb),0.18)]"
    :class="`deasy-deliverable-card--${estado} deasy-deliverable-card__shell`"
    @click="onCardClick"
  >
    <span class="deasy-deliverable-card__accent absolute inset-x-0 top-0 h-1"></span>
    <div class="flex h-full flex-col p-4 pt-[1.3125rem]">
      <div class="flex min-w-0 flex-col gap-3">
        <div
          class="deasy-deliverable-card__header -mx-4 -mt-[1.3125rem] flex cursor-pointer items-start justify-between gap-3 border-b px-4 pb-3 pt-3.5"
          role="button"
          tabindex="0"
          aria-label="Abrir detalle del entregable"
          @keydown.enter.prevent="emit('open', deliverable)"
          @keydown.space.prevent="emit('open', deliverable)"
        >
          <div class="flex min-w-0 flex-1 flex-col gap-2">
            <div class="flex items-center gap-2">
              <span class="deasy-icon-box deasy-icon-box--sm deasy-deliverable-card__chip">
                <component :is="h.getDeliverableStateIcon(deliverable.item)" class="h-3.5 w-3.5" />
              </span>
              <span class="deasy-overline deasy-deliverable-card__label truncate">
                {{ h.getDeliverableUnitLabel(deliverable.item) || 'Unidad' }}
              </span>
              <span
                v-if="deliverable.item.attachment_count"
                class="inline-flex shrink-0 items-center gap-2 rounded-full bg-surface px-1.5 py-0.5 text-theme-xs font-bold text-muted"
                :title="`${deliverable.item.attachment_count} anexo(s)`"
              >
                <IconPaperclip class="h-3 w-3" />{{ deliverable.item.attachment_count }}
              </span>
            </div>
            <p class="m-0 line-clamp-2 text-sm font-semibold leading-snug text-strong" :title="deliverable.item.template_artifact_name">
              {{ deliverable.item.template_artifact_name || `Entregable #${deliverable.item.id}` }}
              <span v-if="deliverable.item.document_version" class="deasy-deliverable-card__label ml-0.5 whitespace-nowrap align-middle text-theme-xs font-bold">
                v{{ deliverable.item.document_version }}
              </span>
            </p>
            <p class="m-0 min-w-0 truncate text-theme-xs font-medium leading-snug text-muted">
              {{ h.getDeliverablePeriodLabel(deliverable.task) }}
            </p>
            <!-- EL «Para:» YA NO EXISTE (2026-08-23). Se leia de `task_items.target_person_id`, una
                 columna que decia a quien iba dirigido el documento SIN que nadie la validara. Se retiro:
                 el destinatario se deriva del FLUJO DE FIRMA —quien firma el recibido es quien recibe—.
                 La vista de los routed se rediseña para enseñar ese flujo; hasta entonces, la pastilla
                 marca el hueco en vez de dejar un dato en blanco. -->
            <p v-if="deliverable.item.item_mode === 'routed'" class="m-0 mt-0.5">
              <AppTag variant="neutral" dot>Recorrido · futura implementación</AppTag>
            </p>
          </div>
          <AppButton
            variant="plain"
            :class-name="['inline-flex shrink-0 items-center justify-center rounded-xl border bg-white transition-all hover:-translate-y-0.5 focus:outline-none focus:ring-4', h.getDeliverableHeaderActionTone(deliverable.item)].join(' ')"
            aria-label="Abrir detalle del entregable"
            title="Abrir detalle del entregable"
            @click.stop
            @click="emit('open', deliverable)" icon-only>
            <IconEye class="h-[1.15rem] w-[1.15rem]" />
          </AppButton>
        </div>
      </div>

      <div v-show="!h.isDeliverableCollapsed(deliverable.item)" class="mt-3 flex flex-col gap-3">
        <div v-if="h.getDeliverableSubject(deliverable.item).instructions" class="flex flex-col gap-2">
          <p class="deasy-overline">Instrucciones</p>
          <p class="m-0 line-clamp-3 whitespace-pre-line text-sm text-body">{{ h.getDeliverableSubject(deliverable.item).instructions }}</p>
        </div>
        <div v-if="h.getDeliverableProgress(deliverable.item)" class="flex flex-col gap-2">
          <div class="flex items-center justify-between gap-3">
            <p class="deasy-overline">{{ h.getDeliverableProgress(deliverable.item).label }}</p>
            <AppTag :variant="h.getDeliverableDueState(deliverable.item).variant" class-name="shrink-0">{{ h.getDeliverableDueState(deliverable.item).value }}</AppTag>
          </div>
          <p class="m-0 line-clamp-1 text-sm font-semibold leading-snug text-body">{{ h.getDeliverableCurrentResponsibility(deliverable.item).name }}</p>
          <div class="flex items-center gap-3">
            <div class="deasy-progress flex-1">
              <div class="deasy-progress__bar deasy-deliverable-card__accent" :style="{ width: `${h.getDeliverableProgress(deliverable.item).percent}%` }"></div>
            </div>
            <span class="shrink-0 text-theme-xs font-semibold text-muted">{{ h.getDeliverableProgress(deliverable.item).current }}/{{ h.getDeliverableProgress(deliverable.item).total }}</span>
          </div>
        </div>

        <div class="mt-auto grid grid-cols-[minmax(0,1fr)_auto] gap-3 border-t border-line pt-3">
          <button v-if="h.shouldShowStartDeliverable(deliverable.item)" type="button" class="group deasy-deliverable-action deasy-deliverable-action--start" :disabled="processingFillItemId === deliverable.item.id || !h.canStartDeliverableAction(deliverable.item)" @click="emit('start', deliverable.item)">
            <div class="deasy-icon-box deasy-icon-box--md deasy-deliverable-action__chip"><IconPlayerPlayFilled class="h-4.5 w-4.5" /></div>
            <div class="deasy-deliverable-action__label"><span class="deasy-rotulo">{{ processingFillItemId === deliverable.item.id ? 'Iniciando...' : 'Iniciar' }}</span></div>
          </button>
          <PdfDropField v-else-if="h.shouldShowUploadDeliverable(deliverable.item)" class="h-full" :input-id="`deliverable-upload-${deliverable.item.id}`" variant="inline" :disabled="!deliverable.item.actions?.can_upload_deliverable || isUploadingDeliverable" :action-text="h.getUploadActionLabel(deliverable.item)" :accept="UPLOAD_ACCEPT" @files-selected="emit('upload', { item: deliverable.item, files: $event })" />
          <button v-else-if="h.shouldShowSign(deliverable.item)" type="button" class="group deasy-deliverable-action deasy-deliverable-action--sign" :disabled="!deliverable.item.actions?.implemented?.sign" @click="emit('sign', deliverable.item)">
            <div class="deasy-icon-box deasy-icon-box--md deasy-deliverable-action__chip"><IconSignature class="h-4.5 w-4.5" /></div>
            <div class="deasy-deliverable-action__label"><span class="deasy-rotulo">Firmar</span></div>
          </button>
          <button v-else type="button" class="group deasy-deliverable-action deasy-deliverable-action--open" @click="emit('open', deliverable)">
            <div class="deasy-icon-box deasy-icon-box--md deasy-deliverable-action__chip"><IconChecklist class="h-4.5 w-4.5" /></div>
            <div class="deasy-deliverable-action__label"><span class="deasy-rotulo">Abrir</span></div>
          </button>

          <div class="flex h-full items-center justify-end gap-2">
            <AppButton v-if="!h.shouldShowStartDeliverable(deliverable.item) && h.canApproveFillRequestForPayload(deliverable.item)" variant="success-soft" :disabled="fillWorkflowSubmitting" :aria-label="h.getFillApproveActionLabelForPayload(deliverable.item)" @click="emit('approve', deliverable.item)" icon-only><IconCircleCheck class="h-[1.15rem] w-[1.15rem]" /></AppButton>
            <AppButton v-else-if="!h.shouldShowStartDeliverable(deliverable.item) && h.getDeliverableSubject(deliverable.item).preloadFilePath" variant="info-soft" aria-label="Descargar PDF" @click="emit('download', deliverable.item)" icon-only><IconDownload class="h-[1.15rem] w-[1.15rem]" /></AppButton>
            <AppButton v-else-if="!h.shouldShowStartDeliverable(deliverable.item) && h.shouldShowTemplateDownload(deliverable.item)" variant="info-soft" aria-label="Descargar plantilla" @click="emit('template', deliverable.item)" icon-only><IconFileDescription class="h-[1.15rem] w-[1.15rem]" /></AppButton>
            <AppButton v-if="!h.shouldShowStartDeliverable(deliverable.item) && h.getDeliverableSubject(deliverable.item).preloadPdfPath" variant="info-soft" aria-label="Ver PDF" @click="emit('preview', deliverable.item)" icon-only><IconEye class="h-[1.15rem] w-[1.15rem]" /></AppButton>
            <AppButton variant="plain" :class-name="['group inline-flex rounded-xl border bg-white transition-all hover:-translate-y-0.5 focus:outline-none focus:ring-4', h.getDeliverableHeaderActionTone(deliverable.item)].join(' ')" :disabled="!deliverable.item.actions?.can_open_process_chat" aria-label="Abrir chat" @click="emit('chat', deliverable.item)" icon-only><IconMessages class="h-[1.3rem] w-[1.3rem]" /></AppButton>
          </div>
        </div>
      </div>
    </div>
  </article>
</template>
