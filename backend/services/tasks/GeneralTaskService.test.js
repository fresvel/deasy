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
    origenPositionId: null,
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
    origen_position_id: "66",
  });
  assert.equal(input.origenPositionId, 66);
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

// --- El encargo cuelga de un entregable (D-59, F40.P6.T3) ------------------------------------
//
// Una sola conexión simulada para los tres caminos. La tarea 3 (configuración 42, unidad 100,
// periodo 9) tiene el entregable 12. La puerta del puesto 55 es el entregable 500, en la tarea 70
// del Proceso por defecto (configuración 1); la del puesto 66, el 600 en la tarea 71 (unidad 200).
const TAREA = { id: 3, edicion_de_proceso_id: 42, term_id: 9, scope_unit_id: 100, start_date: "2026-09-01", end_date: "2027-01-31" };
const PADRES = {
  12: { ...TAREA, id: 12, task_id: 3 },
  500: { id: 500, task_id: 70, edicion_de_proceso_id: 1, term_id: null, scope_unit_id: 100, start_date: null, end_date: null },
  600: { id: 600, task_id: 71, edicion_de_proceso_id: 1, term_id: null, scope_unit_id: 200, start_date: null, end_date: null },
};
const PUERTAS = { 55: 500, 66: 600 };

const conexionDeEncargo = ({
  participa = true,
  principal = { id: 55, unit_id: 100 },
  enLaUnidad = 55,
  misPuestos = { 66: 200 },
  procesoPorDefecto = true,
  vinculo = null,
  plantilla = null,
  inserciones = [],
} = {}) => makeConnection((sql, params) => {
  if (sql.includes("participantes.person_id")) return [participa ? [{ participa: 1 }] : []];
  if (sql.includes("JOIN tasks t ON t.id = ti.task_id")) return [PADRES[params[0]] ? [PADRES[params[0]]] : []];
  if (sql.includes("v.edicion_id IS NULL")) return [procesoPorDefecto ? [{ id: 1, vinculo_id: 1 }] : []];
  if (sql.includes("WHERE vinculo_id = ? AND responsible_position_id = ?")) return [[{ id: PUERTAS[params[1]] }]];
  if (sql.includes("pa.position_id = ?")) {
    const unidad = misPuestos[params[1]];
    return [unidad ? [{ id: params[1], unit_id: unidad }] : []];
  }
  if (sql.includes("ORDER BY pa.principal DESC")) return [principal ? [principal] : []];
  if (sql.includes("AND up.unit_id = ?")) return [enLaUnidad ? [{ id: enLaUnidad }] : []];
  if (sql.includes("FROM tasks t")) return [params[0] === 3 ? [TAREA] : []];
  if (sql.includes("emision, recorrido, edicion_de_proceso_id")) return [vinculo ? [vinculo] : []];
  if (sql.includes("SELECT lin.process_id")) return [[{ process_id: 1 }]];
  if (sql.includes("FROM formatos cd")) return [plantilla ? [plantilla] : []];
  if (sql.includes("FROM persons WHERE id = ?")) return [[{ id: params[0] }]];
  if (sql.includes("INSERT INTO tasks")) throw new Error("un encargo no crea ninguna tarea (D-59)");
  if (sql.includes("INSERT INTO task_items")) {
    inserciones.push(params);
    throw new Error("corte de la prueba");
  }
  throw new Error(`consulta inesperada: ${sql.slice(0, 60)}`);
});

const FLUJO = { entrega: [{ person_id: 8 }], firma: [] };
const crear = (connection, body, extra = {}) => createGeneralTaskForUser(makePool(connection), {
  authenticatedUserId: 7, input: parseGeneralTaskInput(body), ...extra,
});

// --- Desde la puerta ---------------------------------------------------------------------------

test("sin entregable de origen, el encargo cuelga de la puerta del puesto principal, en su tarea", async () => {
  const inserciones = [];
  await assert.rejects(
    () => crear(conexionDeEncargo({ inserciones }), {
      title: "Informe", description: "Lo que se pide.", start_date: "2026-12-10", end_date: "2026-12-20", flow: FLUJO,
    }),
    /corte de la prueba/
  );
  assert.deepEqual(inserciones, [[
    70, null, null, "Informe", "Lo que se pide.", 999, 7, 500, 100, 55, 7, "2026-12-10", "2026-12-20",
  ]]);
});

test("sin fechas, el encargo empieza hoy y queda sin vencimiento", async () => {
  const inserciones = [];
  await assert.rejects(
    () => crear(conexionDeEncargo({ inserciones }), { title: "Informe", description: "Algo.", flow: FLUJO }),
    /corte de la prueba/
  );
  const hoy = new Date().toISOString().slice(0, 10);
  assert.deepEqual(inserciones[0].slice(11), [hoy, null]);
});

test("con otro puesto de origen, cuelga de la puerta de ese puesto y se ancla a él", async () => {
  const inserciones = [];
  await assert.rejects(
    () => crear(conexionDeEncargo({ inserciones }), {
      title: "Informe", description: "Algo.", origen_position_id: 66, flow: FLUJO,
    }),
    /corte de la prueba/
  );
  const [taskId, , , , , , , padre, unidad, puesto] = inserciones[0];
  assert.deepEqual([taskId, padre, unidad, puesto], [71, 600, 200, 66]);
});

test("un puesto de origen que no es de quien encarga se rechaza, con rollback", async () => {
  const connection = conexionDeEncargo({ misPuestos: {} });
  await assert.rejects(
    () => crear(connection, { title: "Informe", description: "Algo.", origen_position_id: 66, flow: FLUJO }),
    /no es uno de tus puestos vigentes/
  );
  assert.deepEqual(connection.calls, ["begin", "rollback", "release"]);
});

test("quien no ocupa ningún cargo no tiene puerta (D-44)", async () => {
  const connection = conexionDeEncargo({ principal: null });
  await assert.rejects(
    () => crear(connection, { title: "Informe", description: "Algo.", flow: FLUJO }),
    /No ocupas ningún cargo/
  );
  assert.deepEqual(connection.calls, ["begin", "rollback", "release"]);
});

test("sin Proceso por defecto activo no hay puerta", async () => {
  await assert.rejects(
    () => crear(conexionDeEncargo({ procesoPorDefecto: false }), { title: "Informe", description: "Algo.", flow: FLUJO }),
    /La puerta para encargar no está disponible/
  );
});

// --- El papel del encargo: instrucciones o plantilla personal, nunca un vínculo -----------------

test("una plantilla que no es de quien encarga se rechaza con mensaje propio, y con rollback", async () => {
  const connection = conexionDeEncargo({ plantilla: null });
  await assert.rejects(
    () => crear(connection, { title: "Informe", plantilla_edicion_id: 17, flow: FLUJO }),
    /La plantilla elegida no es tuya, está retirada o no pertenece a este proceso/
  );
  assert.deepEqual(connection.calls, ["begin", "rollback", "release"]);
});

test("con una plantilla propia el entregable lleva su edición y NINGÚN vínculo", async () => {
  const inserciones = [];
  const plantilla = { edicion_id: 17, nombre: "Formato", archivos: { pdf: {} }, creada_en: null };
  await assert.rejects(
    () => crear(conexionDeEncargo({ plantilla, inserciones }), { title: "Informe", plantilla_edicion_id: 17, flow: FLUJO }),
    /corte de la prueba/
  );
  assert.deepEqual(inserciones[0].slice(0, 3), [70, null, 17]);
});

// --- Desde un entregable ---------------------------------------------------------------------

test("encargar desde una tarjeta cuelga de su entregable, en su tarea, con las fechas del formulario", async () => {
  const inserciones = [];
  await assert.rejects(
    () => crear(conexionDeEncargo({ inserciones }), {
      title: "Anexo", description: "Lo que se pide.", source_task_id: 3, source_task_item_id: 12,
      start_date: "2026-12-10", end_date: "2026-12-20", flow: FLUJO,
    }),
    /corte de la prueba/
  );
  assert.deepEqual(inserciones, [[
    3, null, null, "Anexo", "Lo que se pide.", 999, 7, 12, 100, 55, 7, "2026-12-10", "2026-12-20",
  ]]);
});

test("basta el entregable: la tarea sale de él", async () => {
  const inserciones = [];
  await assert.rejects(
    () => crear(conexionDeEncargo({ inserciones }), {
      title: "Anexo", description: "Algo.", source_task_item_id: 12, flow: FLUJO,
    }),
    /corte de la prueba/
  );
  assert.equal(inserciones[0][0], 3);
});

test("sin puesto en la unidad de la tarea, el encargo se ancla al puesto principal", async () => {
  const inserciones = [];
  await assert.rejects(
    () => crear(conexionDeEncargo({ enLaUnidad: null, principal: { id: 77, unit_id: 300 }, inserciones }), {
      title: "Anexo", description: "Algo.", source_task_item_id: 12, flow: FLUJO,
    }),
    /corte de la prueba/
  );
  const [, , , , , , , padre, unidad, puesto] = inserciones[0];
  assert.deepEqual([padre, unidad, puesto], [12, 100, 77], "la unidad de partida sigue siendo la de la tarea");
});

test("desde un entregable en el que no participa, se contesta 404 como si no existiera", async () => {
  const inserciones = [];
  await assert.rejects(
    () => crear(conexionDeEncargo({ participa: false, inserciones }), {
      title: "Anexo", description: "Algo.", source_task_item_id: 12, flow: FLUJO,
    }),
    (error) => {
      assert.equal(error.statusCode, 404);
      assert.match(error.message, /no existe/);
      return true;
    }
  );
  assert.deepEqual(inserciones, []);
});

test("un entregable de origen que no es de la tarea indicada se rechaza", async () => {
  await assert.rejects(
    () => crear(conexionDeEncargo(), {
      title: "Anexo", description: "Algo", source_task_id: 4, source_task_item_id: 12, flow: FLUJO,
    }),
    /El entregable de origen no pertenece a la tarea indicada/
  );
});

test("un encargo sin flujo se rechaza", async () => {
  await assert.rejects(
    () => crear(conexionDeEncargo(), { title: "Anexo", description: "Algo", source_task_item_id: 12 }),
    /necesita su flujo/
  );
});

test("un encargo no pregunta por la obligación: lo pide quien participa en el entregable", async () => {
  const inserciones = [];
  await assert.rejects(
    () => crear(conexionDeEncargo({ inserciones }), {
      title: "Anexo", description: "Algo.", source_task_item_id: 12, flow: FLUJO,
    }, { leReparte: async () => { throw new Error("un encargo no pregunta por la obligación"); } }),
    /corte de la prueba/
  );
  assert.equal(inserciones.length, 1);
});

test("una tarea de origen sin entregable ni vínculo no dice de qué cuelga el encargo", async () => {
  await assert.rejects(
    () => crear(conexionDeEncargo(), { title: "Anexo", description: "Algo.", source_task_id: 3, flow: FLUJO }),
    /Un encargo sale de un entregable/
  );
});

// --- La emisión de un vínculo: no es un encargo ------------------------------------------------

test("una emisión sin tarea de origen se rechaza", async () => {
  await assert.rejects(
    () => crear(conexionDeEncargo(), { title: "Algo", vinculo_id: 44 }),
    /Una emisión se crea en la tarea de su proceso/
  );
});

test("una emisión no cuelga de otro entregable", async () => {
  await assert.rejects(
    () => crear(conexionDeEncargo(), { title: "Algo", source_task_id: 3, source_task_item_id: 12, vinculo_id: 44 }),
    /Una emisión no cuelga de otro entregable/
  );
});

test("una emisión en una tarea que no existe aborta con rollback", async () => {
  const connection = conexionDeEncargo();
  await assert.rejects(
    () => crear(connection, { title: "Algo", source_task_id: 5, vinculo_id: 44 }),
    /La tarea de origen no existe/
  );
  assert.deepEqual(connection.calls, ["begin", "rollback", "release"]);
});

test("una emisión sin puesto vigente en la unidad de la tarea, aborta", async () => {
  await assert.rejects(
    () => crear(conexionDeEncargo({ enLaUnidad: null }), { title: "Algo", source_task_id: 3, vinculo_id: 44 }),
    /No tienes una posición vigente en la unidad de la tarea origen/
  );
});

test("una plantilla de instancia única no admite réplicas ni envíos", async () => {
  const connection = makeConnection((sql) => {
    if (sql.includes("WHERE p.slug = ?")) return [[{ id: 42 }]];
    if (sql.includes("FROM tasks t")) return [[{ id: 3, edicion_de_proceso_id: 42, scope_unit_id: 100 }]];
    if (sql.includes("FROM position_assignments pa")) return [[{ id: 55 }]];
    if (sql.includes("emision, recorrido, edicion_de_proceso_id")) {
      return [[{ id: 44, edicion_id: 9, emision: "unica", recorrido: "fijo", edicion_de_proceso_id: 42 }]];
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
    if (sql.includes("FROM tasks t")) return [[{ id: 3, edicion_de_proceso_id: 42, scope_unit_id: 100 }]];
    if (sql.includes("FROM position_assignments pa")) return [[{ id: 55 }]];
    if (sql.includes("emision, recorrido, edicion_de_proceso_id")) {
      return [[{ id: 44, edicion_id: 9, emision: "unica", recorrido: "fijo", edicion_de_proceso_id: 99 }]];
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
    if (sql.includes("FROM tasks t")) return [[{ id: 3, edicion_de_proceso_id: 42, scope_unit_id: 100 }]];
    if (sql.includes("FROM position_assignments pa")) return [[{ id: 55 }]];
    if (sql.includes("emision, recorrido, edicion_de_proceso_id")) {
      return [[{ id: 44, edicion_id: 9, emision: "multiple", recorrido: "libre", edicion_de_proceso_id: 42 }]];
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
    if (sql.includes("FROM tasks t")) return [[{ id: 3, edicion_de_proceso_id: 42, scope_unit_id: 100 }]];
    if (sql.includes("FROM position_assignments pa")) return [[{ id: 55 }]];
    if (sql.includes("emision, recorrido, edicion_de_proceso_id")) {
      return [[{ id: 44, edicion_id: 9, emision: "multiple", recorrido: "libre", edicion_de_proceso_id: 42 }]];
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

// D-48: la otra entrega de una obligación de emisión múltiple y recorrido fijo NO es un encargo.
test("otra entrega de recorrido fijo no pide flujo y hereda las fechas de la tarea", async () => {
  const inserciones = [];
  const preguntas = [];
  const vinculo = { id: 44, edicion_id: 9, emision: "multiple", recorrido: "fijo", edicion_de_proceso_id: 42 };
  await assert.rejects(
    () => createGeneralTaskForUser(makePool(conexionDeEncargo({ vinculo, inserciones })), {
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
  const vinculo = { id: 44, edicion_id: 9, emision: "multiple", recorrido: "fijo", edicion_de_proceso_id: 42 };
  const connection = conexionDeEncargo({ vinculo, inserciones });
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

