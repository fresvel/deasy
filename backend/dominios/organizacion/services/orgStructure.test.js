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
