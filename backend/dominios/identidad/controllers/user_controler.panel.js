// Ensamblado del PANEL OPERATIVO del usuario para una configuración de proceso.
// Extraído en la Fase 3 (God Object #2). Ver docs/docs-md-antiguos/refactor-2026-07/auditoria-refactor-user-controler-2026-07.md
//
// Es la función más compleja del controller (~400 L): orquesta ~17 queries de
// .queries.js y las primitivas de resolución de reglas para responder "qué ve este
// usuario en este proceso". Aislarla permite atacar su complejidad cognitiva sin el
// ruido del resto del fichero (Fase 4 del plan Sonar).
//
// La alimenta el endpoint GET /users/:id/process-definitions/:definitionId/panel, que
// estuvo devolviendo 500 hasta el commit a199a28 y hoy tiene golden-master
// (flows/user_workspace.test.mjs). No la toques sin correr test:char:run.
import { isDocumentPending } from "../../../services/documents/DocumentStateService.js";
import { puedeDevolverORechazarEnElRecorrido } from "../../../services/documents/reglaDeRevision.js";
import {
  doesPositionMatchRule,
  buildRuleDisplayLabel,
  buildFillStepDisplayLabel,
  canCurrentUserResetWorkflow,
  puedeTrazarElRecorrido
} from "./user_controler.primitives.js";
import {
  getActiveUserPositions,
  getDefinitionContext,
  getDefinitionScope,
  getActiveDefinitionPeriodTypes,
  getDefinitionTemplates,
  getAvailableTerms,
  getUserOwnedTemplateArtifacts,
  getUserAccessibleTasksForDefinition,
  getTaskItemsForTaskIds,
  getDocumentsForTaskItemIds,
  getUserTaskItemParticipationSummary,
  getUserPendingSignaturesForDefinition,
  getSignatureWorkflowRequestsForDocumentVersions,
  getSignatureWorkflowStepsForDocumentVersions,
  getUserPendingFillRequestsForDefinition,
  getAttachmentsForDocumentVersions,
  getFillWorkflowStepsForDocumentVersions
} from "../../../services/users/UserWorkspaceRepository.js";
import { getProcesoDeEncargosId } from "../../../services/users/bandejasDeLaPersona.js";

// ── EL OBJETO `workflow` HABLA EL VOCABULARIO DEL MODELO (frente 24, fase 4, paso 4-bis) ────────
//
// Sus ocho claves se llamaban como las OCHO TABLAS que el recorrido unificado retiro --`fill_flow`,
// `fill_requests`, `fill_steps`, `signature_requests`...--, asi que el frontend leia un contrato
// bautizado con nombres que ya no existian en ninguna parte. El nombre de una clave de API no tiene
// que seguir al de su tabla, pero SI tiene que nombrar algo: estos nombraban fosiles.
//
//   fill_flow      -> recorrido_entrega      signature_steps              -> pasos_firma
//   fill_requests  -> turnos_entrega         signature_requests           -> turnos_firma
//   fill_steps     -> pasos_entrega          total_signature_steps        -> total_pasos_firma
//   current_fill_step_order -> paso_actual_entrega
//   current_signature_step_order -> paso_actual_firma
//
// Y el objeto del recorrido lleva dentro las de SU tabla: `estado`, `paso_actual`, `pasos`.
//
// ⚠️ LAS CLAVES DE CADA FILA NO SE TOCAN --`step_order`, `assigned_person_id`, `responded_at`...--,
// y la linea esta donde debe: esas nombran un hecho (el orden de un paso, a quien se le asigno), no
// una tabla muerta. Renombrarlas es otra decision, y mas grande.

// LAS ACCIONES DE UN ENTREGABLE, en un solo sitio. Estaban escritas DOS veces en este fichero —la del
// documento y la de respaldo del entregable sin documento—, idénticas salvo de dónde leían la
// plantilla; la segunda copia es justo donde se olvida añadir una acción nueva (F36.P5.T11).
//
// `can_return` y `can_reject` son la regla de D-56 (`reglaDeRevision.js`): turno vigente propio en
// un paso de entrega de orden mayor que 1. Van las dos aunque hoy valgan lo mismo: son dos acciones
// y la pantalla pregunta por cada una. `soloLectura` las apaga como a cualquier otro `can_*`.
export const construirAcciones = ({
  userId, documentId, edicionId, hasTemplateFile, totalSignatureCount,
  fillRequests, fillWorkflow, signatureSteps, signatureRequests, userSignatures, taskItem = null,
  archivoSubido = false,
}) => {
  const puedeRevisar = puedeDevolverORechazarEnElRecorrido({ recorrido: fillWorkflow, userId });
  return {
    // Todo entregable de proceso admite carga manual (usage_role deprecado, siempre 'primary').
    can_upload_deliverable: true,
    can_download_template: Boolean(edicionId && hasTemplateFile),
    can_manage_fill: Boolean(documentId || fillRequests.length || fillWorkflow.pasos.length),
    can_review_signature_flow: Boolean(
      signatureSteps.length
      || Number(totalSignatureCount || 0) > 0
      || signatureRequests.length
    ),
    can_sign: userSignatures.some((request) => !request.responded_at),
    // Sólo si hay algo que rehacer: un turno respondido o un archivo subido (F36.P10.T3).
    can_reset_workflow: canCurrentUserResetWorkflow({ userId, fillWorkflow, signatureRequests, archivoSubido }),
    can_return: puedeRevisar,
    can_reject: puedeRevisar,
    // Trazar el recorrido al iniciar (F36.P8.T12): sólo quien responde del entregable.
    can_trace_route: taskItem ? puedeTrazarElRecorrido(taskItem, userId) : false,
    can_open_process_chat: true,
    implemented: {
      upload_deliverable: false,
      download_template: false,
      manage_fill: false,
      review_signature_flow: false,
      sign: true,
      reset_workflow: true,
      process_chat: true
    }
  };
};

export const buildUserProcessDefinitionPanel = async (pool, userId, definitionId, scopeUnitId = null) => {
  const definition = await getDefinitionContext(pool, definitionId);
  if (!definition || definition.status !== "active") {
    return null;
  }

  // SIN PUESTO VIGENTE EL PANEL TAMBIEN ABRE, si la persona tiene algo que hacer en el (D-44,
  // F36.P4.T3). Aqui habia un «sin puestos, no hay panel» que dejaba sin pantalla a quien recibe un
  // encargo sin tener cargo: sus endpoints de trabajo (iniciar, descargar, subir) ya le contestaban
  // 200, y el tablero no le pintaba la tarjeta. El acceso lo decide `hasOperationalAccess`, que con
  // cero puestos se reduce a «tiene una tarea, un turno o una firma aqui»: quien no tiene relacion
  // con nada de la configuracion sigue recibiendo `null`. La otra copia de la regla estaba en
  // `buildUserMenu` (`con_entregables`) y se quito a la vez.
  const positions = await getActiveUserPositions(pool, userId);
  // UNA FILA, LA DE LA OBLIGACION (frente 25, P26): era una lista de reglas y hoy la configuracion
  // tiene exactamente un alcance, el de su linea.
  const alcance = await getDefinitionScope(pool, definitionId);
  const alcanzaAMisPuestos = Boolean(alcance) && positions.some((position) => doesPositionMatchRule(position, alcance));
  const tasks = await getUserAccessibleTasksForDefinition(pool, userId, definitionId, scopeUnitId);
  const fillRequests = await getUserPendingFillRequestsForDefinition(pool, userId, definitionId);
  const signatures = await getUserPendingSignaturesForDefinition(pool, userId, definitionId);
  const hasOperationalAccess = Boolean(alcanzaAMisPuestos || tasks.length || fillRequests.length || signatures.length);
  if (!hasOperationalAccess) {
    return null;
  }

  const periodTypes = await getActiveDefinitionPeriodTypes(pool, definitionId);
  const templates = await getDefinitionTemplates(pool, definitionId);
  const terms = await getAvailableTerms(pool);
  const userPackages = await getUserOwnedTemplateArtifacts(pool, userId);
  const taskIds = tasks.map((task) => task.id);
  // Cada entregable sale marcado con su destino —el tablero o una bandeja— (D-55). El proceso que
  // aloja los encargos libres se resuelve como en el menu, para que las dos lecturas coincidan.
  const procesoDeEncargosId = taskIds.length ? await getProcesoDeEncargosId(pool) : null;
  const taskItems = await getTaskItemsForTaskIds(pool, taskIds, userId, { procesoDeEncargosId });
  const taskItemIds = taskItems.map((item) => Number(item.id || 0)).filter((id) => id > 0);
  const taskItemDocuments = await getDocumentsForTaskItemIds(pool, taskItemIds);
  const taskItemParticipation = await getUserTaskItemParticipationSummary(pool, userId, taskItemIds);
  const taskItemsByTask = new Map();
  taskItems.forEach((item) => {
    if (!taskItemsByTask.has(item.task_id)) {
      taskItemsByTask.set(item.task_id, []);
    }
    taskItemsByTask.get(item.task_id).push(item);
  });
  const participationByTaskItemId = new Map(
    taskItemParticipation.map((item) => [
      Number(item.task_item_id),
      {
        has_past_fill: Number(item.has_past_fill || 0) === 1,
        has_past_signature: Number(item.has_past_signature || 0) === 1,
      }
    ])
  );

  const fillWorkflowSteps = await getFillWorkflowStepsForDocumentVersions(
    pool,
    taskItemDocuments
      .map((item) => Number(item.document_version_id || 0))
      .filter((id) => id > 0)
  );
  const documentVersionIds = taskItemDocuments
    .map((item) => Number(item.document_version_id || 0))
    .filter((id) => id > 0);
  const signatureWorkflowRequests = await getSignatureWorkflowRequestsForDocumentVersions(pool, documentVersionIds);
  const signatureWorkflowSteps = await getSignatureWorkflowStepsForDocumentVersions(pool, documentVersionIds);
  const documentAttachments = await getAttachmentsForDocumentVersions(pool, documentVersionIds);
  const attachmentsByDocumentVersion = new Map();
  documentAttachments.forEach((row) => {
    const key = Number(row.document_version_id);
    if (!attachmentsByDocumentVersion.has(key)) {
      attachmentsByDocumentVersion.set(key, []);
    }
    attachmentsByDocumentVersion.get(key).push({
      id: Number(row.id),
      document_version_id: key,
      kind: row.kind,
      file_path: row.file_path,
      file_name: row.file_name,
      mime_type: row.mime_type || null,
      size_bytes: row.size_bytes != null ? Number(row.size_bytes) : null,
      description: row.description || null,
      uploaded_by_person_id: row.uploaded_by_person_id != null ? Number(row.uploaded_by_person_id) : null,
      sort_order: Number(row.sort_order || 1),
      created_at: row.created_at,
    });
  });
  const fillRequestsByDocumentVersion = new Map();
  fillRequests.forEach((request) => {
    const key = Number(request.document_version_id);
    if (!fillRequestsByDocumentVersion.has(key)) {
      fillRequestsByDocumentVersion.set(key, []);
    }
    fillRequestsByDocumentVersion.get(key).push(request);
  });
  const userSignaturesByDocumentVersion = new Map();
  signatures.forEach((request) => {
    const key = Number(request.document_version_id);
    if (!userSignaturesByDocumentVersion.has(key)) {
      userSignaturesByDocumentVersion.set(key, []);
    }
    userSignaturesByDocumentVersion.get(key).push(request);
  });
  const signatureWorkflowRequestsByDocumentVersion = new Map();
  signatureWorkflowRequests.forEach((request) => {
    const key = Number(request.document_version_id);
    if (!signatureWorkflowRequestsByDocumentVersion.has(key)) {
      signatureWorkflowRequestsByDocumentVersion.set(key, []);
    }
    signatureWorkflowRequestsByDocumentVersion.get(key).push(request);
  });
  const signatureWorkflowStepsByDocumentVersion = new Map();
  signatureWorkflowSteps.forEach((step) => {
    const key = Number(step.document_version_id);
    if (!signatureWorkflowStepsByDocumentVersion.has(key)) {
      signatureWorkflowStepsByDocumentVersion.set(key, []);
    }
    signatureWorkflowStepsByDocumentVersion.get(key).push({
      id: Number(step.id),
      step_order: Number(step.step_order),
      code: step.code || null,
      name: step.name || null,
      slot: step.slot || null,
      // CUÁNTOS FIRMANTES TIENE EL PASO, que es lo que de verdad se puede decir de un paso con N.
      //
      // Aquí viajaban SIETE claves más y las siete se retiraron en el paso 3b de la fase 4 del
      // frente 24 (§10 del plan), cada una por su motivo:
      //   · `template_id` — no hay cabecera: el paso lleva su propio origen.
      //   · `approval_mode`, `required_signers_min`, `required_signers_max` — el cupo entero. Se
      //     firma el cupo completo, así que no hay modo que elegir.
      //   · `is_required` — su variante `0` era un bloqueo silencioso y más tarde, no «opcional».
      //   · `selection_mode` — `auto_one` era «el id más bajo» y `manual` no lo creaba ninguna
      //     pantalla.
      //   · `resolver_type`, `cargo_code` y `cargo_name` — son hechos DE CADA FIRMANTE, no del paso.
      //     La columna del paso traía el del primero y los demás no tenían reflejo; quien los
      //     necesita lee `turnos_firma`, que trae una fila por turno con SU cargo.
      signer_count: Number(step.signer_count || 0),
      // Quién firma, por su nombre o su cargo si se declaró así; null si se resuelve al abrir el
      // turno (F36.P5.T8: la línea «elabora → firma» del detalle).
      firmantes: step.firmantes || null
    });
  });
  const fillWorkflowByDocumentVersion = new Map();
  fillWorkflowSteps.forEach((step) => {
    const key = Number(step.document_version_id);
    if (!fillWorkflowByDocumentVersion.has(key)) {
      fillWorkflowByDocumentVersion.set(key, {
        estado: step.recorrido_estado,
        paso_actual: step.current_step_order ? Number(step.current_step_order) : null,
        pasos: []
      });
    }
    fillWorkflowByDocumentVersion.get(key).pasos.push({
      id: Number(step.fill_flow_step_id),
      step_order: Number(step.step_order),
      resolver_type: step.resolver_type,
      // `selection_mode`, `is_required` y `can_reject` NO viajan desde la fase 4 del frente 24: las
      // tres se retiraron del paso (§10 del plan). Enviarlas en `false` seria peor que no enviarlas
      // --afirmaria algo-- y el frontend ya las lee a la defensiva.
      turno_id: step.turno_id ? Number(step.turno_id) : null,
      assigned_person_id: step.assigned_person_id ? Number(step.assigned_person_id) : null,
      is_manual: Boolean(step.is_manual),
      estado: step.request_status || "pendiente",
      requested_at: step.requested_at || null,
      responded_at: step.responded_at || null,
      response_note: step.response_note || null,
      assigned_person_name: step.assigned_person_name || null,
      display_label: buildFillStepDisplayLabel(step),
      cargo_name: step.cargo_name || null,
      position_title: step.position_title || null,
      unit_name: step.unit_name || null,
      unit_type_name: step.unit_type_name || null
    });
  });

  const getCurrentSignatureStepOrder = (requests = []) => {
    const pendingLike = (Array.isArray(requests) ? requests : [])
      .filter((request) => {
        const code = String(request?.request_status_code || request?.status || "").trim().toLowerCase();
        return ["pendiente", "en_progreso"].includes(code) && !request?.responded_at;
      })
      .sort((a, b) => Number(a?.step_order || 0) - Number(b?.step_order || 0));

    return pendingLike.length ? (Number(pendingLike[0]?.step_order || 0) || null) : null;
  };

  const documents = taskItemDocuments
    .filter((item) => item.document_id)
    .map((item) => {
      const taskItem = taskItems.find((candidate) => Number(candidate.id) === Number(item.task_item_id)) || null;
      const documentVersionId = Number(item.document_version_id || 0);
      const relatedFillRequests = fillRequestsByDocumentVersion.get(documentVersionId) || [];
      const relatedSignatureRequests = signatureWorkflowRequestsByDocumentVersion.get(documentVersionId) || [];
      const relatedSignatureSteps = signatureWorkflowStepsByDocumentVersion.get(documentVersionId) || [];
      const relatedUserSignatures = userSignaturesByDocumentVersion.get(documentVersionId) || [];
      const relatedAttachments = attachmentsByDocumentVersion.get(documentVersionId) || [];
      const currentSignatureStepOrder = getCurrentSignatureStepOrder(relatedSignatureRequests);
      const fillWorkflow = fillWorkflowByDocumentVersion.get(documentVersionId) || {
        estado: null,
        paso_actual: null,
        pasos: []
      };
      return {
        document_id: item.document_id,
        task_id: taskItem?.task_id || null,
        task_item_id: item.task_item_id,
        origin_unit_id: item.origin_unit_id,
        unit_label: item.origin_unit_label || null,
        edicion_id: taskItem?.edicion_id || null,
        template_artifact_name: taskItem?.template_artifact_name || null,
        emision: taskItem?.emision || null,
        recorrido: taskItem?.recorrido || null,
        recorrido_por_trazar: Boolean(taskItem?.recorrido_por_trazar),
        recipient_name: taskItem?.recipient_name || null,
        start_date: taskItem?.start_date || null,
        end_date: taskItem?.end_date || null,
        user_started_at: taskItem?.user_started_at || null,
        document_status: item.document_status,
        // terminado, rechazado o null: la regla del centro documental (F36.P6.T13).
        cierre: item.cierre || null,
        document_version_id: item.document_version_id,
        document_version: item.document_version,
        working_file_path: item.working_file_path,
        final_file_path: item.final_file_path,
        pending_signature_count: item.pending_signature_count,
        total_signature_count: item.total_signature_count,
        pending_fill_count: relatedFillRequests.filter((request) => !request.responded_at).length,
        total_fill_count: relatedFillRequests.length,
        attachments: relatedAttachments,
        attachment_count: relatedAttachments.length,
        workflow: {
          turnos_entrega: relatedFillRequests,
          recorrido_entrega: fillWorkflow,
          pasos_entrega: fillWorkflow.pasos,
          pasos_firma: relatedSignatureSteps,
          turnos_firma: relatedSignatureRequests,
          total_pasos_firma: relatedSignatureSteps.length,
          paso_actual_entrega: fillWorkflow.paso_actual || relatedFillRequests[0]?.step_order || null,
          paso_actual_firma: currentSignatureStepOrder
        },
        actions: construirAcciones({
          userId,
          documentId: item.document_id,
          edicionId: taskItem?.edicion_id,
          hasTemplateFile: taskItem?.has_template_file,
          totalSignatureCount: item.total_signature_count,
          fillRequests: relatedFillRequests,
          fillWorkflow,
          signatureSteps: relatedSignatureSteps,
          signatureRequests: relatedSignatureRequests,
          userSignatures: relatedUserSignatures,
          taskItem,
          // El documento de la ronda o un anexo: lo que se perdería al reiniciar (F36.P10.T3).
          archivoSubido: Boolean(item.working_file_path || item.final_file_path || relatedAttachments.length),
        })
      };
    });
  // El estado del documento por entregable: es lo que decide si algo sigue pendiente desde que
  // `task_items.status` se retiro (2026-08-23).
  const documentStatusByTaskItemId = new Map();
  documents.forEach((document) => {
    const key = Number(document.task_item_id || 0);
    if (key && !documentStatusByTaskItemId.has(key)) {
      documentStatusByTaskItemId.set(key, document.status);
    }
  });

  // Agrupa los documentos ya enriquecidos (incluyen attachments) por task_item.
  const documentsByTaskItemId = new Map();
  documents.forEach((document) => {
    const key = Number(document.task_item_id || 0);
    if (!documentsByTaskItemId.has(key)) {
      documentsByTaskItemId.set(key, []);
    }
    documentsByTaskItemId.get(key).push(document);
  });
  const enrichedTasks = tasks.map((task) => {
    const items = (taskItemsByTask.get(task.id) || []).map((item) => {
      const relatedDocuments = documentsByTaskItemId.get(Number(item.id)) || [];
      const relatedDocument = relatedDocuments[0] || null;
      const documentVersionId = Number(relatedDocument?.document_version_id || 0);
      const relatedFillRequests = documentVersionId ? (fillRequestsByDocumentVersion.get(documentVersionId) || []) : [];
      const relatedSignatureRequests = documentVersionId ? (signatureWorkflowRequestsByDocumentVersion.get(documentVersionId) || []) : [];
      const relatedSignatureSteps = documentVersionId ? (signatureWorkflowStepsByDocumentVersion.get(documentVersionId) || []) : [];
      const relatedUserSignatures = documentVersionId ? (userSignaturesByDocumentVersion.get(documentVersionId) || []) : [];
      const currentSignatureStepOrder = getCurrentSignatureStepOrder(relatedSignatureRequests);
      const fillWorkflow = documentVersionId
        ? (fillWorkflowByDocumentVersion.get(documentVersionId) || { estado: null, paso_actual: null, pasos: [] })
        : { estado: null, paso_actual: null, pasos: [] };
      const actions = relatedDocument?.actions || construirAcciones({
        userId,
        documentId: item.document_id,
        edicionId: item.edicion_id,
        hasTemplateFile: item.has_template_file,
        totalSignatureCount: item.total_signature_count,
        fillRequests: relatedFillRequests,
        fillWorkflow,
        signatureSteps: relatedSignatureSteps,
        signatureRequests: relatedSignatureRequests,
        userSignatures: relatedUserSignatures,
        taskItem: item,
      });
      return {
        ...item,
        start_date: relatedDocument?.start_date ?? item.start_date ?? null,
        end_date: relatedDocument?.end_date ?? item.end_date ?? null,
        user_started_at: relatedDocument?.user_started_at ?? item.user_started_at ?? null,
        origin_unit_id: relatedDocument?.origin_unit_id ?? item.origin_unit_id ?? task.responsible_unit_id ?? null,
        unit_label: relatedDocument?.unit_label ?? item.origin_unit_label ?? item.unit_label ?? task.responsible_unit_label ?? null,
        document_count: relatedDocuments.length,
        attachments: relatedDocument?.attachments || [],
        attachment_count: relatedDocument?.attachment_count ?? (relatedDocument?.attachments?.length || 0),
        participation: participationByTaskItemId.get(Number(item.id)) || {
          has_past_fill: false,
          has_past_signature: false,
        },
        pending_fill_count: relatedDocument?.pending_fill_count ?? relatedFillRequests.filter((request) => !request.responded_at).length,
        total_fill_count: relatedDocument?.total_fill_count ?? relatedFillRequests.length,
        workflow: relatedDocument?.workflow || {
          turnos_entrega: relatedFillRequests,
          recorrido_entrega: fillWorkflow,
          pasos_entrega: fillWorkflow.pasos,
          pasos_firma: relatedSignatureSteps,
          turnos_firma: relatedSignatureRequests,
          total_pasos_firma: relatedSignatureSteps.length,
          paso_actual_entrega: fillWorkflow.paso_actual || relatedFillRequests[0]?.step_order || null,
          paso_actual_firma: currentSignatureStepOrder
        },
        actions,
        document: relatedDocument,
        documents: relatedDocuments
      };
    });
    // Lo pendiente se lee del DOCUMENTO, no del entregable: `task_items.status` se retiró el
    // 2026-08-23 porque no lo escribía nadie y se quedaba en 'pendiente' para siempre — así que
    // este contador daba SIEMPRE el total, y lo parecía correcto por accidente.
    const pendingItems = items.filter((item) => isDocumentPending(item.document?.status)).length;
    return {
      ...task,
      task_item_count: items.length,
      pending_task_items: pendingItems,
      items
    };
  });

  // "Poder lanzar" = la configuracion corre en al menos un tipo de periodo o, si el proceso es
  // permanente, se lanza sin periodo (D-58). Las fechas de vencimiento viven en la tarea y en los
  // entregables, no en un periodo propio.
  // Y que la persona ocupe un puesto: lanzar reparte por regla, y hasta F36.P4.T3 a quien no tiene
  // cargo lo paraba el «sin puestos, no hay panel» de arriba. Se conserva aqui, donde se decide.
  const esPermanente = definition.process_ciclo === "permanente";
  const canLaunch = (esPermanente || periodTypes.length > 0) && positions.length > 0;

  return {
    definition: {
      ...definition,
      // `rules_count` y `matching_rules_count` se fueron con la tabla (frente 25, P26): contaban
      // filas de un conjunto que ahora tiene exactamente una. Lo que el panel necesitaba saber de
      // verdad es si la obligacion alcanza a alguno de MIS puestos.
      alcanza_a_mis_puestos: alcanzaAMisPuestos,
      templates_count: templates.length,
      period_types_count: periodTypes.length,
      chat_context: {
        process_id: Number(definition.process_id),
        accessible_scope_unit_ids: Array.from(
          new Set(
            taskItems
              .map((item) => Number(item.scope_unit_id || 0))
              .filter((value) => Number.isFinite(value) && value > 0)
          )
        )
      }
    },
    summary: {
      tasks_total: enrichedTasks.length,
      tasks_pending: enrichedTasks.filter((task) => task.status !== "completada" && task.status !== "cancelada").length,
      task_items_pending: taskItems.filter((item) => isDocumentPending(documentStatusByTaskItemId.get(Number(item.id)))).length,
      documents_total: documents.length,
      // Ultimo nombre muerto del resumen: `fill_requests_pending`. Lo lee NADIE en el frontend
      // --comprobado-- pero viaja en la API, asi que se renombra con los demas y no se retira:
      // retirar una cifra del resumen es otra decision.
      turnos_entrega_pendientes: fillRequests.filter((request) => !request.responded_at).length,
      signatures_pending: signatures.filter((signature) => !signature.responded_at).length,
      user_packages_total: userPackages.length
    },
    permissions: {
      can_launch_manual: canLaunch,
      can_use_existing_term: canLaunch,
      has_document: templates.length > 0
    },
    tasks: enrichedTasks,
    documents,
    // ⚠️ `turnos_entrega_pendientes` SE LLAMABA `fill_requests`, y al renombrarla aparecio que NO LA
    // LEE NADIE en el frontend --ni ella ni su hermana `signatures`, que viene de otro endpoint--.
    // Se renombra en vez de quitarse: retirar una clave de una respuesta es otra decision, y aqui lo
    // que tocaba era que el nombre dejara de apuntar a una tabla que no existe. Lo que si la usa es
    // el propio panel, para decidir `hasOperationalAccess`.
    turnos_entrega_pendientes: fillRequests,
    signatures,
    dependencies: {
      // UNA FILA O NINGUNA (frente 25, P26). Era la lista de reglas que alcanzaban a esta persona;
      // hoy es el alcance de la obligacion, y sale solo si la alcanza.
      rules: alcanzaAMisPuestos
        ? [{ ...alcance, display_label: buildRuleDisplayLabel(alcance) }]
        : [],
      period_types: periodTypes,
      templates
    },
    user_packages: userPackages,
    available_terms: terms
  };
};
