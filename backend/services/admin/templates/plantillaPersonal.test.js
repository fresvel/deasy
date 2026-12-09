// Tests unitarios de la plantilla personal (F25.P3.T10): cómo se nombra, qué se escribe al
// registrarla y qué devuelven sus dos lecturas. La subida al almacén y el encargo de punta a punta
// los recorre el flow `zz_encargo_plantilla_personal`, contra el almacén y la base de verdad.

import test from "node:test";
import assert from "node:assert/strict";

import {
  buscarMiPlantilla,
  buscarPlantillaPersonalUsable,
  codigoDePlantillaPersonal,
  descartarPlantillaSubida,
  listarMisPlantillas,
  listarPlantillasPersonales,
  nombreDePlantillaPersonal,
  nombreParaRenombrar,
  registrarPlantillaPersonal,
  renombrarMiPlantilla,
  retirarMiPlantilla,
  restaurarMiPlantilla,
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
  assert.match(conexion.consultas[1].texto, /^INSERT INTO ediciones .* VALUES \(\?, \?, 'published', \?, \?, \?\)$/);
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
  assert.match(conexion.consultas[0].texto, /ed\.lifecycle_state = 'published' ORDER/);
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
    /WHERE ed\.id = \? AND cd\.template_scope = 'ad_hoc' AND cd\.owner_person_id = \? AND cd\.owner_process_id = \? AND ed\.lifecycle_state = 'published' LIMIT/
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

// ── «Mis plantillas»: listar todas, renombrar y retirar (F25.P3.T17) ─────────────────────────

const FORMATOS = '{"pdf":{"entry_object_key":"x/"}}';
const filaDeEdicion = (extra = {}) => ({
  edicion_id: "41",
  nombre: "Formato",
  available_formats: FORMATOS,
  creada_en: new Date("2026-12-04T10:00:00Z"),
  lifecycle_state: "published",
  ...extra,
});

test("«mis plantillas» trae todas las propias, con su estado, su proceso y cuántos entregables la usan", async () => {
  const conexion = conexionQueRegistra([[[
    filaDeEdicion({ proceso_id: "7", proceso: "Proceso por defecto", entregables: "2" }),
    filaDeEdicion({ edicion_id: "40", nombre: "Vieja", lifecycle_state: "retired", proceso_id: "7", proceso: "Proceso por defecto", entregables: "0" }),
  ]]]);

  const plantillas = await listarMisPlantillas(conexion, { ownerPersonId: 3 });

  assert.deepEqual(plantillas.map(({ creada_en: _fecha, ...resto }) => resto), [
    { edicion_id: 41, nombre: "Formato", formatos: ["pdf"], estado: "vigente", proceso_id: 7, proceso: "Proceso por defecto", encargo_libre: false, entregables: 2 },
    { edicion_id: 40, nombre: "Vieja", formatos: ["pdf"], estado: "retirada", proceso_id: 7, proceso: "Proceso por defecto", encargo_libre: false, entregables: 0 },
  ]);
  assert.deepEqual(conexion.consultas[0].params, [3]);
  assert.match(conexion.consultas[0].texto, /cd\.template_scope = 'ad_hoc' AND cd\.owner_person_id = \?/);
  assert.doesNotMatch(conexion.consultas[0].texto, /WHERE.*lifecycle_state = 'published' ORDER/, "no filtra por estado");
  assert.doesNotMatch(conexion.consultas[0].texto, /owner_process_id = \?/, "ni por proceso");
});

// F36.P10.T2: la plantilla del proceso que aloja los encargos libres sale marcada, por su id y no
// por su nombre; la de otro proceso, no.
test("«mis plantillas» marca las del proceso de los encargos libres", async () => {
  const conexion = conexionQueRegistra([[[
    filaDeEdicion({ proceso_id: "7", proceso: "Proceso por defecto", entregables: "1" }),
    filaDeEdicion({ edicion_id: "40", proceso_id: "9", proceso: "Informe de gestión docente", entregables: "0" }),
  ]]]);

  const plantillas = await listarMisPlantillas(conexion, { ownerPersonId: 3, procesoDeEncargosId: 7 });

  assert.deepEqual(plantillas.map((p) => [p.edicion_id, p.encargo_libre]), [[41, true], [40, false]]);
});

// Lo dice el estado y nada más: la bandera `is_active` que podía contradecirlo se retiró (F25.P9.T40).
test("una edición retirada cuenta como retirada", async () => {
  const conexion = conexionQueRegistra([[[filaDeEdicion({ lifecycle_state: "retired" })]]]);
  const plantilla = await buscarMiPlantilla(conexion, { edicionId: 41, ownerPersonId: 3 });
  assert.equal(plantilla.estado, "retirada");
});

test("el nombre nuevo se recorta, no queda vacío y cabe en la columna", () => {
  assert.equal(nombreParaRenombrar("  Acta   de reunión \n"), "Acta de reunión");
  assert.equal(nombreParaRenombrar("x".repeat(180)).length, 180);
  for (const vacio of ["", "   ", null, undefined]) {
    assert.throws(() => nombreParaRenombrar(vacio), (error) => error.statusCode === 400 && /vacío/.test(error.message));
  }
  assert.throws(() => nombreParaRenombrar("x".repeat(181)), (error) => error.statusCode === 400 && /180/.test(error.message));
});

test("renombrar escribe sólo el nombre visible, y sólo en la plantilla personal de su dueño", async () => {
  const conexion = conexionQueRegistra([[{ affectedRows: 1 }], [[filaDeEdicion({ nombre: "Acta" })]]]);

  const plantilla = await renombrarMiPlantilla(conexion, { edicionId: 41, ownerPersonId: 3, nombre: " Acta " });

  assert.match(
    conexion.consultas[0].texto,
    /^UPDATE catalogo_documental cd SET display_name = \? FROM ediciones ed WHERE ed\.catalogo_documental_id = cd\.id AND ed\.id = \? AND cd\.template_scope = 'ad_hoc' AND cd\.owner_person_id = \?$/
  );
  assert.deepEqual(conexion.consultas[0].params, ["Acta", 41, 3]);
  assert.equal(plantilla.nombre, "Acta");
  assert.equal(plantilla.estado, "vigente");
  assert.ok(!("available_formats" in plantilla), "la dirección en el almacén no sale en la respuesta");
});

test("renombrar la de otra persona es un 404, y un nombre vacío no llega a la base", async () => {
  const ajena = conexionQueRegistra([[{ affectedRows: 0 }]]);
  await assert.rejects(
    renombrarMiPlantilla(ajena, { edicionId: 41, ownerPersonId: 2, nombre: "Acta" }),
    (error) => error.statusCode === 404
  );
  const vacia = conexionQueRegistra();
  await assert.rejects(
    renombrarMiPlantilla(vacia, { edicionId: 41, ownerPersonId: 3, nombre: "  " }),
    (error) => error.statusCode === 400
  );
  assert.equal(vacia.consultas.length, 0);
});

// D-45 (F25.P9.T38): retirar depende del uso. Con uso, la edición queda retirada y no se borra nada.
const usoDe = (extra = {}) => ({ id: 41, catalogo_documental_id: 19, lifecycle_state: "published", base_object_prefix: "Users/3/x/", usos: 1, ...extra });

test("retirar una plantilla que se usa la deja retirada y no borra nada", async () => {
  const conexion = conexionQueRegistra([[[usoDe()]], [{ affectedRows: 1 }], [[filaDeEdicion({ lifecycle_state: "retired" })]]]);
  const resultado = await retirarMiPlantilla(conexion, { edicionId: 41, ownerPersonId: 3 });

  assert.match(conexion.consultas[0].texto, /cd\.template_scope = 'ad_hoc' AND cd\.owner_person_id = \?/);
  assert.deepEqual(conexion.consultas[0].params, [41, 3]);
  assert.equal(conexion.consultas[1].texto, "UPDATE ediciones SET lifecycle_state = 'retired' WHERE id = ?");
  assert.equal(resultado.borrada, false);
  assert.equal(resultado.plantilla.estado, "retirada");
  assert.ok(conexion.consultas.every(({ texto }) => !/DELETE/i.test(texto)));
});

test("retirar una plantilla que nadie usa la borra: receta, edición, formato y carpeta", async () => {
  const conexion = conexionQueRegistra([[[usoDe({ usos: 0 })]]]);
  const transaccion = conexionQueRegistra();
  conexion.getConnection = async () => ({
    ...transaccion,
    beginTransaction: async () => {}, commit: async () => {}, rollback: async () => {}, release: () => {},
  });
  const carpetas = [];
  const resultado = await retirarMiPlantilla(conexion, { edicionId: 41, ownerPersonId: 3 }, {
    borrarCarpeta: async (bucket, prefijo) => { carpetas.push(prefijo); },
  });

  assert.deepEqual(resultado, { borrada: true, edicion_id: 41 });
  const textos = transaccion.consultas.map(({ texto }) => texto);
  assert.ok(textos.some((t) => /^DELETE FROM pasos_declarados WHERE edicion_id = \? AND accion = \?$/.test(t)), "la receta, por la puerta del dominio");
  assert.ok(textos.includes("DELETE FROM ediciones WHERE id = ?"));
  assert.ok(textos.includes("DELETE FROM catalogo_documental WHERE id = ?"));
  assert.deepEqual(carpetas, ["Users/3/x/"], "la carpeta del almacén, después de la base");
});

test("retirar la de otra persona es un 404; retirar la ya retirada, un 409", async () => {
  const ajena = conexionQueRegistra([[[]]]);
  await assert.rejects(retirarMiPlantilla(ajena, { edicionId: 41, ownerPersonId: 2 }), (error) => error.statusCode === 404);

  const repetida = conexionQueRegistra([[[usoDe({ lifecycle_state: "retired" })]]]);
  await assert.rejects(
    retirarMiPlantilla(repetida, { edicionId: 41, ownerPersonId: 3 }),
    (error) => error.statusCode === 409 && /ya estaba retirada/.test(error.message)
  );
});

test("restaurar devuelve a vigente una retirada; una vigente no se restaura", async () => {
  const conexion = conexionQueRegistra([[[usoDe({ lifecycle_state: "retired" })]], [{ affectedRows: 1 }], [[filaDeEdicion()]]]);
  const plantilla = await restaurarMiPlantilla(conexion, { edicionId: 41, ownerPersonId: 3 });
  assert.equal(conexion.consultas[1].texto, "UPDATE ediciones SET lifecycle_state = 'published' WHERE id = ?");
  assert.equal(plantilla.estado, "vigente");

  const vigente = conexionQueRegistra([[[usoDe()]]]);
  await assert.rejects(restaurarMiPlantilla(vigente, { edicionId: 41, ownerPersonId: 3 }), (error) => error.statusCode === 409);
});
