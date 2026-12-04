import test from "node:test";
import assert from "node:assert/strict";
import { nombreDeDescarga, sanitizeStorageSegment } from "./templateArchive.js";

// F25.P9.T15: «Guía de práctica» bajaba como `Gu_a_de_pr_ctica.zip`.
test("el nombre de descarga conserva tildes, eñes y espacios", () => {
  assert.equal(nombreDeDescarga("Guía de práctica"), "Guía de práctica");
  assert.equal(nombreDeDescarga("Año  2026"), "Año 2026");
});

test("el nombre de descarga quita lo que un sistema de ficheros no admite", () => {
  assert.equal(nombreDeDescarga('a/b\\c:d*e?"f<g>h|i'), "a b c d e f g h i");
  assert.equal(nombreDeDescarga("..oculto.."), "oculto");
  assert.equal(nombreDeDescarga("   "), "archivos");
});

test("el segmento de almacén sigue saneado: el temporal del servidor no cambia", () => {
  assert.equal(sanitizeStorageSegment("Guía de práctica"), "Guia-de-practica");
});
