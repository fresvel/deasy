import test from "node:test";
import assert from "node:assert/strict";

import {
  parseGeneralTaskInput,
  resolveUserPositionInUnit,
  createGeneralTaskForUser,
  fechasDelEncargo,
} from "./GeneralTaskService.js";

// --- parseGeneralTaskInput -------------------------------------------------------------------

test("un cuerpo vacío es un encargo libre con todo a null", () => {
  assert.deepEqual(parseGeneralTaskInput({}), {
    title: "",
    description: null,
    startDate: null,
    endDate: null,
    sourceTaskId: null,
    sourceTaskItemId: null,
    requestedUnitId: null,
    processDefinitionTemplateId: null,
    recipientPersonId: null,
    runtimeFlow: null,
    plantillaEdicionId: null,
  });
});

test("en multipart el flujo y las fechas llegan como texto y se leen igual", () => {
  const flow = { entrega: [{ person_id: 3 }], firma: [] };
  const input = parseGeneralTaskInput({
    flow: JSON.stringify(flow),
    start_date: " 2026-12-10 ",
    end_date: "2026-12-31",
    plantilla_edicion_id: "17",
  });
  assert.deepEqual(input.runtimeFlow, flow);
  assert.equal(input.startDate, "2026-12-10");
  assert.equal(input.endDate, "2026-12-31");
  assert.equal(input.plantillaEdicionId, 17);
  assert.equal(parseGeneralTaskInput({ flow: "[1,2" }).runtimeFlow, null, "un JSON roto no es un flujo");
  assert.equal(parseGeneralTaskInput({ end_date: "  " }).endDate, null, "una fecha en blanco no es una fecha");
});

test("tolera un cuerpo ausente sin lanzar", () => {
  assert.equal(parseGeneralTaskInput(undefined).sourceTaskId, null);
  assert.equal(parseGeneralTaskInput(null).title, "");
});

// F36.P4.T1: de qué cuelga lo dice `source_task_id`. El `mode` de los clientes viejos se ignora.
test("el modo que mandaban los clientes viejos no se lee", () => {
  assert.equal("mode" in parseGeneralTaskInput({ mode: "derived" }), false);
});

test("título y descripción se recortan; una descripción vacía es null", () => {
  const input = parseGeneralTaskInput({ title: "  Informe  ", description: "   " });
  assert.equal(input.title, "Informe");
  assert.equal(input.description, null);
});

test("source_task_id manda sobre parent_task_id, y parent_task_id es el respaldo", () => {
  assert.equal(parseGeneralTaskInput({ source_task_id: "5", parent_task_id: "9" }).sourceTaskId, 5);
  assert.equal(parseGeneralTaskInput({ parent_task_id: "9" }).sourceTaskId, 9);
});

test("los identificadores llegan como números", () => {
  const input = parseGeneralTaskInput({
    source_task_item_id: "3",
    unit_id: "12",
    vinculo_id: "44",
    recipient_person_id: "8",
  });
  assert.equal(input.sourceTaskItemId, 3);
  assert.equal(input.requestedUnitId, 12);
  assert.equal(input.processDefinitionTemplateId, 44);
  assert.equal(input.recipientPersonId, 8);
});

test("el flujo de runtime solo se acepta si es un objeto", () => {
  const flow = { entrega: [], firma: [] };
  assert.equal(parseGeneralTaskInput({ flow }).runtimeFlow, flow);
  assert.equal(parseGeneralTaskInput({ flow: "entrega" }).runtimeFlow, null);
  assert.equal(parseGeneralTaskInput({}).runtimeFlow, null);
});

// --- resolveUserPositionInUnit ---------------------------------------------------------------

test("sin unidad no hay posición que resolver, y no se consulta nada", async () => {
  let consultas = 0;
  const conn = { query: async () => { consultas += 1; return [[]]; } };
  assert.equal(await resolveUserPositionInUnit(conn, 7, null), null);
  assert.equal(consultas, 0);
});

// --- createGeneralTaskForUser: transacción y guards ------------------------------------------

const makeConnection = (handler) => {
  const calls = [];
  return {
    calls,
    beginTransaction: async () => { calls.push("begin"); },
    commit: async () => { calls.push("commit"); },
    rollback: async () => { calls.push("rollback"); },
    release: () => { calls.push("release"); },
    query: async (sql, params) => handler(sql, params, calls),
  };
};

const makePool = (connection) => ({ getConnection: async () => connection });

test("sin proceso 'default' activo aborta con rollback y libera la conexión", async () => {
  const connection = makeConnection((sql) => {
    if (sql.includes("WHERE p.slug = ?")) return [[]];
    throw new Error(`consulta inesperada: ${sql.slice(0, 60)}`);
  });

  await assert.rejects(
    () => createGeneralTaskForUser(makePool(connection), {
      authenticatedUserId: 7,
      input: parseGeneralTaskInput({ title: "Algo" }),
    }),
    /El proceso General no está disponible/
  );
  assert.deepEqual(connection.calls, ["begin", "rollback", "release"]);
});

test("colgado de una tarea, una tarea de origen inexistente aborta con rollback", async () => {
  const connection = makeConnection((sql) => {
    if (sql.includes("WHERE p.slug = ?")) return [[{ id: 42 }]];
    if (sql.includes("FROM tasks t")) return [[]];
    throw new Error(`consulta inesperada: ${sql.slice(0, 60)}`);
  });

  await assert.rejects(
    () => createGeneralTaskForUser(makePool(connection), {
      authenticatedUserId: 7,
      input: parseGeneralTaskInput({ title: "Algo", source_task_id: 3 }),
    }),
    /La tarea de origen no existe/
  );
  assert.deepEqual(connection.calls, ["begin", "rollback", "release"]);
});

test("sin posición vigente en la unidad de la tarea origen, aborta", async () => {
  const connection = makeConnection((sql) => {
    if (sql.includes("WHERE p.slug = ?")) return [[{ id: 42 }]];
    if (sql.includes("FROM tasks t")) return [[{ id: 3, process_definition_id: 42, scope_unit_id: 100 }]];
    if (sql.includes("FROM position_assignments pa")) return [[]];
    throw new Error(`consulta inesperada: ${sql.slice(0, 60)}`);
  });

  await assert.rejects(
    () => createGeneralTaskForUser(makePool(connection), {
      authenticatedUserId: 7,
      input: parseGeneralTaskInput({ title: "Algo", source_task_id: 3 }),
    }),
    /No tienes una posición vigente en la unidad de la tarea origen/
  );
});

test("una plantilla de instancia única no admite réplicas ni envíos", async () => {
  const connection = makeConnection((sql) => {
    if (sql.includes("WHERE p.slug = ?")) return [[{ id: 42 }]];
    if (sql.includes("FROM tasks t")) return [[{ id: 3, process_definition_id: 42, scope_unit_id: 100 }]];
    if (sql.includes("FROM position_assignments pa")) return [[{ id: 55 }]];
    if (sql.includes("emision, recorrido, process_definition_id")) {
      return [[{ id: 44, edicion_id: 9, emision: "unica", recorrido: "fijo", process_definition_id: 42 }]];
    }
    throw new Error(`consulta inesperada: ${sql.slice(0, 60)}`);
  });

  await assert.rejects(
    () => createGeneralTaskForUser(makePool(connection), {
      authenticatedUserId: 7,
      input: parseGeneralTaskInput({
        title: "Algo",
        source_task_id: 3,
        vinculo_id: 44,
      }),
    }),
    /instancia única/
  );
});

test("una plantilla de otro proceso se rechaza antes de mirar su modo", async () => {
  const connection = makeConnection((sql) => {
    if (sql.includes("WHERE p.slug = ?")) return [[{ id: 42 }]];
    if (sql.includes("FROM tasks t")) return [[{ id: 3, process_definition_id: 42, scope_unit_id: 100 }]];
    if (sql.includes("FROM position_assignments pa")) return [[{ id: 55 }]];
    if (sql.includes("emision, recorrido, process_definition_id")) {
      return [[{ id: 44, edicion_id: 9, emision: "unica", recorrido: "fijo", process_definition_id: 99 }]];
    }
    throw new Error(`consulta inesperada: ${sql.slice(0, 60)}`);
  });

  await assert.rejects(
    () => createGeneralTaskForUser(makePool(connection), {
      authenticatedUserId: 7,
      input: parseGeneralTaskInput({
        title: "Algo",
        source_task_id: 3,
        vinculo_id: 44,
      }),
    }),
    /no pertenece al proceso de la tarea origen/
  );
});

test("recorrido libre SIN FLUJO se rechaza, y ya no vale traer solo el destinatario", async () => {
  // Este test fijaba el camino que se ELIMINO el 2026-08-23: se admitia el envio sin flujo si
  // traia destinatario, y entonces no se materializaba ninguna firma — el unico rastro de a quien
  // iba dirigido era `target_person_id`, que es la columna que esto viene a poder retirar.
  // Decision del dueño: ese caso no existe en la institucion.
  const connection = makeConnection((sql) => {
    if (sql.includes("WHERE p.slug = ?")) return [[{ id: 42 }]];
    if (sql.includes("FROM tasks t")) return [[{ id: 3, process_definition_id: 42, scope_unit_id: 100 }]];
    if (sql.includes("FROM position_assignments pa")) return [[{ id: 55 }]];
    if (sql.includes("emision, recorrido, process_definition_id")) {
      return [[{ id: 44, edicion_id: 9, emision: "multiple", recorrido: "libre", process_definition_id: 42 }]];
    }
    throw new Error(`consulta inesperada: ${sql.slice(0, 60)}`);
  });

  await assert.rejects(
    () => createGeneralTaskForUser(makePool(connection), {
      authenticatedUserId: 7,
      input: parseGeneralTaskInput({
        title: "Algo",
        source_task_id: 3,
        vinculo_id: 44,
      }),
    }),
    /necesita su flujo/
  );
});

test("recorrido libre con un destinatario que no existe se rechaza", async () => {
  const connection = makeConnection((sql) => {
    if (sql.includes("WHERE p.slug = ?")) return [[{ id: 42 }]];
    if (sql.includes("FROM tasks t")) return [[{ id: 3, process_definition_id: 42, scope_unit_id: 100 }]];
    if (sql.includes("FROM position_assignments pa")) return [[{ id: 55 }]];
    if (sql.includes("emision, recorrido, process_definition_id")) {
      return [[{ id: 44, edicion_id: 9, emision: "multiple", recorrido: "libre", process_definition_id: 42 }]];
    }
    if (sql.includes("FROM persons WHERE id = ?")) return [[]];
    throw new Error(`consulta inesperada: ${sql.slice(0, 60)}`);
  });

  await assert.rejects(
    () => createGeneralTaskForUser(makePool(connection), {
      authenticatedUserId: 7,
      input: parseGeneralTaskInput({
        title: "Algo",
        source_task_id: 3,
        vinculo_id: 44,
        recipient_person_id: 8,
      }),
    }),
    /El destinatario no es válido/
  );
});

test("en el encargo libre, sin unidad no hay posición y la tarea no se crea", async () => {
  const connection = makeConnection((sql) => {
    if (sql.includes("WHERE p.slug = ?")) return [[{ id: 42 }]];
    throw new Error(`consulta inesperada: ${sql.slice(0, 60)}`);
  });

  await assert.rejects(
    () => createGeneralTaskForUser(makePool(connection), {
      authenticatedUserId: 7,
      input: parseGeneralTaskInput({ title: "Algo" }),
    }),
    /No tienes una posición vigente en la unidad indicada/
  );
  assert.deepEqual(connection.calls, ["begin", "rollback", "release"]);
});

test("en el encargo libre, sin el periodo Permanente la tarea no se crea", async () => {
  const connection = makeConnection((sql) => {
    if (sql.includes("WHERE p.slug = ?")) return [[{ id: 42 }]];
    if (sql.includes("FROM position_assignments pa")) return [[{ id: 55 }]];
    if (sql.includes("FROM terms trm")) return [[]];
    throw new Error(`consulta inesperada: ${sql.slice(0, 60)}`);
  });

  await assert.rejects(
    () => createGeneralTaskForUser(makePool(connection), {
      authenticatedUserId: 7,
      input: parseGeneralTaskInput({ title: "Algo", unit_id: 100 }),
    }),
    /No existe el periodo Permanente/
  );
});

// D-52 (F36.P3.T2): el periodo es pertenencia. El encargo libre cuelga del Permanente y las fechas
// que trae son las de su tarea; no se inserta ningún periodo.
const conexionHastaLaTarea = (tareas) => makeConnection((sql, params) => {
  if (sql.includes("WHERE p.slug = ?")) return [[{ id: 42 }]];
  if (sql.includes("FROM position_assignments pa")) return [[{ id: 55 }]];
  if (sql.includes("FROM terms trm")) {
    assert.match(sql, /tt\.code = 'PERM'/, "el periodo se busca por su tipo, Permanente");
    return [[{ id: 1 }]];
  }
  if (sql.includes("INSERT INTO tasks")) {
    tareas.push(params);
    throw new Error("corte de la prueba");
  }
  throw new Error(`consulta inesperada: ${sql.slice(0, 60)}`);
});

test("el encargo libre pertenece al periodo Permanente y lleva sus propias fechas", async () => {
  const tareas = [];
  await assert.rejects(
    () => createGeneralTaskForUser(makePool(conexionHastaLaTarea(tareas)), {
      authenticatedUserId: 7,
      input: parseGeneralTaskInput({
        title: "Algo", unit_id: 100, start_date: "2026-12-10", end_date: "2026-12-20",
        flow: { entrega: [{ person_id: 7 }], firma: [] },
      }),
    }),
    /corte de la prueba/
  );
  assert.deepEqual(tareas, [[42, 1, 100, "Algo", "2026-12-10", "2026-12-20"]]);
});

test("sin fechas, el encargo libre empieza hoy y queda sin vencimiento", async () => {
  const tareas = [];
  await assert.rejects(
    () => createGeneralTaskForUser(makePool(conexionHastaLaTarea(tareas)), {
      authenticatedUserId: 7,
      input: parseGeneralTaskInput({ title: "Algo", unit_id: 100, flow: { entrega: [{ person_id: 7 }], firma: [] } }),
    }),
    /corte de la prueba/
  );
  const hoy = new Date().toISOString().slice(0, 10);
  assert.deepEqual(tareas[0].slice(4), [hoy, null]);
});

test("las fechas del encargo: el inicio por defecto es hoy y el vencimiento es opcional", () => {
  assert.deepEqual(fechasDelEncargo({}, "2026-12-08"), { startDate: "2026-12-08", endDate: null });
  assert.deepEqual(
    fechasDelEncargo({ startDate: "2026-12-10", endDate: "2026-12-10" }, "2026-12-08"),
    { startDate: "2026-12-10", endDate: "2026-12-10" },
    "vencer el mismo día en que empieza es válido",
  );
  assert.deepEqual(
    fechasDelEncargo({ startDate: "2027-01-15" }, "2026-12-08"),
    { startDate: "2027-01-15", endDate: null },
  );
});

test("un vencimiento anterior al inicio se rechaza, y también una fecha que no lo es", () => {
  assert.throws(
    () => fechasDelEncargo({ startDate: "2026-12-10", endDate: "2026-12-09" }),
    /no puede ser anterior a la de inicio/,
  );
  assert.throws(
    () => fechasDelEncargo({ endDate: "2026-12-07" }, "2026-12-08"),
    /no puede ser anterior a la de inicio/,
    "también contra el inicio por defecto, hoy",
  );
  assert.throws(() => fechasDelEncargo({ startDate: "mañana" }), /fecha de inicio no es una fecha válida/);
  assert.throws(() => fechasDelEncargo({ endDate: "2026-13-45" }), /fecha de vencimiento no es una fecha válida/);
});

test("la conexión se libera aunque el rollback falle", async () => {
  const calls = [];
  const connection = {
    calls,
    beginTransaction: async () => { calls.push("begin"); },
    commit: async () => { calls.push("commit"); },
    rollback: async () => { calls.push("rollback"); throw new Error("rollback roto"); },
    release: () => { calls.push("release"); },
    query: async () => { throw new Error("consulta rota"); },
  };

  await assert.rejects(
    () => createGeneralTaskForUser(makePool(connection), {
      authenticatedUserId: 7,
      input: parseGeneralTaskInput({ title: "Algo" }),
    }),
    /consulta rota/
  );
  assert.deepEqual(calls, ["begin", "rollback", "release"]);
});

// --- El encargo libre con plantilla personal (F25.P3.T10) --------------------------------------

// La conexión de un encargo libre que llega hasta elegir la plantilla. `plantilla` es lo que
// devuelve la búsqueda de la plantilla propia; `inserciones` recoge los INSERT de `task_items`.
const conexionDeEncargoLibre = ({ plantilla, inserciones = [] }) => makeConnection((sql, params) => {
  if (sql.includes("WHERE p.slug = ?")) return [[{ id: 42 }]];
  if (sql.includes("FROM position_assignments pa")) return [[{ id: 55 }]];
  if (sql.includes("FROM terms trm")) return [[{ id: 1 }]];
  if (sql.includes("INSERT INTO terms")) throw new Error("un encargo libre no crea periodos (D-52)");
  if (sql.includes("INSERT INTO tasks")) return [{ insertId: 80 }];
  if (sql.includes("SELECT lin.process_id")) return [[{ process_id: 1 }]];
  if (sql.includes("FROM catalogo_documental cd")) {
    assert.deepEqual(params, [17, 7, 1], "se busca por edición, DUEÑO y proceso");
    return [plantilla ? [plantilla] : []];
  }
  if (sql.includes("INSERT INTO task_items")) {
    inserciones.push(params);
    throw new Error("corte de la prueba");
  }
  throw new Error(`consulta inesperada: ${sql.slice(0, 60)}`);
});

const encargoConPlantillaPropia = () => parseGeneralTaskInput({
  title: "Informe",
  unit_id: 100,
  plantilla_edicion_id: 17,
  flow: { entrega: [{ person_id: 7 }], firma: [] },
});

test("una plantilla que no es de quien encarga se rechaza con mensaje propio, y con rollback", async () => {
  const connection = conexionDeEncargoLibre({ plantilla: null });

  await assert.rejects(
    () => createGeneralTaskForUser(makePool(connection), {
      authenticatedUserId: 7,
      input: encargoConPlantillaPropia(),
    }),
    /La plantilla elegida no es tuya, está retirada o no pertenece a este proceso/
  );
  assert.deepEqual(connection.calls, ["begin", "rollback", "release"]);
});

// D-50 (F36.P4.T2): un encargo sólo con instrucciones no apunta a ninguna plantilla. Antes iba al
// «Documento libre» del Proceso por defecto por su vínculo, y se leía `vinculos` para encontrarlo.
test("sin plantilla el entregable no lleva vínculo ni edición, y lleva sus instrucciones", async () => {
  const inserciones = [];
  const connection = conexionDeEncargoLibre({ plantilla: null, inserciones });

  await assert.rejects(
    () => createGeneralTaskForUser(makePool(connection), {
      authenticatedUserId: 7,
      input: parseGeneralTaskInput({
        title: "Informe",
        description: "Lo que se pide.",
        unit_id: 100,
        flow: { entrega: [{ person_id: 7 }], firma: [] },
      }),
    }),
    /corte de la prueba/
  );
  assert.equal(inserciones.length, 1);
  const [taskId, vinculoId, edicionId, titulo, instrucciones] = inserciones[0];
  assert.deepEqual([taskId, vinculoId, edicionId], [80, null, null]);
  assert.deepEqual([titulo, instrucciones], ["Informe", "Lo que se pide."]);
});

test("con una plantilla propia el entregable lleva su edición y NINGÚN vínculo", async () => {
  const inserciones = [];
  const connection = conexionDeEncargoLibre({
    plantilla: { edicion_id: 17, nombre: "Formato", available_formats: { pdf: {} }, creada_en: null },
    inserciones,
  });

  await assert.rejects(
    () => createGeneralTaskForUser(makePool(connection), {
      authenticatedUserId: 7,
      input: encargoConPlantillaPropia(),
    }),
    /corte de la prueba/
  );
  assert.equal(inserciones.length, 1);
  const [taskId, vinculoId, edicionId] = inserciones[0];
  assert.deepEqual([taskId, vinculoId, edicionId], [80, null, 17]);
});

// --- Un solo camino para encargar (D-50, F36.P4.T1) --------------------------------------------

// La conexión de un encargo que cuelga de la tarea 3 (configuración 42, unidad 100, periodo 9).
// `vinculo` es la fila del vínculo pedido; `entregableDeLaTarea` dice si el de origen es suyo.
const conexionDesdeUnaTarea = ({ vinculo = null, entregableDeLaTarea = true, inserciones = [] } = {}) =>
  makeConnection((sql, params) => {
    if (sql.includes("WHERE p.slug = ?")) throw new Error("colgado de una tarea no se busca el Proceso por defecto");
    if (sql.includes("INSERT INTO tasks")) throw new Error("colgado de una tarea no se crea ninguna tarea");
    if (sql.includes("FROM tasks t")) {
      return [[{ id: 3, process_definition_id: 42, term_id: 9, scope_unit_id: 100, start_date: "2026-09-01", end_date: "2027-01-31" }]];
    }
    if (sql.includes("FROM position_assignments pa")) return [[{ id: 55 }]];
    if (sql.includes("ti.id = ? AND ti.task_id = ?")) {
      assert.deepEqual(params, [12, 3], "el entregable de origen se busca dentro de la tarea");
      return [entregableDeLaTarea ? [{ id: 12 }] : []];
    }
    if (sql.includes("emision, recorrido, process_definition_id")) return [vinculo ? [vinculo] : []];
    if (sql.includes("INSERT INTO task_items")) {
      inserciones.push(params);
      throw new Error("corte de la prueba");
    }
    throw new Error(`consulta inesperada: ${sql.slice(0, 60)}`);
  });

test("encargar desde una tarjeta cuelga de su tarea, enlazado a su entregable, con las fechas del formulario", async () => {
  const inserciones = [];
  await assert.rejects(
    () => createGeneralTaskForUser(makePool(conexionDesdeUnaTarea({ inserciones })), {
      authenticatedUserId: 7,
      input: parseGeneralTaskInput({
        title: "Anexo", description: "Lo que se pide.", source_task_id: 3, source_task_item_id: 12,
        start_date: "2026-12-10", end_date: "2026-12-20",
        flow: { entrega: [{ person_id: 8 }], firma: [] },
      }),
    }),
    /corte de la prueba/
  );
  assert.deepEqual(inserciones, [[
    3, null, null, "Anexo", "Lo que se pide.", 999, 7, 12, 100, 55, 7, "2026-12-10", "2026-12-20",
  ]]);
});

test("un entregable de origen que no es de la tarea se rechaza", async () => {
  await assert.rejects(
    () => createGeneralTaskForUser(makePool(conexionDesdeUnaTarea({ entregableDeLaTarea: false })), {
      authenticatedUserId: 7,
      input: parseGeneralTaskInput({
        title: "Anexo", description: "Algo", source_task_id: 3, source_task_item_id: 12,
        flow: { entrega: [{ person_id: 8 }], firma: [] },
      }),
    }),
    /El entregable de origen no pertenece a la tarea indicada/
  );
});

test("colgado de una tarea, un encargo sin flujo se rechaza igual que el libre", async () => {
  await assert.rejects(
    () => createGeneralTaskForUser(makePool(conexionDesdeUnaTarea()), {
      authenticatedUserId: 7,
      input: parseGeneralTaskInput({ title: "Anexo", description: "Algo", source_task_id: 3 }),
    }),
    /necesita su flujo/
  );
});

// D-48: la otra entrega de una obligación de emisión múltiple y recorrido fijo NO es un encargo.
test("otra entrega de recorrido fijo no pide flujo y hereda las fechas de la tarea", async () => {
  const inserciones = [];
  const preguntas = [];
  const vinculo = { id: 44, edicion_id: 9, emision: "multiple", recorrido: "fijo", process_definition_id: 42 };
  await assert.rejects(
    () => createGeneralTaskForUser(makePool(conexionDesdeUnaTarea({ vinculo, inserciones })), {
      authenticatedUserId: 7,
      input: parseGeneralTaskInput({ title: "Requerimiento — Pérez", source_task_id: 3, vinculo_id: 44, start_date: "2026-12-10" }),
      leReparte: async (_conexion, personId, donde) => { preguntas.push([personId, donde]); return true; },
    }),
    /corte de la prueba/
  );
  assert.deepEqual(inserciones, [[
    3, 44, null, "Requerimiento — Pérez", null, 999, 7, null, 100, 55, 7, "2026-09-01", "2027-01-31",
  ]]);
  assert.deepEqual(preguntas, [[7, { definitionId: 42, unitId: 100 }]], "se pregunta por la configuración y la unidad de la tarea");
});

// F36.P2.T5: tener un puesto en la unidad de la tarea no da la obligación. Medido el 2026-12-09: un
// docente de la carrera agregó una entrega al requerimiento que la línea reparte al coordinador.
test("otra entrega se niega con 403 a quien la línea no le reparte la obligación, y no escribe nada", async () => {
  const inserciones = [];
  const vinculo = { id: 44, edicion_id: 9, emision: "multiple", recorrido: "fijo", process_definition_id: 42 };
  const connection = conexionDesdeUnaTarea({ vinculo, inserciones });
  await assert.rejects(
    () => createGeneralTaskForUser(makePool(connection), {
      authenticatedUserId: 8,
      input: parseGeneralTaskInput({ title: "Requerimiento — ajeno", source_task_id: 3, vinculo_id: 44 }),
      leReparte: async () => false,
    }),
    (error) => {
      assert.equal(error.statusCode, 403);
      assert.match(error.message, /no te corresponde/);
      return true;
    }
  );
  assert.deepEqual(inserciones, []);
  assert.deepEqual(connection.calls, ["begin", "rollback", "release"]);
});

test("un encargo (recorrido libre) no pregunta por la obligación: lo pide quien tiene puesto en la unidad", async () => {
  const inserciones = [];
  await assert.rejects(
    () => createGeneralTaskForUser(makePool(conexionDesdeUnaTarea({ inserciones })), {
      authenticatedUserId: 8,
      input: parseGeneralTaskInput({
        title: "Anexo", description: "Algo.", source_task_id: 3,
        flow: { entrega: [{ person_id: 9 }], firma: [] },
      }),
      leReparte: async () => { throw new Error("un encargo no pregunta por la obligación"); },
    }),
    /corte de la prueba/
  );
  assert.equal(inserciones.length, 1);
});

test("un vínculo de recorrido fijo sin tarea de origen no es un encargo libre", async () => {
  const connection = makeConnection((sql) => {
    if (sql.includes("WHERE p.slug = ?")) return [[{ id: 42 }]];
    if (sql.includes("FROM position_assignments pa")) return [[{ id: 55 }]];
    if (sql.includes("FROM terms trm")) return [[{ id: 1 }]];
    if (sql.includes("emision, recorrido, process_definition_id")) {
      return [[{ id: 44, edicion_id: 9, emision: "multiple", recorrido: "fijo", process_definition_id: 42 }]];
    }
    throw new Error(`consulta inesperada: ${sql.slice(0, 60)}`);
  });
  await assert.rejects(
    () => createGeneralTaskForUser(makePool(connection), {
      authenticatedUserId: 7,
      input: parseGeneralTaskInput({ title: "Algo", unit_id: 100, vinculo_id: 44 }),
    }),
    /Otra entrega de una obligación se agrega en la tarea de esa obligación/
  );
});
