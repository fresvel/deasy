// TRAZAR EL RECORRIDO AL INICIAR (F36.P8.T12): las reglas y su orden, y que el camino es el del
// encargo —materializar, abrir el recorrido, iniciar el turno— en UNA transacción. Las piezas se
// inyectan: lo que se prueba aquí es el orden y las decisiones; la escritura la cubre el flujo de
// caracterización `…_trazar_recorrido_al_iniciar`.
import test from "node:test";
import assert from "node:assert/strict";

import { comprobarQuePuedeTrazar, FRASES_DEL_TRAZADO, trazarRecorridoAlIniciar } from "./trazarRecorrido.js";

const ENTREGABLE = Object.freeze({
  task_item_id: 16, assigned_person_id: 29, process_definition_id: 8802, recorrido: "libre", recorrido_por_trazar: true,
});

const conFalsos = (extra = {}) => {
  const llamadas = [];
  const anota = (nombre, valor) => async (...args) => { llamadas.push([nombre, ...args.slice(1)]); return valor; };
  return {
    llamadas,
    deps: {
      transaccion: async (trabajo) => trabajo({ falsa: true }),
      leerEntregable: anota("leer", { ...ENTREGABLE }),
      materializar: anota("materializar", { fillSteps: 1, signatureSteps: 1 }),
      ultimaVersion: anota("version", { document_version_id: 160 }),
      abrirRecorrido: anota("abrir", 900),
      turnoQueToca: anota("turno", { turno_id: 28 }),
      operarTurno: anota("operar", { turnoId: 28 }),
      ...extra,
    },
  };
};

const FLOW = { entrega: [{ person_id: 29 }], firma: [{ signers: [{ person_id: 24 }] }] };

test("las comprobaciones, en orden: no existe (404), no es suyo (403), no le falta (409)", () => {
  assert.throws(() => comprobarQuePuedeTrazar({ entregable: null, userId: 29 }), { statusCode: 404 });
  assert.throws(
    () => comprobarQuePuedeTrazar({ entregable: ENTREGABLE, userId: 29, definitionId: 1 }),
    { statusCode: 404 },
    "un entregable de otra configuración no existe en ésta",
  );
  assert.throws(() => comprobarQuePuedeTrazar({ entregable: ENTREGABLE, userId: 30 }), {
    statusCode: 403, message: FRASES_DEL_TRAZADO.noEsTuyo,
  });
  // El 403 va antes que el 409: a quien no responde de él no se le dice cómo está.
  assert.throws(
    () => comprobarQuePuedeTrazar({ entregable: { ...ENTREGABLE, recorrido_por_trazar: false }, userId: 30 }),
    { statusCode: 403 },
  );
  assert.throws(
    () => comprobarQuePuedeTrazar({ entregable: { ...ENTREGABLE, recorrido_por_trazar: false }, userId: 29 }),
    { statusCode: 409, message: FRASES_DEL_TRAZADO.yaTrazado },
  );
  assert.throws(
    () => comprobarQuePuedeTrazar({ entregable: { ...ENTREGABLE, recorrido: "fijo", recorrido_por_trazar: false }, userId: 29 }),
    { statusCode: 409, message: FRASES_DEL_TRAZADO.esFijo },
  );
  assert.doesNotThrow(() => comprobarQuePuedeTrazar({ entregable: ENTREGABLE, userId: 29, definitionId: 8802 }));
});

test("traza por el camino del encargo y, si el primer paso es suyo, lo inicia", async () => {
  const { llamadas, deps } = conFalsos();
  const r = await trazarRecorridoAlIniciar({ userId: 29, definitionId: 8802, taskItemId: 16, flow: FLOW }, deps);
  assert.deepEqual(llamadas.map(([n]) => n), ["leer", "materializar", "version", "abrir", "turno", "operar"]);
  assert.deepEqual(llamadas[1][1], { taskItemId: 16, flow: FLOW });
  assert.deepEqual(llamadas[4].slice(1), [160, "entrega", 29]);
  assert.equal(llamadas[5][1].action, "start");
  assert.equal(llamadas[5][1].turnoId, 28);
  assert.deepEqual(r, { task_item_id: 16, document_version_id: 160, pasos_entrega: 1, pasos_firma: 1, turno_iniciado: 28 });
});

test("si el primer paso lo elabora otra persona, se traza pero no se inicia: el turno la espera", async () => {
  const { llamadas, deps } = conFalsos({ turnoQueToca: async () => null });
  const r = await trazarRecorridoAlIniciar({ userId: 29, definitionId: 8802, taskItemId: 16, flow: FLOW }, deps);
  assert.ok(!llamadas.some(([n]) => n === "operar"));
  assert.equal(r.turno_iniciado, null);
});

test("sin quién lo elabora no se inicia (400), y no se abre nada", async () => {
  const { llamadas, deps } = conFalsos({ materializar: async () => ({ fillSteps: 0, signatureSteps: 0 }) });
  await assert.rejects(
    trazarRecorridoAlIniciar({ userId: 29, definitionId: 8802, taskItemId: 16, flow: null }, deps),
    { statusCode: 400, message: FRASES_DEL_TRAZADO.sinRecorrido },
  );
  assert.ok(!llamadas.some(([n]) => n === "abrir" || n === "operar"));
});

test("las comprobaciones van antes de escribir nada", async () => {
  const { llamadas, deps } = conFalsos();
  await assert.rejects(trazarRecorridoAlIniciar({ userId: 30, definitionId: 8802, taskItemId: 16, flow: FLOW }, deps), { statusCode: 403 });
  assert.deepEqual(llamadas.map(([n]) => n), ["leer"]);
});
