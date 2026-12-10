// LANZAMIENTO de procesos: crear la corrida (process_run), hidratar las tareas de una
// definición en un periodo y exponer el estado de lanzamiento.
// Extraído de TaskGenerationService en la Fase 3. Ver docs/docs-md-antiguos/refactor-2026-07/auditoria-refactor-2026-07.md
//
// OJO (bug histórico, ver commit a53a6de): `ensureProcessRun` compara `term_id <=> ?`
// (igualdad NULL-safe de MySQL, porque term_id es nullable). PostgreSQL NO tiene <=>;
// lo traduce config/postgres.js. Sin esa traducción, lanzar un proceso devuelve 400
// ("operator does not exist: integer <=> unknown") y la función queda MUERTA.
import { getPostgresPool } from "../../../config/postgres.js";
import { notFound } from "../../../errors/HttpError.js";
import {
  getTermById,
  getActiveAutomaticDefinitions,
  getLineaScopeMap,
  getExecutableTemplatesMap,
  getExistingAutomaticTasksMap,
  getExistingTasksByUnitForDefinition,
  getActiveRunForDefinitionTerm,
  getPositionsForScope
} from "./queries.js";
import {
  ensureTaskItemsForTaskTargets,
  resolveTaskTargetsForDefinition
} from "./taskitems.js";
// Dependencia unidireccional: el lanzamiento materializa los documentos de la tarea.
import { ensureDocumentsForTask } from "./documents.js";

export const ensureProcessRun = async ({
  connection,
  edicionDeProcesoId,
  termId = null,
  runMode = "manual",
  createdByUserId = null,
  sourceRunId = null,
  reason = null,
  status = "active"
}) => {
  const normalizedEdicionDeProcesoId = Number(edicionDeProcesoId);
  const normalizedTermId = termId === null || termId === undefined || termId === "" ? null : Number(termId);
  const normalizedCreatedBy = createdByUserId === null || createdByUserId === undefined || createdByUserId === ""
    ? null
    : Number(createdByUserId);
  const normalizedSourceRunId = sourceRunId === null || sourceRunId === undefined || sourceRunId === ""
    ? null
    : Number(sourceRunId);

  // Primer lanzamiento / auto-disparo: reusa la corrida ACTIVA de (proceso, periodo) si ya existe
  // (idempotente; evita doble disparo). El relanzamiento es una corrida nueva y NO pasa por aquí
  // (lo maneja la lógica de lanzamiento explícito en Fase 2). Por eso no se deduplica por usuario
  // ni por run_mode: a lo sumo hay una corrida activa por (proceso, periodo).
  const [existingRows] = await connection.query(
    `SELECT id
     FROM process_runs
     WHERE edicion_de_proceso_id = ?
       AND term_id <=> ?
       AND status = 'active'
     ORDER BY id DESC
     LIMIT 1`,
    [normalizedEdicionDeProcesoId, normalizedTermId]
  );
  if (existingRows?.length) {
    return Number(existingRows[0].id);
  }

  const [insertResult] = await connection.query(
    `INSERT INTO process_runs (
       edicion_de_proceso_id,
       term_id,
       run_mode,
       source_run_id,
       created_by_user_id,
       reason,
       status
     ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      normalizedEdicionDeProcesoId,
      normalizedTermId,
      runMode,
      normalizedSourceRunId,
      normalizedCreatedBy,
      reason,
      status
    ]
  );

  return Number(insertResult.insertId);
};
/**
 * EL PERIODO DE UN LANZAMIENTO (D-58, frente 39). Un proceso periódico se lanza en un periodo de
 * uno de los tipos en que corre su edición; uno permanente, sin periodo: sus tareas empiezan el día
 * del lanzamiento y no tienen fin. Devuelve la forma de `getTermById`, con `id` NULL si no hay
 * periodo, para que el resto del lanzamiento no distinga los dos casos.
 */
export const periodoDelLanzamiento = async (connection, { edicionDeProcesoId, termId = null }) => {
  const [[fila]] = await connection.query(
    `SELECT proceso_es_permanente(lin.process_id) AS permanente, CURRENT_DATE AS hoy
       FROM ediciones_de_proceso pdv
       INNER JOIN lineas lin ON lin.id = pdv.linea_id
      WHERE pdv.id = ?
      LIMIT 1`,
    [edicionDeProcesoId]
  );
  if (!fila) throw notFound("La configuración de proceso no existe.");
  const conPeriodo = termId !== null && termId !== undefined && termId !== "";
  if (fila.permanente) {
    if (conPeriodo) throw new Error("El proceso es permanente: se lanza sin periodo.");
    return { id: null, term_type_id: null, start_date: fila.hoy, end_date: null };
  }
  if (!conPeriodo) throw new Error("El proceso es periódico: elige el periodo en que se lanza.");
  const term = await getTermById(connection, termId);
  if (!term) throw notFound("Periodo no encontrado.");
  // La configuración debe correr en el tipo de periodo del term elegido.
  const [periodTypeRows] = await connection.query(
    `SELECT id FROM periodos_de_edicion
     WHERE edicion_de_proceso_id = ? AND term_type_id = ? AND is_active = 1
     LIMIT 1`,
    [edicionDeProcesoId, term.term_type_id]
  );
  if (!periodTypeRows?.length) {
    throw new Error("La configuración no corre en el tipo de periodo seleccionado (revisa Periodos del proceso).");
  }
  return term;
};

export const hydrateTaskFromDefinition = async ({
  connection,
  taskId,
  edicionDeProcesoId,
  termId,
  executableTemplatesMap = null,
  targetRulesMap = null
}) => {
  // Sin periodo es una tarea de un proceso permanente (D-58); con el, tiene que existir.
  if (termId && !(await getTermById(connection, termId))) {
    throw notFound("Periodo no encontrado.");
  }

  const templatesMap = executableTemplatesMap || await getExecutableTemplatesMap(connection);
  const rulesMap = targetRulesMap || await getLineaScopeMap(connection);

  // Los puestos se resuelven y se usan. Hasta el 2026-08-23 esto escribia `task_assignments`, la
  // volvia a LEER en la linea siguiente, y alimentaba con eso la creacion de los entregables: una
  // ida y vuelta a la base para recuperar lo que ya estaba en memoria. Lo que quedaba escrito no lo
  // refrescaba ningun relevo, asi que envejecia desde el primer cambio de ocupante.
  const reparto = await resolveTaskTargetsForDefinition(connection, taskId, edicionDeProcesoId, rulesMap);
  const taskItems = await ensureTaskItemsForTaskTargets(
    connection,
    taskId,
    edicionDeProcesoId,
    templatesMap,
    reparto.targets
  );
  await ensureDocumentsForTask(connection, taskId);

  return {
    task_items_inserted: taskItems.inserted,
    task_items_total: taskItems.total,
    has_rules: reparto.hasRules,
    has_assignees: reparto.hasAssignees
  };
};
// `hydrateGeneralTask` VIVIO AQUI hasta el 2026-08-23. Se exportaba, se re-exportaba en
// `TaskGenerationService` y NO LO LLAMABA NADIE: cero invocaciones en todo el repo. Lo unico que
// hacia de propio era escribir `task_assignments` para la tarea ad-hoc, y esa tabla se retiro —el
// resto ya lo hace `GeneralTaskService`, que es quien crea esas tareas de verdad—. Mismo criterio
// que con los resolvers: lo que nadie llama, no existe.
export const launchDefinitionInTerm = async (connection, {
  definition,
  term,
  executableTemplatesMap = null,
  targetRulesMap = null,
  existingByUnit = null,
  runMode = "manual",
  relaunch = false,
  createdByUserId = null,
  reason = null,
  // Sólo estos puestos (la puerta de un puesto, D-59). Sin él, todos los que alcanza la línea.
  soloPuestos = null
}) => {
  const empty = {
    tasks_created: 0,
    task_items_created: 0,
    process_run_id: null,
    relaunched: false
  };

  const templatesMap = executableTemplatesMap || await getExecutableTemplatesMap(connection);
  const definitionTemplates = templatesMap.get(definition.id) || [];
  if (!definitionTemplates.length) {
    return { ...empty, status: "no_task_items" };
  }

  // UN ALCANCE, Y ERA UNA LISTA DE REGLAS (frente 25, P26). Con la tabla retirada, una configuracion
  // tiene exactamente el alcance de su linea, asi que se fue tambien la deduplicacion por puesto: la
  // hacia falta porque dos reglas de la misma configuracion podian solaparse.
  const scopeMap = targetRulesMap || await getLineaScopeMap(connection);
  const scope = scopeMap.get(definition.id);
  if (!scope) {
    return { ...empty, status: "no_target_rules" };
  }

  const enAlcance = await getPositionsForScope(connection, scope);
  const filtro = Array.isArray(soloPuestos) ? new Set(soloPuestos.map(Number)) : null;
  const allPositions = filtro
    ? enAlcance.filter((pos) => filtro.has(Number(pos.position_id)))
    : enAlcance;
  if (!allPositions.length) {
    return { ...empty, status: "no_assignees" };
  }

  const byUnit = new Map();
  allPositions.forEach((pos) => {
    if (!byUnit.has(pos.unit_id)) byUnit.set(pos.unit_id, []);
    byUnit.get(pos.unit_id).push(pos);
  });

  // --- gestión de la corrida ---
  let processRunId;
  let relaunched = false;
  const activeRun = await getActiveRunForDefinitionTerm(connection, definition.id, term.id);
  if (relaunch && activeRun) {
    await connection.query("UPDATE process_runs SET status = 'completed' WHERE id = ?", [activeRun.id]);
    const [ins] = await connection.query(
      `INSERT INTO process_runs
        (edicion_de_proceso_id, term_id, run_mode, source_run_id, created_by_user_id, reason, status)
       VALUES (?, ?, ?, ?, ?, ?, 'active')`,
      [definition.id, term.id, runMode, activeRun.id, createdByUserId, reason]
    );
    processRunId = Number(ins.insertId);
    relaunched = true;
    // Opción X: conserva las tasks existentes y las repunta a la nueva corrida.
    await connection.query(
      "UPDATE tasks SET process_run_id = ? WHERE edicion_de_proceso_id = ? AND term_id <=> ? AND process_run_id IS NOT NULL",
      [processRunId, definition.id, term.id]
    );
  } else {
    processRunId = await ensureProcessRun({
      connection,
      edicionDeProcesoId: definition.id,
      termId: term.id,
      runMode,
      createdByUserId,
      status: "active"
    });
  }

  const existing = existingByUnit || await getExistingTasksByUnitForDefinition(connection, definition.id, term.id);

  let tasksCreated = 0;
  let taskItemsCreated = 0;

  for (const [unitId, unitPositions] of byUnit) {
    let task = existing.get(unitId) || null;
    if (!task) {
      const [result] = await connection.query(
        `INSERT INTO tasks
         (edicion_de_proceso_id, process_run_id, term_id, scope_unit_id,
          start_date, end_date, status)
         VALUES (?, ?, ?, ?, ?, ?, 'pendiente')`,
        [definition.id, processRunId, term.id, unitId, term.start_date, term.end_date]
      );
      task = { id: result.insertId, process_run_id: processRunId };
      existing.set(unitId, task);
      tasksCreated += 1;
    } else if (task.process_run_id !== processRunId) {
      await connection.query("UPDATE tasks SET process_run_id = ? WHERE id = ?", [processRunId, task.id]);
      task.process_run_id = processRunId;
    }

    const items = await ensureTaskItemsForTaskTargets(
      connection,
      task.id,
      definition.id,
      templatesMap,
      unitPositions,
      term.start_date,
      term.end_date
    );
    taskItemsCreated += items.inserted;
    await ensureDocumentsForTask(connection, task.id);
  }

  return {
    status: "ok",
    relaunched,
    process_run_id: processRunId,
    tasks_created: tasksCreated,
    task_items_created: taskItemsCreated
  };
};
export const generateTasksForTerm = async (termId) => {
  const pool = getPostgresPool();
  if (!pool) throw new Error("La conexión con PostgreSQL no está disponible.");

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const term = await getTermById(connection, termId);
    if (!term) throw notFound("Periodo no encontrado.");

    const activeDefinitions = await getActiveAutomaticDefinitions(connection, term);
    const targetRulesMap = await getLineaScopeMap(connection);
    // artifact_origin deprecado: la generación automática toma todas las plantillas vinculadas a la
    // configuración (toda plantilla materializa un entregable), sin filtrar por process/general.
    const executableTemplatesMap = await getExecutableTemplatesMap(connection);
    const existingTasksMap = await getExistingAutomaticTasksMap(connection, term.id);

    let tasksCreated = 0;
    let taskItemsCreated = 0;
    const definitionsWithoutTaskItems = [];
    const definitionsWithoutTargetRules = [];
    const definitionsWithoutAssignees = [];

    for (const definition of activeDefinitions) {
      const result = await launchDefinitionInTerm(connection, {
        definition,
        term,
        executableTemplatesMap,
        targetRulesMap,
        existingByUnit: existingTasksMap.get(definition.id) || new Map(),
        runMode: "automatic",
        relaunch: false
      });
      tasksCreated += result.tasks_created;
      taskItemsCreated += result.task_items_created;
      if (result.status === "no_task_items") definitionsWithoutTaskItems.push(definition.id);
      else if (result.status === "no_target_rules") definitionsWithoutTargetRules.push(definition.id);
      else if (result.status === "no_assignees") definitionsWithoutAssignees.push(definition.id);
    }

    await connection.commit();

    return {
      term_id: term.id,
      tasks_created: tasksCreated,
      task_items_created: taskItemsCreated,
      definitions_without_task_items: definitionsWithoutTaskItems,
      definitions_without_target_rules: definitionsWithoutTargetRules,
      definitions_without_assignees: definitionsWithoutAssignees
    };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
};
export const launchProcessDefinitionInTerm = async (definitionId, termId = null, {
  createdByUserId = null,
  relaunch = false,
  reason = null
} = {}) => {
  const pool = getPostgresPool();
  if (!pool) throw new Error("La conexión con PostgreSQL no está disponible.");

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const [defRows] = await connection.query(
      `SELECT pdv.id, pdv.status
       FROM ediciones_de_proceso pdv
       WHERE pdv.id = ?
       LIMIT 1`,
      [definitionId]
    );
    const definition = defRows?.[0];
    if (!definition) throw notFound("La configuración de proceso no existe.");
    if (String(definition.status || "") !== "active") {
      throw new Error("Solo se pueden lanzar configuraciones activas.");
    }

    const term = await periodoDelLanzamiento(connection, { edicionDeProcesoId: definitionId, termId });

    const result = await launchDefinitionInTerm(connection, {
      definition,
      term,
      runMode: "manual",
      relaunch,
      createdByUserId,
      reason
    });

    await connection.commit();
    return { term_id: term.id, definition_id: Number(definitionId), ...result };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
};
export const getTermLaunchStatus = async (termId) => {
  const pool = getPostgresPool();
  if (!pool) throw new Error("La conexión con PostgreSQL no está disponible.");

  const connection = await pool.getConnection();
  try {
    const term = await getTermById(connection, termId);
    if (!term) throw notFound("Periodo no encontrado.");

    const [defs] = await connection.query(
      // El `INNER JOIN lineas` entra con el nombre derivado (frente 25, P23): esta consulta no
      // tenia la linea porque leia la copia. Es INNER y no LEFT a proposito --`linea_id` es NOT
      // NULL-- asi que no cambia ni una fila.
      // "proceso_rige": una version activa de un proceso que no esta en vigor se puede lanzar, y
      // quien recibe no ve sus tarjetas hasta que el proceso rige. Quien lanza lo ve antes
      // (F25.P9.T9).
      `SELECT pdv.id, nombre_configuracion(lin.nombre, pdv.version) AS name,
              proceso_rige(lin.process_id) AS proceso_rige
       FROM ediciones_de_proceso pdv
       INNER JOIN lineas lin ON lin.id = pdv.linea_id
       INNER JOIN periodos_de_edicion pdp
         ON pdp.edicion_de_proceso_id = pdv.id
        AND pdp.is_active = 1
        AND pdp.term_type_id = ?
       WHERE pdv.status = 'active'
       GROUP BY pdv.id, lin.nombre, pdv.version, lin.process_id
       ORDER BY lin.nombre ASC, pdv.version ASC`,
      [term.term_type_id]
    );

    const [runs] = await connection.query(
      `SELECT edicion_de_proceso_id,
              COUNT(*) AS run_count,
              MAX(CASE WHEN status = 'active' THEN id END) AS active_run_id
       FROM process_runs
       WHERE term_id = ?
       GROUP BY edicion_de_proceso_id`,
      [term.id]
    );
    const runMap = new Map(runs.map((r) => [r.edicion_de_proceso_id, r]));

    const definitions = defs.map((d) => {
      const r = runMap.get(d.id);
      const runCount = Number(r?.run_count || 0);
      return {
        definition_id: d.id,
        name: d.name,
        proceso_rige: Boolean(d.proceso_rige),
        launched: runCount > 0,
        relaunched: runCount > 1,
        run_count: runCount,
        active_run_id: r?.active_run_id || null
      };
    });

    return {
      term_id: term.id,
      term_type_id: term.term_type_id,
      definitions,
      pending: definitions.filter((d) => !d.launched).map((d) => d.definition_id)
    };
  } finally {
    connection.release();
  }
};
export const getDefinitionLaunchInfo = async (definitionId) => {
  const pool = getPostgresPool();
  if (!pool) throw new Error("La conexión con PostgreSQL no está disponible.");

  const connection = await pool.getConnection();
  try {
    const [[definition]] = await connection.query(
      // "proceso_rige" sale de la misma funcion que en "getTermLaunchStatus": los dos modales de
      // lanzar avisan de lo mismo y el del cohete no lo recibia (F36.P6.T7).
      `SELECT pdv.id, nombre_configuracion(lin.nombre, pdv.version) AS name, pdv.status,
              proceso_rige(lin.process_id) AS proceso_rige,
              proceso_es_permanente(lin.process_id) AS proceso_es_permanente
         FROM ediciones_de_proceso pdv
         INNER JOIN lineas lin ON lin.id = pdv.linea_id
        WHERE pdv.id = ? LIMIT 1`,
      [definitionId]
    );
    if (!definition) throw notFound("La configuración de proceso no existe.");
    definition.proceso_rige = Boolean(definition.proceso_rige);
    // Un permanente se lanza sin periodo (D-58): no tiene tipos ni periodos que ofrecer.
    definition.proceso_es_permanente = Boolean(definition.proceso_es_permanente);

    const [periodTypes] = await connection.query(
      `SELECT pdp.term_type_id, tt.code AS term_type_code, tt.name AS term_type_name
       FROM periodos_de_edicion pdp
       INNER JOIN term_types tt ON tt.id = pdp.term_type_id
       WHERE pdp.edicion_de_proceso_id = ? AND pdp.is_active = 1
       ORDER BY tt.code ASC`,
      [definitionId]
    );
    const typeIds = periodTypes.map((p) => p.term_type_id);

    // Corridas de la configuración (historial), con periodo.
    const [runs] = await connection.query(
      `SELECT pr.id, pr.term_id, t.name AS term_name, pr.run_mode, pr.status,
              pr.source_run_id, pr.reason, pr.created_at
       FROM process_runs pr
       LEFT JOIN terms t ON t.id = pr.term_id
       WHERE pr.edicion_de_proceso_id = ?
       ORDER BY pr.id DESC`,
      [definitionId]
    );
    const activeTermIds = new Set(
      runs.filter((r) => r.status === "active" && r.term_id != null).map((r) => Number(r.term_id))
    );

    // Periodos disponibles de los tipos en que corre la configuración.
    let terms = [];
    if (typeIds.length) {
      const placeholders = typeIds.map(() => "?").join(",");
      const [termRows] = await connection.query(
        `SELECT t.id, t.name, t.term_type_id, t.start_date, t.end_date
         FROM terms t
         WHERE t.term_type_id IN (${placeholders}) AND t.is_active = 1
         ORDER BY t.start_date DESC, t.id DESC`,
        typeIds
      );
      terms = termRows.map((t) => ({ ...t, launched: activeTermIds.has(Number(t.id)) }));
    }

    return { definition, period_types: periodTypes, terms, runs };
  } finally {
    connection.release();
  }
};
