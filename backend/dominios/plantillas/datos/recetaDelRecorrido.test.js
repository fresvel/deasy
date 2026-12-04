// La CONVERSION de la receta vieja a la nueva. Es lo unico de ese modulo que piensa: el resto es
// `DELETE` + `INSERT`. Y lo que se vigila es justo donde el modelo cambia de forma.
import test from "node:test";
import assert from "node:assert/strict";

import {
  participantesDeUnPasoDeEntrega,
  participantesDeUnPasoDeFirma,
  reemplazarReceta,
  resolverReceta,
} from "./recetaDelRecorrido.js";

const ctx = "prueba";

test("entrega: un paso da UN participante, y el hueco es nulo", () => {
  // El constructor de entrega es una lista plana de personas y cada una es un paso; no hay varios.
  // Y el ambito y la unidad que traiga la entrada NO se guardan: el paso no es por cargo.
  const partes = participantesDeUnPasoDeEntrega(
    { resolverType: "task_assignee", unitScopeType: "unit_exact", unitId: 8 }, ctx
  );
  assert.equal(partes.length, 1);
  assert.deepEqual(partes[0], {
    orden: 1, resolverType: "task_assignee", personaId: null, cargoId: null,
    unitScopeType: null, unitId: null, unitTypeId: null,
    relationTypeId: null, niveles: null, slot: null,
  });
});

test("la jefatura N niveles arriba lleva tipo de relacion y niveles, en entrega y en firma", () => {
  // D-19: no lleva cargo, ni unidad, ni tipo de unidad, ni ambito.
  const [entrega] = participantesDeUnPasoDeEntrega(
    { resolverType: "ancestor_unit_head", relationTypeId: 1, niveles: 2 }, ctx
  );
  assert.equal(entrega.resolverType, "ancestor_unit_head");
  assert.equal(entrega.relationTypeId, 1);
  assert.equal(entrega.niveles, 2);
  assert.equal(entrega.cargoId, null);
  assert.equal(entrega.unitId, null);
  assert.equal(entrega.unitScopeType, null);

  // Y en la otra convencion de nombres, que es la del firmante.
  const [firma] = participantesDeUnPasoDeFirma(
    { signers: [{ type: "ancestor_unit_head", relation_type_id: 1, niveles: 1 }] }, ctx
  );
  assert.equal(firma.resolverType, "ancestor_unit_head");
  assert.equal(firma.relationTypeId, 1);
  assert.equal(firma.niveles, 1);
  assert.equal(firma.unitScopeType, null);
});

test("el ambito por TIPO de unidad se acepta y lleva su tipo, en entrega y en firma", () => {
  // Era el 400 del frente 25: la pantalla ofrecia «En un tipo de unidad…» y este convertidor lo
  // rechazaba con «no esta en el vocabulario», porque no habia columna donde dejar el tipo.
  const [entrega] = participantesDeUnPasoDeEntrega(
    { resolverType: "cargo_in_scope", cargoId: 3, unitScopeType: "unit_type", unitTypeId: 4 }, ctx
  );
  assert.equal(entrega.unitScopeType, "unit_type");
  assert.equal(entrega.unitTypeId, 4);
  assert.equal(entrega.unitId, null);

  const [firma] = participantesDeUnPasoDeFirma(
    { signers: [{ type: "cargo_in_scope", cargo_id: 3, unit_scope_type: "unit_type", unit_type_id: 4 }] }, ctx
  );
  assert.equal(firma.unitScopeType, "unit_type");
  assert.equal(firma.unitTypeId, 4);
});

test("entrega: se aceptan las DOS convenciones de nombre", () => {
  // El editor entrega camelCase y el constructor de runtime snake_case: son dos escritores reales.
  const camel = participantesDeUnPasoDeEntrega(
    { resolverType: "cargo_in_scope", cargoId: 3, unitScopeType: "all_units" }, ctx
  );
  const snake = participantesDeUnPasoDeEntrega(
    { type: "cargo_in_scope", cargo_id: 3, unit_scope_type: "all_units" }, ctx
  );
  assert.deepEqual(camel, snake);
});

test("firma: el JSONB `signers` se convierte en N participantes, en orden", () => {
  const partes = participantesDeUnPasoDeFirma({
    slot: "firma_1",
    signers: [
      { type: "cargo_in_scope", cargo_id: 7, unit_scope_type: "context_exact" },
      { type: "specific_person", person_id: 42, unit_scope_type: "unit_exact", unit_id: 2 },
    ],
  }, ctx);

  assert.equal(partes.length, 2);
  assert.deepEqual(partes.map((p) => p.orden), [1, 2]);
  assert.equal(partes[0].cargoId, 7);
  assert.equal(partes[0].unitScopeType, "context_exact");
  assert.equal(partes[1].personaId, 42);
  // La persona concreta no lleva ambito ni unidad, aunque la entrada los traiga.
  assert.equal(partes[1].unitScopeType, null);
  assert.equal(partes[1].unitId, null);
});

test("firma: CADA firmante recibe su propio hueco — es el fallo que esto cierra", () => {
  // Con N firmantes y un solo `slot`, el paso imprimia el token del primero y los demas no tenian
  // marca en el papel: el firmador lanzaba `Token marker not found in PDF`.
  const partes = participantesDeUnPasoDeFirma({
    slot: "firma_2",
    signers: [{ type: "specific_person", person_id: 1 }, { type: "specific_person", person_id: 2 },
              { type: "specific_person", person_id: 3 }],
  }, ctx);
  const huecos = partes.map((p) => p.slot);
  assert.deepEqual(huecos, ["firma_2", "firma_2_2", "firma_2_3"]);
  assert.equal(new Set(huecos).size, 3, "tres firmantes, tres huecos distintos");
});

test("firma: un paso LEGADO sin lista se lee como UN firmante con las columnas del paso", () => {
  const partes = participantesDeUnPasoDeFirma({
    slot: "firma_1", resolverType: "cargo_in_scope", requiredCargoId: 5,
    unitScopeType: "context_exact", signers: [],
  }, ctx);
  assert.equal(partes.length, 1);
  assert.equal(partes[0].cargoId, 5);
});

test("un valor de vocabulario retirado NO se traduce en silencio: revienta y dice cual", () => {
  // Traducirlo a algo legal seria falsear la receta. Ningun productor vivo puede emitirlos, asi que
  // si esto salta, lo que hace falta saber es QUE valor y DE DONDE viene.
  assert.throws(
    () => participantesDeUnPasoDeEntrega({ resolverType: "document_owner" }, "edicion 7, paso 1"),
    (e) => /document_owner/.test(e.message) && /edicion 7, paso 1/.test(e.message)
  );
  assert.throws(
    () => participantesDeUnPasoDeEntrega(
      { resolverType: "cargo_in_scope", cargoId: 3, unitScopeType: "unit_subtree" }, "edicion 7, paso 1"
    ),
    (e) => /unit_subtree/.test(e.message)
  );
});

test("reemplazarReceta borra lo de ESA accion y ese origen, no lo demas", async () => {
  const consultas = [];
  const conexion = {
    async query(sql, params = []) {
      consultas.push({ sql: sql.replace(/\s+/g, " ").trim(), params });
      return [{ insertId: 10 }];
    },
  };
  await reemplazarReceta(conexion, {
    origen: "edicion", origenId: 4, accion: "firma",
    pasos: [{ orden: 1, code: "firma_1", nombre: "Firma 1", participantes: [
      { orden: 1, resolverType: "cargo_in_scope", personaId: null, cargoId: 9,
        unitScopeType: "context_exact", unitId: null, slot: "firma_1" },
    ] }],
  });

  assert.match(consultas[0].sql, /DELETE FROM pasos_declarados WHERE edicion_id = \? AND accion = \?/);
  assert.deepEqual(consultas[0].params, [4, "firma"]);
  assert.match(consultas[1].sql, /INSERT INTO pasos_declarados \(accion, edicion_id, orden, code, nombre\)/);
  assert.match(consultas[2].sql, /INSERT INTO participantes_declarados/);
});

test("un origen desconocido no se cuela", async () => {
  await assert.rejects(
    () => reemplazarReceta({}, { origen: "loquesea", origenId: 1, accion: "firma", pasos: [] }),
    /origen desconocido/
  );
});

test("sin cargo no hay ambito: los tres resolutores lo guardan vacio, en entrega y en firma", () => {
  // F25.P5.T7. Antes caia un relleno, `unit_exact` en entrega y `context_exact` en firma: la misma
  // clase de participante quedaba escrita de dos formas y ninguna cambiaba a quien le tocaba.
  const sinCargo = [
    { type: "task_assignee" },
    { type: "specific_person", person_id: 3 },
    { type: "ancestor_unit_head", relation_type_id: 1, niveles: 1 },
  ];
  for (const paso of sinCargo) {
    // Aunque la entrada traiga ambito, unidad o tipo de una eleccion anterior del formulario.
    const conResto = { ...paso, unit_scope_type: "unit_exact", unit_id: 8, unit_type_id: 4 };
    for (const entrada of [paso, conResto]) {
      const [entrega] = participantesDeUnPasoDeEntrega(entrada, ctx);
      const [firma] = participantesDeUnPasoDeFirma({ signers: [entrada] }, ctx);
      for (const parte of [entrega, firma]) {
        assert.equal(parte.unitScopeType, null, `${paso.type}: el ambito va vacio`);
        assert.equal(parte.unitId, null, `${paso.type}: la unidad va vacia`);
        assert.equal(parte.unitTypeId, null, `${paso.type}: el tipo de unidad va vacio`);
      }
    }
  }
});

test("un paso por cargo SIN ambito se rechaza aqui, no se le adivina uno", () => {
  assert.throws(
    () => participantesDeUnPasoDeEntrega({ type: "cargo_in_scope", cargo_id: 3 }, "edicion 7, paso 1"),
    (e) => /unit_scope_type/.test(e.message) && /edicion 7, paso 1/.test(e.message)
  );
  assert.throws(
    () => participantesDeUnPasoDeFirma({ signers: [{ type: "cargo_in_scope", cargo_id: 3 }] }, "edicion 7, paso 2"),
    (e) => /unit_scope_type/.test(e.message) && /firmante 1/.test(e.message)
  );
});

/* ── LA RESOLUCION POR ESCALONES ──────────────────────────────────────────────────────────────
   Vino de `services/admin/generation/queries.test.js`, que murio con su sujeto: ahi habia DOS
   funciones de resolucion --una por mitad, 44 lineas identicas de 50-- y aqui hay una para los dos
   lados.

   Lo que se vigila no es «que columna esta rellena» sino el ORDEN: si el entregable tiene receta
   propia manda, y la de la edicion NI SE PREGUNTA. La conexion falsa interpreta el SQL --por que
   origen filtra-- en vez de devolver respuestas pregrabadas: asi, cambiar la consulta tira el test. */

const ENTREGABLE = 300;
const EDICION = 7;

const filaDePaso = ({ id = 1, orden = 1, participante = 10 }) => ({
  id, orden, code: null, nombre: null,
  participante_id: participante, participante_orden: 1,
  resolver_type: "task_assignee", persona_id: null, cargo_id: null,
  unit_scope_type: null, unit_id: null, slot: null,
});

const conexionDeReceta = ({ delEntregable = [], deLaEdicion = [] } = {}) => {
  const consultas = [];
  return {
    consultas,
    async query(sql, params = []) {
      consultas.push({ sql: sql.replace(/\s+/g, " ").trim(), params });
      if (/p\.task_item_id = \?/.test(sql)) return [delEntregable];
      if (/p\.edicion_id = \?/.test(sql)) return [deLaEdicion];
      throw new Error(`consulta no reconocida: ${sql}`);
    },
  };
};

test("resolverReceta: con receta del ENTREGABLE gana esa, y no se pregunta nada mas", async () => {
  const cx = conexionDeReceta({ delEntregable: [filaDePaso({ id: 1 })], deLaEdicion: [filaDePaso({ id: 9 })] });
  const r = await resolverReceta(cx, { accion: "entrega", taskItemId: ENTREGABLE, edicionId: EDICION });
  assert.equal(r.origen, "entregable");
  assert.deepEqual(r.pasos.map((p) => p.id), [1]);
  assert.equal(cx.consultas.length, 1, "una consulta: el segundo escalon ni se pregunta");
});

test("resolverReceta: sin receta del entregable gana la de su EDICION", async () => {
  const cx = conexionDeReceta({ deLaEdicion: [filaDePaso({ id: 9 })] });
  const r = await resolverReceta(cx, { accion: "firma", taskItemId: ENTREGABLE, edicionId: EDICION });
  assert.equal(r.origen, "edicion");
  assert.deepEqual(r.pasos.map((p) => p.id), [9]);
  assert.equal(cx.consultas.length, 2, "dos escalones, dos consultas: ni una mas");
});

test("resolverReceta: sin edicion solo hay primer escalon", async () => {
  // Quien llama no encontro plantilla para el entregable: no hay edicion a la que subir.
  const cx = conexionDeReceta({});
  const r = await resolverReceta(cx, { accion: "entrega", taskItemId: ENTREGABLE, edicionId: null });
  assert.deepEqual(r, { origen: null, pasos: [] });
  assert.equal(cx.consultas.length, 1);
});

test("resolverReceta: sin receta en ninguno de los dos escalones, no hay origen", async () => {
  const cx = conexionDeReceta({});
  const r = await resolverReceta(cx, { accion: "firma", taskItemId: ENTREGABLE, edicionId: EDICION });
  assert.deepEqual(r, { origen: null, pasos: [] });
});

test("las filas planas se agrupan en pasos con SUS participantes, conservando los dos ordenes", async () => {
  // Es lo que sustituye al JSONB: un paso con tres firmantes llega como tres filas.
  const cx = conexionDeReceta({ delEntregable: [
    { ...filaDePaso({ id: 5, orden: 1, participante: 50 }), participante_orden: 1 },
    { ...filaDePaso({ id: 5, orden: 1, participante: 51 }), participante_orden: 2 },
    { ...filaDePaso({ id: 6, orden: 2, participante: 60 }), participante_orden: 1 },
  ] });
  const r = await resolverReceta(cx, { accion: "firma", taskItemId: ENTREGABLE, edicionId: EDICION });
  assert.equal(r.pasos.length, 2, "dos pasos, no tres filas");
  assert.deepEqual(r.pasos[0].participantes.map((p) => p.orden), [1, 2]);
  assert.equal(r.pasos[1].participantes.length, 1);
});

test("resolverReceta: el segundo escalon pregunta por la EDICION recibida, sin pasar por el vinculo", async () => {
  // D-40: un entregable de plantilla personal no tiene vinculo. La edicion llega ya resuelta de la
  // vista `plantilla_del_entregable`, asi que aqui no puede quedar ni una lectura de `vinculos`.
  const cx = conexionDeReceta({ deLaEdicion: [filaDePaso({ id: 9 })] });
  await resolverReceta(cx, { accion: "firma", taskItemId: ENTREGABLE, edicionId: EDICION });
  assert.deepEqual(cx.consultas[1].params, [EDICION, "firma"]);
  for (const { sql } of cx.consultas) {
    assert.doesNotMatch(sql, /vinculos/);
  }
});
