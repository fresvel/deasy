import { test } from "node:test";
import assert from "node:assert/strict";
import VencimientosDeVersiones, { retirarVersionesVencidas } from "./VencimientosDeVersiones.js";

const poolQueDevuelve = (filas) => {
  const llamadas = [];
  return {
    llamadas,
    async query(sql) {
      llamadas.push(String(sql).replace(/\s+/g, " ").trim());
      return [filas];
    },
  };
};

const registroMudo = () => {
  const lineas = { log: [], error: [] };
  return { lineas, log: (t) => lineas.log.push(t), error: (t) => lineas.error.push(t) };
};

test("retira sólo lo que sigue vigente con el último día ya pasado, y no toca la fecha", async () => {
  const pool = poolQueDevuelve([]);
  assert.deepEqual(await retirarVersionesVencidas(pool), []);
  assert.equal(pool.llamadas.length, 1);
  const [sql] = pool.llamadas;
  assert.match(sql, /UPDATE process_definition_versions SET status = 'retired' WHERE status = 'active'/);
  // El último día todavía rige: anterior a hoy, no «hasta hoy».
  assert.match(sql, /effective_to IS NOT NULL AND effective_to < CURRENT_DATE/);
  assert.doesNotMatch(sql, /effective_to <= CURRENT_DATE/);
  assert.doesNotMatch(sql, /SET[^W]*effective_to =/, "la fecha de fin es la que se eligió al retirar");
});

test("una vuelta sin nada vencido no dice nada; con algo, una línea por versión", async () => {
  const callado = registroMudo();
  await new VencimientosDeVersiones({ pool: poolQueDevuelve([]), registro: callado }).unaVuelta();
  assert.deepEqual(callado.lineas.log, []);

  const registro = registroMudo();
  const filas = [{ id: 7, linea_id: 3, definition_version: "1.2.0", effective_to: "2026-12-20" }];
  const retiradas = await new VencimientosDeVersiones({ pool: poolQueDevuelve(filas), registro }).unaVuelta();
  assert.deepEqual(retiradas, filas);
  assert.match(registro.lineas.log[0], /línea 3: la versión 1\.2\.0 regía hasta el 2026-12-20 y queda retirada/);
});

test("un fallo de la vuelta no tumba la tarea, e iniciar dos veces no arranca dos temporizadores", async () => {
  const registro = registroMudo();
  const pool = { async query() { throw new Error("conexión caída"); } };
  const tarea = new VencimientosDeVersiones({ pool, registro, cadaMs: 3_600_000 });
  tarea.iniciar();
  const primero = tarea.reloj;
  tarea.iniciar();
  assert.equal(tarea.reloj, primero);
  await new Promise((resolver) => setImmediate(resolver));
  assert.ok(tarea.reloj, "el temporizador sigue vivo tras el fallo");
  assert.match(registro.lineas.error[0], /la vuelta falló: conexión caída/);
  tarea.detener();
  assert.equal(tarea.reloj, null);
});
