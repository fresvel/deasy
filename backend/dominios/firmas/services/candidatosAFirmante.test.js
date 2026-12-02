import { strict as assert } from "node:assert";
import { describe, it } from "node:test";

import {
  LIMITE_MAXIMO,
  LIMITE_POR_DEFECTO,
  aCandidato,
  buscarCandidatos,
  leerConsultaDeCandidatos
} from "./candidatosAFirmante.js";

describe("leerConsultaDeCandidatos — el criterio", () => {
  for (const query of [{}, { search: "" }, { search: "  " }, { search: "a" }, { search: " b " }]) {
    it(`sin texto de 2 letras ni filtro no hay consulta: ${JSON.stringify(query)}`, () => {
      assert.equal(leerConsultaDeCandidatos(query), null);
    });
  }

  it("con 2 letras busca, con el límite por defecto", () => {
    const consulta = leerConsultaDeCandidatos({ search: " an " });
    assert.equal(consulta.termino, "an");
    assert.equal(consulta.limite, LIMITE_POR_DEFECTO);
  });

  it("un filtro basta aunque el texto sea corto, y el texto corto no se usa", () => {
    const consulta = leerConsultaDeCandidatos({ search: "a", cargo_id: "3" });
    assert.deepEqual(
      { termino: consulta.termino, cargoId: consulta.cargoId, unitId: consulta.unitId, unitTypeId: consulta.unitTypeId },
      { termino: "", cargoId: 3, unitId: null, unitTypeId: null }
    );
    assert.equal(leerConsultaDeCandidatos({ unit_id: "9" }).unitId, 9);
    assert.equal(leerConsultaDeCandidatos({ unit_type_id: "2" }).unitTypeId, 2);
  });

  it("el límite no pasa del máximo", () => {
    assert.equal(leerConsultaDeCandidatos({ search: "an", limit: "1000" }).limite, LIMITE_MAXIMO);
    assert.equal(leerConsultaDeCandidatos({ search: "an", limit: "5" }).limite, 5);
  });

  it("los ids de quien ya estaba elegido son criterio, sin repetidos, y caben aunque pasen del límite", () => {
    const consulta = leerConsultaDeCandidatos({ ids: "4,7,4", limit: "1" });
    assert.deepEqual(consulta.ids, [4, 7]);
    assert.equal(consulta.limite, 2);
  });

  for (const [nombre, query] of [
    ["unit_type_id", { unit_type_id: "x" }],
    ["unit_id", { unit_id: "-1" }],
    ["cargo_id", { cargo_id: "1.5" }],
    ["limit", { search: "an", limit: "0" }],
    ["ids", { ids: "3,abc" }],
    ["ids de más", { ids: Array.from({ length: LIMITE_MAXIMO + 1 }, (_, i) => i + 1).join(",") }]
  ]) {
    it(`${nombre} mal formado es un 400`, () => {
      assert.throws(() => leerConsultaDeCandidatos(query), (error) => error.statusCode === 400);
    });
  }
});

describe("aCandidato — lo único que sale", () => {
  it("deja id, nombre, correo, cargo y unidad, y nada más", () => {
    const fila = {
      id: 8, first_name: "Ana", last_name: "Pérez", email: "ana@x.ec", cargo_name: "Docente", unit_name: "EHIC",
      cedula: "1234567897", telefono: "0999", direccion: "Calle 1", status: "Reportado", password_hash: "h", token: "FIRMA"
    };
    assert.deepEqual(aCandidato(fila), {
      id: 8, first_name: "Ana", last_name: "Pérez", email: "ana@x.ec", cargo_name: "Docente", unit_name: "EHIC"
    });
  });
});

describe("buscarCandidatos", () => {
  it("sin criterio no consulta y devuelve una lista vacía", async () => {
    let llamadas = 0;
    const resultado = await buscarCandidatos({ search: "a" }, { buscar: async () => { llamadas += 1; return []; } });
    assert.deepEqual(resultado, []);
    assert.equal(llamadas, 0);
  });

  it("pasa la consulta leída, recorta al límite y limpia cada fila", async () => {
    let recibida;
    const filas = Array.from({ length: 4 }, (_, i) => ({ id: i + 1, first_name: "N", last_name: "A", cedula: "x" }));
    const resultado = await buscarCandidatos(
      { search: "na", limit: "3", cargo_id: "2" },
      { buscar: async (consulta) => { recibida = consulta; return filas; } }
    );
    assert.equal(recibida.termino, "na");
    assert.equal(recibida.cargoId, 2);
    assert.equal(resultado.length, 3);
    assert.ok(resultado.every((persona) => !("cedula" in persona)));
  });
});
