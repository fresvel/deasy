// Tests unitarios de los artefactos de plantilla.

import test from "node:test";
import assert from "node:assert/strict";

import {
  parseAvailableFormats,
  describeRejectedDraftArtifactFile,
  hasDownloadableTemplateFile,
} from "./artifacts.js";

// --- parseAvailableFormats: parsing defensivo --------------------------------

test("parseAvailableFormats acepta objetos y JSON de objeto", () => {
  assert.deepEqual(parseAvailableFormats({ pdf: "x.pdf" }), { pdf: "x.pdf" });
  assert.deepEqual(parseAvailableFormats('{"pdf":"x.pdf"}'), { pdf: "x.pdf" });
});

test("parseAvailableFormats devuelve {} ante arrays, JSON inválido o tipos raros", () => {
  assert.deepEqual(parseAvailableFormats([1, 2]), {}, "un array no es un mapa de formatos");
  assert.deepEqual(parseAvailableFormats("[1,2]"), {});
  assert.deepEqual(parseAvailableFormats("{roto"), {});
  assert.deepEqual(parseAvailableFormats(42), {});
  assert.deepEqual(parseAvailableFormats(null), {});
});

// --- describeRejectedDraftArtifactFile: el fileFilter que faltaba (§0.4 S3) ---
//
// El caso que motiva todo esto está medido, no supuesto: antes de existir este filtro, un
// `payload.sh` enviado por el campo `pdf_file` daba 200 y acababa en `template/pdf/payload.sh`,
// donde `sendResourcesAsZip` le pone modo 0755 al empaquetarlo.

test("un .sh por el campo pdf_file se rechaza, y el motivo dice cual es el campo", () => {
  const motivo = describeRejectedDraftArtifactFile({
    fieldname: "pdf_file",
    originalname: "payload.sh",
    mimetype: "application/x-sh",
  });
  assert.match(motivo, /pdf_file/);
  assert.match(motivo, /\.pdf/);
});

test("mentir en el mimetype NO salva al .sh: manda la EXTENSION", () => {
  // Es la razón de que el gate sea la extensión: el mimetype lo declara el cliente y no influye en
  // el nombre del objeto del almacén, que sale de `path.extname(originalname)`.
  assert.ok(describeRejectedDraftArtifactFile({
    fieldname: "pdf_file",
    originalname: "payload.sh",
    mimetype: "application/pdf",
  }));
});

test("cada campo admite solo SU formato, no el del vecino", () => {
  assert.equal(describeRejectedDraftArtifactFile({
    fieldname: "docx_file", originalname: "informe.docx",
    mimetype: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  }), null);
  assert.ok(describeRejectedDraftArtifactFile({
    fieldname: "docx_file", originalname: "informe.pdf", mimetype: "application/pdf",
  }), "un PDF por el campo de Word se rechaza");
});

test("un campo desconocido se rechaza: la lista de campos es cerrada", () => {
  const motivo = describeRejectedDraftArtifactFile({
    fieldname: "avatar", originalname: "foto.png", mimetype: "image/png",
  });
  assert.match(motivo, /No se esperaba/);
});

test("se acepta application/octet-stream, que es lo que mandan varios clientes", () => {
  assert.equal(describeRejectedDraftArtifactFile({
    fieldname: "pdf_file", originalname: "referencia.pdf", mimetype: "application/octet-stream",
  }), null);
});

test("la extension se compara sin distinguir mayusculas", () => {
  assert.equal(describeRejectedDraftArtifactFile({
    fieldname: "xlsx_file", originalname: "DATOS.XLSX",
    mimetype: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  }), null);
});

test("un mimetype que no cuadra con la extension permitida tambien se rechaza", () => {
  const motivo = describeRejectedDraftArtifactFile({
    fieldname: "pptx_file", originalname: "presentacion.pptx", mimetype: "text/x-shellscript",
  });
  assert.match(motivo, /text\/x-shellscript/);
});

// --- hasDownloadableTemplateFile: si la plantilla trae un papel que bajar (D-42) ---------------

test("hasDownloadableTemplateFile: un Word con su prefijo en el almacén es papel", () => {
  assert.equal(hasDownloadableTemplateFile({ docx: { entry_object_key: "Plantillas/x/docx/" } }), true);
  assert.equal(hasDownloadableTemplateFile('{"docx":{"entry_object_key":"Plantillas/x/docx/"}}'), true);
});

test("hasDownloadableTemplateFile: sólo fuentes (latex, jinja2) no es papel", () => {
  assert.equal(
    hasDownloadableTemplateFile({ latex: { entry_object_key: "a/" }, JINJA2: { entry_object_key: "b/" } }),
    false
  );
});

test("hasDownloadableTemplateFile: sin formatos, sin prefijo o con basura no es papel", () => {
  assert.equal(hasDownloadableTemplateFile(null), false);
  assert.equal(hasDownloadableTemplateFile({}), false);
  assert.equal(hasDownloadableTemplateFile({ docx: { entry_object_key: " / " } }), false);
  assert.equal(hasDownloadableTemplateFile({ docx: "ruta" }), false);
});
