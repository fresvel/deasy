// Characterization: LA PUERTA PARA ENCARGAR (D-59, F40.P6.T2).
//
// El Proceso por defecto es la puerta: un vínculo SIN plantilla, de emisión única y recorrido libre
// (S·P·L). Cada puesto tiene su entregable de puerta, que se crea la primera vez que se pide
// (`asegurarPuertaDelPuesto`) lanzando el Proceso por defecto sólo para ese puesto. La puerta no se
// entrega: no lleva documento, no sale en el panel ni en las bandejas, no admite archivos y no es
// trabajo atascado en el panel del jefe. De ella cuelgan los encargos (P6.T3).
//
// El nombre lleva una `z` más que el del puesto principal: corre después de `zz_task_generation`,
// que lanza el Proceso por defecto y deja ya una puerta en cada puesto que existía.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { get, post } from "../lib/http.mjs";
import { tokenFor } from "../lib/auth.mjs";
import { waitForReady } from "../lib/readiness.mjs";
import { query, closeDb } from "../lib/db.mjs";
import { FIXTURE } from "../config.mjs";
import { getPostgresPool } from "../../../config/postgres.js";
import { asegurarPuertaDelPuesto } from "../../../services/admin/generation/puerta.js";
import { FRASE_PUERTA_SIN_SUBIDA } from "../../../services/documents/DeliverableUploadService.js";

// Un puesto nuevo, vacante, en Tecnologías de la Información (unidad 8, cargo Docente): ningún
// lanzamiento anterior lo cubrió, así que su puerta la crea esta suite.
const PUESTO_NUEVO = 9801;
// El puesto que ocupa el usuario de referencia: su puerta ya la dejó `zz_task_generation`.
const PUESTO_DEL_USUARIO = 25;

// El puesto no se borra: la vida de un puesto que ya rige no se borra, se termina (frente 27). Se
// le pone fin y, si la suite vuelve a correr, se le abre una vida nueva.
const LIMPIEZA = `
  DELETE FROM task_item_tenures WHERE task_item_id IN (SELECT id FROM task_items WHERE responsible_position_id = ${PUESTO_NUEVO});
  DELETE FROM task_items WHERE responsible_position_id = ${PUESTO_NUEVO};
  UPDATE position_vigencias SET vigente_hasta = CURRENT_DATE, fin_origen = 'carga_inicial'
   WHERE position_id = ${PUESTO_NUEVO} AND vigente_hasta IS NULL;
`;

const vinculoDeLaPuerta = async () => {
  const filas = await query(
    `SELECT v.id, v.emision, v.recorrido
       FROM vinculos v
      WHERE v.edicion_de_proceso_id = $1 AND v.edicion_id IS NULL`,
    [FIXTURE.definitionId],
  );
  return filas;
};

const puertaDe = async (puesto) => {
  const filas = await query(
    `SELECT ti.id, ti.origen, ti.vinculo_id, pde.es_puerta, pde.edicion_id
       FROM task_items ti
       JOIN plantilla_del_entregable pde ON pde.task_item_id = ti.id
      WHERE ti.responsible_position_id = $1 AND pde.es_puerta`,
    [puesto],
  );
  return filas;
};

// Busca el entregable en cualquier nivel de la respuesta: por `task_item_id`, o por `id` en un objeto
// que tenga forma de entregable.
const aparece = (cuerpo, taskItemId) => {
  let visto = false;
  const recorrer = (v) => {
    if (visto || v === null || typeof v !== "object") return;
    if (Array.isArray(v)) return v.forEach(recorrer);
    if (Number(v.task_item_id) === taskItemId) visto = true;
    if (Number(v.id) === taskItemId && ("responsible_position_id" in v || "document_status" in v || "vinculo_id" in v)) {
      visto = true;
    }
    Object.values(v).forEach(recorrer);
  };
  recorrer(cuerpo);
  return visto;
};

before(async () => {
  await waitForReady();
  await query(LIMPIEZA);
  await query(
    `INSERT INTO unit_positions (id, unit_id, slot_no, position_type, cargo_id)
     VALUES (${PUESTO_NUEVO}, 8, 98, 'real', 2) ON CONFLICT (id) DO NOTHING;
     INSERT INTO position_vigencias (position_id, vigente_desde, inicio_origen)
     SELECT ${PUESTO_NUEVO}, CURRENT_DATE, 'carga_inicial' WHERE NOT puesto_rige(${PUESTO_NUEVO});`,
  );
});

after(async () => {
  await query(LIMPIEZA);
  await closeDb();
});

test("el Proceso por defecto tiene un solo vínculo sin plantilla, de emisión única y recorrido libre", async () => {
  const vinculos = await vinculoDeLaPuerta();
  assert.equal(vinculos.length, 1);
  assert.equal(vinculos[0].emision, "unica");
  assert.equal(vinculos[0].recorrido, "libre");
});

test("asegurar la puerta de un puesto nuevo la crea, anclada a él y sin documento", async () => {
  assert.equal((await puertaDe(PUESTO_NUEVO)).length, 0, "el puesto nuevo no tiene puerta todavía");
  const id = await asegurarPuertaDelPuesto(getPostgresPool(), PUESTO_NUEVO);
  assert.ok(id, "debe devolverse el entregable de la puerta");

  const [puerta] = await puertaDe(PUESTO_NUEVO);
  assert.equal(Number(puerta.id), Number(id));
  assert.equal(puerta.origen, "lanzamiento");
  assert.equal(puerta.edicion_id, null, "la puerta no tiene plantilla");
  const versiones = await query(`SELECT 1 FROM document_versions WHERE task_item_id = $1`, [id]);
  assert.equal(versiones.length, 0, "la puerta no lleva documento");
});

test("asegurarla otra vez devuelve la misma: una puerta por puesto", async () => {
  const [antes] = await puertaDe(PUESTO_NUEVO);
  const id = await asegurarPuertaDelPuesto(getPostgresPool(), PUESTO_NUEVO);
  assert.equal(Number(id), Number(antes.id));
  assert.equal((await puertaDe(PUESTO_NUEVO)).length, 1);
});

test("la puerta del usuario no sale en su panel ni en su menú de bandejas", async () => {
  const [puerta] = await puertaDe(PUESTO_DEL_USUARIO);
  assert.ok(puerta, "zz_task_generation debe haber dejado la puerta del puesto del usuario");
  const token = await tokenFor("usuario");

  const panel = await get(`/users/${FIXTURE.usuarioPersonId}/process-definitions/${FIXTURE.definitionId}/panel`, { token });
  assert.equal(panel.status, 200, JSON.stringify(panel.body));
  assert.equal(aparece(panel.body, Number(puerta.id)), false, "la puerta no es un entregable del panel");

  const menu = await get(`/users/${FIXTURE.usuarioPersonId}/menu`, { token });
  assert.equal(menu.status, 200, JSON.stringify(menu.body));
  assert.equal(aparece(menu.body, Number(puerta.id)), false, "ni de las bandejas");
});

test("subir un archivo a la puerta se rechaza con 409 y dice por qué", async () => {
  const [puerta] = await puertaDe(PUESTO_DEL_USUARIO);
  const token = await tokenFor("usuario");
  const form = new FormData();
  form.append(
    "file",
    new Blob([Buffer.from("%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n")], { type: "application/pdf" }),
    "puerta.pdf",
  );
  const res = await post(
    `/users/${FIXTURE.usuarioPersonId}/process-definitions/${FIXTURE.definitionId}/task-items/${puerta.id}/upload-file`,
    { token, form },
  );
  assert.equal(res.status, 409, JSON.stringify(res.body));
  assert.match(JSON.stringify(res.body), new RegExp(FRASE_PUERTA_SIN_SUBIDA.slice(0, 40)));
});

test("la puerta de un puesto vacante no es trabajo atascado en el panel del jefe", async () => {
  const [puerta] = await puertaDe(PUESTO_NUEVO);
  const login = await post("/users/login", { body: { email: "coordinador.ti@domain.com", password: "Demo1234!" } });
  assert.equal(login.status, 200);
  const res = await get("/tarea/supervised-stuck", { token: login.body.token });
  assert.equal(res.status, 200);
  assert.equal(
    (res.body.items || []).some((i) => Number(i.id) === Number(puerta.id)),
    false,
    "la puerta no se entrega: no puede atascarse",
  );
});
