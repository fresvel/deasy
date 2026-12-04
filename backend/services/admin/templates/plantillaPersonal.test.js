// Tests unitarios de la plantilla personal (F25.P3.T10): cómo se nombra, qué se escribe al
// registrarla y qué devuelven sus dos lecturas. La subida al almacén y el encargo de punta a punta
// los recorre el flow `zz_encargo_plantilla_personal`, contra el almacén y la base de verdad.

import test from "node:test";
import assert from "node:assert/strict";

import {
  buscarPlantillaPersonalUsable,
  codigoDePlantillaPersonal,
  descartarPlantillaSubida,
  listarPlantillasPersonales,
  nombreDePlantillaPersonal,
  registrarPlantillaPersonal,
  subirPlantillaPersonal,
} from "./plantillaPersonal.js";

const conexionQueRegistra = (respuestas = []) => {
  const consultas = [];
  return {
    consultas,
    query: async (sql, params) => {
      consultas.push({ texto: String(sql).replace(/\s+/g, " ").trim(), params });
      return respuestas[consultas.length - 1] ?? [[]];
    },
  };
};

test("la plantilla se llama como su archivo, sin la extensión", () => {
  assert.equal(nombreDePlantillaPersonal("Formato de  informe mensual.docx"), "Formato de informe mensual");
  assert.equal(nombreDePlantillaPersonal("acta.v2.pdf"), "acta.v2");
  assert.equal(nombreDePlantillaPersonal(""), "Plantilla");
  assert.equal(nombreDePlantillaPersonal(`${"x".repeat(300)}.pdf`).length, 180, "cabe en `display_name`");
});

test("el código lleva al dueño, el nombre y un sufijo, y cabe en la columna", () => {
  assert.equal(
    codigoDePlantillaPersonal({ ownerPersonId: 3, displayName: "Formato de informe", sufijo: "ab12cd34" }),
    "personal_3_formato-de-informe_ab12cd34"
  );
  const largo = codigoDePlantillaPersonal({ ownerPersonId: 3, displayName: "x".repeat(300) });
  assert.ok(largo.length <= 180, `el código mide ${largo.length}`);
  assert.match(codigoDePlantillaPersonal({ ownerPersonId: 3, displayName: "¿?" }), /^personal_3_plantilla_[0-9a-f]{8}$/);
});

test("dos archivos con el mismo nombre dan dos códigos distintos", () => {
  const uno = codigoDePlantillaPersonal({ ownerPersonId: 3, displayName: "Formato" });
  const otro = codigoDePlantillaPersonal({ ownerPersonId: 3, displayName: "Formato" });
  assert.notEqual(uno, otro);
});

test("registrar escribe el catálogo personal con dueño y proceso, y la edición ya publicada", async () => {
  const conexion = conexionQueRegistra([[{ insertId: 40 }], [{ insertId: 41 }]]);
  const subida = {
    code: "personal_3_formato_ab12cd34",
    displayName: "Formato",
    storageVersion: "1.0.0",
    baseObjectPrefix: "Users/3/AdHoc/personal_3_formato_ab12cd34/1.0.0/",
    availableFormats: { pdf: { entry_object_key: "Users/3/AdHoc/personal_3_formato_ab12cd34/1.0.0/template/pdf/" } },
    contentHash: "abc",
  };

  const edicionId = await registrarPlantillaPersonal(conexion, { subida, ownerPersonId: 3, ownerProcessId: 1 });

  assert.equal(edicionId, 41);
  assert.equal(conexion.consultas.length, 2);
  assert.match(conexion.consultas[0].texto, /^INSERT INTO catalogo_documental .* VALUES \(\?, \?, 'ad_hoc', \?, \?\)$/);
  assert.deepEqual(conexion.consultas[0].params, ["personal_3_formato_ab12cd34", "Formato", 3, 1]);
  assert.match(conexion.consultas[1].texto, /^INSERT INTO ediciones .* VALUES \(\?, \?, 'published', \?, \?, \?, 1\)$/);
  assert.deepEqual(conexion.consultas[1].params, [
    40,
    "1.0.0",
    subida.baseObjectPrefix,
    JSON.stringify(subida.availableFormats),
    "abc",
  ]);
});

test("la lista filtra por dueño y proceso y devuelve sólo lo que hace falta para elegir", async () => {
  const creada = new Date("2026-12-04T10:00:00Z");
  const conexion = conexionQueRegistra([[[
    { edicion_id: "41", nombre: "Formato", available_formats: '{"docx":{"entry_object_key":"x/"}}', creada_en: creada },
  ]]]);

  const plantillas = await listarPlantillasPersonales(conexion, { ownerPersonId: 3, processId: 1 });

  assert.deepEqual(plantillas, [{ edicion_id: 41, nombre: "Formato", formatos: ["docx"], creada_en: creada }]);
  assert.deepEqual(conexion.consultas[0].params, [3, 1]);
  assert.match(conexion.consultas[0].texto, /cd\.template_scope = 'ad_hoc' AND cd\.owner_person_id = \? AND cd\.owner_process_id = \?/);
  assert.match(conexion.consultas[0].texto, /ed\.lifecycle_state = 'published' AND ed\.is_active = 1/);
});

test("una plantilla ajena, de otro proceso o retirada no es usable", async () => {
  const conexion = conexionQueRegistra([[[]]]);

  assert.equal(
    await buscarPlantillaPersonalUsable(conexion, { edicionId: 41, ownerPersonId: 2, processId: 1 }),
    null
  );
  assert.deepEqual(conexion.consultas[0].params, [41, 2, 1]);
  assert.match(
    conexion.consultas[0].texto,
    /WHERE ed\.id = \? AND cd\.template_scope = 'ad_hoc' AND cd\.owner_person_id = \? AND cd\.owner_process_id = \? AND ed\.lifecycle_state = 'published' AND ed\.is_active = 1/
  );
});

test("subir rechaza un archivo que la política no admite, antes de tocar el almacén", async () => {
  await assert.rejects(
    subirPlantillaPersonal({ file: { originalname: "payload.sh", buffer: Buffer.from("x") }, ownerPersonId: 3 }),
    /El archivo de la plantilla no es válido/
  );
  await assert.rejects(
    subirPlantillaPersonal({ file: { originalname: "f.pdf" }, ownerPersonId: 3 }),
    /El archivo de la plantilla no es válido/
  );
});

test("descartar sin nada subido no hace nada", async () => {
  await descartarPlantillaSubida(null);
  await descartarPlantillaSubida({});
});
