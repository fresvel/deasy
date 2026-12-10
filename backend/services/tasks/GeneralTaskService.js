// GeneralTaskService — «Encargar» y «otra entrega»: lo que una persona crea a mano.
//
// Extraído de `controllers/users/user_controler.js::createGeneralTask` (362 L, CC 75) en la
// Fase D del plan de calidad. Los controllers son transporte: aquí viven la transacción, la
// resolución del papel, la emisión y el recorrido (D-54) y la materialización del flujo de runtime.
//
// UN ENCARGO ES UN ENTREGABLE CON PADRE (D-59, F40.P6.T3). Pedir algo a otra persona es siempre lo
// mismo —destinatario, papel, recorrido trazado al enviar y fechas—, y el encargo vive en la tarea de
// su padre, sin vínculo: lleva instrucciones o una plantilla personal. Lo único que cambia es DE QUÉ
// ENTREGABLE CUELGA, y eso lo resuelve `resolverAncla`:
//   - con `source_task_item_id`: de ese entregable, en su tarea. Es el «Encargar» del detalle de una
//     tarjeta, y también el de un encargo recibido (se anidan).
//   - sin él: de la PUERTA PARA ENCARGAR del puesto desde el que se encarga —el principal de la
//     persona, u otro de sus puestos si lo elige (`origen_position_id`)—. La puerta es el entregable
//     del Proceso por defecto de ese puesto, y se crea la primera vez que hace falta.
// Hasta D-59 el encargo sin tarea de origen creaba una tarea NUEVA del Proceso por defecto (D-52),
// con un entregable huérfano; y uno desde una tarjeta podía llevar la plantilla de un vínculo de
// recorrido libre del proceso. Las dos cosas se fueron: un encargo no tiene vínculo.
//
// LO QUE NO ES UN ENCARGO, aunque entre por el mismo endpoint con un `vinculo_id`: una EMISIÓN de
// un vínculo de emisión múltiple, en la tarea de su proceso y sin padre. Si su recorrido es libre
// quien la emite lo traza (el memorando, el oficio); si es fijo, es otra entrega de la obligación.
//
// La «otra entrega» de una obligación de emisión múltiple y recorrido FIJO (D-48). No elige destinatario, papel ni recorrido —los trazó quien configura—, así que tiene
// su función, `crearOtraEntrega`. Entra por el mismo endpoint porque es la misma petición con el
// vínculo de esa obligación; lo que la distingue es el `recorrido` del vínculo, un dato declarado.
//
// Los errores de negocio se lanzan como `Error` a secas: el controller los traduce todos a 400.
// Los que llevan `statusCode` salen con ése: 403 a quien pide otra entrega de una obligación que la
// línea no le reparte (F36.P2.T5).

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
import { laLineaLeReparte } from "../users/UserMenuService.js";
import { participaEnElEntregable } from "../documents/DeliverableAccessService.js";
import { asegurarPuertaDelPuesto } from "../admin/generation/puerta.js";

const GENERAL_PROCESS_SLUG = "default";

// ---------------------------------------------------------------------------------------------
// Consultas de apoyo (movidas desde el que hoy es services/users/UserWorkspaceRepository.js, donde eran de
// uso exclusivo de createGeneralTask).
// ---------------------------------------------------------------------------------------------

// `getPermanentTermId` VIVIO AQUI hasta F39: buscaba el periodo sentinela «Permanente» al que
// pertenecia todo encargo libre. Con D-58 el Proceso por defecto es permanente y su tarea no tiene
// periodo: las fechas del encargo viven en su tarea y en su entregable.

/** Configuración activa del proceso "por defecto" (el comodín de recorrido libre de las tareas ad-hoc). */
export const getActiveGeneralDefinition = async (conn) => {
  const [rows] = await conn.query(
    `SELECT pdv.id
     FROM ediciones_de_proceso pdv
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
     FROM ediciones_de_proceso pdv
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
 * (título obligatorio, papel o instrucciones) ANTES de abrir ninguna conexión. El campo `mode`
 * que mandaban los clientes viejos se ignora: de qué cuelga lo dice `source_task_id`.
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
    title: String(source.title || "").trim(),
    description: String(source.description || "").trim() || null,
    // Las fechas del encargo: son suyas, no de un periodo (D-52).
    startDate: String(source.start_date || "").trim() || null,
    endDate: String(source.end_date || "").trim() || null,
    sourceTaskId: source.source_task_id
      ? Number(source.source_task_id)
      : (source.parent_task_id ? Number(source.parent_task_id) : null),
    sourceTaskItemId: source.source_task_item_id ? Number(source.source_task_item_id) : null,
    // Desde qué puesto se encarga (D-59). Sin él, el principal de la persona.
    origenPositionId: source.origen_position_id ? Number(source.origen_position_id) : null,
    requestedUnitId: source.unit_id ? Number(source.unit_id) : null,
    // El vínculo de emisión múltiple a instanciar: de recorrido libre (papel de un encargo) o fijo
    // (otra entrega de esa obligación). Sin él, el encargo lleva plantilla personal o ninguna.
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
// De qué tarea cuelga: el ancla
// ---------------------------------------------------------------------------------------------

const cargarTareaDeOrigen = async (connection, sourceTaskId) => {
  const [sourceRows] = await connection.query(
    `SELECT
       t.id,
       t.edicion_de_proceso_id,
       t.term_id,
       t.scope_unit_id,
       t.start_date,
       t.end_date
     FROM tasks t
     WHERE t.id = ?
     LIMIT 1`,
    [sourceTaskId]
  );
  return sourceRows?.[0] || null;
};

const conCodigo = (mensaje, statusCode) => Object.assign(new Error(mensaje), { statusCode });

/** El puesto vigente de la persona con ese id, con su unidad; `null` si no es suyo o no rige. */
const puestoVigenteDe = async (connection, personId, positionId) => {
  const [rows] = await connection.query(
    `SELECT up.id, up.unit_id
       FROM position_assignments pa
       JOIN unit_positions up ON up.id = pa.position_id
      WHERE pa.person_id = ? AND pa.position_id = ? AND pa.is_current = 1 AND puesto_rige(up.id)
      LIMIT 1`,
    [personId, positionId]
  );
  return rows?.[0] ? { id: Number(rows[0].id), unitId: Number(rows[0].unit_id) } : null;
};

/** El puesto principal de la persona (D-59): la marca de su ocupación. `null` si no ocupa ninguno. */
const puestoPrincipalDe = async (connection, personId) => {
  const [rows] = await connection.query(
    `SELECT up.id, up.unit_id
       FROM position_assignments pa
       JOIN unit_positions up ON up.id = pa.position_id
      WHERE pa.person_id = ? AND pa.is_current = 1 AND puesto_rige(up.id)
      ORDER BY pa.principal DESC, pa.start_date, pa.id
      LIMIT 1`,
    [personId]
  );
  return rows?.[0] ? { id: Number(rows[0].id), unitId: Number(rows[0].unit_id) } : null;
};

/** El puesto elegido como origen, que tiene que ser de quien encarga; sin elección, el principal. */
const puestoDeOrigen = async (connection, { authenticatedUserId, input, preferidoEnUnidad = null }) => {
  if (input.origenPositionId) {
    const elegido = await puestoVigenteDe(connection, authenticatedUserId, input.origenPositionId);
    if (!elegido) throw new Error("El puesto desde el que encargas no es uno de tus puestos vigentes.");
    return elegido;
  }
  if (preferidoEnUnidad) {
    const id = await resolveUserPositionInUnit(connection, authenticatedUserId, preferidoEnUnidad);
    if (id) return { id, unitId: Number(preferidoEnUnidad) };
  }
  return puestoPrincipalDe(connection, authenticatedUserId);
};

/** El entregable padre con su tarea. */
const cargarPadre = async (connection, taskItemId) => {
  const [rows] = await connection.query(
    `SELECT ti.id, ti.task_id, t.edicion_de_proceso_id, t.term_id, t.scope_unit_id,
            t.start_date, t.end_date
       FROM task_items ti
       JOIN tasks t ON t.id = ti.task_id
      WHERE ti.id = ?
      LIMIT 1`,
    [taskItemId]
  );
  return rows?.[0] || null;
};

/**
 * LA EMISIÓN de un vínculo de emisión múltiple: en la tarea de su proceso, sin padre. Quien la emite
 * tiene que ocupar un puesto vigente en la unidad de esa tarea.
 */
const anclaDeLaEmision = async (connection, { authenticatedUserId, input }) => {
  if (!input.sourceTaskId) {
    throw new Error("Una emisión se crea en la tarea de su proceso: indica cuál.");
  }
  if (input.sourceTaskItemId) {
    throw new Error("Una emisión no cuelga de otro entregable: lo que cuelga de uno es un encargo, sin vínculo.");
  }
  const sourceTask = await cargarTareaDeOrigen(connection, input.sourceTaskId);
  if (!sourceTask) {
    throw new Error("La tarea de origen no existe.");
  }
  const unitId = sourceTask.scope_unit_id || input.requestedUnitId || null;
  const responsiblePositionId = await resolveUserPositionInUnit(connection, authenticatedUserId, unitId);
  if (!responsiblePositionId) {
    throw new Error("No tienes una posición vigente en la unidad de la tarea origen.");
  }
  return {
    taskId: Number(sourceTask.id),
    definitionId: Number(sourceTask.edicion_de_proceso_id),
    termId: sourceTask.term_id ? Number(sourceTask.term_id) : null,
    unitId: unitId ? Number(unitId) : null,
    responsiblePositionId,
    sourceTaskItemId: null,
    sourceTask,
    sortOrder: 999,
  };
};

/** Desde el padre ya resuelto y el puesto de origen, la forma común del ancla de un encargo. */
const anclaDelEncargo = (padre, puesto) => ({
  taskId: Number(padre.task_id),
  definitionId: Number(padre.edicion_de_proceso_id),
  termId: padre.term_id ? Number(padre.term_id) : null,
  // La unidad de partida del recorrido: la de la tarea si la tiene, si no la del puesto de origen.
  unitId: Number(padre.scope_unit_id || puesto.unitId),
  responsiblePositionId: puesto.id,
  sourceTaskItemId: Number(padre.id),
  sourceTask: padre,
  sortOrder: 999,
});

/**
 * EL ENCARGO DESDE UN ENTREGABLE: cuelga de él, en su tarea. Sólo encarga desde un entregable quien
 * participa en él (la misma regla que deja verlo); a quien no, se le contesta como si no existiera.
 */
const anclaDelPadre = async (connection, { authenticatedUserId, input }) => {
  const padre = await cargarPadre(connection, input.sourceTaskItemId);
  const participa = padre
    && await participaEnElEntregable(connection, { taskItemId: Number(padre.id), personId: authenticatedUserId });
  if (!participa) {
    throw conCodigo("El entregable del que quieres encargar no existe.", 404);
  }
  if (input.sourceTaskId && Number(input.sourceTaskId) !== Number(padre.task_id)) {
    throw new Error("El entregable de origen no pertenece a la tarea indicada.");
  }
  const puesto = await puestoDeOrigen(connection, {
    authenticatedUserId, input, preferidoEnUnidad: padre.scope_unit_id,
  });
  if (!puesto) {
    throw new Error("No ocupas ningún cargo: no tienes un puesto desde el que encargar.");
  }
  return anclaDelEncargo(padre, puesto);
};

/** EL ENCARGO DESDE LA PUERTA del puesto de origen: el principal, u otro de la persona. */
const anclaDeLaPuerta = async (connection, { authenticatedUserId, input }) => {
  const puesto = await puestoDeOrigen(connection, { authenticatedUserId, input });
  if (!puesto) {
    // D-44: quien no ocupa ningún cargo no tiene puerta; por ahora sólo recibe encargos.
    throw new Error("No ocupas ningún cargo: no tienes un puesto desde el que encargar.");
  }
  const puertaId = await asegurarPuertaDelPuesto(connection, puesto.id);
  if (!puertaId) {
    throw new Error("La puerta para encargar no está disponible: el Proceso por defecto no tiene una versión activa.");
  }
  return anclaDelEncargo(await cargarPadre(connection, puertaId), puesto);
};

/**
 * DE QUÉ CUELGA LO QUE SE CREA (D-59). Con vínculo es una emisión, en la tarea de su proceso; sin él
 * es un encargo, que cuelga de un entregable —el que se indica, o la puerta del puesto de origen—.
 * Una tarea de origen sin entregable ni vínculo no dice de qué cuelga.
 */
const resolverAncla = async (connection, { authenticatedUserId, input }) => {
  if (input.processDefinitionTemplateId) return anclaDeLaEmision(connection, { authenticatedUserId, input });
  if (input.sourceTaskItemId) return anclaDelPadre(connection, { authenticatedUserId, input });
  if (input.sourceTaskId) {
    throw new Error("Un encargo sale de un entregable: indica de cuál.");
  }
  return anclaDeLaPuerta(connection, { authenticatedUserId, input });
};

// ---------------------------------------------------------------------------------------------
// El papel
// ---------------------------------------------------------------------------------------------

/**
 * A QUÉ PLANTILLA LLEGA EL ENTREGABLE. Se resuelve igual cuelgue de donde cuelgue (D-50), contra
 * el proceso del ancla. Cuatro casos, excluyentes:
 *   - un vínculo           → el de emisión múltiple de ESE proceso: no es un encargo, es una emisión.
 *     Si su recorrido es `libre` la traza quien la emite (el memorando); si es `fijo`, es otra
 *     entrega de esa obligación. La
 *     emisión `unica` se rechaza: la crea el lanzamiento y no admite más entregas.
 *   - se subió un archivo  → nace la plantilla personal, de quien encarga y de ese proceso;
 *   - se eligió una propia → se comprueba que es suya y de ese proceso;
 *   - ninguna de las tres  → a NINGUNA: un encargo sólo con instrucciones no apunta a ninguna
 *     plantilla. Las instrucciones son obligatorias en ese caso (D-42): lo exige el controller al
 *     entrar y la base al guardar.
 * Devuelve `{ vinculoId, edicionId, emision, recorrido }`: nunca vínculo y edición a la vez. Sin
 * vínculo no hay nadie de la institución que trazara nada: emisión `multiple` y recorrido `libre`,
 * lo mismo que dice la vista `plantilla_del_entregable`.
 */
const SIN_VINCULO = Object.freeze({ vinculoId: null, emision: "multiple", recorrido: "libre" });

const resolverPapel = async (connection, { authenticatedUserId, input, ancla, plantillaSubida }) => {
  if (input.processDefinitionTemplateId) {
    const [tplRows] = await connection.query(
      `SELECT id, edicion_id, emision, recorrido, edicion_de_proceso_id
       FROM vinculos
       WHERE id = ?
       LIMIT 1`,
      [input.processDefinitionTemplateId]
    );
    const tpl = tplRows?.[0];
    if (!tpl) {
      throw new Error("La plantilla del entregable no existe.");
    }
    if (Number(tpl.edicion_de_proceso_id) !== Number(ancla.definitionId)) {
      throw new Error("La plantilla no pertenece al proceso de la tarea origen.");
    }
    if (String(tpl.emision || "unica") === "unica") {
      throw new Error("Este entregable es de instancia única: no admite réplicas ni envíos.");
    }
    return {
      vinculoId: Number(tpl.id),
      edicionId: null,
      emision: "multiple",
      recorrido: String(tpl.recorrido || "fijo"),
    };
  }

  if (plantillaSubida || input.plantillaEdicionId) {
    const processId = await getProcessOfDefinition(connection, ancla.definitionId);
    if (plantillaSubida) {
      const edicionId = await registrarPlantillaPersonal(connection, {
        subida: plantillaSubida,
        ownerPersonId: authenticatedUserId,
        ownerProcessId: processId,
      });
      return { ...SIN_VINCULO, edicionId };
    }
    const propia = await buscarPlantillaPersonalUsable(connection, {
      edicionId: input.plantillaEdicionId,
      ownerPersonId: authenticatedUserId,
      processId,
    });
    if (!propia) {
      throw new Error("La plantilla elegida no es tuya, está retirada o no pertenece a este proceso.");
    }
    return { ...SIN_VINCULO, edicionId: propia.edicion_id };
  }

  return { ...SIN_VINCULO, edicionId: null };
};

// ---------------------------------------------------------------------------------------------
// Piezas comunes a «encargar» y a «otra entrega»
// ---------------------------------------------------------------------------------------------

/** Destinatario existente y activo. */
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
 * El entregable que crea una persona. `vinculo_id` y `edicion_id` nunca van los dos
 * (`ck_task_items_vinculo_o_edicion`): el vínculo, la edición de la plantilla personal (D-40) o
 * ninguno, cuando sólo trae instrucciones (D-50). Quien lo crea es su dueño (`assigned_person_id`)
 * y su autor; a quién va dirigido lo dice el recorrido, no una columna.
 */
const insertarEntregable = async (connection, {
  taskId, papel, ancla, input, authenticatedUserId, startDate, endDate,
}) => {
  const [itemResult] = await connection.query(
    `INSERT INTO task_items (
       task_id, vinculo_id, edicion_id, origen, title, instructions,
       sort_order, created_by_person_id, source_task_item_id, target_unit_id,
       responsible_position_id, assigned_person_id, start_date, end_date
     ) VALUES (?, ?, ?, 'persona', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      taskId,
      papel.vinculoId,
      papel.edicionId,
      // El título es siempre la etiqueta limpia. Lo que se pide va aparte, en `instructions`
      // (D-42): pegado al título no cabía en sus 180 caracteres.
      input.title,
      input.description || null,
      ancla.sortOrder,
      authenticatedUserId,
      ancla.sourceTaskItemId,
      ancla.unitId,
      ancla.responsiblePositionId,
      authenticatedUserId,
      startDate,
      endDate,
    ]
  );
  return Number(itemResult.insertId);
};

/** La fila que consume `ensureDocumentForTaskItem`. */
const cargarEntregableCreado = async (connection, taskItemId) => {
  const [rows] = await connection.query(
    `SELECT ti.id, ti.task_id, pdt.edicion_id, ti.assigned_person_id, ti.target_unit_id,
            ti.responsible_position_id
     FROM task_items ti
     LEFT JOIN plantilla_del_entregable pdt ON pdt.task_item_id = ti.id
     WHERE ti.id = ? LIMIT 1`,
    [taskItemId]
  );
  return rows[0];
};

// ---------------------------------------------------------------------------------------------
// Encargar
// ---------------------------------------------------------------------------------------------

/**
 * Las fechas del encargo, ya normalizadas. Son de la tarea y de su entregable (D-52): el periodo al
 * que pertenece no las da. Sin inicio vale hoy. Sin vencimiento el encargo queda SIN fecha de fin
 * (NULL): no «vence el día en que empieza». El vencimiento no puede ser anterior al inicio.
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
 * EL ENCARGO, por su único camino. Cuelgue de donde cuelgue: el destinatario se comprueba, las
 * fechas son las del formulario, el recorrido es el que se trazó al enviar y se materializa POR
 * INSTANCIA sobre el entregable.
 *
 * ── UN ENCARGO EXIGE SU FLUJO (cerrado el 2026-08-23) ───────────────────────────────────────────
 * Sólo hay una forma de enviar —diciendo quién elabora y quién firma— y de ese flujo se deriva el
 * destinatario, que no se guarda en ninguna columna. VA EL ÚLTIMO de los guards a propósito: sin
 * unidad, sin periodo, con un papel o un destinatario inválidos o con fechas imposibles, esos
 * errores salen primero, que es lo que sus pruebas fijan.
 */
const encargar = async (connection, { authenticatedUserId, input, ancla, papel }) => {
  // Endosarse a uno mismo no valida nada: quien encarga ya está autenticado.
  const recipientPersonId = input.recipientPersonId || authenticatedUserId;
  if (recipientPersonId !== authenticatedUserId) {
    await assertRecipientExists(connection, recipientPersonId);
  }
  const { startDate, endDate } = fechasDelEncargo(input);
  if (!input.runtimeFlow) {
    const error = new Error(
      "Un envío necesita su flujo: indica al menos quién elabora el entregable y quién lo firma."
    );
    error.statusCode = 400;
    throw error;
  }

  const taskId = ancla.taskId;
  const taskItemId = await insertarEntregable(connection, {
    taskId, papel, ancla, input, authenticatedUserId, startDate, endDate,
  });
  const taskItemRow = await cargarEntregableCreado(connection, taskItemId);
  // La receta de runtime cuelga del ENTREGABLE (specific_person / por cargo).
  await materializeRuntimeFlowForTaskItem(connection, { taskItemId, flow: input.runtimeFlow });
  await ensureDocumentForTaskItem(connection, taskItemRow);

  return {
    result: "ok",
    emision: papel.emision,
    recorrido: papel.recorrido,
    task_id: taskId,
    task_item_id: taskItemId,
    // De qué entregable sale: el de la tarjeta, o la puerta del puesto de origen.
    source_task_item_id: ancla.sourceTaskItemId,
    term_id: ancla.termId,
    definition_id: ancla.definitionId,
    unit_id: ancla.unitId,
    recipient_person_id: recipientPersonId,
    responsible_position_id: ancla.responsiblePositionId,
    // Sólo cuando el encargo lleva plantilla personal: sin ella la respuesta no cambia de forma.
    ...(papel.edicionId ? { plantilla_edicion_id: papel.edicionId } : {}),
  };
};

// ---------------------------------------------------------------------------------------------
// Otra entrega de una obligación de emisión múltiple y recorrido fijo (D-48): NO es un encargo
// ---------------------------------------------------------------------------------------------

/**
 * La misma obligación, otra vez: el coordinador que envía un requerimiento por docente. No elige
 * destinatario, papel ni recorrido —son los del vínculo, que trazó quien configura—, no traza
 * flujo de runtime y hereda las fechas de la tarea de la obligación. El entregable es de quien lo
 * crea.
 *
 * SÓLO LA AGREGA QUIEN TIENE LA OBLIGACIÓN (F36.P2.T5): aquel a cuyo puesto en la unidad de la
 * tarea la línea le reparte el proceso. Es la regla con la que la pantalla decide a quién ofrecerla
 * (`emisiones_multiples` y `crear` de una bandeja, en el menú), preguntada con su misma función.
 * Tener un puesto en la unidad —lo que exige el ancla— no basta: los docentes de la carrera lo
 * tienen y el requerimiento es del coordinador.
 */
const crearOtraEntrega = async (connection, { authenticatedUserId, input, ancla, papel, leReparte }) => {
  const leToca = await leReparte(connection, authenticatedUserId, {
    definitionId: ancla.definitionId,
    unitId: ancla.unitId,
  });
  if (!leToca) {
    const error = new Error("Esta obligación no te corresponde: sólo agrega una entrega quien la tiene a su cargo.");
    error.statusCode = 403;
    throw error;
  }
  const taskItemId = await insertarEntregable(connection, {
    taskId: ancla.taskId,
    papel,
    ancla,
    input,
    authenticatedUserId,
    startDate: ancla.sourceTask.start_date,
    endDate: ancla.sourceTask.end_date || null,
  });
  await ensureDocumentForTaskItem(connection, await cargarEntregableCreado(connection, taskItemId));

  return {
    result: "ok",
    emision: papel.emision,
    recorrido: papel.recorrido,
    task_id: ancla.taskId,
    task_item_id: taskItemId,
    source_task_item_id: ancla.sourceTaskItemId,
    term_id: ancla.termId,
    definition_id: ancla.definitionId,
    unit_id: ancla.unitId,
    recipient_person_id: null,
    responsible_position_id: ancla.responsiblePositionId,
  };
};

// ---------------------------------------------------------------------------------------------
// Entrada pública
// ---------------------------------------------------------------------------------------------

/**
 * Crea el encargo (o la otra entrega) y devuelve el payload de respuesta ya montado.
 *
 * Posee la transacción entera: abre la conexión, la revierte ante cualquier error y la libera
 * siempre. Relanza el error tal cual y el controller decide el código HTTP: 400 por defecto, o el
 * `statusCode` que traiga el error (403 si la obligación no es de quien pide la entrega).
 *
 * OJO con el fallo al ADQUIRIR la conexión. Antes del corte, `getConnection()` se hacía en el
 * controller FUERA de su `try`, así que ese fallo llegaba a Express como 500. Al mover la conexión
 * aquí dentro pasaría a caer en el `catch` del controller y saldría como 400 — un fallo de
 * infraestructura disfrazado de culpa del cliente. Se le marca `statusCode` para conservar el 500.
 */
export const createGeneralTaskForUser = async (pool, {
  authenticatedUserId, input, plantillaFile = null,
  // Quién tiene la obligación lo dice el menú. Es un parámetro sólo para que las pruebas de este
  // módulo no tengan que montar el menú entero.
  leReparte = laLineaLeReparte,
}) => {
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

    const ancla = await resolverAncla(connection, { authenticatedUserId, input });
    const papel = await resolverPapel(connection, { authenticatedUserId, input, ancla, plantillaSubida });
    const payload = papel.recorrido === "fijo"
      ? await crearOtraEntrega(connection, { authenticatedUserId, input, ancla, papel, leReparte })
      : await encargar(connection, { authenticatedUserId, input, ancla, papel });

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
 * Las plantillas propias que una persona puede volver a usar al encargar: las suyas y del proceso
 * del que cuelga el encargo —el de la tarea de origen, o el «Proceso por defecto» si es libre—,
 * porque una plantilla personal es de su dueño y de un proceso (D-40). Sólo lo mínimo para elegir:
 * edición, nombre, formatos y fecha.
 */
export const listPersonalTemplatesForFreeTask = async (connection, { personId, sourceTaskId = null }) => {
  const definitionId = sourceTaskId
    ? (await cargarTareaDeOrigen(connection, sourceTaskId))?.edicion_de_proceso_id
    : await getActiveGeneralDefinition(connection);
  if (!definitionId) return [];
  const processId = await getProcessOfDefinition(connection, definitionId);
  if (!processId) return [];
  return listarPlantillasPersonales(connection, { ownerPersonId: personId, processId });
};
