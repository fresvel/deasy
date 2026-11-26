import { test } from "node:test";
import assert from "node:assert/strict";
import OrgStructureService from "./orgStructure.js";

// EL ENLACE DEL ASIENTO, tal como llega de una pantalla (frente 28, D-08). Tres respuestas distintas
// y las tres importan: «no lo toques», «quitalo» y «este». Un select vacio manda "", y si eso se
// leyera como «no lo toques» no habria forma de quitar el enlace desde el formulario.
const servicio = Object.create(OrgStructureService.prototype);

test("sin el campo, el enlace no se toca", () => {
  assert.equal(servicio.normalizarOrigenDelAsiento(undefined), undefined);
});

test("vacio o null quitan el enlace", () => {
  assert.equal(servicio.normalizarOrigenDelAsiento(""), null);
  assert.equal(servicio.normalizarOrigenDelAsiento(null), null);
});

test("un id llega como numero, venga como venga", () => {
  assert.equal(servicio.normalizarOrigenDelAsiento("11"), 11);
  assert.equal(servicio.normalizarOrigenDelAsiento(11), 11);
});

test("lo que no es un id se rechaza en vez de escribirse", () => {
  for (const malo of ["abc", 0, -3, 1.5]) {
    assert.throws(() => servicio.normalizarOrigenDelAsiento(malo), /puesto de origen no es válido/);
  }
});

// QUIEN ENCABEZA UNA UNIDAD (frente 28, D-09). En una unidad jerarquica, un puesto real o de
// promocion; en un organo colegiado, su presidente, que es un asiento simbolico.
test("en una unidad jerárquica la jefatura no puede ser un puesto simbólico", () => {
  assert.throws(() => servicio.assertUnitHeadAllowed(1, "simbolico", "jerarquica"), /real o de promoción/);
  assert.throws(() => servicio.assertUnitHeadAllowed(1, "simbolico"), /real o de promoción/);
  assert.doesNotThrow(() => servicio.assertUnitHeadAllowed(1, "real", "jerarquica"));
  assert.doesNotThrow(() => servicio.assertUnitHeadAllowed(1, "promocion", "jerarquica"));
});

test("en un órgano colegiado la jefatura puede ser un asiento simbólico", () => {
  assert.doesNotThrow(() => servicio.assertUnitHeadAllowed(1, "simbolico", "colegiado"));
  assert.doesNotThrow(() => servicio.assertUnitHeadAllowed(1, "real", "colegiado"));
});

test("sin jefatura no hay nada que comprobar, ni se consulta la base", async () => {
  assert.doesNotThrow(() => servicio.assertUnitHeadAllowed(0, "simbolico", "jerarquica"));
  // `servicio` no tiene pool: si consultara, esto fallaria.
  await servicio.comprobarJefatura(0, "simbolico", 7);
});

test("la naturaleza se pregunta por la unidad del puesto", async () => {
  const con = (naturaleza) => Object.assign(Object.create(OrgStructureService.prototype), {
    pool: { query: async (_sql, params) => { assert.deepEqual(params, [17]); return [[{ naturaleza }]]; } }
  });
  await con("colegiado").comprobarJefatura(1, "simbolico", "17");
  await assert.rejects(() => con("jerarquica").comprobarJefatura(1, "simbolico", 17), /real o de promoción/);
});
