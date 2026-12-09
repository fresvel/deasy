<template>
<div v-if="fillWorkflowState.subject" class="flex flex-col gap-6">
  <section class="deasy-card p-4 flex flex-col gap-4">
    <h3 class="deasy-title deasy-title--section">Recorrido</h3>

    <!-- UNA SOLA LÍNEA DE PASOS (F36.P5.T6): primero los de entrega y después los de firma, en el
         orden en que ocurren. Era «Entrega» y «Firmas», dos pestañas con dos rejillas. -->
    <div v-if="pasosEntrega.length || pasosFirma.length" class="deasy-recorrido-linea">
      <div
        v-for="step in pasosEntrega"
        :key="`entrega-${step.id}-${step.turno_id || 'na'}`"
        class="deasy-flow-step"
        :class="`deasy-flow-step--${getFillStepTono(step, pasoActualEntrega)}`"
      >
        <div class="deasy-flow-step__accent"></div>
        <div class="flex flex-wrap justify-between items-start gap-3 pt-1">
          <div class="flex items-center gap-2">
            <span class="deasy-icon-box deasy-icon-box--md deasy-icon-box--neutral">{{ step.step_order }}</span>
            <div class="flex flex-col gap-2">
              <strong class="text-sm font-bold text-strong">Paso {{ step.step_order }}</strong>
              <span class="deasy-overline">Entrega</span>
            </div>
          </div>
          <div class="flex flex-wrap gap-2 justify-end">
            <AppTag :variant="tonoRecorrido(step.estado)">{{ etiquetaRecorrido(step.estado) }}</AppTag>
            <AppTag v-if="pasoActualEntrega === step.step_order" variant="accent">Actual</AppTag>
          </div>
        </div>
        <div class="mt-3 flex flex-col gap-2">
          <p class="deasy-overline">Responsable</p>
          <p class="mt-0.5 text-sm font-semibold text-body m-0 leading-snug">{{ step.display_label }}</p>
        </div>
        <div v-if="step.response_note" class="deasy-card mt-2 px-3 py-2">
          <p class="deasy-overline">Nota</p>
          <p class="mt-0.5 mb-0 text-xs font-medium text-icon">{{ step.response_note }}</p>
        </div>
      </div>

      <div
        v-for="step in pasosFirma"
        :key="`firma-${step.id || step.step_order}`"
        class="deasy-flow-step"
        :class="`deasy-flow-step--${tonoPasoFirma(estadoFirma(step))}`"
      >
        <div class="deasy-flow-step__accent"></div>
        <div class="flex flex-wrap justify-between items-start gap-3 pt-1">
          <div class="flex items-center gap-2">
            <span class="deasy-icon-box deasy-icon-box--md deasy-icon-box--neutral">{{ step.step_order || '—' }}</span>
            <div class="flex flex-col gap-2">
              <strong class="text-sm font-bold text-strong">Paso {{ step.step_order || '—' }}</strong>
              <span class="deasy-overline">Firma</span>
            </div>
          </div>
          <div class="flex flex-wrap gap-2 justify-end">
            <AppTag :variant="tonoPasoFirma(estadoFirma(step))">{{ getSignatureStepStatusLabel(estadoFirma(step)) }}</AppTag>
            <AppTag :variant="step.assignees?.length ? 'success' : 'warning'">
              {{ step.assignees?.length ? `${step.assignees.length} firmante(s)` : 'Sin responsables' }}
            </AppTag>
          </div>
        </div>
        <div class="mt-3 flex flex-col gap-2">
          <p class="deasy-overline">Firmante</p>
          <p class="mt-0.5 text-sm font-semibold text-body m-0 leading-snug">
            {{ getSignatureStepAssignedSummary(step, signatureFlowState.snapshot.turnos) }}
          </p>
        </div>
      </div>
    </div>
    <AppEmpty v-else-if="!mostrarFirmas || signatureFlowState.snapshot">
      Este entregable todavía no tiene una secuencia de pasos visible.
    </AppEmpty>

    <!-- La parte de la firma: sin acceso, cargando o sin pasos todavía. Quien participa en el
         entregable lee su recorrido de firma aunque aún no se haya abierto (F36.P5.T12); un 403, si
         llegara, se dice como «Sin acceso», no como error (F36.P5.T5). -->
    <template v-if="mostrarFirmas">
      <AppEmpty v-if="signatureFlowState.loading">
        Consultando la secuencia de firmas...
      </AppEmpty>
      <AppEmpty v-else-if="signatureFlowState.sinAcceso" :icon="IconLock" title="Sin acceso">
        {{ signatureFlowState.error }}
      </AppEmpty>
      <AppAlert v-else-if="signatureFlowState.error">
        {{ signatureFlowState.error }}
      </AppAlert>
      <p v-else-if="signatureFlowState.snapshot && !pasosFirma.length" class="m-0 text-sm text-muted">
        Aún no hay pasos de firma: el recorrido de firma se genera al completarse la entrega del documento.
      </p>
    </template>
  </section>

  <DeliverableObservations
    :observations="fillObservations"
    :loading="observationsLoading"
    :can-add="observationsCanAdd"
    :submitting="submittingObservation"
    :resolving-id="resolvingObservationId"
    phase="review"
    title="Observaciones de entrega"
    subtitle="Devoluciones, rechazos y notas de revisión del entregable."
    empty-text="Sin observaciones de entrega."
    @add="$emit('add-observation', $event)"
    @resolve="$emit('resolve-observation', $event)"
  />

  <DeliverableObservations
    v-if="signatureFlowState.snapshot"
    :observations="signatureObservations"
    :loading="observationsLoading"
    :can-add="observationsCanAdd"
    :submitting="submittingObservation"
    :resolving-id="resolvingObservationId"
    phase="signature"
    title="Observaciones de firma"
    subtitle="Notas, devoluciones y rechazos del recorrido de firma."
    empty-text="Sin observaciones de firma."
    @add="$emit('add-observation', $event)"
    @resolve="$emit('resolve-observation', $event)"
  />
</div>
</template>

<script setup>
// Pestaña RECORRIDO del modal de detalle (F36.P5.T6): junta lo que eran las pestañas «Entrega» y
// «Firmas». Una sola línea de pasos, la entrega y después la firma, y las observaciones de cada
// tramo. Los datos (observaciones y recorrido de firma) los pide HomeView al abrir esta pestaña,
// no al abrir el detalle. Componente PRESENTACIONAL.
import { computed } from 'vue';
import { IconLock } from '@tabler/icons-vue';
import AppEmpty from '@/shared/components/feedback/AppEmpty.vue';
import AppAlert from '@/shared/components/feedback/AppAlert.vue';
import AppTag from '@/shared/components/data/AppTag.vue';
import DeliverableObservations from '@/modules/home/components/DeliverableObservations.vue';
import {
  getFillStepTono,
  getSignatureStepStatusCode,
  getSignatureStepStatusLabel,
} from '@/modules/home/views/homeView.helpers.js';
import { tonoRecorrido, etiquetaRecorrido, tonoPasoFirma } from '@/shared/utils/estadoTono.js';

const props = defineProps({
  fillWorkflowState: { type: Object, required: true },
  signatureFlowState: { type: Object, required: true },
  // Si el entregable tiene un tramo de firma que esta persona puede consultar.
  mostrarFirmas: { type: Boolean, default: false },
  fillObservations: { type: Array, default: () => [] },
  signatureObservations: { type: Array, default: () => [] },
  observationsLoading: { type: Boolean, default: false },
  observationsCanAdd: { type: Boolean, default: false },
  submittingObservation: { type: Boolean, default: false },
  resolvingObservationId: { type: [Number, String], default: null },
  getCurrentSignatureStepOrder: { type: Function, required: true },
  getSignatureStepAssignedSummary: { type: Function, required: true },
});

defineEmits(['add-observation', 'resolve-observation']);

const pasosEntrega = computed(() => props.fillWorkflowState.subject?.workflow?.pasos_entrega || []);
const pasoActualEntrega = computed(() => props.fillWorkflowState.subject?.workflow?.recorrido_entrega?.paso_actual);
const pasosFirma = computed(() => (props.mostrarFirmas && props.signatureFlowState.snapshot?.pasos) || []);
const estadoFirma = (step) => {
  const snapshot = props.signatureFlowState.snapshot;
  return getSignatureStepStatusCode(step, snapshot?.turnos, props.getCurrentSignatureStepOrder(snapshot));
};
</script>
