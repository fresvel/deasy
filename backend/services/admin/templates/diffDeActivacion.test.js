// Tests de la comparación del resumen de «qué cambia al activar» (F36.P6.T6): los ejes del vínculo
// (emisión y recorrido, D-54) cuentan como cambio aunque la edición de la plantilla sea la misma.

import test from "node:test";
import assert from "node:assert/strict";

import { cambiosDelVinculo, filaDelResumen } from "./diffDeActivacion.js";

const vinculo = (extra = {}) => ({
  display_name: "Acta de reunión", storage_version: "1.0.0", lifecycle_state: "published",
  emision: "multiple", recorrido: "fijo", ...extra
});

test("misma edición y mismos ejes: sin cambios", () => {
  const fila = filaDelResumen("acta", vinculo(), vinculo());
  assert.equal(fila.change, "unchanged");
  assert.deepEqual(fila.cambios, []);
});

test("el defecto: cambia la emisión con la misma edición -> cambia, y dice de qué a qué", () => {
  const fila = filaDelResumen("acta", vinculo(), vinculo({ emision: "unica" }));
  assert.equal(fila.change, "changed");
  assert.deepEqual(fila.cambios, [{ campo: "emision", de: "multiple", a: "unica" }]);
  assert.equal(fila.from_version, "1.0.0");
  assert.equal(fila.to_version, "1.0.0");
});

test("cambia el recorrido con la misma edición -> cambia", () => {
  const fila = filaDelResumen("acta", vinculo(), vinculo({ recorrido: "libre" }));
  assert.equal(fila.change, "changed");
  assert.deepEqual(fila.cambios, [{ campo: "recorrido", de: "fijo", a: "libre" }]);
});

test("versión y los dos ejes a la vez: los tres, en orden fijo", () => {
  const cambios = cambiosDelVinculo(vinculo(), vinculo({ storage_version: "1.0.1", emision: "unica", recorrido: "libre" }));
  assert.deepEqual(cambios.map((c) => c.campo), ["version", "emision", "recorrido"]);
  assert.deepEqual(cambios[0], { campo: "version", de: "1.0.0", a: "1.0.1" });
});

test("sólo la versión: el contrato de antes se conserva", () => {
  const fila = filaDelResumen("acta", vinculo(), vinculo({ storage_version: "1.1.0", lifecycle_state: "draft" }));
  assert.equal(fila.change, "changed");
  assert.equal(fila.to_state, "draft");
  assert.deepEqual(fila.cambios, [{ campo: "version", de: "1.0.0", a: "1.1.0" }]);
});

test("agregada y quitada no llevan cambios de campo", () => {
  const agregada = filaDelResumen("acta", undefined, vinculo());
  assert.equal(agregada.change, "added");
  assert.equal(agregada.from_version, null);
  assert.deepEqual(agregada.cambios, []);
  const quitada = filaDelResumen("acta", vinculo(), undefined);
  assert.equal(quitada.change, "removed");
  assert.equal(quitada.to_version, null);
  assert.deepEqual(quitada.cambios, []);
});
