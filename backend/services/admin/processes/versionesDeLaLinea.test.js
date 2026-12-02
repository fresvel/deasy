import test from "node:test";
import assert from "node:assert/strict";
import {
  ordenarVersiones,
  siguienteVersion,
  resumirVersiones,
  conSusVersiones,
  repartirPorVersion
} from "./versionesDeLaLinea.js";

const V = (id, definition_version, status, linea_id = 1) => ({ id, definition_version, status, linea_id });

test("las versiones se ordenan por número, no por texto", () => {
  const orden = ordenarVersiones([V(1, "1.9.0", "retired"), V(2, "1.10.0", "active"), V(3, "1.2.0", "retired")]);
  assert.deepEqual(orden.map((v) => v.definition_version), ["1.10.0", "1.9.0", "1.2.0"]);
});

test("la versión siguiente sube un paso menor sobre la mayor, y la primera es 1.0.0", () => {
  assert.equal(siguienteVersion([]), "1.0.0");
  assert.equal(siguienteVersion([V(1, "1.0.0", "retired"), V(2, "1.1.0", "active")]), "1.2.0");
  assert.equal(siguienteVersion([V(1, "1.9.0", "retired"), V(2, "1.10.0", "active")]), "1.11.0");
  assert.equal(siguienteVersion([V(1, "ilegible", "active")]), "1.0.0");
});

test("el resumen dice cuál rige, cuál se prepara y cuántas quedaron atrás", () => {
  const resumen = resumirVersiones([V(1, "1.0.0", "retired"), V(6, "1.1.0", "active"), V(9, "1.2.0", "draft")]);
  assert.deepEqual(resumen.vigente, { id: 6, definition_version: "1.1.0", effective_from: null });
  assert.deepEqual(resumen.borrador, { id: 9, definition_version: "1.2.0", effective_from: null });
  assert.equal(resumen.retiradas, 1);
  assert.equal(resumen.versiones, 3);
  assert.equal(resumen.mostrada_id, 6);
});

test("sin vigente, lo que se enseña es el borrador; sin nada, nada", () => {
  assert.equal(resumirVersiones([V(9, "1.0.0", "draft")]).mostrada_id, 9);
  const vacio = resumirVersiones([]);
  assert.deepEqual(vacio, { vigente: null, borrador: null, retiradas: 0, versiones: 0, mostrada_id: null });
  // Sólo retiradas: no hay nada que rija ni que se prepare.
  assert.equal(resumirVersiones([V(1, "1.0.0", "retired")]).mostrada_id, null);
});

test("una línea sin versiones también sale en el mapa", () => {
  const lineas = conSusVersiones(
    [{ id: 1, nombre: "Con versión" }, { id: 5, nombre: "Sin versión" }],
    [V(6, "1.1.0", "active", 1), V(1, "1.0.0", "retired", 1)]
  );
  assert.equal(lineas.length, 2);
  assert.equal(lineas[0].vigente.id, 6);
  assert.equal(lineas[0].retiradas, 1);
  assert.equal(lineas[1].vigente, null);
  assert.equal(lineas[1].versiones, 0);
  assert.equal(lineas[1].nombre, "Sin versión");
});

test("los formatos y los tipos de periodo se reparten a su versión", () => {
  const versiones = repartirPorVersion(
    [V(1, "1.0.0", "retired"), V(6, "1.1.0", "active")],
    {
      vinculos: [{ id: 1, process_definition_id: 1 }, { id: 4, process_definition_id: 6 }, { id: 5, process_definition_id: 6 }],
      tipos_de_periodo: [{ id: 5, process_definition_id: 6 }]
    }
  );
  assert.deepEqual(versiones.map((v) => v.id), [6, 1]);
  assert.deepEqual(versiones[0].vinculos.map((x) => x.id), [4, 5]);
  assert.deepEqual(versiones[0].tipos_de_periodo.map((x) => x.id), [5]);
  assert.deepEqual(versiones[1].vinculos.map((x) => x.id), [1]);
  assert.deepEqual(versiones[1].tipos_de_periodo, []);
});
