// Tests unitarios de los artefactos de plantilla.

import test from "node:test";
import assert from "node:assert/strict";

import {
  parseAvailableFormats,
  describeRejectedDraftArtifactFile,
  describeRejectedPersonalTemplateFile,
  formatoDeAdjuntoDePlantilla,
  hasDownloadableTemplateFile,
  PERSONAL_TEMPLATE_FILE_FIELD,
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

test("hasDownloadableTemplateFile: sin formatos, sin prefijo o con basura no es papel", () => {
  assert.equal(hasDownloadableTemplateFile(null), false);
  assert.equal(hasDownloadableTemplateFile({}), false);
  assert.equal(hasDownloadableTemplateFile({ docx: { entry_object_key: " / " } }), false);
  assert.equal(hasDownloadableTemplateFile({ docx: "ruta" }), false);
});

// --- El archivo de una plantilla personal (F25.P3.T10) ----------------------------------------
//
// Quien encarga sube UN archivo por UN campo. Los tipos que valen son los de la tabla de arriba:
// estas pruebas fijan que la regla es la MISMA, no una segunda lista.

test("el formato de un archivo sale de su extensión, con la política de /admin", () => {
  assert.equal(formatoDeAdjuntoDePlantilla("Formato de informe.PDF"), "pdf");
  assert.equal(formatoDeAdjuntoDePlantilla("acta.docx"), "docx");
  assert.equal(formatoDeAdjuntoDePlantilla("notas.xlsx"), "xlsx");
  assert.equal(formatoDeAdjuntoDePlantilla("clase.pptx"), "pptx");
  for (const nombre of ["payload.sh", "viejo.doc", "datos.csv", "sin-extension", "", null]) {
    assert.equal(formatoDeAdjuntoDePlantilla(nombre), null, `${JSON.stringify(nombre)} no es un formato admitido`);
  }
});

test("la plantilla personal admite los cuatro formatos por su único campo", () => {
  const casos = [
    ["f.pdf", "application/pdf"],
    ["f.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
    ["f.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"],
    ["f.pptx", "application/vnd.openxmlformats-officedocument.presentationml.presentation"],
    ["f.pdf", "application/octet-stream"],
    ["f.pdf", ""],
  ];
  for (const [originalname, mimetype] of casos) {
    assert.equal(
      describeRejectedPersonalTemplateFile({ fieldname: PERSONAL_TEMPLATE_FILE_FIELD, originalname, mimetype }),
      null,
      `${originalname} (${mimetype}) debe valer`
    );
  }
});

test("la plantilla personal rechaza otro tipo, otro campo y un mimetype que desmiente al nombre", () => {
  assert.match(
    describeRejectedPersonalTemplateFile({ fieldname: PERSONAL_TEMPLATE_FILE_FIELD, originalname: "payload.sh", mimetype: "application/pdf" }),
    /solo admite PDF, Word \(\.docx\), Excel \(\.xlsx\), PowerPoint \(\.pptx\)/
  );
  assert.match(
    describeRejectedPersonalTemplateFile({ fieldname: "pdf_file", originalname: "f.pdf", mimetype: "application/pdf" }),
    /No se esperaba ningun archivo en el campo "pdf_file"/
  );
  assert.match(
    describeRejectedPersonalTemplateFile({ fieldname: PERSONAL_TEMPLATE_FILE_FIELD, originalname: "f.pdf", mimetype: "text/x-shellscript" }),
    /dice ser PDF por su nombre y se declaro como "text\/x-shellscript"/
  );
});
