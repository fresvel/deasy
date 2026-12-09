// Puros: viven fuera del closure para que no haga falta inyectar este composable entero solo para saber
// si una ruta acaba en .pdf. Se siguen devolviendo mas abajo para no tocar a los consumidores actuales.
import { canPreviewInline, getFileExtension, getFileNameFromPath } from '@/shared/utils/filePath.js';
import { buildDeliverableSubject } from '@/shared/utils/deliverableSubject.js';
import { ENCARGO_LIBRE, esEncargoLibre } from './encargoLibre.js';
import { formatearDiaDeCalendario as formatDate } from '@/shared/utils/fecha.js';
import { getFillRequestStatusCode } from '@/modules/home/views/homeView.helpers.js';

// VISTA del entregable: todo lo que DERIVA de un entregable para pintarlo y decidir qué se
// puede hacer con él — su "subject" normalizado, etiquetas, tono, progreso, banderas de
// participación y los predicados shouldShow*/can* que gobiernan cada botón.
// Extraído de HomeView.vue en la Fase B del refactor del God Object.
//
// Es el bloque mas grande que quedaba (60 funciones, ~960 L) y el corazon de la UI de
// entregables: `getDeliverableSubject` sola se llama en 53 sitios.
//
// CLAVE del diseño: NO se intentó volverlo puro. getDeliverableSubject necesita 3 fallbacks del
// panel/contexto activos, y hacerla pura habría exigido cambiar su firma en los 53 call sites
// (con el riesgo de olvidar uno). En vez de eso el composable RECIBE esos refs (patrón admin) y
// devuelve las funciones con su firma INTACTA: ningún call site se toca.
export function useDeliverableView({
  currentUserId,
  startedDeliverableIds,
  unitGroups,
  userFullName,
  userUnits,
}) {
  const resolveUnitNameById = (unitId) => {
    const normalized = Number(unitId || 0);
    if (!normalized) return '';
    const directUnit = userUnits.value.find((unit) => Number(unit.id) === normalized);
    if (directUnit) {
      return directUnit.label || directUnit.name || '';
    }
    for (const group of unitGroups.value) {
      const nestedUnit = (group?.units || []).find((unit) => Number(unit.id) === normalized);
      if (nestedUnit) {
        return nestedUnit.label || nestedUnit.name || '';
      }
    }
    return '';
  };

  const capitalize = (value) => {
    const normalized = String(value || '').trim().toLowerCase();
    if (!normalized) return '';
    return `${normalized.charAt(0).toUpperCase()}${normalized.slice(1)}`;
  };

  const getCurrentSignatureStepOrder = (snapshot) => {
    const explicit = Number(snapshot?.pasoActual || 0);
    if (explicit > 0) return explicit;

    const requests = Array.isArray(snapshot?.turnos) ? snapshot.turnos : [];
    const pendingLike = requests
      .filter((request) => ['pendiente', 'en_progreso'].includes(String(request?.estado || '').trim().toLowerCase()))
      .sort((a, b) => Number(a?.stepOrder || 0) - Number(b?.stepOrder || 0));
    if (pendingLike.length) {
      return Number(pendingLike[0]?.stepOrder || 0) || null;
    }

    const completed = requests
      .filter((request) => String(request?.estado || '').trim().toLowerCase() === 'completado')
      .sort((a, b) => Number(b?.stepOrder || 0) - Number(a?.stepOrder || 0));
    if (completed.length) {
      return Number(completed[0]?.stepOrder || 0) || null;
    }

    return null;
  };

  // El proceso de un entregable es el SUYO: lo trae escrito (`tareasDeLosPaneles`). Aquí caía al
  // panel seleccionado, y el detalle decía el proceso de otra tarjeta (F36.P6.T9).
  // UN ENCARGO LIBRE DICE «Encargo libre» (F36.P10.T2), como su tarjeta: el proceso que lo aloja
  // sólo existe para eso y su nombre no le dice nada a nadie. Va antes que `process_label`, que el
  // tablero rellena con el nombre del proceso. Qué es un encargo libre lo marca el servidor
  // (`encargo_origen`); aquí no se mira ni el nombre ni el slug del proceso.
  const getDeliverableProcessLabel = (_task = null, item = null) =>
    (esEncargoLibre(item) ? ENCARGO_LIBRE : '')
    || item?.process_label
    || item?.processLabel
    || item?.process_name
    || 'Proceso no definido';

  const getDeliverableUnitLabel = (item) =>
    item?.unit_label
    || item?.unitLabel
    || resolveUnitNameById(
      item?.origin_unit_id
      || item?.originUnitId
      || item?.scope_unit_id
      || item?.scopeUnitId
    )
    || 'Unidad no definida';

  const getDeliverablePeriodLabel = (task) => {
    const clean = String(task?.term_name || '').trim();
    return clean || 'Periodo no definido';
  };

  // El nucleo es puro y vive en shared/utils/deliverableSubject.js. Aqui se le servia de respaldo
  // el proceso del panel seleccionado; ya no: el proceso de un entregable es el que trae escrito
  // (F36.P6.T9). Sus ~40 call sites siguen llamando getDeliverableSubject(payload).
  const getDeliverableSubject = (payload = {}) => buildDeliverableSubject(payload);

  const isPdfWorkingFile = (payload) => {
    const subject = getDeliverableSubject(payload);
    return canPreviewInline(subject.workingFilePath);
  };

  const subjectHasWorkingArtifact = (payload) => {
    const subject = getDeliverableSubject(payload);
    return Boolean(subject.workingFilePath || subject.finalFilePath || subject.preloadFilePath);
  };

  const getCurrentFillStepCandidates = (payload) => {
    const subject = getDeliverableSubject(payload);
    const currentStepOrder = Number(
      subject.workflow?.recorrido_entrega?.paso_actual
      || subject.workflow?.recorrido_entrega?.paso_actual
      || subject.workflow?.paso_actual_entrega
      || subject.workflow?.currentFillStepOrder
      || 0
    );
    if (!currentStepOrder) {
      const pendingRequests = (subject.workflow?.turnos_entrega || []).filter((item) => !(item?.responded_at || item?.respondedAt));
      if (pendingRequests.length) {
        return pendingRequests;
      }
    }
    const stepCandidates = (subject.workflow?.pasos_entrega || []).filter((item) => Number(item.step_order || item.stepOrder || 0) === currentStepOrder);
    if (stepCandidates.length) {
      return stepCandidates;
    }
    return (subject.workflow?.turnos_entrega || []).filter((item) => Number(item.step_order || item.stepOrder || 0) === currentStepOrder);
  };

  const getCurrentFillWorkflowRequest = (payload) => {
    const subject = getDeliverableSubject(payload);
    const currentUser = Number(currentUserId.value || 0);
    const currentStepCandidates = getCurrentFillStepCandidates(payload);
    const unresolvedCurrentStepCandidates = currentStepCandidates.filter((item) => !(item?.responded_at || item?.respondedAt));
    const preferredCurrentStepRequest =
      unresolvedCurrentStepCandidates.find((item) => Number(item.assigned_person_id || item.assignedPersonId || 0) === currentUser)
      || unresolvedCurrentStepCandidates.find((item) => Number(item.assigned_person_id || item.assignedPersonId || 0) > 0)
      || unresolvedCurrentStepCandidates.find((item) => item.is_manual)
      || currentStepCandidates.find((item) => Number(item.assigned_person_id || item.assignedPersonId || 0) === currentUser)
      || currentStepCandidates[0];

    return (
      preferredCurrentStepRequest
      || (subject.workflow?.turnos_entrega || []).find((item) => !(item?.responded_at || item?.respondedAt) && Number(item.assigned_person_id || item.assignedPersonId || 0) === currentUser)
      || (subject.workflow?.turnos_entrega || []).find((item) => !(item?.responded_at || item?.respondedAt))
      || subject.workflow?.pasos_entrega?.[0]
      || subject.workflow?.turnos_entrega?.[0]
      || null
    );
  };

  const getFillRequestId = (request) => Number(request?.turno_id || request?.id || 0) || null;

  const getDeliverableAccessSource = (payload) => {
    // Por dónde le llega a la persona el proceso DE ESTE entregable (`tareasDeLosPaneles` lo escribe
    // de su panel). Se leía del panel seleccionado: con varios, todas las tarjetas decían lo del primero.
    const accessSource = String(payload?.access_source || payload?.document?.access_source || '')
      .trim()
      .toLowerCase();
    if (accessSource === 'flow') {
      return 'Derivado';
    }

    const subject = getDeliverableSubject(payload);
    const currentUser = Number(currentUserId.value || 0);
    const currentFillRequest = getCurrentFillWorkflowRequest(payload);
    const fillAssignedPersonId = Number(currentFillRequest?.assigned_person_id || currentFillRequest?.assignedPersonId || 0);
    const fillResolverType = String(currentFillRequest?.resolver_type || currentFillRequest?.resolverType || '').trim().toLowerCase();

    if (fillAssignedPersonId > 0 && fillAssignedPersonId === currentUser) {
      // Eran cinco valores y son los CUATRO del vocabulario: `position` y `manual_pick` salieron del
      // CHECK hace meses, y desde el 2026-10-09 no hay por donde colarlos. El cuarto es la jefatura
      // de la unidad N niveles arriba (D-19).
      if (['cargo_in_scope', 'specific_person', 'task_assignee', 'ancestor_unit_head'].includes(fillResolverType)) {
        return 'Derivado';
      }
      return 'Directo';
    }

    const currentUserPendingSignature = (subject.workflow?.turnos_firma || []).some((request) => {
      const assignedPersonId = Number(request?.assigned_person_id || 0);
      return assignedPersonId === currentUser && !request.responded_at;
    });
    if (currentUserPendingSignature) {
      return 'Derivado';
    }

    return 'Directo';
  };

  const isFillRequestActionableByCurrentUser = (request) => {
    if (!request) return false;
    const currentUser = Number(currentUserId.value || 0);
    const assignedPersonId = Number(request.assigned_person_id || request.assignedPersonId || 0);
    if (assignedPersonId > 0) {
      return assignedPersonId === currentUser;
    }
    return Boolean(request.is_manual || request.isManual);
  };

  const currentUserCanOperateFillStep = (payload) => {
    const currentUser = Number(currentUserId.value || 0);
    const candidates = getCurrentFillStepCandidates(payload);
    if (!candidates.length) {
      const fallbackRequest = getCurrentFillWorkflowRequest(payload);
      return isFillRequestActionableByCurrentUser(fallbackRequest);
    }
    return candidates.some((request) => {
      const assignedPersonId = Number(request?.assigned_person_id || request?.assignedPersonId || 0);
      if (assignedPersonId > 0) {
        return assignedPersonId === currentUser;
      }
      return Boolean(request?.is_manual || request?.isManual);
    });
  };

  const hasDeliverableBeenStarted = (payload) => {
    const subject = getDeliverableSubject(payload);
    if (subject.itemId && startedDeliverableIds.value.has(Number(subject.itemId))) return true;
    if (subject.userStartedAt) return true;
    if (subjectHasWorkingArtifact(payload)) return true;
    const request = getCurrentFillWorkflowRequest(payload);
    const code = getFillRequestStatusCode(request);
    return ['en_progreso', 'completado', 'devuelto', 'rechazado', 'cancelado'].includes(code);
  };

  /* «INICIAR» TRAZANDO EL RECORRIDO (F36.P8.T12). Un entregable de recorrido libre que nadie ha
     trazado —el de una emisión única, que crea el lanzamiento— no tiene turnos: no hay paso que
     iniciar hasta que quien lo recibe dice quién lo elabora y quién lo firma. Si se lo ofrece lo
     decide el servidor (`can_trace_route`: le falta el recorrido y eres quien responde de él). */
  const debeTrazarRecorrido = (payload) => Boolean(getDeliverableSubject(payload).actions?.can_trace_route);

  const shouldShowStartDeliverable = (payload) => {
    if (debeTrazarRecorrido(payload)) return true;
    const subject = getDeliverableSubject(payload);
    const request = getCurrentFillWorkflowRequest(payload);
    const code = getFillRequestStatusCode(request);
    return Boolean(
      subject.documentId
      && !isSignaturePhaseDocumentStatus(payload)
      && code === 'pendiente'
      && !hasDeliverableBeenStarted(payload)
    );
  };

  const canStartDeliverableAction = (payload) => {
    if (debeTrazarRecorrido(payload)) return true;
    const subject = getDeliverableSubject(payload);
    if (subject.itemId && startedDeliverableIds.value.has(Number(subject.itemId))) return false;
    if (subjectHasWorkingArtifact(payload)) return false;
    const request = getCurrentFillWorkflowRequest(payload);
    const code = getFillRequestStatusCode(request);
    if (code !== 'pendiente') {
      return false;
    }
    return currentUserCanOperateFillStep(payload) || isFillRequestActionableByCurrentUser(request);
  };

  /* CAMBIAR EL ARCHIVO ES DE QUIEN ENTREGA (F36.P5.T3): quien tiene el turno vigente de entrega y no
     revisa. Quien revisa (`actions.can_return`, D-56) aprueba, devuelve o rechaza lo que le
     entregaron; si hace falta otro archivo, lo devuelve. Antes le salía «Cambiar PDF» en el detalle
     y en la tarjeta, porque bastaba con poder operar el paso. */
  const shouldShowUploadDeliverable = (payload) => {
    const subject = getDeliverableSubject(payload);
    const request = getCurrentFillWorkflowRequest(payload);
    const code = getFillRequestStatusCode(request);
    return Boolean(
      subject.actions?.can_upload_deliverable
      && !isSignaturePhaseDocumentStatus(payload)
      && currentUserCanOperateFillStep(payload)
      && !isReviewFillRequestForPayload(payload)
      && hasDeliverableBeenStarted(payload)
      && ['pendiente', 'en_progreso', 'devuelto'].includes(code)
    );
  };

  /* QUIÉN REVISA LO DICE EL SERVIDOR (D-56, F36.P5.T11): `actions.can_return` es «tienes el turno
     vigente de un paso de entrega posterior al primero». Aquí había una lista de resolutores
     (`RESOLUTORES_DE_REVISION`) y con ella a quien recibe un encargo —`specific_person` también en el
     paso 1— le salían Devolver y Rechazar. El rótulo «Aprobar»/«Enviar» lee el mismo dato: el paso 1
     envía, los siguientes aprueban. */
  const isReviewFillRequestForPayload = (payload) => Boolean(getDeliverableSubject(payload).actions?.can_return);

  const canApproveFillRequestForPayload = (payload) => {
    const code = getFillRequestStatusCode(getCurrentFillWorkflowRequest(payload));
    return !isSignaturePhaseDocumentStatus(payload)
      && currentUserCanOperateFillStep(payload)
      && ['pendiente', 'en_progreso'].includes(code)
      && subjectHasWorkingArtifact(payload);
  };

  // Devolver y Rechazar: el dato del servidor, sin deducir nada (D-56). Turno, estado y orden ya van
  // dentro; la copia que había aquí aceptaba además «devuelto», que el servidor rechaza con 409.
  const canReturnFillRequestForPayload = (payload) => Boolean(getDeliverableSubject(payload).actions?.can_return);

  const canRejectFillRequestForPayload = (payload) => Boolean(getDeliverableSubject(payload).actions?.can_reject);

  const getFillApproveActionLabelForPayload = (payload) => (
    isReviewFillRequestForPayload(payload) ? 'Aprobar' : 'Enviar'
  );

  const shouldShowManageFill = (payload) => {
    const subject = getDeliverableSubject(payload);
    return Boolean(subject.actions?.can_manage_fill && subject.preloadFilePath);
  };

  const shouldShowSignatureFlow = (payload) => {
    const subject = getDeliverableSubject(payload);
    return Boolean(subject.actions?.can_review_signature_flow);
  };

  const hasPendingFillWorkflow = (payload) => {
    const subject = getDeliverableSubject(payload);
    const requests = Array.isArray(subject.workflow?.turnos_entrega) ? subject.workflow.turnos_entrega : [];
    const steps = Array.isArray(subject.workflow?.pasos_entrega) ? subject.workflow.pasos_entrega : [];
    const flowSteps = Array.isArray(subject.workflow?.recorrido_entrega?.pasos) ? subject.workflow.recorrido_entrega.pasos : [];
    return requests.some((request) => !(request?.responded_at || request?.respondedAt))
      || steps.some((step) => ['pendiente', 'en_progreso', 'devuelto'].includes(String(step?.estado || step?.status || '').trim().toLowerCase()))
      || flowSteps.some((step) => ['pendiente', 'en_progreso', 'devuelto'].includes(String(step?.estado || step?.status || '').trim().toLowerCase()));
  };

  const hasFillWorkflowActivity = (payload) => {
    const subject = getDeliverableSubject(payload);
    const steps = Array.isArray(subject.workflow?.pasos_entrega) ? subject.workflow.pasos_entrega : [];
    const requests = Array.isArray(subject.workflow?.turnos_entrega) ? subject.workflow.turnos_entrega : [];
    return steps.length > 0
      || requests.length > 0
      || Number(
        subject.workflow?.recorrido_entrega?.paso_actual
        || subject.workflow?.recorrido_entrega?.paso_actual
        || subject.workflow?.paso_actual_entrega
        || subject.workflow?.currentFillStepOrder
        || 0
      ) > 0;
  };

  const isSignaturePhaseDocumentStatus = (payload) => {
    const subject = getDeliverableSubject(payload);
    const normalized = String(
      subject.document_status
      || subject.documentStatus
      || subject.document_version_status
      || subject.documentVersionStatus
      || ''
    ).trim().toLowerCase();
    return ['listo para firma', 'pendiente de firma', 'firmado parcial', 'firmado completo', 'firmado'].includes(normalized);
  };

  const hasSignatureWorkflowActivity = (payload) => {
    const subject = getDeliverableSubject(payload);
    const requests = Array.isArray(subject.workflow?.turnos_firma) ? subject.workflow.turnos_firma : [];
    return requests.length > 0
      || Number(subject.workflow?.signature_flow?.current_step_order || subject.workflow?.paso_actual_firma || 0) > 0;
  };

  const getSignatureStepsFromSubject = (payload) => {
    const subject = getDeliverableSubject(payload);
    return Array.isArray(subject.workflow?.pasos_firma) ? subject.workflow.pasos_firma : [];
  };

  const shouldShowResetWorkflow = (payload) => {
    const subject = getDeliverableSubject(payload);
    return Boolean(subject.actions?.can_reset_workflow && subject.actions?.implemented?.reset_workflow);
  };

  const getCurrentSignatureStepOrderFromSubject = (payload) => {
    const subject = getDeliverableSubject(payload);
    const requests = Array.isArray(subject.workflow?.turnos_firma) ? subject.workflow.turnos_firma : [];
    const explicit = Number(
      subject.workflow?.signature_flow?.current_step_order
      || subject.workflow?.paso_actual_firma
      || 0
    );
    if (explicit > 0) {
      const matchesExplicitPendingStep = requests.some((request) => {
        const code = String(request?.estado || request?.status || '').trim().toLowerCase();
        return ['pendiente', 'en_progreso'].includes(code)
          && !request?.responded_at
          && Number(request?.step_order || 0) === explicit;
      });
      if (matchesExplicitPendingStep) return explicit;
    }

    const pendingLike = requests
      .filter((request) => {
        const code = String(request?.estado || request?.status || '').trim().toLowerCase();
        return ['pendiente', 'en_progreso'].includes(code) && !request?.responded_at;
      })
      .sort((a, b) => Number(a?.step_order || 0) - Number(b?.step_order || 0));
    if (pendingLike.length) {
      return Number(pendingLike[0]?.step_order || 0) || null;
    }

    return null;
  };

  const getCurrentSignatureRequestsFromSubject = (payload) => {
    const subject = getDeliverableSubject(payload);
    const currentStepOrder = Number(getCurrentSignatureStepOrderFromSubject(payload) || 0);
    const requests = Array.isArray(subject.workflow?.turnos_firma) ? subject.workflow.turnos_firma : [];
    if (!currentStepOrder) {
      return requests.filter((request) => !request?.responded_at);
    }
    return requests.filter((request) => Number(request?.step_order || 0) === currentStepOrder);
  };

  const currentUserCanOperateSignatureStep = (payload) => {
    const currentUser = Number(currentUserId.value || 0);
    if (!currentUser) return false;

    const requests = getCurrentSignatureRequestsFromSubject(payload);
    return requests.some((request) => {
      const code = String(request?.estado || request?.status || '').trim().toLowerCase();
      const isPendingLike = ['pendiente', 'en_progreso'].includes(code);
      return isPendingLike
        && !request?.responded_at
        && Number(request?.assigned_person_id || 0) === currentUser;
    });
  };

  const shouldShowSign = (payload) => {
    const subject = getDeliverableSubject(payload);
    return Boolean(
      subject.actions?.can_sign
      && currentUserCanOperateSignatureStep(payload)
      && isPdfWorkingFile(payload)
    );
  };

  /* EN QUE ESTADO ESTA LA TARJETA — una sola cascada, y antes eran TRES.
   *
   * `getDeliverableCardTone`, `getDeliverableStateIcon` y `getDeliverableHeaderActionTone` (los dos
   * últimos, retirados el 2026-12-04)
   * preguntaban exactamente lo mismo, en el mismo orden, cada una por su cuenta: si se puede
   * empezar, si toca firmar, si toca subir, si ya esta hecho. Tres copias de una decision de
   * negocio es como acaban discrepando —basta tocar una— y ademas `DeliverableCard` llamaba a
   * la primera SIETE veces por tarjeta, una por cada campo de color que devolvia.
   *
   * Esto es negocio y se queda en JavaScript. Lo que se va es el color: los seis campos que
   * devolvia `…CardTone` son ahora `deasy-deliverable-card--{estado}` en `deliverables.css`,
   * que ya tenia el patron escrito para `deasy-deliverable-action--{estado}` con los MISMOS
   * nombres. No se inventa vocabulario: se reutiliza el que el fichero ya hablaba. */
  /* LA COLUMNA LA DECIDE DE QUIÉN ES EL TURNO (F25.P9.T42 y T43, medido en F25.P12.T1).
   *
   * Antes: `sign` si existía CUALQUIER turno de firma y `upload` si quedaba CUALQUIER turno de
   * entrega sin responder, sin mirar de quién, y «Terminado» se preguntaba el último. Medido con un
   * single de punta a punta: al terminar (documento `Final`, los dos recorridos completados) la
   * tarjeta seguía en «En firma» para el docente y para el coordinador, porque un recorrido de firma
   * terminado conserva sus turnos; y el docente veía «En firma» cuando la firma era de otro.
   *
   * Ahora: cerrado primero; después lo que TE toca (firmar, empezar, entregar o aprobar tu paso);
   * y todo lo que espera el turno de otra persona, en «En espera» (D-43: «Aún no te toca»).
   *
   * CERRADO ES TERMINADO O RECHAZADO (D-57, F36.P6.T13), y lo dice el servidor (`cierre`) con la
   * misma regla que llena el centro documental. Aquí se miraba el tono del estado del documento: un
   * rechazado lo deja en «Observado», que no es verde, y la tarjeta caía a «En espera» con
   * «Responsable no resuelto». Lo rechazado va a la columna de lo terminado, con su estado. */
  const estaCerrado = (payload) => Boolean(getDeliverableSubject(payload).cierre);
  const estaRechazado = (payload) => getDeliverableSubject(payload).cierre === 'rechazado';

  const getDeliverableCardState = (payload) => {
    if (estaCerrado(payload)) return 'done';
    if (debeTrazarRecorrido(payload)) return 'start';
    if (shouldShowSign(payload)) return 'sign';
    const teTocaEntregar = currentUserCanOperateFillStep(payload) && hasPendingFillWorkflow(payload);
    if (teTocaEntregar && shouldShowStartDeliverable(payload)) return 'start';
    if (shouldShowUploadDeliverable(payload) || canApproveFillRequestForPayload(payload) || teTocaEntregar) return 'upload';
    return 'idle';
  };

  // `getDeliverableStateIcon` y `getDeliverableHeaderActionTone` salieron el 2026-12-04 con la
  // cabecera de la tarjeta, que era lo único que los usaba: el estado lo dicen el borde y la barra.
  // `getDeliverableTagGroups` (las pastillas «Acceso», «Entregable», «Documento»), con su
  // `getDeliverableDocumentTagVariant`, y los datos «Periodo» del detalle salieron el 2026-12-09
  // (F36.P5.T2): el detalle dice el estado con la imagen de su columna y una línea de proceso,
  // unidad y plazo.

  const getFillResponsibleName = (payload) => {
    const request = getCurrentFillWorkflowRequest(payload);
    const explicitLabel = String(request?.display_label || request?.displayLabel || request?.label || '').trim();
    if (explicitLabel) return explicitLabel;
    const assignedPersonName = String(request?.assigned_person_name || request?.assignedPersonName || '').trim();
    if (assignedPersonName) return assignedPersonName;
    const cargoName = String(request?.cargo_name || request?.cargoName || '').trim();
    if (cargoName) return cargoName;
    const assignedPersonId = Number(request?.assigned_person_id || request?.assignedPersonId || 0);
    if (assignedPersonId > 0 && assignedPersonId === Number(currentUserId.value || 0)) {
      return userFullName.value;
    }
    return 'Responsable no resuelto';
  };

  const getSignatureRequestAssignedSummary = (request) => {
    const personName = request?.assignedPerson
      ? `${request.assignedPerson.firstName || ''} ${request.assignedPerson.lastName || ''}`.trim()
      : String(request?.assigned_person_name || request?.assignedPersonName || '').trim();
    const cargoName = String(request?.cargoName || request?.cargo_name || '').trim();
    const explicitLabel = String(request?.display_label || request?.label || '').trim();
    if (personName && cargoName) {
      return `${personName} · ${cargoName}`;
    }
    return personName || cargoName || explicitLabel || 'Responsable no resuelto';
  };

  const getCurrentSignatureWorkflowRequest = (payload) => {
    const currentUser = Number(currentUserId.value || 0);
    const requests = getCurrentSignatureRequestsFromSubject(payload);
    return requests.find((request) => Number(request?.assigned_person_id || 0) === currentUser && !request?.responded_at)
      || requests.find((request) => Number(request?.assigned_person_id || 0) > 0 && !request?.responded_at)
      || requests.find((request) => !request?.responded_at)
      || requests[0]
      || null;
  };

  const getSignatureResponsibleName = (payload) => {
    const request = getCurrentSignatureWorkflowRequest(payload);
    if (!request) return 'Responsable no resuelto';
    const summary = getSignatureRequestAssignedSummary(request);
    if (summary && summary !== 'Responsable no resuelto') return summary;
    const assignedPersonId = Number(request?.assigned_person_id || 0);
    if (assignedPersonId > 0 && assignedPersonId === Number(currentUserId.value || 0)) {
      return userFullName.value;
    }
    return 'Responsable no resuelto';
  };

  /* DE QUÉ PROCESO Y DE QUIÉN (F25.P12.T7): quien firma o revisa los informes de 16 docentes veía 16
     tarjetas iguales. El dueño sólo se dice si no eres tú.
     UN ENCARGO DICE SU ORIGEN (F36.P4.T1): el libre vive en un proceso que sólo existe para alojarlo
     y su nombre no le dice nada a nadie, así que dice «Encargo libre»; el que sale de una tarea dice
     el proceso de esa tarea. Qué es cada uno lo marca el servidor (`encargo_origen`). */
  const getDeliverableIdentidad = (payload) => {
    const item = payload || {};
    const esMio = Number(item.assigned_person_id || 0) === Number(currentUserId.value || 0);
    const origen = item.encargo_origen === 'libre' ? getDeliverableProcessLabel(null, item) : item.process_name;
    return [origen, esMio ? null : item.assigned_person_name].filter(Boolean).join(' · ');
  };

  const getDeliverableCurrentResponsibility = (payload) => {
    // Lo cerrado no tiene responsable: decía «Responsable no resuelto» (F25.P12.T6, F36.P6.T13).
    if (estaRechazado(payload)) {
      return { type: 'done', name: 'Rechazado', variant: 'danger' };
    }
    if (estaCerrado(payload)) {
      return { type: 'done', name: 'Terminado', variant: 'success' };
    }
    // Sin recorrido trazado todavía, responde quien lo recibió: es quien lo traza (F36.P8.T12).
    if (getDeliverableSubject(payload).recorridoPorTrazar) {
      const esMio = Number(payload?.assigned_person_id || 0) === Number(currentUserId.value || 0);
      return {
        type: 'fill',
        name: (esMio ? userFullName.value : '') || payload?.assigned_person_name || 'Responsable no resuelto',
        variant: 'info'
      };
    }
    if (isSignaturePhaseDocumentStatus(payload) && (shouldShowSign(payload) || hasSignatureWorkflowActivity(payload))) {
      return {
        type: 'signature',
        name: getSignatureResponsibleName(payload),
        variant: 'warning'
      };
    }
    if (shouldShowStartDeliverable(payload) || shouldShowUploadDeliverable(payload) || hasPendingFillWorkflow(payload)) {
      return {
        type: 'fill',
        name: getFillResponsibleName(payload),
        variant: 'info'
      };
    }
    if (shouldShowSign(payload) || hasSignatureWorkflowActivity(payload)) {
      return {
        type: 'signature',
        name: getSignatureResponsibleName(payload),
        variant: 'warning'
      };
    }
    return {
      type: 'none',
      name: 'no resuelto',
      variant: 'neutral'
    };
  };

  const getDeliverableProgress = (payload) => {
    const subject = getDeliverableSubject(payload);

    if (hasSignatureWorkflowActivity(payload)) {
      const requests = Array.isArray(subject.workflow?.turnos_firma) ? subject.workflow.turnos_firma : [];
      const signatureSteps = getSignatureStepsFromSubject(payload);
      const templateStepOrders = [...new Set(
        signatureSteps
          .map((step) => Number(step?.step_order || step?.stepOrder || 0))
          .filter((value) => value > 0)
      )].sort((a, b) => a - b);
      const requestStepOrders = [...new Set(
        requests
          .map((request) => Number(request?.step_order || request?.stepOrder || 0))
          .filter((value) => value > 0)
      )].sort((a, b) => a - b);
      const stepOrders = templateStepOrders.length ? templateStepOrders : requestStepOrders;
      const total = Number(subject.workflow?.total_pasos_firma || 0) || stepOrders.length || Number(subject.pendingSignatureCount || 0) || 0;
      if (!total) return null;
      const current = Number(getCurrentSignatureStepOrderFromSubject(payload) || 0) || total;
      const completedSteps = stepOrders.filter((stepOrder) => {
        const relatedRequests = requests.filter((request) => Number(request?.step_order || request?.stepOrder || 0) === stepOrder);
        if (!relatedRequests.length) return false;
        return relatedRequests.every((request) => {
          const code = String(request?.estado || request?.status || '').trim().toLowerCase();
          return ['completado', 'completed'].includes(code);
        });
      }).length;
      const hasActivePendingStep = requests.some((request) => {
        const code = String(request?.estado || request?.status || '').trim().toLowerCase();
        return ['pendiente', 'en_progreso'].includes(code) && !request?.responded_at;
      });
      const progressUnits = Math.min(total, completedSteps + (hasActivePendingStep ? 0.5 : 0));
      return {
        label: 'Firmas',
        current: Math.min(Math.max(current, 1), total),
        total,
        percent: Math.min(100, Math.max(8, (progressUnits / total) * 100))
      };
    }

    const fillSteps = Array.isArray(subject.workflow?.pasos_entrega) ? subject.workflow.pasos_entrega : [];
    const total = fillSteps.length || Number(subject.pendingFillCount || 0) || 0;
    if (!total) return null;
    const current = Number(subject.workflow?.recorrido_entrega?.paso_actual || subject.workflow?.paso_actual_entrega || getCurrentFillWorkflowRequest(payload)?.step_order || 0) || total;
    const completedSteps = fillSteps.filter((step) => {
      const code = String(step?.estado || '').trim().toLowerCase();
      return code === 'completado';
    }).length;
    const hasActivePendingStep = fillSteps.some((step) => {
      const code = String(step?.estado || '').trim().toLowerCase();
      return ['pendiente', 'en_progreso', 'devuelto'].includes(code);
    });
    const progressUnits = Math.min(total, completedSteps + (hasActivePendingStep ? 0.5 : 0));
    return {
      label: 'Entrega',
      current: Math.min(Math.max(current, 1), total),
      total,
      percent: Math.min(100, Math.max(8, (progressUnits / total) * 100))
    };
  };

  const getDeliverableWorkspacePayload = (deliverable) => ({
    ...(deliverable?.item || {}),
    period_label: getDeliverablePeriodLabel(deliverable?.task),
    process_label: getDeliverableProcessLabel(deliverable?.task, deliverable?.item),
    unit_label: getDeliverableUnitLabel(deliverable?.item),
    item_start_date: deliverable?.item?.start_date || null,
    item_end_date: deliverable?.item?.end_date || null,
    user_started_at: deliverable?.item?.user_started_at || null,
  });

  /* EL PLAZO ES EL DEL ENTREGABLE (D-52), y sólo el suyo. Aquí se caía a la fecha de fin de la TAREA
     (`taskEndDate`) cuando el entregable no tenía: la tarjeta recibe el entregable a secas y decía
     «Sin vencimiento», y el detalle, que recibía además la fecha de la tarea, decía «Hasta el 28 feb
     2027» del mismo encargo (F36.P5.T13). La fecha de la tarea no viaja ya al detalle ni al sujeto. */
  const getDeliverableDueState = (payload) => {
    const subject = getDeliverableSubject(payload);
    const dueDateValue = subject.itemEndDate || null;
    if (!dueDateValue) {
      return { label: 'Vencimiento', value: 'Sin vencimiento', variant: 'neutral' };
    }

    const normalized = String(dueDateValue).slice(0, 10);
    const dueDate = new Date(`${normalized}T00:00:00`);
    if (Number.isNaN(dueDate.getTime())) {
      return { label: 'Vencimiento', value: normalized, variant: 'neutral' };
    }

    const today = new Date();
    const todayDate = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    const diffDays = Math.round((dueDate.getTime() - todayDate.getTime()) / 86400000);
    const formattedDate = formatDate(normalized);

    if (diffDays < 0) {
      return { label: 'Vencimiento', value: formattedDate, variant: 'danger' };
    }
    if (diffDays <= 5) {
      return { label: 'Vencimiento', value: formattedDate, variant: 'warning' };
    }
    return { label: 'Vencimiento', value: formattedDate, variant: 'success' };
  };

  const getSignatureStepAssignedSummary = (step, requests = []) => {
    const stepOrder = Number(step?.step_order || step?.stepOrder || 0);
    const relatedRequests = (requests || []).filter((request) => Number(request?.stepOrder || 0) === stepOrder);
    if (!relatedRequests.length) {
      return 'Firmante no resuelto';
    }

    const labels = relatedRequests.map((request) => getSignatureRequestAssignedSummary(request)).filter(Boolean);

    return labels.join(' | ') || 'Firmante no resuelto';
  };

  const getUploadActionLabel = (payload) => {
    const subject = getDeliverableSubject(payload);
    if (!subject.preloadFilePath) {
      return 'Subir archivo';
    }
    return canPreviewInline(subject.preloadFilePath) ? 'Cambiar PDF' : 'Cambiar archivo';
  };

  // Bundle of pure helpers passed to <DeliverableCard> so the card stays presentational.
  // Declared after all referenced helpers to avoid const TDZ errors during setup.

  return {
    canApproveFillRequestForPayload,
    canPreviewInline,
    canRejectFillRequestForPayload,
    canReturnFillRequestForPayload,
    canStartDeliverableAction,
    capitalize,
    currentUserCanOperateFillStep,
    currentUserCanOperateSignatureStep,
    getCurrentFillStepCandidates,
    getCurrentFillWorkflowRequest,
    getCurrentSignatureRequestsFromSubject,
    getCurrentSignatureStepOrder,
    getCurrentSignatureStepOrderFromSubject,
    getCurrentSignatureWorkflowRequest,
    getDeliverableAccessSource,
    getDeliverableCardState,
    getDeliverableIdentidad,
    getDeliverableCurrentResponsibility,
    getDeliverableDueState,
    getDeliverablePeriodLabel,
    getDeliverableProcessLabel,
    getDeliverableProgress,
    getDeliverableSubject,
    getDeliverableUnitLabel,
    getDeliverableWorkspacePayload,
    getFileExtension,
    getFileNameFromPath,
    getFillApproveActionLabelForPayload,
    getFillRequestId,
    getFillResponsibleName,
    getSignatureRequestAssignedSummary,
    getSignatureResponsibleName,
    getSignatureStepAssignedSummary,
    getSignatureStepsFromSubject,
    getUploadActionLabel,
    hasDeliverableBeenStarted,
    hasFillWorkflowActivity,
    hasPendingFillWorkflow,
    hasSignatureWorkflowActivity,
    isFillRequestActionableByCurrentUser,
    isPdfWorkingFile,
    isReviewFillRequestForPayload,
    isSignaturePhaseDocumentStatus,
    shouldShowManageFill,
    shouldShowResetWorkflow,
    shouldShowSign,
    shouldShowSignatureFlow,
    debeTrazarRecorrido,
    shouldShowStartDeliverable,
    shouldShowUploadDeliverable,
    subjectHasWorkingArtifact,
  };
}
