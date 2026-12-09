// Retirar una línea en una sola operación (frente 25, fase 8 — F25.P8.T2).
//
// QUÉ FIJA. A mano no se podía: poner la fecha de fin a la línea lo rechaza la base mientras una
// versión suya siga sin fin, y el CRUD no deja cerrar una versión vigente. `POST
// /admin/sql/lineas/:id/retirar` hace los tres pasos en el único orden que pasa los disparadores:
// descarta el borrador, retira la versión que rige y pone la fecha de fin a la línea.
//
//   línea 9401   v1.0.0 vigente (desde 2020-01-01)  -> edición 9411
//                v1.1.0 borrador                    -> edición 9411
//   línea 9402   v1.0.0 vigente, v1.1.0 borrador    -> edición 9411   (la que se retira A FUTURO)
//
// CON UN DÍA FUTURO (D-46, F36.P6.T3) la línea y su versión siguen rigiendo hasta ese día, y la
// versión se retira sola cuando ha pasado: lo hace `retirarVersionesVencidas`, que aquí se llama
// a mano después de mover las fechas al pasado (la prueba no puede esperar un mes).
//
// Va el último (un `z` más que nadie): borra una versión y mueve fechas. Monta lo suyo por SQL y lo
// limpia al terminar, como `dos_versiones`.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { get, post } from "../lib/http.mjs";
import { tokenFor } from "../lib/auth.mjs";
import { waitForReady } from "../lib/readiness.mjs";
import { query, closeDb } from "../lib/db.mjs";
import { matchSnapshot } from "../lib/snapshot.mjs";
import { closePostgresPool, conTransaccion } from "../../../config/postgres.js";
import { retirarVersionesVencidas } from "../../../services/admin/processes/VencimientosDeVersiones.js";

const SUITE = "retirar_linea";
const PROCESO = "(SELECT id FROM processes ORDER BY id LIMIT 1)";
const PERMANENTE = "(SELECT id FROM term_types WHERE code = 'PERM')";
const LIMPIEZA = `
  DELETE FROM process_definition_versions WHERE linea_id IN (9401, 9402);
  DELETE FROM lineas WHERE id IN (9401, 9402);
  DELETE FROM ediciones WHERE catalogo_documental_id = 9410;
  DELETE FROM catalogo_documental WHERE id = 9410;
`;
const ESCENARIO = `
  INSERT INTO catalogo_documental (id, code, display_name) VALUES (9410, 'retirar-linea-informe', 'Informe de prueba');
  INSERT INTO ediciones (id, catalogo_documental_id, storage_version, lifecycle_state, base_object_prefix, available_formats)
  VALUES (9411, 9410, '1.0.0', 'published', 'pruebas/retirar-linea/1.0.0/', '{}');
  INSERT INTO lineas (id, process_id, nombre, unit_naturaleza, effective_from)
  VALUES (9401, ${PROCESO}, 'Retirar línea · prueba', 'jerarquica', DATE '2020-01-01');
  INSERT INTO process_definition_versions (id, linea_id, definition_version, status, effective_from) VALUES
    (9431, 9401, '1.0.0', 'draft', DATE '2020-01-01'),
    (9432, 9401, '1.1.0', 'draft', DATE '2020-01-01');
  INSERT INTO process_definition_period_types (process_definition_id, term_type_id)
  SELECT id, ${PERMANENTE} FROM process_definition_versions WHERE id IN (9431, 9432);
  INSERT INTO vinculos (id, process_definition_id, edicion_id, emision, recorrido) VALUES
    (9441, 9431, 9411, 'multiple', 'libre'),
    (9442, 9432, 9411, 'multiple', 'libre');
  UPDATE process_definition_versions SET status = 'active' WHERE id = 9431;
  INSERT INTO lineas (id, process_id, nombre, unit_naturaleza, effective_from)
  VALUES (9402, ${PROCESO}, 'Retirar línea a futuro · prueba', 'colegiado', DATE '2020-01-01');
  INSERT INTO process_definition_versions (id, linea_id, definition_version, status, effective_from) VALUES
    (9433, 9402, '1.0.0', 'draft', DATE '2020-01-01'),
    (9434, 9402, '1.1.0', 'draft', DATE '2020-01-01');
  INSERT INTO process_definition_period_types (process_definition_id, term_type_id)
  SELECT id, ${PERMANENTE} FROM process_definition_versions WHERE id IN (9433, 9434);
  INSERT INTO vinculos (id, process_definition_id, edicion_id, emision, recorrido) VALUES
    (9443, 9433, 9411, 'multiple', 'libre'),
    (9444, 9434, 9411, 'multiple', 'libre');
  UPDATE process_definition_versions SET status = 'active' WHERE id = 9433;
`;

let hoy = "";
let futuro = "";
const filas = query;
const versionesDe = async (lineaId) =>
  (await filas(
    "SELECT id, status, effective_to::text AS hasta FROM process_definition_versions WHERE linea_id = $1 ORDER BY id",
    [lineaId]
  )).map((v) => ({ ...v, id: Number(v.id) }));

before(async () => {
  await waitForReady();
  await query(LIMPIEZA);
  await query(ESCENARIO);
  [{ hoy, futuro }] = await query("SELECT CURRENT_DATE::text AS hoy, (CURRENT_DATE + 30)::text AS futuro");
});
after(async () => {
  await query(LIMPIEZA);
  await closePostgresPool();
  await closeDb();
});

test("a mano no se puede: la base rechaza la fecha de fin mientras haya versiones sin cerrar", async () => {
  await assert.rejects(
    () => query("UPDATE lineas SET effective_to = CURRENT_DATE WHERE id = 9401"),
    /2 versión\(es\) que quedarían fuera de esa vigencia/
  );
});

test("el detalle de la línea dice entre qué días puede dejar de obligar", async () => {
  const token = await tokenFor("admin");
  const res = await get("/admin/sql/lineas/9401/detail", { token });
  assert.equal(res.status, 200);
  // La versión vigente se activó hoy, así que el primer día posible es hoy. No hay último: el día
  // puede ser futuro (D-46). `hoy` es el de la base, para que el modal sepa qué proponer.
  assert.deepEqual(res.body?.retiro, { minimo: hoy, hoy });
});

test("una fecha anterior a la versión que rige se rechaza, y sin fecha también", async () => {
  const token = await tokenFor("admin");
  const antes = await post("/admin/sql/lineas/9401/retirar", { token, body: { hasta: "2020-06-01" } });
  assert.equal(antes.status, 409);
  assert.match(antes.body?.message || "", /no puede dejar de obligar antes del/);
  const sinFecha = await post("/admin/sql/lineas/9401/retirar", { token, body: {} });
  matchSnapshot(SUITE, "sin_fecha", { status: sinFecha.status, body: sinFecha.body });
  assert.equal(sinFecha.status, 409);
});

test("quien no puede editar procesos no retira una línea", async () => {
  const token = await tokenFor("usuario");
  const res = await post("/admin/sql/lineas/9401/retirar", { token, body: { hasta: hoy } });
  assert.equal(res.status, 403);
});

test("retirar hoy: descarta el borrador, retira la vigente y cierra la línea, de una vez", async () => {
  const token = await tokenFor("admin");
  const res = await post("/admin/sql/lineas/9401/retirar", { token, body: { hasta: hoy } });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  const { effective_to: _fecha, ...contrato } = res.body ?? {};
  matchSnapshot(SUITE, "retirada", { status: res.status, body: contrato });
  assert.equal(res.body?.effective_to, hoy);

  const linea = await filas("SELECT effective_to::text AS hasta FROM lineas WHERE id = 9401");
  assert.equal(linea[0].hasta, hoy);
  const versiones = await filas(
    "SELECT id, status, effective_to::text AS hasta FROM process_definition_versions WHERE linea_id = 9401 ORDER BY id"
  );
  assert.deepEqual(versiones.map((v) => ({ ...v, id: Number(v.id) })), [{ id: 9431, status: "retired", hasta: hoy }]);
  const vinculos = await filas("SELECT id FROM vinculos WHERE id IN (9441, 9442) ORDER BY id");
  assert.deepEqual(vinculos.map((v) => Number(v.id)), [9441], "el vínculo del borrador se va con él; el de la retirada queda");
});

test("una línea retirada no se retira otra vez, y su detalle ya no ofrece ventana", async () => {
  const token = await tokenFor("admin");
  const res = await post("/admin/sql/lineas/9401/retirar", { token, body: { hasta: hoy } });
  matchSnapshot(SUITE, "ya_retirada", { status: res.status, body: res.body });
  assert.equal(res.status, 409);
  const detalle = await get("/admin/sql/lineas/9401/detail", { token });
  assert.equal(detalle.body?.retiro, null);
});

// ── Con un día futuro (D-46, F36.P6.T3) ────────────────────────────────────────────────────────

test("retirar a futuro: descarta el borrador y pone la fecha, pero la versión sigue rigiendo", async () => {
  const token = await tokenFor("admin");
  const res = await post("/admin/sql/lineas/9402/retirar", { token, body: { hasta: futuro } });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  const { effective_to: _fecha, ...contrato } = res.body ?? {};
  matchSnapshot(SUITE, "retirada_a_futuro", { status: res.status, body: contrato });
  assert.equal(res.body?.effective_to, futuro);

  const linea = await filas("SELECT effective_to::text AS hasta FROM lineas WHERE id = 9402");
  assert.equal(linea[0].hasta, futuro);
  assert.deepEqual(await versionesDe(9402), [{ id: 9433, status: "active", hasta: futuro }], "sigue vigente, con su último día");
  const vinculos = await filas("SELECT id FROM vinculos WHERE id IN (9443, 9444) ORDER BY id");
  assert.deepEqual(vinculos.map((v) => Number(v.id)), [9443], "el borrador se descarta al pulsar, no ese día");
});

test("hasta ese día la línea sigue en el mapa con su versión vigente, y ya no ofrece retirarla", async () => {
  const token = await tokenFor("admin");
  const detalle = await get("/admin/sql/lineas/9402/detail", { token });
  assert.equal(detalle.status, 200);
  assert.equal(detalle.body?.retiro, null);
  assert.equal(String(detalle.body?.linea?.effective_to || "").slice(0, 10), futuro);
  assert.deepEqual(
    (detalle.body?.versiones ?? []).map((v) => ({ id: Number(v.id), status: v.status })),
    [{ id: 9433, status: "active" }]
  );
  const otraVez = await post("/admin/sql/lineas/9402/retirar", { token, body: { hasta: futuro } });
  matchSnapshot(SUITE, "ya_con_fecha", { status: otraVez.status, body: { message: String(otraVez.body?.message || "").replace(futuro, "<fecha>") } });
  assert.equal(otraVez.status, 409);
});

test("mientras el día no ha pasado, la tarea de vencimientos no la toca; cuando pasa, la retira sola y conserva la fecha", async () => {
  const vuelta = () => conTransaccion((conexion) => retirarVersionesVencidas(conexion));
  const antes = await vuelta();
  assert.ok(!antes.some((v) => Number(v.id) === 9433), "con el último día por delante sigue vigente");
  assert.deepEqual(await versionesDe(9402), [{ id: 9433, status: "active", hasta: futuro }]);

  // El día pasa: se mueven las fechas al pasado, de dentro afuera para que la versión siga cabiendo
  // en su línea (los disparadores de vigencia siguen puestos).
  await query(`
    UPDATE process_definition_versions SET effective_from = DATE '2020-01-01', effective_to = CURRENT_DATE - 1 WHERE id = 9433;
    UPDATE lineas SET effective_to = CURRENT_DATE - 1 WHERE id = 9402;
  `);
  const ayer = (await query("SELECT (CURRENT_DATE - 1)::text AS ayer"))[0].ayer;
  const retiradas = await vuelta();
  assert.deepEqual(
    retiradas.filter((v) => Number(v.linea_id) === 9402).map((v) => ({ id: Number(v.id), version: v.definition_version, hasta: v.effective_to })),
    [{ id: 9433, version: "1.0.0", hasta: ayer }]
  );
  assert.deepEqual(await versionesDe(9402), [{ id: 9433, status: "retired", hasta: ayer }], "retirada, con el día que se eligió");
  // Repetirla no hace nada.
  assert.ok(!(await vuelta()).some((v) => Number(v.linea_id) === 9402));
});
