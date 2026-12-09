import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { createZipArchive, marcarNombresUtf8, nombreDeDescarga, sanitizeStorageSegment } from "./templateArchive.js";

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

// F36.P6.T10: `zip` escribe el nombre en UTF-8 y no lo declara. Se monta el zip de verdad —con el
// binario de la imagen— para que el test falle si un día `zip` cambia de comportamiento.
const entradasDe = (zip) => {
  const entradas = [];
  let i = -1;
  while ((i = zip.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]), i + 1)) >= 0) {
    const largo = zip.readUInt16LE(i + 28);
    const local = zip.readUInt32LE(i + 42);
    entradas.push({
      nombre: zip.subarray(i + 46, i + 46 + largo).toString("utf8"),
      utf8: Boolean(zip.readUInt16LE(i + 8) & 0x800),
      utf8Local: Boolean(zip.readUInt16LE(local + 6) & 0x800)
    });
  }
  return entradas.sort((a, b) => a.nombre.localeCompare(b.nombre));
};

test("el zip declara en UTF-8 los nombres con tilde, y no toca los demás ni el contenido", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "zip-utf8-"));
  const zipPath = path.join(os.tmpdir(), `zip-utf8-${process.pid}.zip`);
  try {
    fs.mkdirSync(path.join(dir, "docx"));
    fs.writeFileSync(path.join(dir, "docx", "Guía de verificación.docx"), "contenido con tilde: ó");
    fs.writeFileSync(path.join(dir, "referencia.pdf"), "hola");
    await createZipArchive(dir, zipPath);
    const zip = fs.readFileSync(zipPath);
    assert.deepEqual(entradasDe(zip).filter((e) => !e.nombre.endsWith("/")), [
      { nombre: "docx/Guía de verificación.docx", utf8: true, utf8Local: true },
      { nombre: "referencia.pdf", utf8: false, utf8Local: false }
    ]);
    // Sigue siendo un zip válido: `unzip -p` devuelve el contenido byte a byte.
    const salida = spawnSync("/usr/bin/unzip", ["-p", zipPath, "docx/*"], { env: { ...process.env, LC_ALL: "C.UTF-8" } });
    if (!salida.error) assert.equal(String(salida.stdout), "contenido con tilde: ó");
    assert.equal(marcarNombresUtf8(zip), 1, "marcar dos veces no cambia nada");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
    fs.rmSync(zipPath, { force: true });
  }
});

test("lo que no es un zip se deja como está", () => {
  assert.equal(marcarNombresUtf8(Buffer.from("no soy un zip, ni de lejos")), 0);
  assert.equal(marcarNombresUtf8(Buffer.alloc(0)), 0);
});
