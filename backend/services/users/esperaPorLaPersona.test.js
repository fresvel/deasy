import test from "node:test";
import assert from "node:assert/strict";

import { esperaPorLaPersonaSql } from "./esperaPorLaPersona.js";

const plano = (sql) => sql.replace(/\s+/g, " ");

test("esperaPorLaPersonaSql mira la entrega en su paso y la firma en curso", () => {
  const sql = plano(esperaPorLaPersonaSql("ti"));
  assert.match(sql, /r_esp\.accion = 'entrega' AND pd_esp\.orden = r_esp\.paso_actual/);
  assert.match(sql, /r_esp\.accion = 'firma'/);
  assert.equal((sql.match(/\?/g) || []).length, 1, "un solo parámetro: la persona");
});

// «Entregas pendientes» de Inicio (D-57, F36.P9.T2): la misma regla, sin la rama de la firma.
test("esperaPorLaPersonaSql con soloEntrega no mira la firma", () => {
  const sql = plano(esperaPorLaPersonaSql("ti", { soloEntrega: true }));
  assert.match(sql, /r_esp\.accion = 'entrega' AND pd_esp\.orden = r_esp\.paso_actual/);
  assert.doesNotMatch(sql, /'firma'/);
  assert.equal((sql.match(/\?/g) || []).length, 1, "un solo parámetro: la persona");
});
