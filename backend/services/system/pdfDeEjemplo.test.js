import { test } from "node:test";
import assert from "node:assert/strict";
import { pdfDeEjemplo } from "./pdfDeEjemplo.js";

test("pdfDeEjemplo · la xref apunta al inicio de cada objeto y startxref a la xref", () => {
  const pdf = pdfDeEjemplo({ titulo: "Informe de gestión", lineas: ["Firma: !-1700000266-!"] });
  const texto = pdf.toString("latin1");
  const inicioXref = texto.lastIndexOf("\nxref\n") + 1;
  const startxref = Number(texto.match(/startxref\n(\d+)\n%%EOF/)[1]);
  assert.equal(startxref, inicioXref);
  const entradas = texto.slice(inicioXref).split("\n").filter((l) => / 00000 n $/.test(l));
  assert.equal(entradas.length, 5);
  entradas.forEach((entrada, i) => {
    const desplazamiento = Number(entrada.slice(0, 10));
    assert.ok(texto.startsWith(`${i + 1} 0 obj`, desplazamiento), `objeto ${i + 1}`);
  });
});

test("pdfDeEjemplo · el marcador va escrito como texto, y la longitud del flujo es la real", () => {
  const pdf = pdfDeEjemplo({ titulo: "T", lineas: ["Firma (docente): !-1700000266-!"] });
  const texto = pdf.toString("latin1");
  assert.match(texto, /\(Firma \\\(docente\\\): !-1700000266-!\) Tj/);
  const [, largo] = texto.match(/<< \/Length (\d+) >>\nstream\n/);
  const inicio = texto.indexOf("stream\n") + "stream\n".length;
  assert.equal(texto.indexOf("\nendstream"), inicio + Number(largo));
});

test("pdfDeEjemplo · las tildes van en Latin-1, que es lo que lee WinAnsiEncoding", () => {
  const pdf = pdfDeEjemplo({ titulo: "Gestión", lineas: [] });
  assert.ok(pdf.includes(Buffer.from("(Gesti\xf3n)", "latin1")));
});
