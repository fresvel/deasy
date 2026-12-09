import { strict as assert } from "node:assert";
import { describe, it } from "node:test";

import { tablasLegibles, veLoDeOtros } from "./tablasLegibles.js";

const TABLAS = [{ table: "persons" }, { table: "documentos_identidad" }, { table: "tabla_sin_recurso" }];
const conPermisos = (permisos) => (_access, recurso, accion) => permisos.includes(`${recurso}.${accion}`);

describe("tablasLegibles", () => {
  it("cada tabla viaja con el recurso que la protege", () => {
    const [persons] = tablasLegibles(TABLAS, null, conPermisos(["personas.leer"]));
    assert.deepEqual(persons, { table: "persons", resource: "personas" });
  });

  it("solo salen las que se pueden leer", () => {
    assert.deepEqual(tablasLegibles(TABLAS, null, conPermisos(["personas.leer"])).map((t) => t.table), ["persons"]);
  });

  it("un campo con su propio recurso sale solo a quien lo puede leer (F25.P9.T12)", () => {
    const tablas = [{ table: "ediciones_de_formato", fields: [{ name: "id" }, { name: "generador_id", recurso: "generadores" }] }];
    const campos = (permisos) => tablasLegibles(tablas, null, conPermisos(permisos))[0].fields.map((f) => f.name);
    assert.deepEqual(campos(["plantillas.leer"]), ["id"]);
    assert.deepEqual(campos(["plantillas.leer", "generadores.leer"]), ["id", "generador_id"]);
  });

  it("una tabla sin recurso no sale ni a quien lo puede todo", () => {
    assert.deepEqual(tablasLegibles(TABLAS, null, () => true).map((t) => t.table), ["persons", "documentos_identidad"]);
  });

  it("las plantillas personales de otros las ve sólo quien lee lo de todos (F25.P9.T35)", () => {
    assert.equal(veLoDeOtros(null, conPermisos(["ejecucion.leer"])), true);
    assert.equal(veLoDeOtros(null, conPermisos(["plantillas.leer", "plantillas.editar"])), false);
  });
});
