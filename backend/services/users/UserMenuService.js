// UserMenuService — proyección del menú de procesos de una persona.
//
// Extraído de `controllers/users/user_controler.js::getUserMenu` (374 L) en la Fase D del plan
// de calidad. Es lectura pura: no escribe nada, no abre transacción.
//
// Cruza TRES cosas:
//   1. los puestos vigentes de la persona (unidad + cargo),
//   2. las reglas de reparto de los procesos activos (`process_target_rules`) — la "regla" del
//      modelo serie → regla → flujo,
//   3. los procesos a los que la persona ya está enganchada por un paso de flujo abierto
//      (llenado o firma) aunque ninguna regla se la asigne — el acceso "operativo".
//
// El resultado va agrupado por unidad, por grupo de unidades y consolidado por cargo. La
// jerarquía se recorre por la relación `org`: el ámbito `unit_subtree` de una regla incluye toda
// la descendencia de la unidad, y por eso hace falta el árbol entero en memoria.

import HttpError from "../../errors/HttpError.js";
import { lineaAlcanzaAlPuesto } from "../admin/processes/alcanceDeLaLinea.js";
import { claveDeAlcance, dondeLaLineaAlcanza, procesosDelMenu } from "./alcanceDeLaPersona.js";
import { puestoDelTurnoOnSql, unidadQueConvocaSql } from "./unidadQueConvoca.js";
import { getEntregablesParaBandejas, getUserAccessibleTasksForDefinition } from "./UserWorkspaceRepository.js";
import { buildBandejas, configuracionesDelTablero, entregasPendientesDelTablero, getProcesoDeEncargosId } from "./bandejasDeLaPersona.js";
import { buildEmisionesMultiples } from "./emisionesMultiplesDeLaPersona.js";

// -------------------------------------------------------------------------------------------
// Consultas
// -------------------------------------------------------------------------------------------

/**
 * La relación `org` es el requisito previo de todo lo demás: sin ella no hay jerarquía que
 * recorrer. Se comprueba ANTES de cualquier otra consulta para que el fallo de configuración no
 * se disfrace de "menú vacío".
 */
const assertOrgRelationTypeExists = async (pool) => {
  const [orgRelationRows] = await pool.query(
    "SELECT id FROM relation_unit_types WHERE code = 'org' LIMIT 1"
  );
  if (!orgRelationRows.length) {
    throw new HttpError(
      "No existe relation_unit_types con code='org'. Debe implementarse para construir la jerarquia de unidades.",
      500
    );
  }
};

// DESDE QUÉ PUESTO SE ENCARGA (D-59, F40.P6.T3): los puestos vigentes de la persona, el principal
// primero. El formulario del encargo los ofrece; sin elección, el servidor usa el principal.
export const puestosParaEncargar = (positions = []) =>
  positions
    .map((p) => ({
      position_id: Number(p.position_id),
      unit_id: Number(p.unit_id),
      unit_name: p.unit_label || p.unit_name || null,
      cargo_name: p.cargo_name || null,
      principal: Number(p.principal) === 1,
    }))
    .sort((a, b) => Number(b.principal) - Number(a.principal));

const getUserPositions = async (pool, userId) => {
  const [positions] = await pool.query(
    `SELECT DISTINCT
       up.id AS position_id,
       up.position_type,
       u.id AS unit_id,
       u.name AS unit_name,
       u.label AS unit_label,
       u.unit_type_id,
       (SELECT nat.naturaleza FROM unit_types nat WHERE nat.id = u.unit_type_id) AS unit_naturaleza,
       uol.group_unit_id AS group_unit_id,
       gu.name AS group_unit_name,
       gu.label AS group_unit_label,
       c.id AS cargo_id,
       c.name AS cargo_name,
       pa.principal
     FROM position_assignments pa
     INNER JOIN unit_positions up ON up.id = pa.position_id
     INNER JOIN units u ON u.id = up.unit_id
     INNER JOIN cargos c ON c.id = up.cargo_id
     LEFT JOIN unit_org_levels uol ON uol.unit_id = u.id
     LEFT JOIN units gu ON gu.id = uol.group_unit_id
     WHERE pa.person_id = ?
       AND pa.is_current = 1
       AND puesto_rige(up.id)
       AND unidad_rige(u.id)
       AND c.is_active = 1
     ORDER BY u.name, c.name`,
    [userId]
  );
  return positions;
};

// AQUI VIVIA `getOrgTreeRows`, Y SE FUE CON `unit_subtree` (frente 25, P19). Traia el arbol
// organizativo entero en cada carga del menu para poder resolver «esta unidad y sus
// descendientes», que era el unico ambito que lo necesitaba. Una consulta menos por peticion.

const getProcessTargetRuleRows = async (pool) => {
  const [processRuleRows] = await pool.query(
    `SELECT DISTINCT
       p.id AS process_id,
       p.name AS process_name,
       p.slug AS process_slug,
       pdv.id AS edicion_de_proceso_id,
       pdv.linea_id,
       lin.nombre AS linea_nombre,
       pdv.version,
       -- EL «QUIEN» ENTERO ES LA LINEA (frente 25, P26): cargo, ambito y afinado en la misma fila.
       -- El prefijo linea_ se conserva porque el predicado recibe filas que mezclan tablas.
       lin.unit_scope_type AS linea_unit_scope_type,
       lin.unit_id         AS linea_unit_id,
       lin.unit_type_id    AS linea_unit_type_id,
       lin.unit_naturaleza AS linea_unit_naturaleza,
       lin.cargo_id        AS linea_cargo_id,
       lin.recipient_policy,
       -- LO PERMANENTE NO VA AL TABLERO de «Mis procesos» (D-48, F36.P3.T3). Lo decide el tipo de
       -- periodo del PROCESO, con la unica funcion que lo pregunta; el menu lo sigue listando,
       -- marcado, porque su pagina (/home/bandejas) sale de aqui.
       proceso_es_permanente(p.id) AS es_permanente
     -- EL ORDEN DE LOS DOS JOIN CAMBIO CON P22, y no es estetico: antes el proceso se enganchaba
     -- por la columna process_id de la configuracion, asi que lineas podia unirse DESPUES. Con la
     -- copia fuera el enganche es lin.process_id, y un ON no puede nombrar una tabla que se une mas
     -- abajo. Postgres lo dice con "missing FROM-clause entry", en tiempo de llamada y solo en esta
     -- consulta: lo cazo la corrida de caracterizacion, con el menu del usuario en 500.
     FROM processes p
     -- LA OBLIGACION TIENE QUE SEGUIR EN PIE para que el proceso aparezca en el menu
     -- (frente 25, P18-a). Aqui el JOIN es INNER y la vigencia se compara contra HOY, no contra un
     -- periodo: esta consulta contesta «que puede hacer esta persona AHORA».
     --
     -- ⚠️ Y NO se filtra igual en las dos consultas de trabajo pendiente de mas abajo, a proposito:
     -- derogar una obligacion detiene la GENERACION de trabajo nuevo, no deja a medias lo que ya
     -- esta en marcha. Un documento en llenado se termina aunque su obligacion se haya derogado.
     INNER JOIN lineas lin
       ON lin.process_id = p.id
      AND lin.effective_from <= CURDATE()
      AND (lin.effective_to IS NULL OR lin.effective_to >= CURDATE())
     INNER JOIN ediciones_de_proceso pdv
       ON pdv.linea_id = lin.id
      AND pdv.status = 'active'
      AND pdv.effective_from <= CURDATE()
      AND (pdv.effective_to IS NULL OR pdv.effective_to >= CURDATE())
     WHERE proceso_rige(p.id)
     -- SIN el JOIN a las reglas (frente 25, P26): la tabla se retiro y el afinado es de la linea,
     -- que ya esta unida aqui arriba. Cada configuracion activa aporta UNA fila, no una por regla.
     ORDER BY p.name, pdv.id`
  );
  return processRuleRows;
};

/**
 * Procesos a los que la persona llega por un paso de flujo ABIERTO: llenados pendientes
 * (primera rama) y firmas pendientes (segunda). Solo mira la ULTIMA version de cada
 * documento, y de cada paso deduce el origen (puesto / cargo / unidad / tipo de unidad)
 * para poder colgarlo del puesto correcto del menu.
 */
export const getUserOperationalProcessRows = async (pool, userId) => {
  const [rows] = await pool.query(
    `SELECT DISTINCT
       operational.process_id,
       operational.process_name,
       operational.process_slug,
       operational.edicion_de_proceso_id,
       operational.linea_id,
       operational.linea_nombre,
       operational.version,
       proceso_es_permanente(operational.process_id) AS es_permanente,
       operational.source_position_id,
       operational.source_cargo_id,
       operational.source_unit_id,
       operational.source_unit_type_id
     FROM (
       SELECT
         p.id AS process_id,
         p.name AS process_name,
         p.slug AS process_slug,
         pdv.id AS edicion_de_proceso_id,
         pdv.linea_id,
         lin.nombre AS linea_nombre,
         pdv.version,
         -- El puesto que el turno anota manda sobre el «puesto unico»: es desde donde se la convoco.
         COALESCE(fill_turno_position.id, fill_assignee_position.id) AS source_position_id,
         -- fill_position se fue con position_id, que murio en la fase 4 del frente 24: su unico
         -- lector era el resolutor "position", que no es un valor legal.
         COALESCE(fill_turno_position.cargo_id, pr.cargo_id, fill_assignee_position.cargo_id, item_position.cargo_id) AS source_cargo_id,
         ${unidadQueConvocaSql({ puestoDelTurno: "fill_turno_position", participante: "pr", puestoUnico: "fill_assignee_position", puestoDelEntregable: "item_position", tarea: "t" })} AS source_unit_id,
         COALESCE(fill_unit.unit_type_id, fill_assignee_unit.unit_type_id, item_unit.unit_type_id, task_unit.unit_type_id) AS source_unit_type_id
       FROM turnos fr
       INNER JOIN recorridos dff ON dff.id = fr.recorrido_id AND dff.accion = 'entrega'
       INNER JOIN participantes_declarados pr ON pr.id = fr.participante_id
       INNER JOIN document_versions dv ON dv.id = dff.document_version_id
       INNER JOIN (
         SELECT task_item_id, MAX(version) AS max_version
         FROM document_versions
         GROUP BY task_item_id
       ) latest_fill_dv
         ON latest_fill_dv.task_item_id = dv.task_item_id
        AND latest_fill_dv.max_version = dv.version
       INNER JOIN task_items ti ON ti.id = dv.task_item_id
       INNER JOIN tasks t ON t.id = ti.task_id
       INNER JOIN ediciones_de_proceso pdv ON pdv.id = t.edicion_de_proceso_id
       INNER JOIN lineas lin ON lin.id = pdv.linea_id
       INNER JOIN processes p ON p.id = lin.process_id
       LEFT JOIN (
         SELECT person_id, MIN(position_id) AS position_id, COUNT(*) AS total_positions
         FROM position_assignments
         WHERE is_current = 1
         GROUP BY person_id
       ) fill_assignee_ctx
         ON fill_assignee_ctx.person_id = fr.persona_id
       LEFT JOIN unit_positions fill_assignee_position
         ON fill_assignee_position.id = fill_assignee_ctx.position_id
        AND fill_assignee_ctx.total_positions = 1
       LEFT JOIN unit_positions fill_turno_position
         ON ${puestoDelTurnoOnSql({ turno: "fr", alias: "fill_turno_position" })}
       LEFT JOIN units fill_unit ON fill_unit.id = pr.unit_id
       LEFT JOIN units fill_assignee_unit ON fill_assignee_unit.id = fill_assignee_position.unit_id
       LEFT JOIN unit_positions item_position ON item_position.id = ti.responsible_position_id
       LEFT JOIN units item_unit ON item_unit.id = item_position.unit_id
        LEFT JOIN units task_unit ON task_unit.id = t.scope_unit_id
       WHERE fr.persona_id = ?
         AND pdv.status = 'active'
         AND pdv.effective_from <= CURDATE()
         AND (pdv.effective_to IS NULL OR pdv.effective_to >= CURDATE())
         AND proceso_rige(p.id)
         AND LOWER(COALESCE(dv.status, '')) IN (
           'pendiente de llenado',
           'en llenado',
           'en revisión de llenado',
           'observado',
           'listo para firma',
           'pendiente de firma',
           'firmado parcial'
         )

       UNION ALL

       SELECT
         p.id AS process_id,
         p.name AS process_name,
         p.slug AS process_slug,
         pdv.id AS edicion_de_proceso_id,
         pdv.linea_id,
         lin.nombre AS linea_nombre,
         pdv.version,
         COALESCE(signature_turno_position.id, signature_assignee_position.id) AS source_position_id,
         -- signature_position se fue con position_id, que murio en la fase 4 del frente 24: su unico
         -- lector era el resolutor "position", que no es un valor legal. Mismo recorte que el lado
         -- de entrega hizo en el paso 3a, y por el mismo motivo.
         COALESCE(signature_turno_position.cargo_id, spr.cargo_id, signature_assignee_position.cargo_id, item_position.cargo_id) AS source_cargo_id,
         ${unidadQueConvocaSql({ puestoDelTurno: "signature_turno_position", participante: "spr", puestoUnico: "signature_assignee_position", puestoDelEntregable: "item_position", tarea: "t" })} AS source_unit_id,
         COALESCE(signature_unit.unit_type_id, signature_assignee_unit.unit_type_id, item_unit.unit_type_id, task_unit.unit_type_id) AS source_unit_type_id
       FROM turnos sr
       INNER JOIN recorridos sfi ON sfi.id = sr.recorrido_id AND sfi.accion = 'firma'
       INNER JOIN participantes_declarados spr ON spr.id = sr.participante_id
       INNER JOIN document_versions dv ON dv.id = sfi.document_version_id
       INNER JOIN (
         SELECT task_item_id, MAX(version) AS max_version
         FROM document_versions
         GROUP BY task_item_id
       ) latest_signature_dv
         ON latest_signature_dv.task_item_id = dv.task_item_id
        AND latest_signature_dv.max_version = dv.version
       INNER JOIN task_items ti ON ti.id = dv.task_item_id
       INNER JOIN tasks t ON t.id = ti.task_id
       INNER JOIN ediciones_de_proceso pdv ON pdv.id = t.edicion_de_proceso_id
       INNER JOIN lineas lin ON lin.id = pdv.linea_id
       INNER JOIN processes p ON p.id = lin.process_id
       LEFT JOIN (
         SELECT person_id, MIN(position_id) AS position_id, COUNT(*) AS total_positions
         FROM position_assignments
         WHERE is_current = 1
         GROUP BY person_id
       ) signature_assignee_ctx
         ON signature_assignee_ctx.person_id = sr.persona_id
       LEFT JOIN unit_positions signature_assignee_position
         ON signature_assignee_position.id = signature_assignee_ctx.position_id
        AND signature_assignee_ctx.total_positions = 1
       LEFT JOIN unit_positions signature_turno_position
         ON ${puestoDelTurnoOnSql({ turno: "sr", alias: "signature_turno_position" })}
       LEFT JOIN units signature_unit ON signature_unit.id = spr.unit_id
       LEFT JOIN units signature_assignee_unit ON signature_assignee_unit.id = signature_assignee_position.unit_id
       LEFT JOIN unit_positions item_position ON item_position.id = ti.responsible_position_id
       LEFT JOIN units item_unit ON item_unit.id = item_position.unit_id
        LEFT JOIN units task_unit ON task_unit.id = t.scope_unit_id
       WHERE sr.persona_id = ?
         AND pdv.status = 'active'
         AND pdv.effective_from <= CURDATE()
         AND (pdv.effective_to IS NULL OR pdv.effective_to >= CURDATE())
         AND proceso_rige(p.id)
         AND LOWER(COALESCE(dv.status, '')) IN (
           'listo para firma',
           'pendiente de firma',
           'firmado parcial'
         )
     ) operational
     ORDER BY operational.process_name ASC, operational.edicion_de_proceso_id ASC`,
    [userId, userId]
  );
  return rows;
};

// -------------------------------------------------------------------------------------------
// Índices en memoria
// -------------------------------------------------------------------------------------------

/**
 * Siembra los índices del menú a partir de los puestos: unidades, grupos de unidades, cargos por
 * unidad y cargos consolidados. Cada cargo nace con `processes: []`; las dos pasadas de abajo son
 * las que los rellenan.
 *
 * Una unidad sin grupo (`unit_org_levels` vacío) se agrupa consigo misma — de ahí los
 * `?? row.unit_*`: el menú siempre tiene un nivel de grupo, aunque sea degenerado.
 */
const seedMenuIndexes = (positions) => {
  const unitsMap = new Map();
  const cargoMapByUnit = new Map();
  const consolidatedMap = new Map();
  const groupMap = new Map();

  const ensureUnitCargoMap = (unitId) => {
    if (!cargoMapByUnit.has(unitId)) {
      cargoMapByUnit.set(unitId, new Map());
    }
    return cargoMapByUnit.get(unitId);
  };

  positions.forEach((row) => {
    const groupUnitId = row.group_unit_id ?? row.unit_id;
    const groupUnitName = row.group_unit_name ?? row.unit_name;
    const groupUnitLabel = row.group_unit_label ?? row.unit_label ?? row.unit_name;

    if (!groupMap.has(groupUnitId)) {
      groupMap.set(groupUnitId, {
        id: groupUnitId,
        name: groupUnitName,
        label: groupUnitLabel,
        units: []
      });
    }

    if (!unitsMap.has(row.unit_id)) {
      unitsMap.set(row.unit_id, {
        id: row.unit_id,
        name: row.unit_name,
        label: row.unit_label ?? row.unit_name,
        group_id: groupUnitId
      });
    }

    const unitCargoMap = ensureUnitCargoMap(row.unit_id);
    if (!unitCargoMap.has(row.cargo_id)) {
      unitCargoMap.set(row.cargo_id, {
        id: row.cargo_id,
        name: row.cargo_name,
        position_type: row.position_type ?? null,
        processes: []
      });
    }

    if (!consolidatedMap.has(row.cargo_id)) {
      consolidatedMap.set(row.cargo_id, {
        id: row.cargo_id,
        name: row.cargo_name,
        position_type: row.position_type ?? null,
        processes: []
      });
    }
  });

  return { unitsMap, cargoMapByUnit, consolidatedMap, groupMap };
};

// AQUI VIVIA `createUnitSubtreeResolver`, el resolutor memoizado del subarbol. Se fue con
// `unit_subtree` (frente 25, P19): era su unico consumidor.


// -------------------------------------------------------------------------------------------
// Emparejamiento puesto ↔ origen del acceso
// -------------------------------------------------------------------------------------------

/**
 * ¿Esta regla reparte el proceso a este puesto?
 *
 * SIN LA RAMA DEL PUESTO EXACTO (frente 25, P25): se fue con la columna. Lo que queda es el cargo
 * y el ámbito de la OBLIGACIÓN.
 *
 * ⚠️ Y queda dicho lo que esta función sigue sin mirar: `unit_head`. Un puesto que no es la
 * jefatura casa igual con una regla que sólo reparte a jefaturas, así que el menú puede ofrecer un
 * proceso que el lanzamiento no le dará —`applyRecipientPolicy` sí filtra—. Para cerrarlo hace
 * falta que `getUserPositions` traiga `up.is_unit_head`, que hoy no selecciona.
 */
// El predicado vive en `alcanceDeLaLinea.js` desde el frente 28: era gemelo del que usa el panel.
const positionMatchesRule = (position, rule) => lineaAlcanzaAlPuesto(position, rule);

/**
 * ¿El paso de flujo abierto que trae esta fila cuelga de este puesto? Se resuelve de lo más
 * específico a lo más laxo (puesto → cargo → unidad → tipo de unidad); sin ninguna pista de
 * origen, solo cuenta si al menos hay cargo.
 */
const operationalRowMatchesPosition = (position, row) => {
  const sourcePositionId = Number(row?.source_position_id || 0);
  const sourceCargoId = Number(row?.source_cargo_id || 0);
  const sourceUnitId = Number(row?.source_unit_id || 0);
  const sourceUnitTypeId = Number(row?.source_unit_type_id || 0);

  if (sourcePositionId) {
    return Number(position.position_id) === sourcePositionId;
  }

  if (sourceCargoId && Number(position.cargo_id) !== sourceCargoId) {
    return false;
  }

  if (sourceUnitId) {
    return Number(position.unit_id) === sourceUnitId;
  }

  if (sourceUnitTypeId) {
    return Number(position.unit_type_id) === sourceUnitTypeId;
  }

  return Boolean(sourceCargoId);
};

// -------------------------------------------------------------------------------------------
// Relleno de procesos por cargo
// -------------------------------------------------------------------------------------------

/**
 * Añade un proceso al cargo deduplicando por configuración. Si ya estaba y el que llega viene por
 * REGLA (`access_source === "process"`), el de regla pisa al operativo: la regla es la fuente
 * durable del acceso y el flujo solo un enganche circunstancial. Nunca al revés.
 */
const addProcess = (cargo, process, seenSet) => {
  const uniqueKey = Number(process.edicion_de_proceso_id || process.id);
  const existingIndex = cargo.processes.findIndex(
    (item) => Number(item.edicion_de_proceso_id || item.id) === uniqueKey
  );

  if (existingIndex >= 0) {
    const existing = cargo.processes[existingIndex];
    if (existing.access_source !== "process" && process.access_source === "process") {
      cargo.processes[existingIndex] = {
        ...existing,
        ...process,
      };
    }
    seenSet.add(uniqueKey);
    return;
  }

  cargo.processes.push(process);
  seenSet.add(uniqueKey);
};

/** Deja el proceso en el cargo de la unidad y en el cargo consolidado, si existen. */
const addProcessToPosition = (position, process, { cargoMapByUnit, consolidatedMap }, seen) => {
  const unitCargoMap = cargoMapByUnit.get(position.unit_id);
  if (unitCargoMap?.has(position.cargo_id)) {
    const cargo = unitCargoMap.get(position.cargo_id);
    if (!seen.byUnitCargo.has(seen.unitCargoKey)) {
      seen.byUnitCargo.set(seen.unitCargoKey, new Set());
    }
    addProcess(cargo, process, seen.byUnitCargo.get(seen.unitCargoKey));
  }

  if (consolidatedMap.has(position.cargo_id)) {
    if (!seen.byCargo.has(seen.cargoKey)) {
      seen.byCargo.set(seen.cargoKey, new Set());
    }
    addProcess(consolidatedMap.get(position.cargo_id), process, seen.byCargo.get(seen.cargoKey));
  }
};

/** Pasada 1: los procesos que le tocan a la persona porque una regla se los reparte. */
const attachRuleProcesses = ({ positions, processRuleRows, indexes, seenByUnitCargo, seenByCargo }) => {
  positions.forEach((position) => {
    const matchingRules = processRuleRows.filter((rule) => positionMatchesRule(position, rule));
    matchingRules.forEach((row) => {
      const process = {
        id: row.process_id,
        name: row.process_name,
        slug: row.process_slug,
        unit_id: position.unit_id,
        edicion_de_proceso_id: row.edicion_de_proceso_id,
        linea_id: row.linea_id,
        linea_nombre: row.linea_nombre,
        version: row.version,
        permanente: !!row.es_permanente,
        access_source: "process"
      };

      addProcessToPosition(position, process, indexes, {
        byUnitCargo: seenByUnitCargo,
        byCargo: seenByCargo,
        unitCargoKey: `${position.unit_id}:${position.cargo_id}`,
        cargoKey: position.cargo_id,
      });
    });
  });
};

/**
 * Pasada 2: los procesos a los que la persona llega por un paso de flujo abierto, aunque ninguna
 * regla se los reparta. Las claves de "visto" llevan sufijo `:operational` — no colisionan con
 * las de la pasada de reglas, y esa separación es del código original.
 */
const attachOperationalProcesses = ({ positions, operationalProcessRows, indexes, seenByUnitCargo, seenByCargo }) => {
  positions.forEach((position) => {
    operationalProcessRows.forEach((row) => {
      if (!operationalRowMatchesPosition(position, row)) {
        return;
      }

      const process = {
        id: row.process_id,
        name: row.process_name,
        slug: row.process_slug,
        unit_id: Number(row.source_unit_id || position.unit_id),
        edicion_de_proceso_id: row.edicion_de_proceso_id,
        linea_id: row.linea_id,
        linea_nombre: row.linea_nombre,
        version: row.version,
        permanente: !!row.es_permanente,
        access_source: "flow"
      };

      addProcessToPosition(position, process, indexes, {
        byUnitCargo: seenByUnitCargo,
        byCargo: seenByCargo,
        unitCargoKey: `${position.unit_id}:${position.cargo_id}:operational`,
        cargoKey: `${position.cargo_id}:operational`,
      });
    });
  });
};

// -------------------------------------------------------------------------------------------
// Proyección de salida
// -------------------------------------------------------------------------------------------

const sortCargos = (cargos) => {
  cargos.forEach((cargo) => {
    cargo.processes.sort((a, b) => a.name.localeCompare(b.name));
  });
  cargos.sort((a, b) => a.name.localeCompare(b.name));
  return cargos;
};

const projectMenu = ({ unitsMap, cargoMapByUnit, groupMap, consolidatedMap }) => {
  const units = Array.from(unitsMap.values())
    .map((unit) => {
      const cargoMap = cargoMapByUnit.get(unit.id);
      const cargos = cargoMap ? Array.from(cargoMap.values()) : [];
      return {
        ...unit,
        cargos: sortCargos(cargos)
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  units.forEach((unit) => {
    const group = groupMap.get(unit.group_id);
    if (group) {
      group.units.push(unit);
    }
  });

  const unitGroups = Array.from(groupMap.values())
    .map((group) => ({
      ...group,
      units: group.units.sort((a, b) => a.name.localeCompare(b.name))
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

  const consolidated = sortCargos(Array.from(consolidatedMap.values()));

  return { units, unitGroups, consolidated };
};

// -------------------------------------------------------------------------------------------
// Entrada pública
// -------------------------------------------------------------------------------------------

/**
 * Menú del usuario ya montado. Sin puestos vigentes devuelve la forma corta (sin `unit_groups`),
 * que es lo que respondía el controller: no la "completes", el frontend distingue los dos casos.
 *
 * Lanza `HttpError(500)` si falta la relación `org`.
 */
// Lo que el tablero de «Mis procesos» carga además de lo que dice el menú: los procesos donde ya hay
// entregables de esta persona que pueden ir AL TABLERO (`configuracionesDelTablero`: también lo de un
// proceso permanente y lo encargado, salvo lo que la persona envió y espera a otros, D-60), quedándose sólo con los que su panel abre. El panel exige una tarea que la persona pueda ver
// (`getUserAccessibleTasksForDefinition`), y la participación en un entregable es más ancha: quien
// recibe un encargo figura en él antes de que quien lo pide lo inicie, pero no tiene turno ni tarea
// hasta entonces. Sin este filtro el menú anunciaba un proceso que el panel rechazaba con 404 y el
// tablero se quedaba vacío (medido el 2026-12-04 con docente.ti01 en la pila D). Se reutiliza la
// función del panel en vez de copiar su predicado.
const procesosConEntregablesQueSeAbren = async (pool, userId, destino) => {
  const candidatos = configuracionesDelTablero({ ...destino, personId: userId });
  const abren = await Promise.all(candidatos.map(async (proceso) =>
    (await getUserAccessibleTasksForDefinition(pool, userId, proceso.edicion_de_proceso_id)).length > 0));
  return candidatos.filter((_, indice) => abren[indice]);
};

/**
 * El menú que dan los puestos: lo que una línea les reparte (pasada 1) y aquello a lo que la
 * persona llega por un turno abierto (pasada 2), ya proyectado.
 */
const menuDeLosPuestos = async (pool, userId, positions) => {
  const indexes = seedMenuIndexes(positions);

  const processRuleRows = await getProcessTargetRuleRows(pool);
  const operationalProcessRows = await getUserOperationalProcessRows(pool, userId);

  const seenByUnitCargo = new Map();
  const seenByCargo = new Map();

  attachRuleProcesses({
    positions,
    processRuleRows,
    indexes,
    seenByUnitCargo,
    seenByCargo,
  });
  attachOperationalProcesses({
    positions,
    operationalProcessRows,
    indexes,
    seenByUnitCargo,
    seenByCargo,
  });

  return projectMenu(indexes);
};

/**
 * ¿LA LÍNEA LE REPARTE ESTA CONFIGURACIÓN A LA PERSONA EN ESTA UNIDAD? Lo que el servidor pregunta
 * antes de aceptar una entrega más de una obligación (F36.P2.T5). No es otra regla: arma el mismo
 * menú que `buildUserMenu` y le hace la misma pregunta que las pantallas (`dondeLaLineaAlcanza`),
 * así que lo que la pantalla no ofrece, el servidor no lo acepta. Sin puesto, no.
 */
export const laLineaLeReparte = async (pool, personId, { definitionId, unitId }) => {
  const positions = await getUserPositions(pool, personId);
  if (!positions.length) return false;
  const { units } = await menuDeLosPuestos(pool, personId, positions);
  return dondeLaLineaAlcanza(procesosDelMenu(units)).has(claveDeAlcance(definitionId, unitId));
};

export const buildUserMenu = async (pool, userId) => {
  await assertOrgRelationTypeExists(pool);

  const positions = await getUserPositions(pool, userId);
  // `con_entregables` NO depende de tener puesto (D-44, F36.P4.T3): quien recibe un encargo sin
  // tener cargo figura en el y su panel abre. Hasta entonces la forma corta lo devolvia vacio y el
  // tablero de «Mis procesos» no cargaba nada para esa persona.
  // UNA SOLA LECTURA de los entregables de la persona, y un solo reparto (`destinoDelEntregable`):
  // lo que es del tablero alimenta `con_entregables` y lo demás, las bandejas (D-55, F36.P3.T3).
  const destino = {
    entregables: await getEntregablesParaBandejas(pool, userId),
    procesoDeEncargosId: await getProcesoDeEncargosId(pool),
  };
  const conEntregables = await procesosConEntregablesQueSeAbren(pool, userId, destino);
  // La cifra del aviso «Entregas pendientes» de Inicio, que abre «Mis procesos» (D-57).
  const entregasPendientes = entregasPendientesDelTablero({ ...destino, personId: userId });
  if (!positions.length) {
    // Tampoco las bandejas dependen de tener puesto: quien recibe un encargo sin cargo lo ve en
    // «Recibidos» de la bandeja «Encargo» (D-55, F36.P3.T7).
    const bandejas = await buildBandejas(pool, userId, { units: [], ...destino });
    // Sin puesto no hay obligación que emitir: la emisión múltiple llega por el cargo (D-48).
    return {
      user_id: userId, units: [], consolidated: [], con_entregables: conEntregables, bandejas, emisiones_multiples: [],
      entregas_pendientes: entregasPendientes, puestos: [],
    };
  }

  const { units, unitGroups, consolidated } = await menuDeLosPuestos(pool, userId, positions);

  // «BANDEJAS» (/home/bandejas, D-55): lo que la persona inicia cuando quiere. Sale del mismo menu
  // porque parte de lo que el menu ya sabe —que procesos permanentes alcanzan a sus puestos—.
  const bandejas = await buildBandejas(pool, userId, { units, ...destino });

  // LAS OBLIGACIONES DE EMISIÓN MÚLTIPLE del tablero (D-48, F36.P2.T3): las que la persona puede
  // emitir en un proceso periódico, tengan cero o n entregas. Con cero no hay entregable que el
  // panel pueda pintar, así que la obligación viaja aquí (`emisionesMultiplesDeLaPersona.js`).
  const emisionesMultiples = await buildEmisionesMultiples(pool, userId, { units });

  return {
    user_id: userId, units, unit_groups: unitGroups, consolidated,
    con_entregables: conEntregables, bandejas, emisiones_multiples: emisionesMultiples,
    entregas_pendientes: entregasPendientes, puestos: puestosParaEncargar(positions),
  };
};
