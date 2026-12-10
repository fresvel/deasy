// TaskAssignmentService — asignacion/reconciliacion de task items, handover, task items atascados y
// resolucion del jefe inmediato; ademas mapas de referencia (cargo/unit-type) y resolucion de scope y
// cargos resolubles de una configuracion. Extraido de SqlAdminService.js (God #1) por Extract Class
// (cut #6). Cluster AUTOCONTENIDO: solo this.pool + normalizeNumericId (import); cero colaboradores
// inyectados. SqlAdminService mantiene delegadores; el controller, saveTemplateArtifactDraft y el
// WorkflowSyncService (que llaman getCargoCodeMap/getProcessTargetScope/... via this.) no se tocan.
import { normalizeNumericId, slugify } from "../kernel/primitives.js";
import { isDocumentPending } from "../../documents/DocumentStateService.js";

export default class TaskAssignmentService {
  constructor(pool) {
    this.pool = pool;
  }


  async getCargoCodeMap(connection = this.pool) {
    const [rows] = await connection.query(
      `SELECT id, code, name
       FROM cargos
       WHERE is_active = 1
       ORDER BY id ASC`
    );
    const map = new Map();
    for (const row of rows) {
      const normalizedCode = slugify(row.code || "");
      const normalizedName = slugify(row.name || "");
      if (normalizedCode && !map.has(normalizedCode)) {
        map.set(normalizedCode, Number(row.id));
      }
      if (normalizedName && !map.has(normalizedName)) {
        map.set(normalizedName, Number(row.id));
      }
    }
    return map;
  }


  async getUnitTypeNameMap(connection = this.pool) {
    const [rows] = await connection.query(
      `SELECT id, name
       FROM unit_types
       WHERE is_active = 1
       ORDER BY id ASC`
    );
    const map = new Map();
    for (const row of rows) {
      const normalizedName = String(row.name || "").trim().toLowerCase();
      if (normalizedName && !map.has(normalizedName)) {
        map.set(normalizedName, Number(row.id));
      }
    }
    return map;
  }


  // Sets de ids válidos (activos) para validar EN AUTORÍA que las referencias del flujo existen en la
  // DB, antes de escribir las filas (no solo confiar en el select del front ni en las FKs al
  // materializar). Espejo de `getCargoCodeMap` para persona/unidad/tipo de unidad.
  //
  // VIVÍA EN `WorkflowSyncService` y se muda aquí con el sub-paso 8 del §0.8: es el único método de
  // aquella clase que no era andamiaje —lo consume `_validateAuthoredWorkflows`, que sobrevive—, y
  // este servicio es donde ya viven sus tres hermanos de catálogo.
  //
  // Traía un cuarto set, `positionIds`, para el resolutor `position`. Ese resolutor se retira en el
  // mismo sub-paso (decisión 1: lo que la web no autora, no existe), así que la consulta a
  // `unit_positions` se va con él: era la única que lo consumía.
  async getWorkflowReferenceIdSets(connection = this.pool) {
    const [persons, units, unitTypes, relationTypes] = await Promise.all([
      connection.query("SELECT id FROM persons WHERE is_active = 1"),
      connection.query("SELECT id FROM units WHERE unidad_rige(id)"),
      connection.query("SELECT id FROM unit_types WHERE is_active = 1"),
      // Para el resolutor de la jefatura superior (D-19): por que relacion del organigrama se sube.
      // SOLO las de herencia (dueño, 2026-12-04): la jefatura de arriba se busca por la relacion que
      // hace jerarquia. «Es organo de» no lo es: por ella un organo colegiado subiria a la jefatura
      // de la unidad de la que es organo.
      connection.query("SELECT id FROM relation_unit_types WHERE is_active = 1 AND is_inheritance_allowed = 1")
    ]);
    const toSet = (result) => new Set((result?.[0] || []).map((row) => Number(row.id)));
    return {
      personIds: toSet(persons),
      unitIds: toSet(units),
      unitTypeIds: toSet(unitTypes),
      relationTypeIds: toSet(relationTypes)
    };
  }


  // Ámbito resoluble de un proceso a partir de sus reglas objetivo activas: la unión de unidades que
  // las reglas pueden alcanzar (lo que en runtime fija la posición responsable → scope_unit_id). Se usa
  // para (a) habilitar/validar los ámbitos de contexto del flujo y (b) acotar el select de unidades a
  // las unidades realmente cubiertas. Sin reglas, los ámbitos de contexto resolverían null.
  async getProcessTargetScope(edicionDeProcesoId, connection = this.pool) {
    const defId = normalizeNumericId(edicionDeProcesoId);
    if (!defId) {
      return { has_rules: false, supports_context: false, all_units: false, unit_ids: [], cargo_ids: [] };
    }
    // ⚠️ EL AMBITO SALE DE LA LINEA (frente 25, P10), y esta consulta fue la que se escapo al censo:
    // nombraba las columnas SIN ALIAS, asi que el barrido por `ptr.` / `rule.` no la vio. La cazo
    // `test:char:run` con 27 fallos y un `column "unit_scope_type" does not exist` — que es la
    // misma leccion que `check:sql-aliases` lleva escrita: una consulta sin alias es invisible para
    // un censo que busca prefijos. Por eso ahora las columnas van cualificadas.
    //
    // Y DESDE `P26` SE LEE LA LINEA DIRECTAMENTE: la tabla de reglas se retiro, asi que ya no hay
    // que pasar por ella para llegar a lo que siempre fue suyo. El bucle de abajo recorre una lista
    // de UNA, y se conserva porque `has_rules` es contrato de la API.
    const [rules] = await connection.query(
      `SELECT lin.unit_scope_type AS linea_unit_scope_type,
              lin.unit_id         AS linea_unit_id,
              lin.unit_type_id    AS linea_unit_type_id,
              lin.unit_naturaleza AS linea_unit_naturaleza,
              lin.cargo_id        AS linea_cargo_id
         FROM ediciones_de_proceso pdv
         INNER JOIN lineas lin ON lin.id = pdv.linea_id
        WHERE pdv.id = ?`,
      [defId]
    );
    if (!rules.length) {
      return { has_rules: false, supports_context: false, all_units: false, unit_ids: [], cargo_ids: [] };
    }
    const unitIds = new Set();
    const cargoIds = new Set();
    let allUnits = false;
    // EL CARGO Y EL AMBITO VIENEN DE LA LINEA (frente 25, P10), y desde `P26` son LA MISMA FILA:
    // esta lista tiene exactamente un elemento. El bucle se conserva porque `has_rules` sigue siendo
    // contrato de la API y el calculo de conjuntos no cambia.
    for (const rule of rules) {
      if (rule.linea_cargo_id) {
        cargoIds.add(Number(rule.linea_cargo_id));
      }
      const scope = String(rule.linea_unit_scope_type || "unit_exact");
      if (scope === "all_units" && !rule.linea_unit_naturaleza) {
        allUnits = true;
        continue;
      }
      // «TODAS», PERO DE UNA NATURALEZA (frente 28): ya no es «sin restriccion de unidad», asi que
      // se ENUMERAN --las jerarquicas, o los organos-- y `all_units` queda en falso. Quien consume
      // esto solo distingue «cualquiera» de «esta lista», y asi no hay que enseñarle un tercer caso.
      // La regla no se escribe aqui: la da `linea_alcanza_unidad`, la misma que usa el reparto.
      if (scope === "all_units") {
        const [rows] = await connection.query(
          `SELECT u.id FROM units u
            WHERE unidad_rige(u.id)
              AND linea_alcanza_unidad('all_units', NULL, NULL, ?, u.id, u.unit_type_id)`,
          [rule.linea_unit_naturaleza]
        );
        rows.forEach((row) => unitIds.add(Number(row.id)));
        continue;
      }
      // AQUI VIVIA LA RAMA `unit_subtree`, con la SEGUNDA CTE recursiva sin proteccion de ciclos.
      // Se fue con el valor (frente 25, P19).
      if (scope === "unit_exact" && rule.linea_unit_id) {
        unitIds.add(Number(rule.linea_unit_id));
      } else if (scope === "unit_type" && rule.linea_unit_type_id) {
        const [rows] = await connection.query(
          "SELECT id FROM units WHERE unit_type_id = ? AND unidad_rige(id)",
          [rule.linea_unit_type_id]
        );
        rows.forEach((row) => unitIds.add(Number(row.id)));
      }
    }
    return {
      has_rules: true,
      supports_context: true,
      all_units: allUnits,
      unit_ids: Array.from(unitIds),
      cargo_ids: Array.from(cargoIds)
    };
  }


  // Cargos AUTORIZABLES en una ubicación: los que tienen un PUESTO activo (`unit_positions`) ahí. NO se exige
  // ocupante vigente — el modelo es late-binding: se autoriza contra el puesto y la persona se enlaza después
  // (al ocuparse el puesto, un trigger reconcilia los task_items abiertos). Con `unitId` = esa unidad;
  // `unitTypeId` = cualquier unidad de ese tipo; sin ambos = las unidades del alcance del proceso.
  async listResolvableCargos(edicionDeProcesoId, { unitId = null, unitTypeId = null, todas = false } = {}, connection = this.pool) {
    const directUnitId = normalizeNumericId(unitId);
    const directUnitTypeId = normalizeNumericId(unitTypeId);
    let unitIdList = null; // null = sin restricción de unidad (alcance "todas las unidades")
    // `todas`: los cargos con puesto en cualquier unidad, sin mirar el alcance de ninguna version.
    if (!directUnitTypeId && !todas) {
      if (directUnitId) {
        unitIdList = [directUnitId];
      } else {
        const scope = await this.getProcessTargetScope(edicionDeProcesoId, connection);
        if (!scope.has_rules) {
          return [];
        }
        if (!scope.all_units) {
          unitIdList = Array.isArray(scope.unit_ids) ? scope.unit_ids : [];
          if (!unitIdList.length) {
            return [];
          }
        }
      }
    }
    const params = [];
    let unitFilter = "";
    if (directUnitTypeId) {
      // Cargos resolubles en CUALQUIER unidad de ese tipo (para revisores "por tipo de unidad" en proceso).
      unitFilter = "AND u.unit_type_id = ?";
      params.push(directUnitTypeId);
    } else if (Array.isArray(unitIdList)) {
      unitFilter = "AND up.unit_id IN (?)";
      params.push(unitIdList);
    }
    const [rows] = await connection.query(
      `SELECT DISTINCT c.id, c.name, c.code
         FROM unit_positions up
         INNER JOIN units u ON u.id = up.unit_id
         INNER JOIN cargos c ON c.id = up.cargo_id
        WHERE puesto_rige(up.id) AND c.is_active = 1 ${unitFilter}
        ORDER BY c.name ASC`,
      params
    );
    return rows.map((row) => ({ id: Number(row.id), name: row.name, code: row.code || "" }));
  }

  // Los cargos con puesto en UNA unidad o en las unidades de UN tipo, SIN proceso de por medio
  // (F25.P5.T14). Es un dato del organigrama: `listResolvableCargos` ya no miraba el proceso en estos
  // dos casos, pero su ruta lo exigia en la URL, y el editor de plantillas no la llamaba al abrir una
  // plantilla que ya existe --no sabe de que configuracion es--. Exige exactamente uno de los dos:
  // sin ninguno la pregunta seria «todos los cargos de la institucion», que no es la de un paso.
  //
  // O UNA EDICION, para el lugar «en la misma unidad del entregable» de una plantilla que ya existe.
  // Ahi la unidad no se conoce hasta lanzar, y lo que se sabe es en que lineas esta la plantilla: se
  // devuelven los cargos con puesto en las unidades que esas lineas alcanzan. Una plantilla que aun
  // no esta en ninguna linea no acota nada, y se devuelven todos los cargos con puesto.
  async listCargosConPuesto({ unitId = null, unitTypeId = null, edicionId = null } = {}, connection = this.pool) {
    const unidad = normalizeNumericId(unitId);
    const tipo = normalizeNumericId(unitTypeId);
    const edicion = normalizeNumericId(edicionId);
    if ([unidad, tipo, edicion].filter(Boolean).length !== 1) {
      const error = new Error("Indica una unidad, un tipo de unidad o una edición, y sólo uno de los tres.");
      error.statusCode = 400;
      throw error;
    }
    if (!edicion) {
      return this.listResolvableCargos(null, { unitId: unidad, unitTypeId: tipo }, connection);
    }
    // Una version por linea basta: el alcance es de la linea, no de la version.
    const [versiones] = await connection.query(
      `SELECT MAX(pdv.id) AS definicion_id
         FROM vinculos v
         INNER JOIN ediciones_de_proceso pdv ON pdv.id = v.edicion_de_proceso_id
        WHERE v.edicion_id = ?
        GROUP BY pdv.linea_id`,
      [edicion]
    );
    if (!versiones?.length) {
      return this.listResolvableCargos(null, { todas: true }, connection);
    }
    const porId = new Map();
    for (const version of versiones) {
      for (const cargo of await this.listResolvableCargos(version.definicion_id, {}, connection)) {
        porId.set(cargo.id, cargo);
      }
    }
    return [...porId.values()].sort((a, b) => String(a.name).localeCompare(String(b.name), "es"));
  }

  // Mapa unidad → conjunto de cargo_ids con PUESTO en ella (mismo criterio que listResolvableCargos, sin exigir
  // ocupante). Lo usa la validación de autoría para rechazar un cargo que no tiene puesto en la unidad elegida.
  async getResolvableCargoIdsByUnit(connection, unitIds = []) {
    const list = [...new Set((unitIds || []).map((id) => normalizeNumericId(id)).filter(Boolean))];
    const map = new Map();
    if (!list.length) {
      return map;
    }
    const [rows] = await connection.query(
      `SELECT DISTINCT up.unit_id, up.cargo_id
         FROM unit_positions up
         INNER JOIN cargos c ON c.id = up.cargo_id
        WHERE puesto_rige(up.id) AND c.is_active = 1 AND up.unit_id IN (?)`,
      [list]
    );
    for (const row of rows) {
      const unit = Number(row.unit_id);
      if (!map.has(unit)) {
        map.set(unit, new Set());
      }
      map.get(unit).add(Number(row.cargo_id));
    }
    return map;
  }


  // F-C (handover): traspasa el MISMO entregable a otra persona (NO duplica). Mueve el responsable del task_item
  // y, si ya está iniciado, el dueño del documento; deja asiento de auditoría. Conserva versiones/firmas/historial.
  // No traspasa entregables cerrados (trazabilidad intacta).
  async handoverTaskItem(taskItemId, { toPersonId, reason = null, triggerKind = "manual", performedByPersonId = null } = {}, connection = this.pool) {
    const tiId = normalizeNumericId(taskItemId);
    const toId = normalizeNumericId(toPersonId);
    if (!tiId) throw new Error("Entregable (task_item) inválido.");
    if (!toId) throw new Error("Debes indicar la persona destino del traspaso.");
    // ⚠️ ESTE GUARD ESTUVO ROTO, y de las dos maneras seguidas.
    //
    // Primero leia `task_items.status` contra una lista de SIETE literales —'completed',
    // 'completado', 'cancelled'...— que la columna NUNCA tomo: no tenia escritores y se quedaba en
    // 'pendiente' para siempre, asi que el guard **no bloqueaba nada** y un entregable firmado se
    // podia traspasar. Al retirar la columna (2026-08-23) el SELECT paso a fallar en ejecucion
    // —`column "status" does not exist`— y el relevo manual entero devolvia 500. Ninguna prueba lo
    // vio: la caracterizacion no toca este endpoint. Es la regla del SQL que no valida nadie.
    //
    // Ahora se pregunta a quien de verdad avanza: el DOCUMENTO. Su estado vive en el propio
    // entregable desde el 2026-08-23 (`documents` era una cascara 1:1), y arranca en 'Inicial', que
    // `isDocumentPending` considera abierto.
    const [rows] = await connection.query(
      `SELECT ti.id, ti.assigned_person_id, ti.document_status
       FROM task_items ti
       WHERE ti.id = ? LIMIT 1`,
      [tiId]
    );
    if (!rows.length) throw new Error("El entregable no existe.");
    if (!isDocumentPending(rows[0].document_status)) {
      throw new Error("El entregable ya está cerrado; no se puede traspasar.");
    }
    const fromId = rows[0].assigned_person_id ? Number(rows[0].assigned_person_id) : null;
    if (fromId === toId) {
      return { task_item_id: tiId, from_person_id: fromId, to_person_id: toId, unchanged: true };
    }
    const [personRows] = await connection.query("SELECT id FROM persons WHERE id = ? LIMIT 1", [toId]);
    if (!personRows.length) throw new Error("La persona destino no existe.");
    // CERRAR la tenencia vigente y ABRIR la nueva. `task_items.assigned_person_id` NO se escribe
    // aqui: la mantiene el trigger `trg_task_item_tenures_sync`, que es su unico escritor desde el
    // 2026-08-23. Antes este metodo la escribia a mano, y era uno de los cuatro sitios que podian
    // hacerlo — de donde salio que dos copias del responsable se pudrieran.
    await connection.query(
      "UPDATE task_item_tenures SET ended_at = now() WHERE task_item_id = ? AND ended_at IS NULL",
      [tiId]
    );
    // `position_id` se DERIVA, y ese matiz es el que distingue una suplencia de un relevo normal:
    // si la persona destino ocupa hoy el puesto responsable, responde POR EL PUESTO y se guarda;
    // si no, responde solo por el traspaso y queda `NULL`. Es el dato que el asiento viejo no tenia.
    await connection.query(
      `INSERT INTO task_item_tenures
         (task_item_id, person_id, position_id, opened_by, reason, performed_by_person_id, work_started)
       SELECT ti.id, ?,
              (SELECT pa.position_id
                 FROM position_assignments pa
                WHERE pa.position_id = ti.responsible_position_id
                  AND pa.person_id = ?
                  AND pa.is_current = 1
                LIMIT 1),
              'manual', ?, ?,
              CASE WHEN ti.user_started_at IS NULL THEN 0 ELSE 1 END
         FROM task_items ti
        WHERE ti.id = ?`,
      [toId, toId, reason || null, normalizeNumericId(performedByPersonId) || null, tiId]
    );
    // El `UPDATE documents SET owner_person_id` que habia aqui se retiro con la columna. Era el
    // UNICO de los cuatro caminos de relevo que la movia — los dos triggers y el backfill no la
    // tocaban—, asi que servia justo para lo contrario de lo que parecia: hacia creer que el dueño
    // del documento seguia al responsable, cuando en tres de cada cuatro relevos no lo hacia.
    // El `INSERT INTO task_item_handovers` que habia aqui se retiro con la tabla: la tenencia que
    // se acaba de abrir ES el asiento. Y la causa sigue siendo SIEMPRE `manual` y no se acepta del
    // cliente — antes se tomaba de `triggerKind`, que viene del cuerpo de la peticion, asi que quien
    // llamaba podia declarar su traspaso como `occupancy_end` y dejar en la bitacora una causa que
    // no ocurrio. En una tabla de AUDITORIA eso es lo unico que no puede pasar (defecto 1.10).
    return { task_item_id: tiId, from_person_id: fromId, to_person_id: toId };
  }


  // F-C (scope por jefe): para el usuario/persona dado, resuelve las unidades que ENCABEZA (is_unit_head con
  // ocupación vigente) + sus descendientes orgánicos, y devuelve los task_items ABIERTOS ATASCADOS ahí: sin
  // persona (huérfanos) o cuyo asignado ya NO ocupa el puesto responsable (titular que se fue). `is_supervisor`
  // indica si encabeza alguna unidad (para mostrar/ocultar el panel aunque no haya atascados).
  // El ALCANCE de un jefe: las unidades que encabeza mas sus descendientes por relacion `org`.
  // Se extrajo el 2026-08-23 porque ahora lo usan DOS cosas: el listado de atascados y el GUARD de
  // las acciones que el jefe puede ejecutar sobre ellos. Escribirlo dos veces era garantizar que
  // acabaran divergiendo — y una divergencia aqui significa que el panel te enseña algo que luego
  // no te deja tocar, o peor, al reves.
  static SCOPE_CTE = `WITH RECURSIVE headed AS (
         SELECT up.unit_id AS unit_id
           FROM unit_positions up
           INNER JOIN position_assignments pa ON pa.position_id = up.id AND pa.is_current = 1 AND pa.person_id = ?
          WHERE up.is_unit_head = 1 AND puesto_rige(up.id)
       ),
       scope AS (
         SELECT unit_id FROM headed
         UNION
         SELECT ur.child_unit_id
           FROM unit_arbol_vigente ur
           INNER JOIN relation_unit_types rt ON rt.id = ur.relation_type_id AND rt.code = 'org'
           INNER JOIN scope s ON s.unit_id = ur.parent_unit_id
       )`;

  // ¿Este entregable cae dentro de las unidades que encabeza esta persona? Es el guard de las dos
  // acciones del panel de supervision. Lanza en vez de devolver false: quien llama no tiene nada
  // sensato que hacer con un `no`, y asi el mensaje sale una sola vez y bien escrito.
  async assertSupervisesTaskItem(personId, taskItemId, connection = this.pool) {
    const pid = normalizeNumericId(personId);
    const tiId = normalizeNumericId(taskItemId);
    if (!pid || !tiId) throw new Error("Falta la persona o el entregable.");
    const [rows] = await connection.query(
      `${TaskAssignmentService.SCOPE_CTE}
       SELECT 1
         FROM task_items ti
         INNER JOIN unit_positions up ON up.id = ti.responsible_position_id
        WHERE ti.id = ?
          AND up.unit_id IN (SELECT unit_id FROM scope)
        LIMIT 1`,
      [pid, tiId]
    );
    if (!rows.length) {
      throw new Error("Ese entregable no pertenece a ninguna unidad que encabeces.");
    }
    return true;
  }

  // Quien puede recibir un entregable de una unidad: los ocupantes VIGENTES de sus puestos. Acota
  // la reasignacion a la propia unidad a proposito — un jefe reparte dentro de lo suyo — y evita
  // tener que montar un buscador de personas para algo que es una lista corta y cerrada.
  async listUnitStaff(unitIds = [], connection = this.pool) {
    const ids = unitIds.map(normalizeNumericId).filter(Boolean);
    if (!ids.length) return [];
    // `IN (?, ?, ...)` y no `= ANY(?)`: el adaptador no traduce un array de JavaScript al array de
    // PostgreSQL, y el sintoma es un «malformed array literal» en ejecucion. El idiom del repo son
    // los placeholders construidos.
    const placeholders = ids.map(() => "?").join(", ");
    const [rows] = await connection.query(
      `SELECT DISTINCT up.unit_id, pa.person_id,
              NULLIF(TRIM(CONCAT(COALESCE(p.first_name, ''), ' ', COALESCE(p.last_name, ''))), '') AS person_name,
              c.name AS cargo_name
         FROM unit_positions up
         INNER JOIN position_assignments pa ON pa.position_id = up.id AND pa.is_current = 1
         INNER JOIN persons p ON p.id = pa.person_id
         LEFT JOIN cargos c ON c.id = up.cargo_id
        WHERE up.unit_id IN (${placeholders})
          AND puesto_rige(up.id)
        -- El ORDER BY va por las columnas PROYECTADAS: con SELECT DISTINCT, PostgreSQL exige que
        -- lo que ordena aparezca en la lista. Ordenar por p.first_name con un DISTINCT que no lo
        -- proyecta es un error de ejecucion, no de sintaxis: otra que solo se ve al llamar.
        ORDER BY up.unit_id, person_name`,
      ids
    );
    return rows.map((r) => ({
      unit_id: Number(r.unit_id),
      person_id: Number(r.person_id),
      person_name: r.person_name || `Persona ${r.person_id}`,
      cargo_name: r.cargo_name || null,
    }));
  }

  async listSupervisorStuckTaskItems(personId, connection = this.pool) {
    const pid = normalizeNumericId(personId);
    if (!pid) return { is_supervisor: false, items: [] };
    const [headRows] = await connection.query(
      `SELECT COUNT(*) AS n
         FROM unit_positions up
         INNER JOIN position_assignments pa ON pa.position_id = up.id AND pa.is_current = 1 AND pa.person_id = ?
        WHERE up.is_unit_head = 1 AND puesto_rige(up.id)`,
      [pid]
    );
    if (Number(headRows?.[0]?.n || 0) === 0) {
      return { is_supervisor: false, items: [] };
    }
    const [rows] = await connection.query(
      `${TaskAssignmentService.SCOPE_CTE}
       SELECT ti.id, ti.task_id, ti.assigned_person_id, ti.responsible_position_id,
              -- El OCUPANTE VIGENTE del puesto responsable, que es a quien el jefe devolvera el
              -- entregable de un clic en el caso normal («el titular se fue»). Vacio cuando la
              -- silla esta vacante, y entonces hay que elegir a alguien de la unidad.
              (SELECT pa3.person_id
                 FROM position_assignments pa3
                WHERE pa3.position_id = ti.responsible_position_id AND pa3.is_current = 1
                LIMIT 1) AS occupant_person_id,
              -- El estado del DOCUMENTO, que desde el 2026-08-23 vive en el propio entregable.
              ti.document_status AS status,
              up.unit_id, puesto_rige(up.id) AS position_is_active,
              u.name AS unit_name, c.name AS cargo_name,
              EXISTS (SELECT 1 FROM document_versions dv WHERE dv.task_item_id = ti.id) AS started
         FROM task_items ti
         INNER JOIN unit_positions up ON up.id = ti.responsible_position_id
         INNER JOIN units u ON u.id = up.unit_id
         LEFT JOIN cargos c ON c.id = up.cargo_id
        WHERE up.unit_id IN (SELECT unit_id FROM scope)
          -- La puerta para encargar (D-59) no es trabajo que se atasque: no se entrega.
          AND NOT EXISTS (
            SELECT 1 FROM plantilla_del_entregable pde
             WHERE pde.task_item_id = ti.id AND pde.es_puerta
          )
          AND (
            ti.assigned_person_id IS NULL
            OR NOT EXISTS (
              SELECT 1 FROM position_assignments pa2
               WHERE pa2.position_id = ti.responsible_position_id
                 AND pa2.is_current = 1
                 AND pa2.person_id = ti.assigned_person_id
            )
            -- EL PUESTO SE SUPRIMIO (D2). Desde el 2026-11-23 suprimir un puesto SI cierra su
            -- ocupacion, asi que el termino de arriba ya recoge al entregable EN FASE DE FIRMA
            -- anclado a el --su responsable dejo de ocupar el puesto--. Este se queda porque dice
            -- lo que importa sin depender de eso, y porque es de donde sale el motivo
            -- «puesto_desactivado», que manda sobre «titular_se_fue».
            OR NOT puesto_rige(up.id)
          )
        ORDER BY up.unit_id ASC, ti.id ASC
        LIMIT 500`,
      [pid]
    );
    const items = rows.map((r) => ({
      id: Number(r.id),
      task_id: Number(r.task_id),
      assigned_person_id: r.assigned_person_id ? Number(r.assigned_person_id) : null,
      responsible_position_id: r.responsible_position_id ? Number(r.responsible_position_id) : null,
      occupant_person_id: r.occupant_person_id ? Number(r.occupant_person_id) : null,
      status: r.status,
      unit_id: r.unit_id ? Number(r.unit_id) : null,
      unit_name: r.unit_name || null,
      cargo_name: r.cargo_name || null,
      started: Number(r.started) > 0,
      position_is_active: Number(r.position_is_active) === 1,
      // El motivo se ordena de MAS a MENOS especifico. Un puesto desactivado manda sobre los otros
      // dos: describe por que no va a llegar nadie, mientras que «sin responsable» solo dice que
      // ahora mismo no hay quien lo lleve.
      reason: Number(r.position_is_active) === 0
        ? "puesto_desactivado"
        : (r.assigned_person_id ? "titular_se_fue" : "sin_responsable")
    }));

    // La plantilla de las unidades implicadas viaja CON el listado: el panel necesita ofrecer a
    // quien reasignar y esa lista es corta y cerrada. Una consulta mas, no una por fila.
    const staff = await this.listUnitStaff([...new Set(items.map((i) => i.unit_id).filter(Boolean))], connection);

    return { is_supervisor: true, items, staff };
  }
}
