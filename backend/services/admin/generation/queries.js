// Acceso a datos (solo LECTURA) de TaskGenerationService: los lookups que alimentan la
// generación de tareas, la materialización de documentos y los flujos de llenado/firma.
// Extraído en la Fase 3. Ver docs/docs-md-antiguos/refactor-2026-07/auditoria-refactor-2026-07.md
//
// Todas reciben `connection` explícitamente: no abren conexiones ni tocan el pool. Eso
// las hace trasladables tal cual a un repositorio si algún día se separa la capa.
import { applyRecipientPolicy } from "./primitives.js";
import { UNIDAD_DE_PARTIDA_SQL } from "../../documents/unidadDePartida.js";
import { recorridoPorTrazarSql } from "../../../dominios/tareas/index.js";


export const getTermById = async (connection, termId) => {
  const [rows] = await connection.query(
    `SELECT id, term_type_id, start_date, end_date
     FROM terms
     WHERE id = ?
     LIMIT 1`,
    [termId]
  );
  return rows[0] || null;
};

export const getActiveAutomaticDefinitions = async (connection, term) => {
  const [rows] = await connection.query(
    `SELECT ranked.id, ranked.process_id, ranked.linea_id, ranked.version
     FROM (
       SELECT
         pdv.id,
         l.process_id,
         pdv.linea_id,
         pdv.version,
         -- UNA configuracion activa por LINEA. Particionaba por (process_id, variation_key), que
         -- es la pareja mas su copia; la linea es una columna y es el dato.
         ROW_NUMBER() OVER (
           PARTITION BY pdv.linea_id
           ORDER BY pdv.effective_from DESC, pdv.id DESC
         ) AS rn
       FROM ediciones_de_proceso pdv
       -- LA OBLIGACION TIENE QUE SEGUIR EN PIE (frente 25, P18-a — 2026-10-12).
       --
       -- Esto no estaba, y era el hueco: retirar una linea NO PARABA NADA. Solo impedia crear
       -- configuraciones nuevas sobre ella y la sacaba de los selectores; las ya activas seguian
       -- generando tareas. Una vigencia que no detiene es peor que no tenerla, porque alguien la
       -- pone creyendo que surte efecto.
       INNER JOIN lineas l ON l.id = pdv.linea_id
       WHERE pdv.status = 'active'
         -- LA NORMA QUE APLICA A UN PERIODO ES LA VIGENTE AL EMPEZARLO, no la que lo solape
         -- (frente 25, P18-b). Una institucion dice «hasta 2026-2», no «hasta el 14 de noviembre»,
         -- y un periodo que empezo bajo una norma TERMINA bajo esa norma. Antes esto era una prueba
         -- de solapamiento --inicio <= fin del periodo y fin >= inicio del periodo--, asi que una
         -- configuracion que entraba en vigor el ULTIMO DIA del semestre generaba ese semestre
         -- entero. Las dos fechas se comparan ahora contra el INICIO del periodo.
         AND pdv.effective_from <= ?
         AND (pdv.effective_to IS NULL OR pdv.effective_to >= ?)
         AND l.effective_from <= ?
         AND (l.effective_to IS NULL OR l.effective_to >= ?)
     ) AS ranked
     INNER JOIN periodos_de_edicion pdp
       ON pdp.edicion_de_proceso_id = ranked.id
      AND pdp.is_active = 1
      AND pdp.term_type_id = ?
     WHERE ranked.rn = 1
     ORDER BY ranked.process_id ASC, ranked.linea_id ASC`,
    [term.start_date, term.start_date, term.start_date, term.start_date, term.term_type_id]
  );
  return rows;
};

// LA REGLA YA NO TIENE VIGENCIA NI INTERRUPTOR (frente 25, P18-d): nace y muere con su version
// de la norma, y quien decide si esa norma aplica al periodo es `getActiveAutomaticDefinitions`.
// Por eso esta funcion ya no recibe las fechas del periodo: no tiene nada que comparar con ellas.
// EL ALCANCE DE CADA CONFIGURACION, QUE ES EL DE SU LINEA — UNA FILA, NO UNA LISTA.
//
// Esto devolvia las REGLAS de cada configuracion, y era un `Map<id, []>` porque una configuracion
// podia tener varias. Ya no: `process_target_rules` se retiro entera (frente 25, P26) despues de
// quedarse en UNA columna con DOS valores que ni siquiera se podian combinar --`unit_head` esta
// contenido en `all_matches`--. Hoy el «quien» completo --cargo, ambito y afinado-- es una sola fila
// de `lineas`, y una configuracion tiene exactamente una por su clave ajena NOT NULL.
//
// Los campos van con PREFIJO `linea_` a proposito: desde aqui se lee hacia abajo, y una `cargo_id` a
// secas no diria de quien es. El unico consumidor es `getPositionsForScope`.
export const getLineaScopeMap = async (connection) => {
  const [rows] = await connection.query(
    `SELECT
       pdv.id AS edicion_de_proceso_id,
       lin.recipient_policy,
       lin.unit_scope_type AS linea_unit_scope_type,
       lin.unit_id         AS linea_unit_id,
       lin.unit_type_id    AS linea_unit_type_id,
       lin.unit_naturaleza AS linea_unit_naturaleza,
       lin.cargo_id        AS linea_cargo_id
     FROM ediciones_de_proceso pdv
     INNER JOIN lineas lin ON lin.id = pdv.linea_id
     ORDER BY pdv.id ASC`
  );
  return new Map(rows.map((row) => [row.edicion_de_proceso_id, row]));
};

export const getExecutableTemplatesMap = async (connection) => {
  const [rows] = await connection.query(
    `SELECT
       pdt.id,
       pdt.edicion_de_proceso_id,
       pdt.edicion_id,
       pdt.sort_order,
       pdt.emision
     FROM vinculos pdt
     ORDER BY pdt.edicion_de_proceso_id ASC, pdt.sort_order ASC, pdt.id ASC`
  );
  const map = new Map();
  rows.forEach((row) => {
    if (!map.has(row.edicion_de_proceso_id)) {
      map.set(row.edicion_de_proceso_id, []);
    }
    map.get(row.edicion_de_proceso_id).push(row);
  });
  return map;
};

export const getExistingAutomaticTasksMap = async (connection, termId) => {
  const [rows] = await connection.query(
    `SELECT t.id, t.edicion_de_proceso_id, t.process_run_id,
            t.scope_unit_id AS responsible_unit_id
     FROM tasks t
     -- Solo las tareas LANZADAS de ese periodo. Lo lanza el periodo entero, asi que solo ve
     -- procesos periodicos; el encargo libre, sin periodo ni corrida (D-52, D-58), no entra.
     WHERE t.term_id = ? AND t.process_run_id IS NOT NULL`,
    [termId]
  );
  // Map<def_id, Map<unit_id, task>>  (unit_id=0 for legacy tasks with no responsible position)
  const map = new Map();
  rows.forEach((row) => {
    if (!map.has(row.edicion_de_proceso_id)) {
      map.set(row.edicion_de_proceso_id, new Map());
    }
    const unitKey = row.responsible_unit_id ?? 0;
    const byUnit = map.get(row.edicion_de_proceso_id);
    if (!byUnit.has(unitKey)) {
      byUnit.set(unitKey, {
        id: row.id,
        process_run_id: row.process_run_id,
        edicion_de_proceso_id: row.edicion_de_proceso_id
      });
    }
  });
  return map;
};

export const getExistingTasksByUnitForDefinition = async (connection, definitionId, termId) => {
  const [rows] = await connection.query(
    `SELECT t.id, t.process_run_id,
            t.scope_unit_id AS responsible_unit_id
     FROM tasks t
     -- Solo las tareas LANZADAS: ver getExistingAutomaticTasksMap.
     -- <=>: un permanente lanzado no tiene periodo (D-58) y sus tareas tambien se encuentran.
     WHERE t.edicion_de_proceso_id = ? AND t.term_id <=> ? AND t.process_run_id IS NOT NULL`,
    [definitionId, termId]
  );
  const byUnit = new Map();
  rows.forEach((row) => {
    const unitKey = row.responsible_unit_id ?? 0;
    if (!byUnit.has(unitKey)) {
      byUnit.set(unitKey, { id: row.id, process_run_id: row.process_run_id });
    }
  });
  return byUnit;
};

export const getActiveRunForDefinitionTerm = async (connection, definitionId, termId) => {
  const [rows] = await connection.query(
    `SELECT id, run_mode
     FROM process_runs
     WHERE edicion_de_proceso_id = ? AND term_id <=> ? AND status = 'active'
     ORDER BY id DESC
     LIMIT 1`,
    [definitionId, termId]
  );
  return rows?.[0] || null;
};

export const getDocumentVersionFillContext = async (connection, documentVersionId) => {
  const [rows] = await connection.query(
    `SELECT
       dv.id AS document_version_id,
       dv.task_item_id,
       dv.status AS document_version_status,
       ti.document_status,
       pde.edicion_id,
       ti.assigned_person_id AS task_item_assigned_person_id,
       ti.responsible_position_id AS task_item_responsible_position_id,
       ti.created_by_person_id AS item_created_by_person_id,
       ${UNIDAD_DE_PARTIDA_SQL} AS scope_unit_id,
       -- Recorrido libre sin trazar todavia (F36.P8.T12): no hay pasos que abrir y tampoco esta
       -- «Listo para firma»; espera a que quien lo recibe lo trace al iniciarlo.
       ${recorridoPorTrazarSql("ti", "pde")} AS recorrido_por_trazar
     -- "scope_unit_type_id" y sus tres JOIN a "units" salieron en el paso 3b de la fase 4 del
     -- frente 24. No vuelven con el ambito "unit_type" (frente 25): ese ambito usa el tipo ESCRITO
     -- en el participante, no el de la unidad del documento.
     FROM document_versions dv
     LEFT JOIN task_items ti ON ti.id = dv.task_item_id
     LEFT JOIN plantilla_del_entregable pde ON pde.task_item_id = ti.id
     LEFT JOIN tasks t ON t.id = ti.task_id
     LEFT JOIN unit_positions up_item ON up_item.id = ti.responsible_position_id
     WHERE dv.id = ?
     LIMIT 1`,
    [documentVersionId]
  );
  return rows?.[0] || null;
};

// AQUI VIVIAN `getActiveFillFlowTemplateForDefinitionTemplate` y `getFillFlowSteps`, los DOS pasos
// con que se resolvia la receta de entrega: primero la cabecera del origen, despues sus pasos. Las
// dos murieron en la fase 4 del frente 24.
//
// Sin cabecera, el paso lleva su propio origen y la receta se lee de UNA consulta. Y la resolucion
// por escalones --la del entregable primero, la de la edicion despues-- ya no esta duplicada entre
// este fichero y `DocumentSignatureWorkflowService`: vive una sola vez, en `resolverReceta`
// (`dominios/plantillas/datos/recetaDelRecorrido.js`), y sirve a los dos lados.

// SIN LA RAMA DEL PUESTO EXACTO (frente 25, P25). Era la unica que consultaba `up.id = ?` SIN
// cargo y SIN ambito: una regla podia repartir a una plaza ajena a su obligacion, que es el agujero
// que `P10` cerro para `unit_id`. Hoy todo pasa por el cargo y el ambito de la obligacion.
//
// Y SE LLAMABA `getPositionsForRule` (frente 25, P26): lo que recibe ya no es una regla --no hay
// tabla de reglas-- sino el alcance de la LINEA, con su afinado dentro.
export const getPositionsForScope = async (connection, rule) => {
  const params = [];
  let query = `
    SELECT DISTINCT
      up.id AS position_id,
      up.unit_id,
      up.is_unit_head,
      pa.person_id,
      up.slot_no
    FROM unit_positions up
    INNER JOIN units u ON u.id = up.unit_id
    LEFT JOIN position_assignments pa
      ON pa.position_id = up.id
     AND pa.is_current = 1
    WHERE puesto_rige(up.id)
      AND unidad_rige(u.id)`;

  // EL CARGO Y EL AMBITO SALEN DE LA LINEA, no de la regla (frente 25, P10). Antes la regla
  // llevaba su copia y esto leia `rule.cargo_id`; hoy `getLineaScopeMap` los trae con prefijo.
  if (rule.linea_cargo_id) {
    query += "\n      AND up.cargo_id = ?";
    params.push(rule.linea_cargo_id);
  }

  // AQUI VIVIA LA RAMA `unit_subtree`, con una CTE RECURSIVA sin proteccion de ciclos. Se fue
  // con el valor (frente 25, P19): un subarbol cruza tipos de unidad y por tanto cargos, que es
  // incompatible con una obligacion que fija UN cargo.
  //
  // EL AMBITO LO DECIDE `linea_alcanza_unidad` (frente 28): aqui habia dos ramas escritas a mano, y
  // la misma pregunta estaba respondida en otros cuatro sitios. Un alcance sin ambito no acota,
  // como hasta ahora: por eso el `all_units` de reserva.
  query += "\n      AND linea_alcanza_unidad(?, ?, ?, ?, up.unit_id, u.unit_type_id)";
  params.push(
    rule.linea_unit_scope_type || "all_units", rule.linea_unit_id ?? null, rule.linea_unit_type_id ?? null,
    rule.linea_unit_naturaleza ?? null
  );

  query += "\n    ORDER BY up.unit_id ASC, up.slot_no ASC, up.id ASC";
  const [rows] = await connection.query(query, params);
  return applyRecipientPolicy(rows, rule.recipient_policy);
};

export const getExistingTaskItemTemplateIds = async (connection, taskId) => {
  const [rows] = await connection.query(
    `SELECT vinculo_id
     FROM task_items
     WHERE task_id = ?
       AND origen = 'lanzamiento'
       AND responsible_position_id IS NULL`,
    [taskId]
  );
  return new Set(rows.map((row) => Number(row.vinculo_id)));
};

export const getExistingTaskItemTargetKeys = async (connection, taskId) => {
  const [rows] = await connection.query(
    // La clave de idempotencia es la MISMA que la identidad del entregable: tarea, plantilla y
    // QUIEN LO PRODUCE. Antes iba por los dos destinos —el receptor—, que es el eje equivocado
    // desde que el dueño decidio «un entregable por persona que lo entrega» (2026-08-23).
    `SELECT
       vinculo_id,
       COALESCE(responsible_position_id, 0) AS responsible_position_id
     FROM task_items
     WHERE task_id = ?
       AND origen = 'lanzamiento'`,
    [taskId]
  );
  return new Set(rows.map((row) => [
    Number(row.vinculo_id || 0),
    Number(row.responsible_position_id || 0)
  ].join(":")));
};

// Fila que consume `ensureDocumentForTaskItem`. `responsible_position_id` es el DEL ENTREGABLE
// (`ti.`), no el de la tarea: es lo que `resolveOwnerPersonIdForTaskItem` cree estar leyendo cuando
// busca el ocupante en `task_assignments`. Proyectar `t.responsible_position_id` eclipsaba la
// columna homónima del ítem y le daba el puesto de la TAREA, con lo que todo entregable dirigido a
// un puesto distinto del de su tarea heredaba el dueño equivocado. El otro alimentador del mismo
// resolver (`GeneralTaskService.loadDerivedTaskItemRow`) siempre proyectó `ti.`; esta es la forma
// que los iguala. El respaldo a nivel de tarea ya existe aguas abajo (rama 4 del resolver, y rama 2
// de `resolveOriginUnitIdForTaskItem`), así que aquí no hace falta ningún COALESCE.
export const getTaskItemsForDocumentMaterialization = async (connection, taskId) => {
  const [rows] = await connection.query(
    `SELECT
       ti.id,
       ti.task_id,
       ti.vinculo_id,
       pdt.edicion_id,
       ti.assigned_person_id,
       ti.target_unit_id,
       ti.responsible_position_id,
       COALESCE(tar_dl.display_name, NULLIF(ti.title, '')) AS template_artifact_name
     FROM task_items ti
     LEFT JOIN plantilla_del_entregable pdt ON pdt.task_item_id = ti.id
     LEFT JOIN ediciones_de_formato tar ON tar.id = pdt.edicion_id
     LEFT JOIN formatos tar_dl ON tar_dl.id = tar.formato_id
     WHERE ti.task_id = ?
     ORDER BY ti.sort_order ASC, ti.id ASC`,
    [taskId]
  );
  return rows;
};

// `getTaskAssignmentTargets` VIVIO AQUI hasta el 2026-08-23. Leia `task_assignments` para devolver
// los puestos que `launch.js` acababa de escribir en ella dos lineas antes. Con la tabla retirada,
// `resolveTaskTargetsForDefinition` devuelve esos mismos puestos sin pasar por la base.
