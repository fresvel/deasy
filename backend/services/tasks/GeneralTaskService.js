// GeneralTaskService — alta de tareas sueltas y de entregables añadidos por el usuario.
//
// Extraído de `controllers/users/user_controler.js::createGeneralTask` (362 L, CC 75) en la
// Fase D del plan de calidad. Los controllers son transporte: aquí viven la transacción, la
// resolución de la plantilla ligada, la emisión y el recorrido de su vínculo (D-54) y la
// materialización del flujo de runtime.
//
// Un mismo endpoint cubre DOS altas distintas, y por eso la entrada es común:
//   - mode="derived": añade un ENTREGABLE a una tarea que ya existe (réplica auto-asignada, o
//     envío de recorrido libre a otra persona).
//   - mode="free": crea una TAREA suelta bajo el "Proceso por defecto" (el comodín de recorrido libre de
//     las tareas ad-hoc), con un único entregable endosado. Pertenece al periodo Permanente y
//     lleva sus propias fechas (D-52): no crea ningún periodo.
//
// Desde el 2026-12-04 (F25.P3.T10) el encargo libre puede llevar una PLANTILLA PERSONAL: un archivo
// que sube quien encarga —de él nace la plantilla, suya y del proceso del encargo— o una propia
// que ya tenía. El entregable llega a ella directamente, sin vínculo (D-40). El modo derivado no
// cambia: el controller rechaza una plantilla personal en él.
//
// Los errores de negocio se lanzan como `Error` a secas, igual que antes: el controller los
// traduce todos a 400. No se ha introducido `HttpError` aquí porque eso cambiaría el contrato
// de error caracterizado, y esto es un refactor, no un arreglo.

import {
  ensureDocumentForTaskItem,
  materializeRuntimeFlowForTaskItem,
} from "../admin/TaskGenerationService.js";
import {
  buscarPlantillaPersonalUsable,
  descartarPlantillaSubida,
  listarPlantillasPersonales,
  registrarPlantillaPersonal,
  subirPlantillaPersonal,
} from "../admin/templates/plantillaPersonal.js";

const GENERAL_PROCESS_SLUG = "default";

// ---------------------------------------------------------------------------------------------
// Consultas de apoyo (movidas desde el que hoy es services/users/UserWorkspaceRepository.js, donde eran de
// uso exclusivo de createGeneralTask).
// ---------------------------------------------------------------------------------------------

/**
 * El periodo Permanente: al que pertenece todo encargo libre (D-52). El periodo es sólo
 * pertenencia; las fechas del encargo viven en su tarea y en su entregable. Lo crea el bootstrap.
 */
export const getPermanentTermId = async (connection) => {
  const [rows] = await connection.query(
    `SELECT trm.id
     FROM terms trm
     INNER JOIN term_types tt ON tt.id = trm.term_type_id
     WHERE tt.code = 'PERM'
     ORDER BY trm.id ASC
     LIMIT 1`
  );
  return rows?.[0]?.id ? Number(rows[0].id) : null;
};

/** Configuración activa del proceso "por defecto" (el comodín de recorrido libre de las tareas ad-hoc). */
export const getActiveGeneralDefinition = async (conn) => {
  const [rows] = await conn.query(
    `SELECT pdv.id
     FROM process_definition_versions pdv
     INNER JOIN lineas lin ON lin.id = pdv.linea_id
     INNER JOIN processes p ON p.id = lin.process_id
     WHERE p.slug = ? AND pdv.status = 'active'
     ORDER BY pdv.id DESC
     LIMIT 1`,
    [GENERAL_PROCESS_SLUG]
  );
  return rows?.[0]?.id ? Number(rows[0].id) : null;
};

/** El proceso al que pertenece una configuración: es el que lleva una plantilla personal (D-40). */
export const getProcessOfDefinition = async (conn, definitionId) => {
  const [rows] = await conn.query(
    `SELECT lin.process_id
     FROM process_definition_versions pdv
     INNER JOIN lineas lin ON lin.id = pdv.linea_id
     WHERE pdv.id = ?
     LIMIT 1`,
    [definitionId]
  );
  return rows?.[0]?.process_id ? Number(rows[0].process_id) : null;
};

/**
 * Resuelve la posición vigente del usuario en una unidad concreta.
 * Sin unidad devuelve `null` — y eso es intencionado: quien llama lo trata como "no tienes
 * posición aquí", que es el guard que rechaza una tarea libre sin unidad de contexto.
 */
export const resolveUserPositionInUnit = async (conn, personId, unitId) => {
  if (!unitId) return null;
  const [rows] = await conn.query(
    `SELECT up.id
     FROM position_assignments pa
     INNER JOIN unit_positions up ON up.id = pa.position_id
     WHERE pa.person_id = ? AND pa.is_current = 1 AND up.unit_id = ?
     ORDER BY up.id ASC
     LIMIT 1`,
    [personId, unitId]
  );
  return rows?.[0]?.id ? Number(rows[0].id) : null;
};

// ---------------------------------------------------------------------------------------------
// Entrada
// ---------------------------------------------------------------------------------------------

/**
 * Normaliza el cuerpo de la petición. Lo consume el controller para sus guards de entrada
 * (título obligatorio, tarea de origen en modo derivado) ANTES de abrir ninguna conexión, así
 * que el orden de los guards no cambia.
 */
// Un encargo con archivo llega como `multipart/form-data`, y ahí todo campo es texto: el
// flujo viaja serializado. Sin archivo sigue llegando como objeto, en JSON.
const objetoDe = (valor) => {
  if (valor && typeof valor === "object") return valor;
  if (typeof valor !== "string" || !valor.trim()) return null;
  try {
    const leido = JSON.parse(valor);
    return leido && typeof leido === "object" ? leido : null;
  } catch {
    return null;
  }
};

export const parseGeneralTaskInput = (body) => {
  const source = body || {};
  return {
    mode: String(source.mode || "free").trim().toLowerCase(), // 'free' | 'derived'
    title: String(source.title || "").trim(),
    description: String(source.description || "").trim() || null,
    // Las fechas del encargo libre: son suyas, no de un periodo (D-52).
    startDate: String(source.start_date || "").trim() || null,
    endDate: String(source.end_date || "").trim() || null,
    sourceTaskId: source.source_task_id
      ? Number(source.source_task_id)
      : (source.parent_task_id ? Number(source.parent_task_id) : null),
    sourceTaskItemId: source.source_task_item_id ? Number(source.source_task_item_id) : null,
    requestedUnitId: source.unit_id ? Number(source.unit_id) : null,
    // Plantilla ligada a instanciar a mano (emisión múltiple). Sin ella = alta genérica legacy.
    processDefinitionTemplateId: source.vinculo_id
      ? Number(source.vinculo_id)
      : null,
    // Destinatario (compat legacy: recorrido libre simple = 1 destinatario firmante).
    recipientPersonId: source.recipient_person_id ? Number(source.recipient_person_id) : null,
    // P1 recorrido libre: flujo definido al enviar { entrega:[{person_id}...], firma:[{person_id}...] }.
    // "me" en el frontend se resuelve al creador antes de enviar.
    runtimeFlow: objetoDe(source.flow),
    // Una plantilla PROPIA ya creada, para volver a encargar con ella (F25.P3.T10). El archivo de
    // una nueva no viaja aquí: es un fichero y lo recoge el router.
    plantillaEdicionId: source.plantilla_edicion_id ? Number(source.plantilla_edicion_id) : null,
  };
};

// ---------------------------------------------------------------------------------------------
// Piezas compartidas por los dos modos
// ---------------------------------------------------------------------------------------------

/** Destinatario existente y activo. Mismo contrato de error en los dos modos. */
const assertRecipientExists = async (connection, recipientPersonId) => {
  const [recipRows] = await connection.query(
    `SELECT id FROM persons WHERE id = ? AND is_active = 1 LIMIT 1`,
    [recipientPersonId]
  );
  if (!recipRows?.length) {
    throw new Error("El destinatario no es válido.");
  }
};

/**
 * Primera plantilla ligada de una configuración de proceso, en el orden que declara la propia
 * configuración. Devuelve la fila cruda: cada modo aplica DESPUÉS sus propias comprobaciones y
 * su propio mensaje. Sólo la usa ya el alta derivada sin vínculo (legacy): el encargo libre sin
 * papel dejó de apuntar a esta plantilla (D-50, F36.P4.T2).
 */
const getFirstProcessTemplate = async (connection, definitionId) => {
  const [rows] = await connection.query(
    `SELECT id, edicion_id
     FROM vinculos
     WHERE process_definition_id = ?
     ORDER BY sort_order ASC, id ASC
     LIMIT 1`,
    [definitionId]
  );
  return rows?.[0] || null;
};

// ---------------------------------------------------------------------------------------------
// Modo "derived": entregable añadido a una tarea existente
// ---------------------------------------------------------------------------------------------

const loadSourceTask = async (connection, sourceTaskId) => {
  const [sourceRows] = await connection.query(
    `SELECT
       t.id,
       t.process_definition_id,
       t.term_id,
       t.scope_unit_id,
       t.start_date,
       t.end_date
     FROM tasks t
     WHERE t.id = ?
     LIMIT 1`,
    [sourceTaskId]
  );
  const sourceTask = sourceRows?.[0];
  if (!sourceTask) {
    throw new Error("La tarea de origen no existe.");
  }
  return sourceTask;
};

/**
 * Plantilla a instanciar, con la emisión y el recorrido de su vínculo (D-54).
 * - Con `vinculo_id`: la instancia hereda la config de la plantilla ligada del proceso origen, y
 *   se rechaza la emisión `unica` (la crea el lanzamiento, no admite más entregas). Aquí se
 *   pregunta CUÁNTAS VECES se entrega; el recorrido no decide esto.
 * - Sin él: alta genérica legacy contra la plantilla base del proceso por defecto, que se trata
 *   como de recorrido `fijo` (auto-asignada al creador, sin flujo de runtime), diga lo que diga
 *   su vínculo.
 */
const resolveDeliverableTemplate = async (
  connection,
  { processDefinitionTemplateId, sourceTask, definitionId }
) => {
  if (processDefinitionTemplateId) {
    const [tplRows] = await connection.query(
      `SELECT id, edicion_id, emision, recorrido, process_definition_id
       FROM vinculos
       WHERE id = ?
       LIMIT 1`,
      [processDefinitionTemplateId]
    );
    const tpl = tplRows?.[0];
    if (!tpl) {
      throw new Error("La plantilla del entregable no existe.");
    }
    if (Number(tpl.process_definition_id) !== Number(sourceTask.process_definition_id)) {
      throw new Error("La plantilla no pertenece al proceso de la tarea origen.");
    }
    if (String(tpl.emision || "unica") === "unica") {
      throw new Error("Este entregable es de instancia única: no admite réplicas ni envíos.");
    }
    return {
      definitionTemplateId: Number(tpl.id),
      templateArtifactId: Number(tpl.edicion_id),
      emision: "multiple",
      recorrido: String(tpl.recorrido || "fijo"),
    };
  }

  // Legacy: entregable genérico del proceso default, auto-asignado al creador.
  const defaultTemplate = await getFirstProcessTemplate(connection, definitionId);
  const templateArtifactId = defaultTemplate?.edicion_id
    ? Number(defaultTemplate.edicion_id)
    : null;
  const definitionTemplateId = defaultTemplate?.id ? Number(defaultTemplate.id) : null;
  if (!templateArtifactId || !definitionTemplateId) {
    throw new Error("El proceso default no tiene una plantilla base para entregables agregados.");
  }
  return { definitionTemplateId, templateArtifactId, emision: "multiple", recorrido: "fijo" };
};

/**
 * Destinatario / dueño según el RECORRIDO del vínculo:
 *  - fijo: auto-asignado al creador (target = creador → dueño = creador).
 *  - libre: el destinatario elegido es el dueño/firmante; el creador queda como autor (assignee).
 */
const resolveDerivedTarget = async (
  connection,
  { recorrido, recipientPersonId, runtimeFlow, authenticatedUserId, responsiblePositionId, sourceUnitId }
) => {
  if (recorrido !== "libre") {
    // Recorrido fijo: el entregable es del creador. Antes esto devolvia ademas un «destino» que era
    // copia de `created_by_person_id` y de `responsible_position_id` — tres columnas para el mismo
    // dato. Con los destinos retirados (2026-08-23) solo queda la unidad, que si es propia.
    return { targetUnitId: sourceUnitId };
  }

  if (recipientPersonId) {
    await assertRecipientExists(connection, recipientPersonId);
  }

  // ── UN ENVIO ROUTED EXIGE SU FLUJO. Cerrado el 2026-08-23 ──────────────────────────────
  // Antes se admitia el envio SIN flujo si traia un destinatario, y entonces no se materializaba
  // ningun flujo de firma: el unico rastro de a quien iba dirigido era la columna
  // `target_person_id`. Esa rama era el motivo por el que esa columna no se podia retirar.
  //
  // Decision del dueño (2026-08-23): ese caso NO EXISTE en la institucion. Solo hay una forma de
  // enviar —diciendo quien elabora y quien firma— y de ese flujo se deriva el destinatario.
  // Medido: la interfaz ya lo hacia asi (`useGeneralTask.js:110`), asi que esto formaliza lo que
  // ya ocurre.
  //
  // VA EL ULTIMO de los guards a proposito (regla 6 del metodo: el orden es contrato). Un
  // destinatario invalido sigue dando su propio error, como antes; el flujo que falta es lo que
  // se comprueba cuando lo demas ya esta bien.
  if (!runtimeFlow) {
    const error = new Error(
      "Un envío necesita su flujo: indica al menos quién elabora el entregable y quién lo firma."
    );
    error.statusCode = 400;
    throw error;
  }
  // El destinatario NO se guarda: es el flujo. Se comprueba que exista si viene —el cliente lo
  // sigue mandando como cortesia— pero no se persiste en ninguna columna.
  return { targetUnitId: null };
};

const insertDerivedTaskItem = async (connection, {
  sourceTaskId,
  definitionTemplateId,
  itemTitle,
  instructions,
  authenticatedUserId,
  sourceTaskItemId,
  targetUnitId,
  responsiblePositionId,
  sourceTask,
}) => {
  const [itemResult] = await connection.query(
    // `edicion_id` salia de aqui hasta el 2026-10-04 (frente 23, F2.1). Era la copia de
    // `vinculos.edicion_id` del vinculo de la linea de arriba.
    `INSERT INTO task_items (
       task_id,
       vinculo_id,
       origin_kind,
       title,
       instructions,
       sort_order,
       created_by_person_id,
       source_task_item_id,
       target_unit_id,
       responsible_position_id,
       assigned_person_id,
       start_date,
       end_date
     ) VALUES (?, ?, 'user_added', ?, ?, 999, ?, ?, ?, ?, ?, ?, ?)`,
    [
      sourceTaskId,
      definitionTemplateId,
      itemTitle,
      instructions || null,
      authenticatedUserId,
      sourceTaskItemId || null,
      targetUnitId,
      responsiblePositionId,
      authenticatedUserId,
      sourceTask.start_date,
      sourceTask.end_date || null,
    ]
  );
  return Number(itemResult.insertId);
};

/**
 * Fila que consume `ensureDocumentForTaskItem` en el modo derivado. Lleva
 * `template_artifact_name` — la tarea libre NO lo selecciona, y esa asimetría es del código
 * original: no la unifiques sin comprobar qué hace el nombre aguas abajo.
 */
const loadDerivedTaskItemRow = async (connection, taskItemId) => {
  const [taskItemRows] = await connection.query(
    `SELECT
       ti.id,
       ti.task_id,
       pdt.edicion_id,
       ti.assigned_person_id,
       ti.target_unit_id,
       ti.responsible_position_id,
       COALESCE(ti.title, tar_dl.display_name) AS template_artifact_name
     FROM task_items ti
     LEFT JOIN plantilla_del_entregable pdt ON pdt.task_item_id = ti.id
     LEFT JOIN ediciones tar ON tar.id = pdt.edicion_id
 LEFT JOIN catalogo_documental tar_dl ON tar_dl.id = tar.catalogo_documental_id
     WHERE ti.id = ?
     LIMIT 1`,
    [taskItemId]
  );
  return taskItemRows[0];
};

const createDerivedDeliverable = async (connection, { authenticatedUserId, input, definitionId }) => {
  const sourceTask = await loadSourceTask(connection, input.sourceTaskId);

  const sourceUnitId = sourceTask.scope_unit_id || input.requestedUnitId || null;
  const responsiblePositionId = await resolveUserPositionInUnit(connection, authenticatedUserId, sourceUnitId);
  if (!responsiblePositionId) {
    throw new Error("No tienes una posición vigente en la unidad de la tarea origen.");
  }

  const { definitionTemplateId, emision, recorrido } = await resolveDeliverableTemplate(connection, {
    processDefinitionTemplateId: input.processDefinitionTemplateId,
    sourceTask,
    definitionId,
  });

  const { targetUnitId } = await resolveDerivedTarget(connection, {
    recorrido,
    recipientPersonId: input.recipientPersonId,
    runtimeFlow: input.runtimeFlow,
    authenticatedUserId,
    responsiblePositionId,
    sourceUnitId,
  });

  const taskItemId = await insertDerivedTaskItem(connection, {
    sourceTaskId: input.sourceTaskId,
    definitionTemplateId,
    // El título es siempre la etiqueta limpia. Lo que se pide va aparte, en `instructions`
    // (D-42): pegado al título no cabía en sus 180 caracteres.
    itemTitle: input.title,
    instructions: input.description,
    authenticatedUserId,
    sourceTaskItemId: input.sourceTaskItemId,
    targetUnitId,
    responsiblePositionId,
    sourceTask,
  });

  const taskItemRow = await loadDerivedTaskItemRow(connection, taskItemId);

  // Recorrido libre: si el usuario definió el flujo al enviar, se materializa POR INSTANCIA
  // (specific_person).
  if (recorrido === "libre" && input.runtimeFlow) {
    // `processDefinitionTemplateId` ya no viaja: lo necesitaban las cabeceras viejas, que se
    // retiraron en el paso 4 de la fase 4 del frente 24. La receta de runtime cuelga del ENTREGABLE.
    await materializeRuntimeFlowForTaskItem(connection, { taskItemId, flow: input.runtimeFlow });
  }
  await ensureDocumentForTaskItem(connection, taskItemRow);

  return {
    result: "ok",
    mode: input.mode,
    emision,
    recorrido,
    // El destinatario ya no se guarda: vive en el flujo. Se devuelve lo que mando el cliente para
    // que su pantalla no cambie de forma mientras se rediseña la vista de los envíos de recorrido libre.
    recipient_person_id: recorrido === "libre" ? (input.recipientPersonId || null) : null,
    task_id: input.sourceTaskId,
    task_item_id: taskItemId,
    definition_id: sourceTask.process_definition_id,
    unit_id: sourceUnitId,
    responsible_position_id: responsiblePositionId,
  };
};

// ---------------------------------------------------------------------------------------------
// Modo "free": tarea suelta bajo el proceso por defecto
// ---------------------------------------------------------------------------------------------

/**
 * Las fechas del encargo libre, ya normalizadas. Son de la tarea y de su entregable (D-52): el
 * periodo al que pertenece, Permanente, no las da. Sin inicio vale hoy. Sin vencimiento el encargo
 * queda SIN fecha de fin (NULL en la tarea y en el entregable): no «vence el día en que empieza».
 * El vencimiento no puede ser anterior al inicio.
 */
const FECHA_ISO = /^\d{4}-\d{2}-\d{2}$/;
const esFechaValida = (valor) => FECHA_ISO.test(valor) && !Number.isNaN(Date.parse(`${valor}T00:00:00Z`));

export const fechasDelEncargo = (input, hoy = new Date().toISOString().slice(0, 10)) => {
  const startDate = input.startDate || hoy;
  const endDate = input.endDate || null;
  if (!esFechaValida(startDate)) {
    throw new Error("La fecha de inicio no es una fecha válida.");
  }
  if (endDate && !esFechaValida(endDate)) {
    throw new Error("La fecha de vencimiento no es una fecha válida.");
  }
  if (endDate && endDate < startDate) {
    throw new Error("La fecha de vencimiento no puede ser anterior a la de inicio.");
  }
  return { startDate, endDate };
};

/**
 * Destinatario del entregable endosado. Endosarse a uno mismo no valida nada: el creador ya
 * está autenticado.
 */
const resolveFreeRecipient = async (connection, authenticatedUserId, recipientPersonId) => {
  if (!recipientPersonId || recipientPersonId === authenticatedUserId) {
    return authenticatedUserId;
  }
  await assertRecipientExists(connection, recipientPersonId);
  return recipientPersonId;
};

const insertFreeTaskItem = async (connection, {
  taskId,
  vinculoId,
  edicionId,
  itemTitle,
  instructions,
  authenticatedUserId,
  unitId,
  responsiblePositionId,
  startDate,
  endDate,
}) => {
  const [freeItemResult] = await connection.query(
    // El encargo libre NO LLEVA VINCULO (`ck_task_items_vinculo_o_edicion`): o la edicion de la
    // plantilla personal, cuando trae papel (D-40), o ninguna de las dos, cuando solo trae
    // instrucciones (D-50, F36.P4.T2). `vinculo_id` viaja siempre NULL; la columna se nombra para
    // que la fila diga lo que es.
    `INSERT INTO task_items (
       task_id, vinculo_id, edicion_id, origin_kind, title, instructions,
       sort_order, created_by_person_id, target_unit_id,
       responsible_position_id, assigned_person_id, start_date, end_date
     ) VALUES (?, ?, ?, 'user_added', ?, ?, 1, ?, ?, ?, ?, ?, ?)`,
    [
      taskId,
      vinculoId,
      edicionId,
      itemTitle,
      instructions || null,
      authenticatedUserId,
      unitId,
      responsiblePositionId,
      authenticatedUserId,
      startDate,
      endDate,
    ]
  );
  return Number(freeItemResult.insertId);
};

const loadFreeTaskItemRow = async (connection, freeItemId) => {
  const [freeItemRows] = await connection.query(
    `SELECT ti.id, ti.task_id, pdt.edicion_id, ti.assigned_person_id, ti.target_unit_id,
            ti.responsible_position_id
     FROM task_items ti
     LEFT JOIN plantilla_del_entregable pdt ON pdt.task_item_id = ti.id
     WHERE ti.id = ? LIMIT 1`,
    [freeItemId]
  );
  return freeItemRows[0];
};

/**
 * A qué plantilla llega el entregable de un encargo libre. Tres casos, excluyentes:
 *   - se subió un archivo  → nace la plantilla personal, de quien encarga y de este proceso;
 *   - se eligió una propia → se comprueba que es suya y de este proceso;
 *   - ninguna de las dos   → a NINGUNA: un encargo sólo con instrucciones no apunta a ninguna
 *     plantilla (D-50). Las instrucciones son obligatorias en ese caso (D-42): lo exige el
 *     controller al entrar y la base al guardar.
 * Devuelve `{ vinculoId, edicionId }`: nunca los dos, y ninguno en el encargo sin papel.
 */
const resolveFreeTemplate = async (connection, { authenticatedUserId, input, definitionId, plantillaSubida }) => {
  if (plantillaSubida || input.plantillaEdicionId) {
    const processId = await getProcessOfDefinition(connection, definitionId);
    if (plantillaSubida) {
      const edicionId = await registrarPlantillaPersonal(connection, {
        subida: plantillaSubida,
        ownerPersonId: authenticatedUserId,
        ownerProcessId: processId,
      });
      return { vinculoId: null, edicionId };
    }
    const propia = await buscarPlantillaPersonalUsable(connection, {
      edicionId: input.plantillaEdicionId,
      ownerPersonId: authenticatedUserId,
      processId,
    });
    if (!propia) {
      throw new Error("La plantilla elegida no es tuya, está retirada o no pertenece a este proceso.");
    }
    return { vinculoId: null, edicionId: propia.edicion_id };
  }

  return { vinculoId: null, edicionId: null };
};

const createFreeTask = async (connection, { authenticatedUserId, input, definitionId, plantillaSubida }) => {
  // Resolver unidad de contexto para tarea suelta.
  const unitId = input.requestedUnitId;

  // Posición del creador en la unidad (responsable de la nueva tarea).
  const responsiblePositionId = await resolveUserPositionInUnit(connection, authenticatedUserId, unitId);
  if (!responsiblePositionId) {
    throw new Error("No tienes una posición vigente en la unidad indicada para crear esta tarea.");
  }

  // El encargo libre pertenece al periodo Permanente y no crea ninguno (D-52).
  const termId = await getPermanentTermId(connection);
  if (!termId) {
    throw new Error("No existe el periodo Permanente.");
  }
  const { startDate, endDate } = fechasDelEncargo(input);

  // Una tarea libre EXIGE su flujo, por el mismo motivo que el envio de recorrido libre (ver el comentario de
  // `resolveDerivedTarget`). Y tambien el ULTIMO: sin unidad o sin el periodo Permanente, esos errores
  // siguen saliendo primero, que es lo que sus pruebas fijan.
  if (!input.runtimeFlow) {
    const error = new Error(
      "Un envío necesita su flujo: indica al menos quién elabora el entregable y quién lo firma."
    );
    error.statusCode = 400;
    throw error;
  }

  const composedTitle = input.description ? `${input.title}\n\n${input.description}` : input.title;

  const [taskResult] = await connection.query(
    `INSERT INTO tasks (
       process_definition_id, term_id, scope_unit_id,
       description, start_date, end_date, status
     ) VALUES (?, ?, ?, ?, ?, ?, 'pendiente')`,
    [
      definitionId,
      termId,
      unitId,
      composedTitle,
      startDate,
      endDate,
    ]
  );
  const taskId = Number(taskResult.insertId);

  // Proceso por defecto = comodín de recorrido libre: se crea UN entregable endosado a la persona
  // elegida. El destinatario ya no se guarda —vive en el flujo—; el dueño del
  // documento resuelve al destinatario, que es quien realiza/atiende la tarea (paso de
  // llenado `document_owner`); el creador queda como autor/delegador.
  const { vinculoId, edicionId } = await resolveFreeTemplate(connection, {
    authenticatedUserId,
    input,
    definitionId,
    plantillaSubida,
  });

  const freeTargetPersonId = await resolveFreeRecipient(connection, authenticatedUserId, input.recipientPersonId);

  const freeItemId = await insertFreeTaskItem(connection, {
    taskId,
    vinculoId,
    edicionId,
    itemTitle: input.title,
    instructions: input.description,
    authenticatedUserId,
    unitId,
    responsiblePositionId,
    startDate,
    endDate,
  });
  const freeItemRow = await loadFreeTaskItemRow(connection, freeItemId);

  // Proceso por defecto (recorrido libre): flujo definido al enviar → materializado POR INSTANCIA.
  if (input.runtimeFlow) {
    await materializeRuntimeFlowForTaskItem(connection, { taskItemId: freeItemId, flow: input.runtimeFlow });
  }
  await ensureDocumentForTaskItem(connection, freeItemRow);

  return {
    result: "ok",
    mode: input.mode,
    task_id: taskId,
    task_item_id: freeItemId,
    term_id: termId,
    definition_id: definitionId,
    unit_id: unitId,
    recipient_person_id: freeTargetPersonId,
    responsible_position_id: responsiblePositionId,
    // Sólo cuando el encargo lleva plantilla personal: sin ella la respuesta no cambia de forma.
    ...(edicionId ? { plantilla_edicion_id: edicionId } : {}),
  };
};

// ---------------------------------------------------------------------------------------------
// Entrada pública
// ---------------------------------------------------------------------------------------------

/**
 * Crea la tarea (o el entregable) y devuelve el payload de respuesta ya montado.
 *
 * Posee la transacción entera: abre la conexión, la revierte ante cualquier error y la libera
 * siempre. Relanza el error tal cual y el controller decide el código HTTP: 400 por defecto, o el
 * `statusCode` que traiga el error.
 *
 * OJO con el fallo al ADQUIRIR la conexión. Antes del corte, `getConnection()` se hacía en el
 * controller FUERA de su `try`, así que ese fallo llegaba a Express como 500. Al mover la conexión
 * aquí dentro pasaría a caer en el `catch` del controller y saldría como 400 — un fallo de
 * infraestructura disfrazado de culpa del cliente. Se le marca `statusCode` para conservar el 500.
 */
export const createGeneralTaskForUser = async (pool, { authenticatedUserId, input, plantillaFile = null }) => {
  // EL ARCHIVO SE SUBE ANTES de pedir la conexión, y fuera de la transacción: el almacén no se
  // deshace con un `ROLLBACK`. Hasta que la transacción confirme, lo subido no lo nombra ninguna
  // fila —nadie lo puede usar—, y si no confirma se retira en el `catch` de abajo.
  const plantillaSubida = plantillaFile
    ? await subirPlantillaPersonal({ file: plantillaFile, ownerPersonId: authenticatedUserId })
    : null;

  let connection;
  try {
    connection = await pool.getConnection();
  } catch (error) {
    await descartarPlantillaSubida(plantillaSubida);
    error.statusCode = 500;
    throw error;
  }
  try {
    await connection.beginTransaction();

    const definitionId = await getActiveGeneralDefinition(connection);
    if (!definitionId) {
      throw new Error("El proceso General no está disponible. Ejecuta el seed correspondiente.");
    }

    const payload = input.mode === "derived"
      ? await createDerivedDeliverable(connection, { authenticatedUserId, input, definitionId })
      : await createFreeTask(connection, { authenticatedUserId, input, definitionId, plantillaSubida });

    await connection.commit();
    return payload;
  } catch (error) {
    await connection.rollback().catch(() => {});
    await descartarPlantillaSubida(plantillaSubida);
    throw error;
  } finally {
    connection.release();
  }
};

/**
 * Las plantillas propias que una persona puede volver a usar en un encargo libre: las suyas, del
 * Proceso por defecto. Sólo lo mínimo para elegir: edición, nombre, formatos y fecha.
 */
export const listPersonalTemplatesForFreeTask = async (connection, { personId }) => {
  const definitionId = await getActiveGeneralDefinition(connection);
  if (!definitionId) return [];
  const processId = await getProcessOfDefinition(connection, definitionId);
  if (!processId) return [];
  return listarPlantillasPersonales(connection, { ownerPersonId: personId, processId });
};
