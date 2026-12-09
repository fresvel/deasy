import test from "node:test";
import assert from "node:assert/strict";

import { cierreDelEntregableSql } from "./cierreDelEntregable.js";
import {
  getDocumentsForTaskItemIds,
  getUserDocumentCenterRows,
} from "./UserWorkspaceRepository.js";

const plano = (sql) => sql.replace(/\s+/g, " ");

test("cierreDelEntregableSql: terminado si el documento es Final, rechazado si un recorrido de la última versión lo está", () => {
  const sql = plano(cierreDelEntregableSql("ti"));
  assert.match(sql, /WHEN ti\.document_status = 'Final' THEN 'terminado'/);
  assert.match(sql, /r_cie\.estado = 'rechazado' \) THEN 'rechazado'/);
  assert.match(sql, /dv_cie\.version = \( SELECT MAX\(dv_cie_ult\.version\)/, "sólo la última versión: rehacer lo reabre");
  assert.equal((sql.match(/\?/g) || []).length, 0, "sin parámetros");
});

// F36.P6.T13: el tablero y el centro documental leen la MISMA expresión. Antes el centro tenía la suya
// («Final» o un recorrido rechazado) y el tablero miraba en el cliente sólo el tono del documento.
const sqlDe = async (consulta, ...args) => {
  let capturado = null;
  const pool = { query: async (sql, params) => { capturado = { sql: plano(sql), params }; return [[]]; } };
  await consulta(pool, ...args);
  return capturado;
};

test("el centro documental y los documentos del tablero usan la misma regla de cierre", async () => {
  const regla = plano(cierreDelEntregableSql("ti"));
  const centro = await sqlDe(getUserDocumentCenterRows, 7);
  const tablero = await sqlDe(getDocumentsForTaskItemIds, [1, 2]);
  assert.ok(centro.sql.includes(`${regla} AS cierre`), "el centro proyecta el cierre");
  assert.ok(centro.sql.includes(`WHERE ${regla} IS NOT NULL`), "el centro sólo lista lo cerrado");
  assert.ok(tablero.sql.includes(`${regla} AS cierre`), "el tablero recibe el cierre");
  assert.deepEqual(centro.params, [7]);
});
