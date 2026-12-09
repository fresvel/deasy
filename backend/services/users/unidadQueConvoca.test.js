// La unidad desde la que se convoca un turno la deducen DOS consultas: el menú, para colgar el
// proceso, y el panel, para contestar «las tareas de esta unidad». Si deducen cosas distintas, el
// menú ofrece un proceso que el panel devuelve vacío: es el defecto del 2026-12-04, y pasó todas las
// puertas porque coinciden mientras el convocado es de la unidad del entregable.
//
// No hay base de datos: una conexión de mentira apunta qué SQL recibió y con qué.

import test from "node:test";
import assert from "node:assert/strict";

import { puestoDelTurnoOnSql, unidadQueConvocaSql } from "./unidadQueConvoca.js";
import { getUserOperationalProcessRows } from "./UserMenuService.js";
import { getUserAccessibleTasksForDefinition } from "./UserWorkspaceRepository.js";

const conexionFalsa = () => {
  const llamadas = [];
  return {
    llamadas,
    query: async (sql, params) => {
      llamadas.push({ sql: String(sql).replace(/\s+/g, " ").trim(), params });
      return [[]];
    },
  };
};
const huecos = (sql) => (sql.match(/\?/g) || []).length;

test("la unidad se deduce de lo más firme a lo más laxo: puesto del turno, paso, puesto único, puesto del entregable, tarea", () => {
  assert.equal(
    unidadQueConvocaSql({ puestoDelTurno: "z", participante: "a", puestoUnico: "b", puestoDelEntregable: "c", tarea: "d" }),
    "COALESCE(z.unit_id, a.unit_id, b.unit_id, c.unit_id, d.scope_unit_id)"
  );
});

// F36.P6.T1. El puesto que el turno anota sólo se cree mientras su persona lo siga ocupando: el
// turno puede seguir abierto después de que deje el puesto, y entonces mandan los escalones de abajo.
test("el puesto del turno sólo cuenta si la persona del turno lo ocupa hoy", () => {
  const condicion = puestoDelTurnoOnSql({ turno: "tu", alias: "tp" }).replace(/\s+/g, " ");
  assert.equal(
    condicion,
    "tp.id = tu.puesto_id AND EXISTS ( SELECT 1 FROM position_assignments tp_pa " +
    "WHERE tp_pa.position_id = tu.puesto_id AND tp_pa.person_id = tu.persona_id AND tp_pa.is_current = 1 )"
  );
});

test("el menú cuelga el proceso con esa expresión, en la rama de entrega y en la de firma", async () => {
  const c = conexionFalsa();
  await getUserOperationalProcessRows(c, 14);
  const { sql } = c.llamadas[0];
  assert.ok(sql.includes(
    "COALESCE(fill_turno_position.unit_id, pr.unit_id, fill_assignee_position.unit_id, item_position.unit_id, t.scope_unit_id) AS source_unit_id"
  ));
  assert.ok(sql.includes(
    "COALESCE(signature_turno_position.unit_id, spr.unit_id, signature_assignee_position.unit_id, item_position.unit_id, t.scope_unit_id) AS source_unit_id"
  ));
  // Y el puesto exacto: el que el turno anota manda sobre «el único que ocupa».
  assert.ok(sql.includes("COALESCE(fill_turno_position.id, fill_assignee_position.id) AS source_position_id"));
  assert.ok(sql.includes("COALESCE(signature_turno_position.id, signature_assignee_position.id) AS source_position_id"));
  assert.ok(sql.includes("LEFT JOIN unit_positions fill_turno_position ON fill_turno_position.id = fr.puesto_id AND EXISTS"));
  assert.ok(sql.includes("LEFT JOIN unit_positions signature_turno_position ON signature_turno_position.id = sr.puesto_id AND EXISTS"));
});

test("el panel sin unidad no filtra por unidad", async () => {
  const c = conexionFalsa();
  await getUserAccessibleTasksForDefinition(c, 14, 2);
  const { sql, params } = c.llamadas[0];
  assert.ok(!sql.includes("tu_conv"));
  assert.ok(!/t\.scope_unit_id = /.test(sql));
  assert.deepEqual(params, [2, 14, 14, 14, 14, 14, 14, 14]);
  assert.equal(huecos(sql), params.length);
});

test("el panel con unidad trae las tareas de la unidad Y las de otra unidad con un turno convocado desde ella", async () => {
  const c = conexionFalsa();
  await getUserAccessibleTasksForDefinition(c, 14, 2, 7);
  const { sql, params } = c.llamadas[0];
  assert.match(sql, /AND \( t\.scope_unit_id = \? OR EXISTS \( SELECT 1 FROM turnos tu_conv /);
  // La misma expresión que el menú, con los alias de esta consulta.
  assert.ok(sql.includes(
    "COALESCE(tpos_conv.unit_id, pd_conv.unit_id, pos_conv.unit_id, ipos_conv.unit_id, t.scope_unit_id) = ?"
  ));
  assert.ok(sql.includes("LEFT JOIN unit_positions tpos_conv ON tpos_conv.id = tu_conv.puesto_id AND EXISTS"));
  // El puesto del convocado sólo cuenta si hoy ocupa UNO, como en el menú.
  assert.ok(sql.includes("AND ctx_conv.total_positions = 1"));
  assert.deepEqual(params, [2, 7, 14, 7, 14, 14, 14, 14, 14, 14, 14]);
  assert.equal(huecos(sql), params.length);
});

// ⚠️ LA QUE IMPORTA. La rama nueva no puede dar entrada a nadie: exige un turno de ESTA persona en
// ESTA tarea, y va unida con AND a las ramas de participación de siempre, que siguen intactas. Si
// alguien la saca del AND o le quita la persona, el panel de una unidad empezaría a servir tareas
// ajenas.
test("la rama de la unidad convocante exige un turno propio en la tarea y no sustituye a la participación", async () => {
  const c = conexionFalsa();
  await getUserAccessibleTasksForDefinition(c, 14, 2, 7);
  const { sql } = c.llamadas[0];
  assert.ok(sql.includes("WHERE ti_conv.task_id = t.id AND tu_conv.persona_id = ? AND COALESCE("));
  const filtro = sql.indexOf("t.scope_unit_id = ? OR EXISTS");
  const participacion = sql.indexOf("AND ( EXISTS ( SELECT 1 FROM task_items ti_owner");
  assert.ok(filtro > 0 && participacion > filtro, "la participación sigue detrás, unida con AND");
  for (const rama of ["ti_owner.assigned_person_id = ?", "te.person_id = ?", "tu.persona_id = ?", "tf.persona_id = ?"]) {
    assert.ok(sql.includes(rama), `falta la rama de participación: ${rama}`);
  }
});

test("la unidad viaja como parámetro, y lo que no es una unidad no filtra ni llega al SQL", async () => {
  const c = conexionFalsa();
  await getUserAccessibleTasksForDefinition(c, 14, 2, "7");
  assert.equal(c.llamadas[0].params[1], 7);
  assert.ok(!/scope_unit_id = 7/.test(c.llamadas[0].sql));

  for (const basura of ["7 OR 1=1", "abc", -3, 0, 1.5, Number.NaN]) {
    const otra = conexionFalsa();
    await getUserAccessibleTasksForDefinition(otra, 14, 2, basura);
    const { sql, params } = otra.llamadas[0];
    assert.ok(!sql.includes("1=1") && !sql.includes("tu_conv"), `con ${basura} no debe filtrar`);
    assert.deepEqual(params, [2, 14, 14, 14, 14, 14, 14, 14]);
  }
});
