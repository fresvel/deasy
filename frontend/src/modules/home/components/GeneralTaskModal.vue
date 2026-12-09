<template>
<AppModalShell
  ref="shellRef"
  labelled-by="general-task-modal-title"
  :title="generalTaskModalTitle"
  size="lg"
  content-class="shadow border-0"
  body-class="pt-4"
>
  <div class="flex flex-col gap-6">
    <p class="m-0 text-sm font-medium text-muted">
      {{ generalTaskForm.trazarTaskItemId
        ? 'Antes de empezar, traza el recorrido de este entregable: quién lo elabora y quién lo firma. Al confirmar, el entregable se inicia.'
        : generalTaskForm.recorrido === 'libre'
        ? 'Crea un documento de este tipo y traza su recorrido: quién lo elabora y quién lo firma.'
        : (generalTaskForm.recorrido === 'fijo'
          ? 'Crea otra entrega de esta obligación. La plantilla y el recorrido de entrega y de firma ya están configurados; sólo le pones una etiqueta para distinguirla.'
          : (generalTaskForm.sourceTaskItemId
            ? 'Encarga algo a otra persona desde esta tarjeta. Define quién lo elabora y quién lo firma: lo verás en «Enviados» de la bandeja «Encargo».'
            : 'Encarga algo a otra persona (o a ti). Define quién lo elabora y quién lo firma: lo verás en «Enviados» de la bandeja «Encargo».')) }}
    </p>

    <div v-if="generalTaskForm.templateName" class="flex flex-wrap items-center gap-2">
      <AppTag :variant="generalTaskForm.recorrido === 'libre' ? 'info' : 'success'">{{ generalTaskForm.templateName }}</AppTag>
      <AppTag variant="neutral">{{ generalTaskForm.recorrido === 'libre' ? 'Recorrido libre' : 'Una de varias entregas' }}</AppTag>
    </div>

    <AppAlert v-if="generalTaskError">{{ generalTaskError }}</AppAlert>

    <!-- Los pasos, en secuencia. Con un solo paso (la otra entrega de una obligación: sólo «Documento») no se pinta. -->
    <AppPasos v-if="conPasos" v-model="pasoActual" :pasos="pasos" />

    <!-- Documento -->
    <section v-show="pasoActual === 'documento'" class="deasy-card flex flex-col gap-3 p-4">
      <div v-if="!conPasos" class="flex items-center gap-2">
        <span class="deasy-icon-box deasy-icon-box--sm deasy-icon-box--primary"><IconFileDescription class="h-4 w-4" /></span>
        <h6 class="deasy-title deasy-title--section">Documento</h6>
      </div>
      <label class="flex flex-col gap-2">
        <span class="deasy-form-label">{{ generalTaskForm.recorrido ? 'Etiqueta *' : 'Título *' }}</span>
        <input v-model="generalTaskForm.title" type="text" maxlength="180" :placeholder="generalTaskForm.recorrido === 'fijo' ? 'Ej. Requerimiento docente — Prof. Pérez' : (generalTaskForm.recorrido === 'libre' ? 'Ej. Préstamo del laboratorio para el lunes' : 'Ej. Informe del evento de bienvenida')" class="deasy-control" />
      </label>
      <!-- La plantilla del encargo (F25.P3.T10, D-50): ninguna, un archivo que se sube ahora —de él
           nace una plantilla propia—, una de las que la persona ya subió o, colgado de una tarea, una
           de recorrido libre de su proceso. Caminos excluyentes. -->
      <div v-if="ofrecePlantilla" class="flex flex-col gap-2">
        <span class="deasy-form-label">Plantilla</span>
        <div class="deasy-section-nav-group self-start">
          <button
            v-for="camino in caminosDePlantilla"
            :key="camino.key"
            type="button"
            class="deasy-section-nav"
            :class="{ 'deasy-section-nav--active': generalTaskForm.plantillaModo === camino.key }"
            :aria-pressed="generalTaskForm.plantillaModo === camino.key"
            @click="elegirCaminoDePlantilla(camino.key)"
          >{{ camino.label }}</button>
        </div>
        <PdfDropField
          v-if="generalTaskForm.plantillaModo === 'subir'"
          action-text="Arrastra o elige el archivo"
          help-text="PDF, Word (.docx), Excel (.xlsx) o PowerPoint (.pptx). Queda guardada como plantilla tuya."
          :accept="ACCEPT_DE_PLANTILLA"
          :selected-file="generalTaskForm.plantillaArchivo"
          input-id="general-task-plantilla-archivo"
          @files-selected="recibirArchivoDePlantilla"
          @clear="generalTaskForm.plantillaArchivo = null"
        />
        <select
          v-else-if="generalTaskForm.plantillaModo === 'propia'"
          v-model="generalTaskForm.plantillaEdicionId"
          aria-label="Plantilla propia"
          class="deasy-control deasy-control--select"
        >
          <option :value="null" disabled>Elige una de tus plantillas…</option>
          <option v-for="plantilla in misPlantillas" :key="plantilla.edicion_id" :value="plantilla.edicion_id">{{ rotulosDeMisPlantillas.get(plantilla.edicion_id) }}</option>
        </select>
        <select
          v-else-if="generalTaskForm.plantillaModo === 'proceso'"
          v-model="generalTaskForm.plantillaVinculoId"
          aria-label="Plantilla del proceso"
          class="deasy-control deasy-control--select"
        >
          <option :value="null" disabled>Elige una plantilla del proceso…</option>
          <option v-for="plantilla in plantillasDelProceso" :key="plantilla.vinculo_id" :value="plantilla.vinculo_id">{{ plantilla.nombre }}</option>
        </select>
        <span v-if="plantillaError" class="text-theme-xs font-medium text-danger">{{ plantillaError }}</span>
        <span v-else class="text-theme-xs text-muted">{{ ayudaDePlantilla }}</span>
      </div>
      <label v-if="!generalTaskForm.recorrido" class="flex flex-col gap-2">
        <span class="deasy-form-label">{{ conPlantilla ? 'Instrucciones' : 'Instrucciones *' }}</span>
        <textarea v-model="generalTaskForm.description" rows="3" maxlength="2000" placeholder="Qué documento pides y qué debe contener…" class="deasy-control deasy-control--textarea"></textarea>
        <span class="text-theme-xs text-muted">{{ conPlantilla ? 'Opcionales: el encargo ya lleva su plantilla.' : 'Es lo que leerá quien reciba el encargo.' }}</span>
      </label>
    </section>

    <!-- Flujo del envío -->
    <section v-if="isSendFlowModal" v-show="pasoActual === 'recorrido'" class="deasy-card flex flex-col gap-3 p-4">
      <div v-if="!conPasos" class="flex items-center gap-2">
        <span class="deasy-icon-box deasy-icon-box--sm deasy-icon-box--primary"><IconSend class="h-4 w-4" /></span>
        <h6 class="deasy-title deasy-title--section">{{ generalTaskForm.trazarTaskItemId ? 'Recorrido' : 'Recorrido del envío' }}</h6>
      </div>
      <p class="m-0 text-xs font-medium text-muted">Quién elabora el documento y quién lo firma (en orden).</p>

      <div class="deasy-card p-3">
        <div class="flex items-center justify-between">
          <span class="deasy-overline">Elabora (entrega) *</span>
          <button type="button" class="deasy-inline-action deasy-inline-action--primary" @click="openFlowPicker('entrega')">+ Agregar</button>
        </div>
        <ul class="mt-2 flex flex-wrap gap-2 list-none m-0 p-0">
          <li v-for="(p, i) in flowEntrega" :key="`e-${i}`" class="inline-flex items-center gap-2 rounded-full border border-line bg-white px-3 py-1 text-sm font-medium text-body">
            <span class="text-theme-xs font-bold text-muted">{{ i + 1 }}</span>{{ p.label }}
            <button type="button" class="deasy-chip-remove" @click="removeFromEntrega(i)">×</button>
          </li>
          <li v-if="!flowEntrega.length" class="text-xs text-muted">Nadie asignado.</li>
        </ul>
      </div>

      <div class="deasy-card p-3">
        <div class="flex items-center justify-between">
          <span class="deasy-overline">Firma (pasos en orden)</span>
          <button type="button" class="deasy-inline-action deasy-inline-action--primary" @click="openFlowPicker('firma:new')">+ Agregar paso</button>
        </div>
        <div v-for="(step, si) in flowFirma" :key="`fs-${si}`" class="mt-2 deasy-card p-2">
          <div class="flex items-center justify-between gap-2">
            <span class="deasy-overline">Paso {{ si + 1 }}</span>
            <!-- Aquí salían, sólo cuando el paso tenía más de un firmante, un selector de aprobación
                 («Firman todas» / «Cualquiera» / «Mínimo») y su número. El cupo se retiró el 2026-10-09
                 (§10 del plan): «Cualquiera» cerraba el paso con una firma y dejaba los turnos hermanos
                 ABIERTOS e inoperables. Firman todos los del paso. -->
            <div class="flex items-center gap-2">
              <button type="button" class="deasy-inline-action deasy-inline-action--danger" @click="removeFirmaStep(si)">Quitar</button>
            </div>
          </div>
          <ul class="mt-1.5 flex flex-wrap gap-2 list-none m-0 p-0">
            <li v-for="(sg, gi) in step.signers" :key="`sg-${si}-${gi}`" class="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1 text-sm font-medium text-body">
              {{ sg.label }}
              <button type="button" class="deasy-chip-remove" @click="removeSignerFromStep(si, gi)">×</button>
            </li>
          </ul>
          <button type="button" class="deasy-inline-action deasy-inline-action--primary mt-1.5" @click="openFlowPicker(`firma:${si}`)">+ Añadir firmante a este paso</button>
        </div>
        <p v-if="!flowFirma.length" class="m-0 mt-2 text-xs text-muted">Sin firma. Usa “+ Agregar paso” si el documento debe firmarse.</p>
      </div>

      <div v-if="flowPickerTarget" class="flex flex-col gap-2 rounded-xl border border-brand-200 bg-brand-50/40 p-3">
        <p class="m-0 text-theme-xs font-semibold text-primary">
          {{ flowPickerTarget === 'entrega' ? 'Quién elabora' : (flowPickerTarget === 'firma:new' ? 'Nuevo paso de firma' : 'Añadir firmante al paso') }}
        </p>
        <div class="deasy-section-nav-group self-start">
          <button type="button" class="deasy-section-nav" :class="{ 'deasy-section-nav--active': flowPickerMode === 'person' }" @click="flowPickerMode = 'person'">Persona</button>
          <button type="button" class="deasy-section-nav" :class="{ 'deasy-section-nav--active': flowPickerMode === 'cargo' }" @click="flowPickerMode = 'cargo'">Por cargo</button>
        </div>

        <div v-if="flowPickerMode === 'person'" class="relative flex flex-col gap-2">
          <input v-model="recipientQuery" type="text" aria-label="Buscar persona por nombre, cédula o correo" placeholder="Busca por nombre, cédula o correo…" class="deasy-control" @input="searchRecipients" />
          <ul v-if="recipientResults.length" class="absolute top-full left-0 right-0 z-(--z-capa-base) mt-1 max-h-56 overflow-auto deasy-card shadow-lg list-none m-0 p-1">
            <li v-for="person in recipientResults" :key="`fp-${person.id}`">
              <button type="button" class="deasy-option" @click="addFlowPerson(person)">
                {{ person.full_name }}
                <span class="text-xs text-muted">· {{ person.cedula || person.email || '' }}</span>
              </button>
            </li>
          </ul>
          <p v-else-if="recipientSearching" class="m-0 text-xs text-muted">Buscando…</p>
        </div>

        <div v-else class="flex flex-col gap-2">
          <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <select v-model="flowCargoForm.cargoId" aria-label="Cargo" class="deasy-control deasy-control--select">
              <option :value="null" disabled>Cargo…</option>
              <option v-for="c in flowCatalog.cargos" :key="`c-${c.id}`" :value="c.id">{{ c.name }}</option>
            </select>
            <select v-model="flowCargoForm.unitId" aria-label="Unidad" class="deasy-control deasy-control--select">
              <option :value="null">Todas las unidades</option>
              <option v-for="u in flowCatalog.units" :key="`u-${u.id}`" :value="u.id">{{ u.name }}</option>
            </select>
          </div>
          <AppButton variant="primary-outline" class-name="self-start" :disabled="!flowCargoForm.cargoId" @click="addFlowCargo">Agregar</AppButton>
        </div>
      </div>
    </section>

    <!-- Destino y plazo -->
    <section v-if="isSendFlowModal" v-show="pasoActual === 'destino'" class="deasy-card flex flex-col gap-3 p-4">
      <div v-if="!conPasos" class="flex items-center gap-2">
        <span class="deasy-icon-box deasy-icon-box--sm deasy-icon-box--primary"><IconBuildingMonument class="h-4 w-4" /></span>
        <h6 class="deasy-title deasy-title--section">Destino y plazo</h6>
      </div>
      <!-- Unidad emisora: solo se elige cuando el usuario pertenece a más de una. -->
      <label v-if="showSenderUnitSelect" class="flex flex-col gap-2">
        <span class="deasy-form-label">Unidad emisora *</span>
        <select v-model="generalTaskForm.unitId" class="deasy-control deasy-control--select">
          <option :value="null" disabled>Selecciona una unidad</option>
          <option v-for="unit in senderUnits" :key="unit.id" :value="unit.id">{{ unit.name }}</option>
        </select>
      </label>
      <!-- Las dos fechas del encargo (F36.P3.T9), en un mismo bloque: son suyas, no de un periodo. -->
      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label class="flex flex-col gap-2">
          <span class="deasy-form-label">Fecha de inicio</span>
          <input v-model="generalTaskForm.startDate" type="date" class="deasy-control" />
        </label>
        <label class="flex flex-col gap-2">
          <span class="deasy-form-label">Fecha de vencimiento</span>
          <input
            v-model="generalTaskForm.endDate"
            type="date"
            class="deasy-control"
            :min="generalTaskForm.startDate || undefined"
            :aria-invalid="fechasError ? 'true' : undefined"
          />
        </label>
      </div>
      <p v-if="fechasError" class="m-0 text-theme-xs font-medium text-danger">{{ fechasError }}</p>
      <p v-else class="m-0 text-theme-xs font-medium text-muted">
        Se emite<template v-if="senderUnitName"> desde <strong class="font-semibold text-muted">{{ senderUnitName }}</strong></template>. El vencimiento es opcional: sin él, queda sin fecha límite.
      </p>
    </section>
  </div>
  <template #footer>
    <AppButton variant="danger-outline" data-modal-dismiss>Cancelar</AppButton>
    <AppButton v-if="conPasos && indicePaso > 0" variant="neutral-outline" @click="irAlPaso(-1)">← Anterior</AppButton>
    <AppButton v-if="conPasos && !esUltimoPaso" variant="primary-outline" @click="irAlPaso(1)">Siguiente →</AppButton>
    <AppButton v-if="esUltimoPaso" variant="primary-outline" :disabled="generalTaskSubmitting || !documentoCompleto || Boolean(fechasError)" @click="$emit('submit')">
      {{ generalTaskForm.trazarTaskItemId
        ? (generalTaskSubmitting ? 'Iniciando…' : 'Iniciar')
        : generalTaskSubmitting
        ? 'Creando…'
        : (generalTaskForm.recorrido === 'libre'
          ? 'Enviar'
          : (generalTaskForm.recorrido === 'fijo' ? 'Crear entrega' : 'Encargar')) }}
    </AppButton>
  </template>
</AppModalShell>
</template>

<script setup>
// Modal «Encargar» (y «Nuevo: …» de una bandeja / «Nueva entrega»): formulario + flow-builder del recorrido
// libre + buscador de destinatarios. Es el MISMO formulario desde la bandeja «Encargo» y desde el
// detalle de una tarjeta (D-50, F36.P4.T1): de qué cuelga lo trae `generalTaskForm.sourceTaskId`.
// Extraido de HomeView.vue en la Fase C (paso 2). La LOGICA vive en el composable
// useGeneralTask (paso 1); este componente es PRESENTACIONAL.
//
// El AppModalShell se queda AQUI y su ref (que controla el show/hide via Bootstrap) se recibe
// como prop `modalRef` y se enlaza con :ref, para que useGeneralTask (en HomeView) siga abriendo
// y cerrando el modal sin cambios. Los objetos reactivos (generalTaskForm, flowCargoForm, pasos
// de flowFirma) se pasan como props y sus campos se v-modelan por mutacion anidada (reactivo en
// Vue). Los dos v-model de PRIMITIVOS (recipientQuery, flowPickerMode) usan defineModel.
import AppModalShell from '@/shared/components/modals/AppModalShell.vue';
import AppButton from '@/shared/components/buttons/AppButton.vue';
import AppTag from '@/shared/components/data/AppTag.vue';
import { computed, ref, watch } from 'vue';
import { IconFileDescription, IconBuildingMonument, IconSend } from '@tabler/icons-vue';
import AppPasos from '@/shared/components/layout/AppPasos.vue';
import AppAlert from "@/shared/components/feedback/AppAlert.vue";
import PdfDropField from '@/shared/components/forms/PdfDropField.vue';
import {
  ACCEPT_DE_PLANTILLA,
  esArchivoDePlantilla,
  rotulosDePlantillas,
  tienePlantilla,
} from '@/modules/home/composables/plantillaDelEncargo.js';
import { errorDeFechas } from '@/modules/home/composables/fechasDelEncargo.js';

const recipientQuery = defineModel('recipientQuery', { type: String, default: '' });
const flowPickerMode = defineModel('flowPickerMode', { type: String, default: 'person' });
const generalTaskForm = defineModel('generalTaskForm', { type: Object, required: true });
const flowCargoForm = defineModel('flowCargoForm', { type: Object, required: true });

const props = defineProps({
  generalTaskModalTitle: { type: String, default: '' },
  generalTaskError: { type: String, default: '' },
  generalTaskSubmitting: { type: Boolean, default: false },
  // Las plantillas propias que el encargo ofrece reutilizar: [{ edicion_id, nombre, formatos, creada_en }]
  misPlantillas: { type: Array, default: () => [] },
  // Las de recorrido libre del proceso de la tarea de la que cuelga: [{ vinculo_id, nombre }]
  plantillasDelProceso: { type: Array, default: () => [] },
  flowEntrega: { type: Array, default: () => [] },
  flowFirma: { type: Array, default: () => [] },
  flowPickerTarget: { type: [String, null], default: null },
  flowCatalog: { type: Object, default: () => ({ units: [], cargos: [] }) },
  recipientResults: { type: Array, default: () => [] },
  recipientSearching: { type: Boolean, default: false },
  senderUnits: { type: Array, default: () => [] },
  showSenderUnitSelect: { type: Boolean, default: false },
  senderUnitName: { type: String, default: '' },
  isSendFlowModal: { type: Boolean, default: false },
  openFlowPicker: { type: Function, required: true },
  addFlowPerson: { type: Function, required: true },
  addFlowCargo: { type: Function, required: true },
  removeFromEntrega: { type: Function, required: true },
  removeFirmaStep: { type: Function, required: true },
  removeSignerFromStep: { type: Function, required: true },
  searchRecipients: { type: Function, required: true },
});

defineEmits(['submit']);

// El show/hide del modal lo gobierna useGeneralTask (en HomeView) via el `.el` del
// AppModalShell. Se expone aqui para que el padre, con ref en <GeneralTaskModal>, lo alcance.
// LOS PASOS, EN SECUENCIA (pedido del dueño el 2026-12-03): Documento → Recorrido → Destino y
// plazo, con el indicador numerado compartido (`AppPasos`). Qué pasos
// hay lo dicen las mismas condiciones que antes decidían qué secciones se pintaban; ninguno se
// bloquea, porque el orden ayuda a llenar pero no hay dato de un paso que dependa del anterior.
const pasoActual = ref('documento');

// LA PLANTILLA DEL ENCARGO. Se ofrece siempre que el formulario no llegue ya con su vínculo
// (`recorrido`): el papel se elige igual cuelgue de donde cuelgue. «Una de las mías» y «Una del
// proceso» aparecen cuando hay alguna.
const ofrecePlantilla = computed(() => !generalTaskForm.value?.recorrido);
const rotulosDeMisPlantillas = computed(() => rotulosDePlantillas(props.misPlantillas));
const conPlantilla = computed(() => ofrecePlantilla.value && tienePlantilla(generalTaskForm.value));
const caminosDePlantilla = computed(() => [
  { key: 'ninguna', label: 'Sin plantilla' },
  { key: 'subir', label: 'Subir un archivo' },
  ...(props.misPlantillas.length ? [{ key: 'propia', label: 'Una de las mías' }] : []),
  ...(props.plantillasDelProceso.length ? [{ key: 'proceso', label: 'Una del proceso' }] : []),
]);
const AYUDA_DE_PLANTILLA = {
  ninguna: 'Sin plantilla, quien reciba el encargo parte de tus instrucciones.',
  subir: 'El archivo queda guardado como plantilla tuya, para volver a usarla.',
  propia: 'Las que subiste en encargos anteriores.',
  proceso: 'Las plantillas de recorrido libre del proceso de esta tarea.',
};
const ayudaDePlantilla = computed(() => AYUDA_DE_PLANTILLA[generalTaskForm.value?.plantillaModo] || AYUDA_DE_PLANTILLA.ninguna);
const plantillaError = ref('');
const elegirCaminoDePlantilla = (camino) => {
  plantillaError.value = '';
  generalTaskForm.value.plantillaModo = camino;
};
const recibirArchivoDePlantilla = (archivos) => {
  const archivo = archivos?.[0] || null;
  if (!esArchivoDePlantilla(archivo)) {
    plantillaError.value = 'Ese archivo no sirve de plantilla: sube un PDF, Word (.docx), Excel (.xlsx) o PowerPoint (.pptx).';
    return;
  }
  plantillaError.value = '';
  generalTaskForm.value.plantillaArchivo = archivo;
};

// El paso «Documento» está completo con el título y una de dos: la plantilla o las instrucciones
// (D-42). Con plantilla configurada (`recorrido`, el de su vínculo) basta el título. Es también lo que deja crear.
const documentoCompleto = computed(() => {
  const form = generalTaskForm.value || {};
  return Boolean(
    String(form.title || '').trim()
    && (form.recorrido || conPlantilla.value || String(form.description || '').trim())
  );
});
// El vencimiento no puede ser anterior al inicio. La otra entrega de recorrido fijo no lleva fechas
// propias: hereda las de su tarea.
const fechasError = computed(() => (props.isSendFlowModal ? errorDeFechas(generalTaskForm.value) : ''));
const pasos = computed(() => {
  const form = generalTaskForm.value || {};
  // «Iniciar» un entregable que ya existe (F36.P8.T12): sólo falta su recorrido.
  if (form.trazarTaskItemId) {
    return [{ key: 'recorrido', label: 'Recorrido', completo: props.flowEntrega.length > 0 }];
  }
  const lista = [{
    key: 'documento',
    label: 'Documento',
    completo: documentoCompleto.value,
  }];
  if (props.isSendFlowModal) {
    lista.push({ key: 'recorrido', label: 'Recorrido', completo: props.flowEntrega.length > 0 });
  }
  if (props.isSendFlowModal) {
    lista.push({ key: 'destino', label: 'Destino y plazo', completo: Boolean(form.unitId || form.sourceTaskId) && !fechasError.value });
  }
  return lista;
});
const conPasos = computed(() => pasos.value.length > 1);
const indicePaso = computed(() => Math.max(0, pasos.value.findIndex((paso) => paso.key === pasoActual.value)));
const esUltimoPaso = computed(() => indicePaso.value === pasos.value.length - 1);
const irAlPaso = (delta) => {
  const destino = pasos.value[indicePaso.value + delta];
  if (destino) pasoActual.value = destino.key;
};
// Abrir el modal reemplaza el formulario entero: ahí se vuelve al primer paso.
watch(generalTaskForm, () => { pasoActual.value = pasos.value[0]?.key || 'documento'; plantillaError.value = ''; });

const shellRef = ref(null);
defineExpose({ get el() { return shellRef.value?.el ?? null; } });
</script>
