// El predicado de «recorrido por trazar» (F36.P8.T12) se incrusta en tres consultas con alias
// distintos: tiene que respetar los que se le pasan y preguntar por los pasos DEL ENTREGABLE.
import test from "node:test";
import assert from "node:assert/strict";

import { leerEntregableParaTrazar, recorridoPorTrazarSql } from "./recorridoPorTrazar.js";

test("usa los alias que recibe y mira sólo los pasos propios del entregable", () => {
  const sql = recorridoPorTrazarSql("ti", "pdt");
  assert.match(sql, /pdt\.recorrido = 'libre'/);
  assert.match(sql, /pd_por_trazar\.task_item_id = ti\.id/);
  assert.doesNotMatch(sql, /edicion_id/, "los pasos de la edición no cuentan: un libre no los declara");
});

test("leer el entregable pide la fila por su id", async () => {
  const vistas = [];
  const fila = { task_item_id: 16, recorrido_por_trazar: true };
  const r = await leerEntregableParaTrazar({ query: async (sql, params) => { vistas.push({ sql, params }); return [[fila]]; } }, 16);
  assert.equal(r, fila);
  assert.deepEqual(vistas[0].params, [16]);
  assert.match(vistas[0].sql, /LEFT JOIN plantilla_del_entregable pde/);
  assert.equal(await leerEntregableParaTrazar({ query: async () => [[]] }, 1), null);
});
