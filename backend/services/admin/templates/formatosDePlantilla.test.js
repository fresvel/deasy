import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { materializarFormatosDeBorrador, nombreDelArchivoDePlantilla } from "./formatosDePlantilla.js";

// F36.P6.T10: «Guía de verificación.docx» quedaba «gua-a-de-verificacia-n.docx» dentro del zip.
test("el archivo de una plantilla conserva su nombre: tildes, eñes, espacios y mayúsculas", () => {
  assert.equal(nombreDelArchivoDePlantilla("Guía de verificación.docx", "docx"), "Guía de verificación.docx");
  assert.equal(nombreDelArchivoDePlantilla("Año 2026 (ñ).PDF", "pdf"), "Año 2026 (ñ).pdf");
  assert.equal(nombreDelArchivoDePlantilla("referencia.pdf", "pdf"), "referencia.pdf");
});

test("el nombre no puede salirse de su carpeta ni quedar vacío", () => {
  assert.equal(nombreDelArchivoDePlantilla("../../etc/passwd.pdf", "pdf"), "passwd.pdf");
  assert.equal(nombreDelArchivoDePlantilla("..\\..\\boot.pdf", "pdf"), "boot.pdf");
  assert.equal(nombreDelArchivoDePlantilla("a:b*c?.xlsx", "xlsx"), "a b c.xlsx");
  assert.equal(nombreDelArchivoDePlantilla("", "pptx"), "pptx.pptx");
  assert.equal(nombreDelArchivoDePlantilla(undefined, "pdf"), "pdf.pdf");
  for (const nombre of ["../x.pdf", "a/b.pdf", "..\\x.pdf", "\u0000x.pdf"]) {
    const limpio = nombreDelArchivoDePlantilla(nombre, "pdf");
    assert.equal(path.basename(limpio), limpio);
    assert.doesNotMatch(limpio, /[\\/\u0000-\u001f]/);
  }
});

test("un nombre larguísimo se corta por bytes, que es lo que limita el almacén", () => {
  const nombre = nombreDelArchivoDePlantilla(`${"ñ".repeat(300)}.docx`, "docx");
  assert.ok(Buffer.byteLength(nombre, "utf8") <= 255);
  assert.match(nombre, /^ñ+\.docx$/);
});

test("el fichero subido se escribe en el paquete con su nombre", async () => {
  const draftDir = fs.mkdtempSync(path.join(os.tmpdir(), "formatos-"));
  try {
    const { availableFormats } = await materializarFormatosDeBorrador({
      draftDir,
      bucket: "no-se-usa",
      baseObjectPrefix: "System/x/1.0.0/",
      uploadedFiles: { docx: { originalname: "Guía de verificación.docx", buffer: Buffer.from("hola") } }
    });
    assert.deepEqual(fs.readdirSync(path.join(draftDir, "template", "docx")), ["Guía de verificación.docx"]);
    assert.deepEqual(availableFormats, { docx: { entry_object_key: "System/x/1.0.0/template/docx/" } });
  } finally {
    fs.rmSync(draftDir, { recursive: true, force: true });
  }
});

test("si la edición apuntaba a un fichero concreto, se conserva ese nombre: lo ya subido no cambia", async () => {
  const draftDir = fs.mkdtempSync(path.join(os.tmpdir(), "formatos-"));
  try {
    await materializarFormatosDeBorrador({
      draftDir,
      bucket: "no-se-usa",
      baseObjectPrefix: "System/x/1.0.0/",
      uploadedFiles: { pdf: { originalname: "Otro nombre.pdf", buffer: Buffer.from("hola") } },
      existingAvailableFormats: { pdf: { entry_object_key: "System/x/1.0.0/template/pdf/gua-a.pdf" } }
    });
    assert.deepEqual(fs.readdirSync(path.join(draftDir, "template", "pdf")), ["gua-a.pdf"]);
  } finally {
    fs.rmSync(draftDir, { recursive: true, force: true });
  }
});
