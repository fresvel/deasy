import { ref, computed } from 'vue';
import { Modal } from '@/shared/utils/modalController';
import { mapSigner } from '@/modules/home/views/homeView.helpers.js';
import { plantillaVacia, tienePlantilla } from './plantillaDelEncargo.js';
import { errorDeFechas, hoyISO } from './fechasDelEncargo.js';
import { resolveApiErrorMessage } from "@/shared/utils/apiError.js";

// EL TÍTULO DEL FORMULARIO es el rótulo del botón que lo abrió: «Encargar» en la bandeja de encargos
// y en el detalle de una tarjeta; «Nuevo: <plantilla>» en la bandeja de un proceso permanente
// (`accionesDeCrear`, bandejas.js); «Nueva entrega» en la tira de obligaciones del tablero.
export const tituloDelFormulario = (form = {}) => {
  if (form.trazarTaskItemId) return `Iniciar: ${form.title}`;
  if (form.recorrido === 'fijo') return 'Nueva entrega';
  if (form.recorrido === 'libre' && form.templateName) return `Nuevo: ${form.templateName}`;
  return 'Encargar';
};

// «ENCARGAR» Y «OTRA ENTREGA»: formulario, apertura del modal, validación, envío y los computeds
// derivados (título del modal, unidad emisora, etc.).
// Extraído de HomeView.vue en la Fase C (paso 1: consolidar la lógica antes del componente).
//
// UN SOLO FORMULARIO PARA ENCARGAR (D-50, F36.P4.T1). Desde la bandeja «Encargo» o desde el detalle
// de una tarjeta del tablero es el mismo: destinatario, papel, recorrido y fechas. Lo único que
// cambia es de qué cuelga, y lo dice el contexto con que se abre: sin `sourceTaskId`, de una tarea
// nueva (el encargo libre); con él, de esa tarea, enlazado a `sourceTaskItemId`. No hay modos.
// Lo que NO es un encargo es la otra entrega de una obligación de recorrido `fijo` (D-48): llega con
// su vínculo y sólo pide la etiqueta.
//
// Es el concepto MÁS entrelazado de HomeView: orquesta el flow-builder (resetFlowBuilder,
// flowEntrega/flowFirma, primaryRecipientFromFlow), la búsqueda (clearRecipientSearch), la
// recarga del menú y del tablero y el mensaje de acción. De ahí su gran superficie de inyección
// (12 deps): consolidarlo aquí es lo que permite que el modal quede presentacional (paso 2).
/** «Docente · Tecnologías de la Información (principal)»: cómo se lee un puesto de origen. */
export const rotuloDelPuesto = (puesto = {}) =>
  `${[puesto.cargo_name, puesto.unit_name].filter(Boolean).join(' · ')}${puesto.principal ? ' (principal)' : ''}`;

export function useGeneralTask({
  currentUserId,
  processPanelService,
  // Los puestos vigentes de la persona, el principal primero (el menú, `puestos`; D-59).
  puestosParaEncargar,
  loadUserMenu,
  setProcessActionInfo,
  refreshActiveProcessPanel,
  clearRecipientSearch,
  resetFlowBuilder,
  flowEntrega,
  flowFirma,
  primaryRecipientFromFlow,
}) {
  const generalTaskModal = ref(null);
  let generalTaskModalInstance = null;
  const generalTaskSubmitting = ref(false);
  const generalTaskError = ref('');
  const generalTaskForm = ref({
    title: '',
    description: '',
    // La unidad de la tarea de una emisión (lo de una bandeja de proceso).
    unitId: null,
    // Desde qué puesto se encarga cuando el encargo sale de la puerta (D-59): el principal por
    // defecto, u otro de los puestos de la persona.
    origenPositionId: null,
    // De qué cuelga: la tarea de origen y, si se encarga desde una tarjeta, su entregable.
    sourceTaskId: null,
    sourceTaskItemId: null,
    startDate: '',
    endDate: '',
    // Con plantilla configurada (un vínculo de emisión múltiple): el recorrido de ese vínculo,
    // `fijo` (otra entrega, hereda el recorrido) o `libre` (envío, lo define quien envía). Vacío = sin
    // vínculo: el encargo, que elige su papel en el formulario.
    recorrido: '',
    processDefinitionTemplateId: null,
    templateName: '',
    recipientPersonId: null,
    recipientLabel: '',
    // «Iniciar» un entregable de recorrido libre que nadie ha trazado (F36.P8.T12): el formulario
    // sólo traza su recorrido. Es el mismo paso «Recorrido» que el del encargo, sobre un entregable
    // que ya existe.
    trazarTaskItemId: null,
    trazarDefinitionId: null,
    ...plantillaVacia(),
  });
  // Las plantillas que el encargo ofrece: las propias, del proceso del que cuelga. Se piden al abrir
  // el modal: si la lectura falla, el encargo sigue pudiéndose hacer sin plantilla o subiendo un
  // archivo. Hasta D-59 ofrecía además las de recorrido libre del proceso de la tarea; un encargo ya
  // no tiene vínculo.
  const misPlantillas = ref([]);
  const loadPlantillas = async (sourceTaskId) => {
    misPlantillas.value = [];
    const sigueAbierto = () => String(generalTaskForm.value.sourceTaskId || '') === String(sourceTaskId || '');
    try {
      const data = await processPanelService.listPersonalTemplates(currentUserId.value, { sourceTaskId });
      if (sigueAbierto()) misPlantillas.value = Array.isArray(data?.plantillas) ? data.plantillas : [];
    } catch {
      misPlantillas.value = [];
    }
  };

  // El encargo sale de la puerta cuando no cuelga de un entregable ni es una emisión (D-59).
  const esDesdeLaPuerta = (form) =>
    !form.sourceTaskItemId && !form.sourceTaskId && !form.processDefinitionTemplateId && !form.trazarTaskItemId;
  const puestosDeOrigen = computed(() => puestosParaEncargar?.value || []);

  const openGeneralTaskModal = (context = {}) => {
    // Hoy en la fecha LOCAL: con `toISOString` (UTC) el formulario abría «mañana» por la tarde.
    const today = hoyISO();
    generalTaskError.value = '';
    clearRecipientSearch();
    generalTaskForm.value = {
      // Al iniciar un entregable que ya existe, su título es el suyo y no se edita (F36.P8.T12).
      title: context.trazarTaskItemId ? (context.title || '') : '',
      description: '',
      unitId: context.unitId || null,
      origenPositionId: null,
      sourceTaskId: context.sourceTaskId || null,
      sourceTaskItemId: context.sourceTaskItemId || null,
      startDate: today,
      endDate: '',
      recorrido: context.recorrido || '',
      processDefinitionTemplateId: context.processDefinitionTemplateId || null,
      templateName: context.templateName || '',
      recipientPersonId: null,
      recipientLabel: '',
      trazarTaskItemId: context.trazarTaskItemId || null,
      trazarDefinitionId: context.trazarDefinitionId || null,
      ...plantillaVacia(),
    };
    if (esDesdeLaPuerta(generalTaskForm.value)) {
      generalTaskForm.value.origenPositionId = puestosDeOrigen.value[0]?.position_id || null;
    }
    if (!context.recorrido) loadPlantillas(context.sourceTaskId || null);
    // Todo lo que no es otra entrega de recorrido fijo traza su recorrido al enviar. Entrega arranca con "Tú".
    resetFlowBuilder(context.recorrido !== 'fijo');
    generalTaskModalInstance = Modal.getOrCreateInstance(generalTaskModal.value?.el);
    generalTaskModalInstance?.show();
  };

  // Traza recorrido y lleva fechas propias todo lo que no es otra entrega de recorrido fijo.
  const isSendFlowModal = computed(() => generalTaskForm.value.recorrido !== 'fijo');
  // Desde qué puesto: sólo en el encargo que sale de la puerta, y sólo se pregunta si la persona
  // tiene más de uno. Colgado de un entregable, el servidor lo resuelve.
  const showOrigenSelect = computed(() => esDesdeLaPuerta(generalTaskForm.value) && puestosDeOrigen.value.length > 1);
  const origenLabel = computed(() => {
    if (!esDesdeLaPuerta(generalTaskForm.value)) return '';
    const puesto = puestosDeOrigen.value.find((p) => Number(p.position_id) === Number(generalTaskForm.value.origenPositionId));
    return puesto ? rotuloDelPuesto(puesto) : '';
  });
  const generalTaskModalTitle = computed(() => tituloDelFormulario(generalTaskForm.value));

  // El recorrido trazado en el formulario, con la forma que espera el servidor. Lo mandan el encargo
  // y «Iniciar» (F36.P8.T12): un solo sitio.
  const flowDelFormulario = () => ({
    entrega: flowEntrega.value.map(mapSigner),
    firma: flowFirma.value
      .filter((s) => s.signers.length)
      // `approval_mode` y `required_min` viajaban aquí y el backend los IGNORA desde el
      // 2026-10-09: el cupo se retiró (§10 del plan) y el convertidor de la receta no los mira.
      // Se dejan de enviar en el mismo commit que se quitan del formulario.
      .map((s) => ({ signers: s.signers.map(mapSigner) })),
  });

  // «Iniciar» trazando el recorrido: el servidor lo escribe sobre el entregable e inicia el turno.
  const trazarRecorrido = async (form) => {
    if (!flowEntrega.value.length) {
      generalTaskError.value = 'Indica al menos quién elabora el entregable.';
      return;
    }
    generalTaskSubmitting.value = true;
    generalTaskError.value = '';
    try {
      await processPanelService.trazarRecorrido(
        currentUserId.value,
        form.trazarDefinitionId,
        form.trazarTaskItemId,
        flowDelFormulario()
      );
      generalTaskModalInstance?.hide();
      await refreshActiveProcessPanel();
      setProcessActionInfo(`El entregable ${form.title} quedó iniciado con su recorrido.`, 'success');
    } catch (error) {
      generalTaskError.value = resolveApiErrorMessage(error, 'No se pudo iniciar el entregable.');
    } finally {
      generalTaskSubmitting.value = false;
    }
  };

  const submitGeneralTask = async () => {
    const form = generalTaskForm.value;
    const userId = currentUserId.value;
    if (form.trazarTaskItemId) {
      await trazarRecorrido(form);
      return;
    }
    if (!form.title.trim()) {
      generalTaskError.value = 'Debes indicar un título.';
      return;
    }
    // Un encargo lleva siempre un archivo o unas instrucciones (D-42). Sin plantilla configurada
    // (`recorrido` vacío) y sin plantilla propia no hay papel: la descripción es lo que lee quien lo
    // recibe.
    const conPlantilla = !form.recorrido && tienePlantilla(form);
    if (!form.recorrido && !conPlantilla && !form.description.trim()) {
      generalTaskError.value = 'Describe lo que pides: es lo que leerá quien reciba el encargo.';
      return;
    }
    if (esDesdeLaPuerta(form) && !form.origenPositionId) {
      generalTaskError.value = 'No ocupas ningún cargo: no tienes un puesto desde el que encargar.';
      return;
    }
    const usesRuntimeFlow = form.recorrido !== 'fijo';
    const fechasError = usesRuntimeFlow ? errorDeFechas(form) : '';
    if (fechasError) {
      generalTaskError.value = fechasError;
      return;
    }
    if (usesRuntimeFlow && !flowEntrega.value.length) {
      generalTaskError.value = 'Indica al menos quién elabora el entregable.';
      return;
    }
    const primaryRecipient = usesRuntimeFlow ? primaryRecipientFromFlow() : null;
    const hasRecipientLike = flowFirma.value.some((s) => s.signers.length)
      || flowEntrega.value.some((p) => p.kind === 'cargo'
        || (p.kind === 'person' && Number(p.person_id) !== Number(currentUserId.value)));
    if (form.recorrido === 'libre' && !hasRecipientLike) {
      generalTaskError.value = 'Un envío necesita al menos un firmante (persona o cargo) o un responsable distinto de ti.';
      return;
    }
    generalTaskSubmitting.value = true;
    generalTaskError.value = '';
    try {
      const payload = {
        title: form.title.trim(),
        description: form.description.trim() || null,
        unit_id: form.unitId || null,
        // De qué cuelga (D-59): del entregable de la tarjeta, o —sin él— de la puerta del puesto de
        // origen. Con vínculo es una emisión en la tarea de su proceso.
        source_task_id: form.sourceTaskId || null,
        source_task_item_id: form.sourceTaskItemId || null,
        origen_position_id: esDesdeLaPuerta(form) ? form.origenPositionId : null,
        vinculo_id: form.processDefinitionTemplateId || null,
        // Destinatario principal (owner / "Para:") derivado del flujo; el flujo completo va en `flow`.
        recipient_person_id: primaryRecipient,
        flow: usesRuntimeFlow ? flowDelFormulario() : null,
        // Las fechas son del encargo (D-52), no de un periodo. La otra entrega hereda las de su tarea.
        start_date: usesRuntimeFlow ? (form.startDate || null) : null,
        end_date: usesRuntimeFlow ? (form.endDate || null) : null,
        // Una plantilla propia ya creada; el archivo de una nueva viaja aparte, como fichero.
        plantilla_edicion_id: conPlantilla && form.plantillaModo === 'propia' ? form.plantillaEdicionId : null,
      };
      await processPanelService.createGeneralTask(userId, payload, {
        plantillaFile: conPlantilla && form.plantillaModo === 'subir' ? form.plantillaArchivo : null,
      });
      generalTaskModalInstance?.hide();
      await loadUserMenu();
      await refreshActiveProcessPanel();
      const okMsg = form.recorrido === 'libre'
        ? 'Envío creado correctamente.'
        : (form.recorrido === 'fijo' ? 'Entrega creada correctamente.' : 'Encargo creado correctamente.');
      setProcessActionInfo(okMsg, 'success');
    } catch (error) {
      generalTaskError.value =
        resolveApiErrorMessage(error, 'No se pudo crear la tarea.');
    } finally {
      generalTaskSubmitting.value = false;
    }
  };

  return {
    generalTaskModal,
    generalTaskForm,
    generalTaskSubmitting,
    generalTaskError,
    misPlantillas,
    isSendFlowModal,
    puestosDeOrigen,
    showOrigenSelect,
    origenLabel,
    generalTaskModalTitle,
    openGeneralTaskModal,
    submitGeneralTask,
  };
}
