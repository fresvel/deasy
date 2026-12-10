// Tests unitarios de las consultas del espacio de trabajo que NO tienen golden.
//
// ⚠️ Se escribieron con la extracción (2026-10-07, F7.2) y sólo para lo que quedaba sin red: las
// bandejas (`my-sends`, `my-received`, `task-recipients`) sí tienen goldens de caracterización y no
// hacen falta aquí. La descarga de la plantilla de un entregable **no tiene ninguno** —produce un ZIP
// y nadie la ejercita—, así que su consulta se pinta aquí.
//
// No hay base de datos: una conexión de mentira apunta qué SQL recibió y con qué.

import test from "node:test";
import assert from "node:assert/strict";

import { findDeliverableTemplateForUser, getTaskItemsForTaskIds, getUserDocumentCenterRows } from "./UserWorkspaceRepository.js";

const conexionFalsa = (respuesta = [[]]) => {
  const llamadas = [];
  return {
    llamadas,
    query: async (sql, params) => {
      llamadas.push({ sql: String(sql).replace(/\s+/g, " ").trim(), params });
      return respuesta;
    },
  };
};

test("findDeliverableTemplateForUser devuelve el artefacto y sus formatos", async () => {
  const c = conexionFalsa([[{ task_item_id: 9, generador_id: 2, template_artifact_name: "Acta", archivos: "{}" }]]);
  const fila = await findDeliverableTemplateForUser(c, { taskItemId: 9, definitionId: 4, personId: 7 });
  assert.equal(fila.template_artifact_name, "Acta");
  assert.equal(fila.generador_id, 2);
});

// D-50 (F36.P4.T2): el encargo sólo con instrucciones no apunta a ninguna plantilla. La fila tiene
// que llegar —con la edición en NULL— para que la descarga diga «no tiene plantilla» y no «no existe».
test("findDeliverableTemplateForUser no pierde el entregable sin plantilla", async () => {
  const c = conexionFalsa([[]]);
  await findDeliverableTemplateForUser(c, { taskItemId: 9, definitionId: 4, personId: 7 });
  const sql = c.llamadas[0].sql;
  assert.match(sql, /pdt\.edicion_id,/);
  assert.match(sql, /LEFT JOIN ediciones_de_formato tar ON tar\.id = pdt\.edicion_id/);
  assert.doesNotMatch(sql, /INNER JOIN ediciones_de_formato/);
});

test("findDeliverableTemplateForUser no encuentra nada y devuelve null, no undefined", async () => {
  const c = conexionFalsa([[]]);
  assert.equal(await findDeliverableTemplateForUser(c, { taskItemId: 1, definitionId: 2, personId: 3 }), null);
});

// ⚠️ ESTA ES LA QUE IMPORTA. El predicado de participación tiene que ser la MISMA subconsulta que usa
// el guard, no una copia: una cuarta copia laxa vivió en el controller hasta el 2026-08-22, con un
// comentario que ya admitía serlo. Si alguien la sustituye por un `WHERE` propio, esto cae.
test("findDeliverableTemplateForUser filtra por participación con la subconsulta compartida", async () => {
  const c = conexionFalsa([[]]);
  await findDeliverableTemplateForUser(c, { taskItemId: 9, definitionId: 4, personId: 7 });
  const sql = c.llamadas[0].sql;
  assert.match(sql, /AND EXISTS \( SELECT 1 FROM \(/, "el EXISTS de participación desapareció");
  assert.match(sql, /\) participantes WHERE participantes\.person_id = \?/);
  // Y pinta las CINCO fuentes de participación que une esa subconsulta. Si mañana desaparece una,
  // alguien deja de poder descargar su plantilla y nadie se enteraría: esta ruta no tiene golden.
  for (const fuente of [
    "entregable_asignado",
    "puesto_responsable_ocupante",
    "entregable_creador",
    "flujo_entrega",
    "flujo_firma",
  ]) {
    assert.ok(sql.includes(fuente), `falta la fuente de participación '${fuente}'`);
  }
});

// Tres parámetros donde había ocho: el entregable viaja DOS veces —el WHERE y el ancla de la
// subconsulta— y la persona UNA. El orden importa y es el que rompe si alguien reordena el SQL.
test("findDeliverableTemplateForUser pasa los parámetros en el orden exacto", async () => {
  const c = conexionFalsa([[]]);
  await findDeliverableTemplateForUser(c, { taskItemId: 9, definitionId: 4, personId: 7 });
  assert.deepEqual(c.llamadas[0].params, [9, 4, 9, 7]);
});

// D-55 (F36.P3.T5): cada entregable del panel sale marcado con su destino. La decisión es de
// `destinoDelEntregable` y tiene sus pruebas; aquí se fija que la consulta le da los datos, que la
// decisión viaja y que los dos datos del proceso con los que se toma NO salen al cliente.
test("getTaskItemsForTaskIds marca cada entregable con su bandeja, su lado y si espera por la persona", async () => {
  const fila = (over) => ({
    id: 1, task_id: 5, origen: "persona", recorrido: "libre", created_by_person_id: 24,
    archivos: null, process_id: 1, proceso_permanente: true, espera_por_mi: 1,
    source_task_item_id: 20, en_tarea_de_puerta: true, ...over,
  });
  const c = conexionFalsa([[
    fila({ id: 1 }),
    fila({ id: 2, process_id: 2, proceso_permanente: false, created_by_person_id: 7, espera_por_mi: 0, en_tarea_de_puerta: false }),
    fila({ id: 3, process_id: 2, proceso_permanente: false, origen: "lanzamiento", recorrido: "fijo", espera_por_mi: false, source_task_item_id: null, en_tarea_de_puerta: false }),
  ]]);
  const items = await getTaskItemsForTaskIds(c, [5], 7);
  assert.deepEqual(
    items.map((i) => [i.id, i.bandeja, i.lado, i.encargo_origen, i.espera_por_mi]),
    [
      [1, "encargo", "recibido", "libre", true],
      [2, "encargo", "enviado", "tarea", false],
      [3, null, null, null, false],
    ]
  );
  assert.ok(!("proceso_permanente" in items[0]) && !("process_id" in items[0]) && !("en_tarea_de_puerta" in items[0]), "los datos con que se decide no salen al cliente");
  // D-59: lo libre lo dice la tarea de la puerta, no el id de un proceso.
  assert.match(c.llamadas[0].sql, /AS en_tarea_de_puerta/);
  // La persona va dos veces: «espera por mí» en el SELECT, antes de las tareas, y la participación.
  assert.deepEqual(c.llamadas[0].params, [7, 5, 7]);
  assert.match(c.llamadas[0].sql, /AS espera_por_mi/);
});

test("getTaskItemsForTaskIds sin tareas no consulta nada", async () => {
  const c = conexionFalsa([[]]);
  assert.deepEqual(await getTaskItemsForTaskIds(c, [], 7), []);
  assert.equal(c.llamadas.length, 0);
});

// ── EL CENTRO DOCUMENTAL ES EL ARCHIVO DE LO CERRADO (D-57, F36.P9.T2) ─────────────────────────
// Sólo lo terminado («Final») y lo rechazado (un recorrido de la última versión en `rechazado`), con
// cómo y cuándo se cerró. El golden lo fija por HTTP; aquí, la forma de la consulta.
test("getUserDocumentCenterRows sólo trae lo terminado o rechazado, con su cierre", async () => {
  const c = conexionFalsa([[]]);
  await getUserDocumentCenterRows(c, 7);
  const { sql, params } = c.llamadas[0];
  // La regla de cierre es la del tablero (cierreDelEntregable.js, F36.P6.T13): la comprueba su test.
  assert.match(sql, /THEN 'terminado' WHEN EXISTS/);
  assert.match(sql, /END\) AS cierre/);
  assert.match(sql, /END\) IS NOT NULL/);
  assert.match(sql, /AS cerrado_el/);
  assert.match(sql, /ORDER BY cerrado_el DESC/);
  // El cierre no lleva parámetros: sólo queda la persona.
  assert.deepEqual(params, [7]);
});

test("getUserDocumentCenterRows ya no cuenta pendientes", async () => {
  const c = conexionFalsa([[]]);
  await getUserDocumentCenterRows(c, 7);
  const { sql } = c.llamadas[0];
  for (const fuera of ["pending_fill_count", "pending_signature_count", "fill_stats", "signature_stats"]) {
    assert.ok(!sql.includes(fuera), `sigue en la consulta: ${fuera}`);
  }
});

// Quién lo ve: el MISMO predicado que el guard del documento —participó o lo encargó—, no una copia.
test("getUserDocumentCenterRows filtra con la subconsulta de participación compartida", async () => {
  const c = conexionFalsa([[]]);
  await getUserDocumentCenterRows(c, 7);
  const { sql } = c.llamadas[0];
  assert.match(sql, /\) participantes WHERE participantes\.person_id = \?/);
  for (const fuente of ["entregable_asignado", "entregable_creador", "flujo_entrega", "flujo_firma"]) {
    assert.ok(sql.includes(fuente), `falta la fuente de participación '${fuente}'`);
  }
  assert.ok(!sql.includes("tarea_participante"), "la fuente ancha (sólo del hilo) no da acceso al archivo");
});
