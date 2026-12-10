// EL PUESTO PRINCIPAL DE UNA PERSONA (D-59, F40.P6.T6).
//
// Una persona tiene una sola puerta para encargar, aunque ocupe varios puestos, y el encargo sale
// por defecto desde su puesto principal. Con dos contratos los dos puestos son reales, así que el
// principal no se deduce: es una marca en la ocupación que pone Talento Humano. La base mantiene
// que haya una, y sólo una, mientras la persona tenga alguna ocupación vigente:
//
//   · la primera ocupación nace marcada;
//   · marcar otra desmarca la anterior;
//   · si la principal se cierra o se borra, la marca pasa a la vigente real más antigua (y, sin
//     ninguna real, a la vigente más antigua de las otras);
//   · desmarcarla a mano no la deja sin principal: se repone;
//   · una ocupación cerrada nunca es principal.
//
// La regla vive en la base (`trg_position_assignments_principal_*`), así que casi todo se prueba
// contra ella. Lo que hace Talento Humano —marcar— se prueba además por el editor de ocupaciones.
//
//   unidad 9700 · puestos 9701 (promoción), 9702, 9703 y 9704 (reales) · persona 9700

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { put } from "../lib/http.mjs";
import { tokenFor } from "../lib/auth.mjs";
import { waitForReady } from "../lib/readiness.mjs";
import { query, closeDb } from "../lib/db.mjs";

const ESCENARIO = `
  INSERT INTO unit_types (id, name) VALUES (9700, 'zz char principal');
  INSERT INTO units (id, name, slug, unit_type_id) VALUES (9700, 'zz char principal', 'zz-char-principal', 9700);
  INSERT INTO cargos (id, code, name) VALUES (9700, 'zz-char-principal', 'zz char principal');
  INSERT INTO unit_positions (id, unit_id, slot_no, cargo_id, position_type) VALUES
    (9701, 9700, 1, 9700, 'promocion'), (9702, 9700, 2, 9700, 'real'),
    (9703, 9700, 3, 9700, 'real'), (9704, 9700, 4, 9700, 'real');
  INSERT INTO persons (id, first_name, last_name, password_hash, token)
    VALUES (9700, 'Zz', 'Principal', 'x', 'zzprinc');
`;

const LIMPIEZA = `
  DELETE FROM task_item_tenures WHERE person_id = 9700;
  DELETE FROM role_assignments WHERE person_id = 9700;
  DELETE FROM position_assignments WHERE person_id = 9700;
  DELETE FROM unit_positions WHERE unit_id = 9700;
  DELETE FROM persons WHERE id = 9700;
  DELETE FROM cargos WHERE id = 9700;
  DELETE FROM units WHERE id = 9700;
  DELETE FROM unit_types WHERE id = 9700;
`;

const ocupar = (id, puesto, desde, extra = "") =>
  query(`INSERT INTO position_assignments (id, position_id, person_id, start_date${extra ? ", principal" : ""})
         VALUES (${id}, ${puesto}, 9700, DATE '${desde}'${extra ? `, ${extra}` : ""})`);

const marcas = async () => {
  const rows = await query(
    `SELECT id, principal FROM position_assignments WHERE person_id = 9700 ORDER BY id`
  );
  return Object.fromEntries(rows.map((r) => [r.id, Number(r.principal)]));
};

before(async () => {
  await waitForReady();
  await query(LIMPIEZA);
  await query(ESCENARIO);
});

after(async () => {
  await query(LIMPIEZA);
  await closeDb();
});

test("la primera ocupación nace principal, y las que llegan después no se la quitan", async () => {
  await ocupar(97001, 9701, "2020-01-01");
  assert.deepEqual(await marcas(), { 97001: 1 });
  await ocupar(97002, 9702, "2022-01-01");
  await ocupar(97003, 9703, "2021-01-01");
  assert.deepEqual(await marcas(), { 97001: 1, 97002: 0, 97003: 0 });
});

test("Talento Humano marca otra desde el editor de ocupaciones, y la anterior se desmarca", async () => {
  const token = await tokenFor("admin");
  const res = await put("/admin/sql/position_assignments", {
    token,
    body: { keys: { id: 97002 }, data: { principal: 1 } },
  });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.deepEqual(await marcas(), { 97001: 0, 97002: 1, 97003: 0 });
});

test("si la principal se cierra, la marca pasa a la vigente real más antigua", async () => {
  await query(`UPDATE position_assignments SET is_current = 0, end_date = DATE '2026-12-10' WHERE id = 97002`);
  assert.deepEqual(await marcas(), { 97001: 0, 97002: 0, 97003: 1 });
});

test("desmarcarla a mano no deja a la persona sin principal", async () => {
  await query(`UPDATE position_assignments SET principal = 0 WHERE id = 97003`);
  assert.deepEqual(await marcas(), { 97001: 0, 97002: 0, 97003: 1 });
});

test("sin ninguna real vigente, la marca pasa a la vigente más antigua de las otras", async () => {
  await query(`DELETE FROM position_assignments WHERE id = 97003`);
  assert.deepEqual(await marcas(), { 97001: 1, 97002: 0 });
});

test("una ocupación que nace marcada se queda la marca", async () => {
  await ocupar(97004, 9704, "2026-01-01", "1");
  assert.deepEqual(await marcas(), { 97001: 0, 97002: 0, 97004: 1 });
});

test("una ocupación cerrada nunca es principal, ni aunque se pida", async () => {
  await query(`UPDATE position_assignments SET is_current = 0, end_date = DATE '2026-12-10' WHERE is_current = 1`);
  assert.deepEqual(await marcas(), { 97001: 0, 97002: 0, 97004: 0 });
  await query(`UPDATE position_assignments SET principal = 1 WHERE id = 97004`);
  assert.deepEqual(await marcas(), { 97001: 0, 97002: 0, 97004: 0 });
});
