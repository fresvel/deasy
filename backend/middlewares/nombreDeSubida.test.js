import test from "node:test";
import assert from "node:assert/strict";
import { conNombreEnUtf8, conNombresEnUtf8, nombreEnUtf8 } from "./nombreDeSubida.js";

// Lo que entrega multer: los bytes UTF-8 del nombre, leídos como latin1.
const comoLlega = (nombre) => Buffer.from(nombre, "utf8").toString("latin1");

test("recompone el nombre que multer entrega en latin1", () => {
  assert.equal(nombreEnUtf8(comoLlega("Guía de verificación.docx")), "Guía de verificación.docx");
  assert.equal(nombreEnUtf8(comoLlega("Año 2026 (ñ).pdf")), "Año 2026 (ñ).pdf");
  assert.equal(nombreEnUtf8("referencia.pdf"), "referencia.pdf");
  assert.equal(nombreEnUtf8(undefined), "");
});

test("no estropea un nombre que ya venía descodificado", () => {
  assert.equal(nombreEnUtf8("Informe – versión final.pdf"), "Informe – versión final.pdf");
  assert.equal(nombreEnUtf8("報告.pdf"), "報告.pdf");
});

test("si los bytes no eran UTF-8, deja el nombre como llegó", () => {
  // «Guía» en latin1 de verdad: el byte 0xED suelto no es UTF-8.
  assert.equal(nombreEnUtf8("Guía.pdf"), "Guía.pdf");
});

test("el fichero conserva lo demás, y sin fichero no inventa uno", () => {
  const archivo = { originalname: comoLlega("Resolución 014.pdf"), buffer: Buffer.from("x"), mimetype: "application/pdf" };
  assert.deepEqual(conNombreEnUtf8(archivo), { ...archivo, originalname: "Resolución 014.pdf" });
  assert.equal(conNombreEnUtf8(null), null);
  assert.equal(conNombreEnUtf8(undefined), undefined);
});

test("req.files de upload.fields: cada fichero de cada campo", () => {
  const archivos = { docx_file: [{ originalname: comoLlega("Guía.docx") }], pdf_file: [{ originalname: "a.pdf" }] };
  assert.deepEqual(conNombresEnUtf8(archivos), { docx_file: [{ originalname: "Guía.docx" }], pdf_file: [{ originalname: "a.pdf" }] });
  assert.deepEqual(conNombresEnUtf8(undefined), {});
});
