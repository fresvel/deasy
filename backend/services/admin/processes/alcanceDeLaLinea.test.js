import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { lineaAlcanzaLaUnidad, lineaAlcanzaAlPuesto } from "./alcanceDeLaLinea.js";

const UNIDAD = { unit_id: 5, unit_type_id: 2 };

test("todas las unidades: alcanza a cualquiera", () => {
  assert.equal(lineaAlcanzaLaUnidad(UNIDAD, { linea_unit_scope_type: "all_units" }), true);
  assert.equal(lineaAlcanzaLaUnidad({}, { linea_unit_scope_type: "all_units" }), true);
});

test("por tipo: sólo las unidades de ese tipo, y sin tipo en la línea, ninguna", () => {
  assert.equal(lineaAlcanzaLaUnidad(UNIDAD, { linea_unit_scope_type: "unit_type", linea_unit_type_id: 2 }), true);
  assert.equal(lineaAlcanzaLaUnidad(UNIDAD, { linea_unit_scope_type: "unit_type", linea_unit_type_id: "2" }), true);
  assert.equal(lineaAlcanzaLaUnidad(UNIDAD, { linea_unit_scope_type: "unit_type", linea_unit_type_id: 3 }), false);
  assert.equal(lineaAlcanzaLaUnidad(UNIDAD, { linea_unit_scope_type: "unit_type" }), false);
});

test("unidad exacta: sólo ésa; y un ámbito desconocido se trata igual", () => {
  assert.equal(lineaAlcanzaLaUnidad(UNIDAD, { linea_unit_scope_type: "unit_exact", linea_unit_id: 5 }), true);
  assert.equal(lineaAlcanzaLaUnidad(UNIDAD, { linea_unit_scope_type: "unit_exact", linea_unit_id: 6 }), false);
  assert.equal(lineaAlcanzaLaUnidad(UNIDAD, { linea_unit_scope_type: "unit_exact" }), false);
  assert.equal(lineaAlcanzaLaUnidad(UNIDAD, { linea_unit_scope_type: "lo_que_sea", linea_unit_id: 5 }), true);
  assert.equal(lineaAlcanzaLaUnidad(UNIDAD, {}), false);
});

test("un puesto: el cargo de la línea filtra antes que el ámbito, y sin cargo en la línea no filtra", () => {
  const todas = { linea_unit_scope_type: "all_units" };
  assert.equal(lineaAlcanzaAlPuesto({ ...UNIDAD, cargo_id: 7 }, { ...todas, linea_cargo_id: 7 }), true);
  assert.equal(lineaAlcanzaAlPuesto({ ...UNIDAD, cargo_id: 7 }, { ...todas, linea_cargo_id: 8 }), false);
  assert.equal(lineaAlcanzaAlPuesto({ ...UNIDAD, cargo_id: 7 }, todas), true);
  assert.equal(
    lineaAlcanzaAlPuesto({ ...UNIDAD, cargo_id: 7 }, { linea_unit_scope_type: "unit_exact", linea_unit_id: 6, linea_cargo_id: 7 }),
    false
  );
});

test("«todas» acotada por naturaleza: sólo las de esa naturaleza; sin acotar, cualquiera", () => {
  const jerarquicas = { linea_unit_scope_type: "all_units", linea_unit_naturaleza: "jerarquica" };
  const organos = { linea_unit_scope_type: "all_units", linea_unit_naturaleza: "colegiado" };
  assert.equal(lineaAlcanzaLaUnidad({ ...UNIDAD, unit_naturaleza: "jerarquica" }, jerarquicas), true);
  assert.equal(lineaAlcanzaLaUnidad({ ...UNIDAD, unit_naturaleza: "colegiado" }, jerarquicas), false);
  assert.equal(lineaAlcanzaLaUnidad({ ...UNIDAD, unit_naturaleza: "colegiado" }, organos), true);
  // Sin acotar —el Proceso por defecto— alcanza a las dos.
  assert.equal(lineaAlcanzaLaUnidad({ ...UNIDAD, unit_naturaleza: "colegiado" }, { linea_unit_scope_type: "all_units" }), true);
  // Y si quien llama no trae la naturaleza de la unidad, la respuesta es NO: mejor esconder.
  assert.equal(lineaAlcanzaLaUnidad(UNIDAD, jerarquicas), false);
});

// LA OTRA FORMA DE LA MISMA PREGUNTA vive en el esquema, para quien pregunta dentro de una consulta.
// Esto no ejecuta SQL: comprueba que la función dice lo mismo, rama por rama.
test("la función del esquema dice lo mismo que la de aquí", () => {
  const esquema = fs.readFileSync(new URL("../../../database/postgres_schema.sql", import.meta.url), "utf8");
  const cuerpo = esquema.slice(esquema.indexOf("FUNCTION public.linea_alcanza_unidad(")).split("$$;")[0];
  assert.match(cuerpo, /WHEN 'all_units' THEN ambito_naturaleza IS NULL OR EXISTS \(/);
  assert.match(cuerpo, /ut\.id = tipo_de_unidad AND ut\.naturaleza = ambito_naturaleza/);
  assert.match(cuerpo, /WHEN 'unit_type' THEN ambito_tipo IS NOT NULL AND tipo_de_unidad = ambito_tipo/);
  assert.match(cuerpo, /WHEN 'unit_exact' THEN ambito_unidad IS NOT NULL AND unidad = ambito_unidad/);
  assert.match(cuerpo, /ELSE FALSE/);
});
