import test from "node:test";
import assert from "node:assert/strict";
import { claveDeAlcance, dondeLaLineaAlcanza, procesosDelMenu } from "./alcanceDeLaPersona.js";

test("la línea alcanza donde el menú reparte el proceso por regla, no donde se llega por un turno", () => {
  const alcanzados = dondeLaLineaAlcanza([
    { process_definition_id: 2, unit_id: 8, access_source: "process" },
    { process_definition_id: "3", unit_id: "8", access_source: "flow" },
  ]);
  assert.equal(alcanzados.has(claveDeAlcance(2, 8)), true);
  assert.equal(alcanzados.has(claveDeAlcance("2", "8")), true, "los ids llegan como texto o como número");
  assert.equal(alcanzados.has(claveDeAlcance(3, 8)), false, "por un turno abierto no se tiene la obligación");
  assert.equal(alcanzados.has(claveDeAlcance(2, 9)), false, "en otra unidad, no");
  assert.equal(dondeLaLineaAlcanza().size, 0);
});

test("los procesos del menú salen de unidad › cargo › proceso, y un menú vacío no revienta", () => {
  const units = [
    { cargos: [{ processes: [{ process_definition_id: 1 }] }, { processes: [{ process_definition_id: 2 }] }] },
    { cargos: [{}] },
    {},
  ];
  assert.deepEqual(procesosDelMenu(units).map((p) => p.process_definition_id), [1, 2]);
  assert.deepEqual(procesosDelMenu(), []);
});
