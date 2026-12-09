// Fija el CATÁLOGO de responsables que el camino de ENTREGA sabe resolver, tras el cierre del §0.6.
//
// Por qué existe este fichero: los `case` de `document_owner`, `position` y `manual_pick` se
// retiraron de `resolverParticipante` porque el `CHECK` de `fill_flow_steps.resolverType` los
// rechaza desde el sub-paso 8 del §0.8. La caracterización no puede vigilar eso —no hay forma de
// meter una fila con un tipo retirado, que es justo el motivo de la retirada—, así que el único
// guardián posible es unitario: si alguien vuelve a injertar uno de esos `case`, estos tests caen.
//
// Todos usan `connection = null` a propósito: los tipos que aquí se comprueban devuelven sin tocar
// la base. Que no reviente al pasarle `null` ES parte de lo que se afirma.
import test from "node:test";
import assert from "node:assert/strict";

import { repararTurnos, resolverConvocados, resolverParticipante, resolverPasoCompleto, resolverPersonasPorCargo } from "./assignees.js";

// El contexto trae CEBOS para los tres tipos retirados: si alguno reviviera, resolvería a alguien
// y el test lo cazaría por el valor devuelto, no por una excepción.
const CONTEXTO = {
  owner_person_id: 11,              // cebo de `document_owner`
  task_item_assigned_person_id: 22,
  item_created_by_person_id: 33,   // la reserva: quien ENCARGO el entregable
  scope_unit_id: 44
};

test("resolverParticipante: `task_assignee` prefiere el responsable del entregable", async () => {
  const personas = await resolverParticipante(null, { resolverType: "task_assignee" }, CONTEXTO);
  assert.deepEqual(personas, [22]);
});

test("resolverParticipante: `task_assignee` cae a quien ENCARGO el entregable si no hay responsable", async () => {
  // La reserva era `tasks.created_by_user_id`, retirado el 2026-08-23: estaba NULL en 12 de 13
  // tareas, asi que como reserva casi nunca respondia. Ahora sale del propio entregable.
  const personas = await resolverParticipante(
    null,
    { resolverType: "task_assignee" },
    { ...CONTEXTO, task_item_assigned_person_id: null }
  );
  assert.deepEqual(personas, [33]);
});

test("resolverParticipante: `specific_person` devuelve la persona fijada en el paso", async () => {
  const personas = await resolverParticipante(
    null,
    { resolverType: "specific_person", personaId: 7 },
    CONTEXTO
  );
  assert.deepEqual(personas, [7]);
});

test("resolverParticipante: `specific_person` sin persona no resuelve a nadie", async () => {
  const personas = await resolverParticipante(null, { resolverType: "specific_person" }, CONTEXTO);
  assert.deepEqual(personas, []);
});

// EL TEST QUE IMPORTA. `document_owner` es el más delicado de los tres: el contexto SÍ trae
// `owner_person_id`, así que reponer el `case` haría que este paso resolviera a la persona 11 en vez
// de a nadie. Los otros dos no tienen ni columna que consultar sin base.
test("resolverParticipante: los tres resolutores RETIRADOS no resuelven a nadie", async () => {
  for (const retirado of ["document_owner", "position", "manual_pick"]) {
    const personas = await resolverParticipante(
      null,
      { resolverType: retirado, position_id: 5, selection_mode: "auto_one" },
      CONTEXTO
    );
    assert.deepEqual(
      personas,
      [],
      `"${retirado}" salió del CHECK de fill_flow_steps: ningún paso de entrega puede llevarlo`
    );
  }
});

test("resolverParticipante: un tipo desconocido cae al `default` y no revienta", async () => {
  const personas = await resolverParticipante(null, { resolverType: "inventado" }, CONTEXTO);
  assert.deepEqual(personas, []);
});

test("resolverParticipante: sin paso o sin contexto devuelve la lista vacía", async () => {
  assert.deepEqual(await resolverParticipante(null, null, CONTEXTO), []);
  assert.deepEqual(await resolverParticipante(null, { resolverType: "task_assignee" }, null), []);
});

// `cargo_in_scope` sigue vivo, y es el único que llega a consultar la base. Aquí solo se comprueba
// el atajo de antes de la consulta —un paso por cargo SIN cargo no resuelve a nadie—, que también
// devuelve sin tocar `connection`.
test("resolverParticipante: `cargo_in_scope` sin cargo corta antes de consultar la base", async () => {
  const personas = await resolverParticipante(null, { resolverType: "cargo_in_scope" }, CONTEXTO);
  assert.deepEqual(personas, []);
});

// ── EL ÁMBITO: QUÉ FILTRO SALE DE CADA VALOR, Y EN QUÉ ORDEN VAN LOS PARÁMETROS ─────────────────
//
// Esto vino de `DocumentSignatureWorkflowService.test.js`, donde vigilaba SEIS ámbitos y el defecto
// 1.16 (dos `unshift` que cruzaban el cargo con el tipo de unidad). Cuatro de esos seis murieron con
// el JSONB `signers` en el paso 3b de la fase 4 del frente 24: llegaban por ahí porque ningún
// `CHECK` cubría esa columna, y hoy los firmantes son filas. Quedan TRES, y el que resuelve es uno.
//
// Lo que se afirma sigue siendo la POSICIÓN, no la cantidad: `bindParams` ya vigila que el número de
// `?` cuadre, y el defecto 1.16 cuadraba en número estando cruzado.
const CARGO = 7;
const UNIDAD = 10;

const ambitoDe = async (participante, context = null) => {
  const capturado = [];
  const conexion = {
    async query(sql, params = []) {
      capturado.push({ sql: sql.replace(/\s+/g, " ").trim(), params });
      return [[]];
    },
  };
  await resolverPersonasPorCargo(conexion, { cargoId: CARGO, ...participante }, context);
  return capturado[0];
};

test("ámbito unit_exact: acota a la unidad ESCRITA en el participante", async () => {
  const { sql, params } = await ambitoDe({ unitScopeType: "unit_exact", unitId: UNIDAD });
  assert.match(sql, /AND up\.unit_id = \?/);
  assert.deepEqual(params, [CARGO, UNIDAD], "el cargo va primero: es el de la consulta base");
});

test("ámbito context_exact: MISMO filtro, pero la unidad sale del documento", async () => {
  // Es la única diferencia entre los dos, y por eso comparten rama: lo que cambia es de dónde viene
  // la unidad, no qué se filtra.
  const { sql, params } = await ambitoDe({ unitScopeType: "context_exact" }, { scope_unit_id: UNIDAD });
  assert.match(sql, /AND up\.unit_id = \?/);
  assert.deepEqual(params, [CARGO, UNIDAD]);
});

test("ámbito all_units: no acota nada, y por eso NO lleva segundo parámetro", async () => {
  const { sql, params } = await ambitoDe({ unitScopeType: "all_units" });
  assert.doesNotMatch(sql, /AND up\.unit_id = \?/);
  assert.deepEqual(params, [CARGO]);
});

test("un ámbito que exige unidad y no la tiene NO consulta: devuelve vacío", async () => {
  // Sin esta guarda el `?` del filtro se quedaría sin parámetro y hoy `bindParams` lanzaría
  // (defecto 1.5) en vez de resolver de más.
  const conexion = { async query() { throw new Error("no debe consultar"); } };
  for (const ambito of ["unit_exact", "context_exact"]) {
    assert.deepEqual(
      await resolverPersonasPorCargo(conexion, { cargoId: CARGO, unitScopeType: ambito }, null),
      []
    );
  }
});

test("el ámbito por TIPO filtra por el tipo de la unidad, y sin tipo no consulta", async () => {
  // «Los directores de Escuela»: el cargo en todas las unidades de ese tipo. Volvió en el frente 25.
  const { sql, params } = await ambitoDe({ unitScopeType: "unit_type", unitTypeId: 4 });
  assert.match(sql, /AND u\.unit_type_id = \?/);
  assert.doesNotMatch(sql, /up\.unit_id = \?/, "por tipo no acota a una unidad");
  assert.deepEqual(params, [CARGO, 4]);

  // Sin tipo NO se degrada a «todas las unidades»: convocar de más es peor que no convocar.
  const conexion = { async query() { throw new Error("no debe consultar"); } };
  assert.deepEqual(
    await resolverPersonasPorCargo(conexion, { cargoId: CARGO, unitScopeType: "unit_type" }, null),
    []
  );
});

test("los tres ámbitos RETIRADOS no producen filtro de unidad", async () => {
  // `unit_subtree`, `context_subtree` y `context_ancestor_type` salieron del vocabulario (§10 del
  // plan): la base rechaza la fila. Si alguno reviviera con su rama, el filtro reaparecería aquí.
  // Hoy caen al camino sin acotar, que es lo que hace un valor que nadie interpreta.
  for (const retirado of ["unit_subtree", "context_subtree", "context_ancestor_type"]) {
    const { sql, params } = await ambitoDe({ unitScopeType: retirado, unitId: UNIDAD, unitTypeId: 4 });
    assert.doesNotMatch(sql, /WITH RECURSIVE/, `${retirado} no debe traer su CTE de vuelta`);
    assert.doesNotMatch(sql, /unit_type_id/, `${retirado} no debe filtrar por tipo de unidad`);
    assert.deepEqual(params, [CARGO], `${retirado}: solo el cargo`);
  }
});

// --- La jefatura de la unidad N niveles arriba (D-19, F25.P5.T5) --------------------------------

const subidaDe = async (participante, contexto = CONTEXTO) => {
  const llamadas = [];
  const conexion = {
    async query(sql, params) {
      llamadas.push({ sql, params });
      return [[{ person_id: 14 }]];
    },
  };
  const personas = await resolverParticipante(
    conexion, { resolverType: "ancestor_unit_head", ...participante }, contexto
  );
  return { personas, llamadas };
};

test("la jefatura superior sube desde la unidad del documento, por una relacion y a un nivel exacto", async () => {
  const { personas, llamadas } = await subidaDe({ relationTypeId: 1, niveles: 2 });
  assert.deepEqual(personas, [14]);
  assert.equal(llamadas.length, 1);
  const { sql, params } = llamadas[0];
  // unidad del documento, relacion (ancla y paso recursivo), tope de la subida, nivel pedido.
  assert.deepEqual(params, [CONTEXTO.scope_unit_id, 1, 1, 2, 2]);
  // El arbol VIGENTE y el puesto que rige: el organigrama tiene historia.
  assert.match(sql, /FROM unit_arbol_vigente ur/);
  assert.doesNotMatch(sql, /unit_relations/);
  assert.match(sql, /puesto_rige\(up\.id\)/);
  assert.match(sql, /up\.is_unit_head = 1/);
  // Exactamente el nivel N: una persona, no la cadena.
  assert.match(sql, /WHERE a\.nivel = \?/);
  assert.match(sql, /WHERE a\.nivel < \?/);
  // Regla del frente 26: UNION, y CYCLE porque arrastra el nivel.
  assert.doesNotMatch(sql, /UNION ALL/);
  assert.match(sql, /CYCLE unit_id SET en_ciclo USING camino/);
  assert.match(sql, /NOT a\.en_ciclo/);
});

test("la jefatura superior sin unidad, sin relacion o sin niveles NO consulta: devuelve vacio", async () => {
  const conexion = { async query() { throw new Error("no debe consultar"); } };
  const casos = [
    [{ relationTypeId: 1, niveles: 1 }, { ...CONTEXTO, scope_unit_id: null }],
    [{ relationTypeId: null, niveles: 1 }, CONTEXTO],
    [{ relationTypeId: 1, niveles: null }, CONTEXTO],
    [{ relationTypeId: 1, niveles: 0 }, CONTEXTO],
  ];
  for (const [participante, contexto] of casos) {
    assert.deepEqual(
      await resolverParticipante(conexion, { resolverType: "ancestor_unit_head", ...participante }, contexto),
      []
    );
  }
});

test("la jefatura superior no mira cargo ni ambito aunque la fila los trajera", async () => {
  const { llamadas } = await subidaDe({
    relationTypeId: 1, niveles: 1, cargoId: 7, unitId: 8, unitScopeType: "unit_exact",
  });
  assert.deepEqual(llamadas[0].params, [CONTEXTO.scope_unit_id, 1, 1, 1, 1]);
  assert.doesNotMatch(llamadas[0].sql, /cargo_id/);
});

// --- Desde qué puesto se convoca (F36.P6.T1) ----------------------------------------------------
//
// El turno anota el puesto por el que el participante encontró a la persona, y sólo si fue UNO. Es
// lo que deja colgar el proceso del puesto correcto cuando la persona ocupa varios.

const conFilas = (filas) => {
  const llamadas = [];
  return {
    llamadas,
    async query(sql, params) {
      llamadas.push({ sql: String(sql).replace(/\s+/g, " ").trim(), params });
      return [filas];
    },
  };
};

test("el cargo y la jefatura superior devuelven a la persona CON el puesto por el que se la encontró", async () => {
  const fila = [{ person_id: 14, puesto_id: 301, puestos: 1 }];
  assert.deepEqual(
    await resolverConvocados(conFilas(fila), { resolverType: "cargo_in_scope", cargoId: CARGO, unitScopeType: "all_units" }, CONTEXTO),
    [{ personaId: 14, puestoId: 301 }]
  );
  const jefatura = conFilas(fila);
  assert.deepEqual(
    await resolverConvocados(jefatura, { resolverType: "ancestor_unit_head", relationTypeId: 1, niveles: 1 }, CONTEXTO),
    [{ personaId: 14, puestoId: 301 }]
  );
  // Una fila por persona: el puesto se agrega, no multiplica a la persona.
  assert.match(jefatura.llamadas[0].sql, /SELECT pa\.person_id, MIN\(up\.id\) AS puesto_id, COUNT\(DISTINCT up\.id\) AS puestos/);
  assert.match(jefatura.llamadas[0].sql, /GROUP BY pa\.person_id/);
});

test("si a la persona la encuentran DOS puestos no se elige uno: el turno va sin puesto", async () => {
  const convocados = await resolverConvocados(
    conFilas([{ person_id: 14, puesto_id: 301, puestos: 2 }]),
    { resolverType: "cargo_in_scope", cargoId: CARGO, unitScopeType: "all_units" },
    CONTEXTO
  );
  assert.deepEqual(convocados, [{ personaId: 14, puestoId: null }]);
});

test("al responsable del entregable y a la persona concreta no se las encuentra por un puesto", async () => {
  assert.deepEqual(
    await resolverConvocados(null, { resolverType: "task_assignee" }, CONTEXTO),
    [{ personaId: CONTEXTO.task_item_assigned_person_id, puestoId: null }]
  );
  assert.deepEqual(
    await resolverConvocados(null, { resolverType: "specific_person", personaId: 77 }, CONTEXTO),
    [{ personaId: 77, puestoId: null }]
  );
});

test("el paso completo lleva el puesto hasta el turno, y el aparcado va sin persona ni puesto", async () => {
  const paso = { participantes: [{ id: 5, resolverType: "ancestor_unit_head", relationTypeId: 1, niveles: 1 }] };
  assert.deepEqual(
    await resolverPasoCompleto(conFilas([{ person_id: 14, puesto_id: 301, puestos: 1 }]), paso, CONTEXTO),
    [{ participanteId: 5, personaId: 14, puestoId: 301, manual: 0 }]
  );
  assert.deepEqual(
    await resolverPasoCompleto(conFilas([]), paso, CONTEXTO),
    [{ participanteId: 5, personaId: null, puestoId: null, manual: 1 }]
  );
});

test("la reparación pone al día el puesto de un turno que ya era de esa persona, sin reabrirlo", async () => {
  const escrituras = [];
  const conexion = {
    async query(sql, params) {
      const texto = String(sql).replace(/\s+/g, " ").trim();
      if (texto.startsWith("SELECT t.id, t.participante_id")) {
        // Un turno abierto antes de que la columna existiera: de la persona 14, sin puesto.
        return [[{ id: 900, participante_id: 5, persona_id: 14, puesto_id: null, respondido: null }]];
      }
      if (texto.startsWith("WITH RECURSIVE arriba")) return [[{ person_id: 14, puesto_id: 301, puestos: 1 }]];
      escrituras.push({ sql: texto, params });
      return [{ insertId: 1 }];
    },
  };
  await repararTurnos(conexion, {
    recorridoId: 1, accion: "entrega", context: CONTEXTO,
    pasos: [{ participantes: [{ id: 5, resolverType: "ancestor_unit_head", relationTypeId: 1, niveles: 1 }] }],
  });
  assert.equal(escrituras.length, 1, "sólo se anota el puesto: ni se reabre ni se borra");
  assert.equal(escrituras[0].sql, "UPDATE turnos SET puesto_id = ? WHERE id = ?");
  assert.deepEqual(escrituras[0].params, [301, 900]);
});
