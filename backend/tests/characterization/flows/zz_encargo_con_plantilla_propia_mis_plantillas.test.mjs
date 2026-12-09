// «MIS PLANTILLAS», POR HTTP (frente 25, D-40 — F25.P3.T17).
//
// Las plantillas personales nacen al encargar (`zz_encargo_con_plantilla_propia`) y hasta aquí
// sólo se acumulaban. Este flow recorre lo que su dueño hace con ellas después:
//
//   1. la lista completa: todas las suyas, con su proceso, su estado y cuántos entregables la usan;
//   2. descargar su archivo;
//   3. renombrar: cambia el nombre visible y nada más;
//   4. retirar: deja de ofrecerse en el encargo y el backend rechaza encargar con ella, pero el
//      entregable que ya la usaba sigue igual;
//   5. otra persona no puede nada de lo anterior, tenga el rol que tenga.
//
// ── El nombre elige la ventana ─────────────────────────────────────────────────────────────
// Va justo detrás de su hermano y, como él, escribe y se limpia en el `after`. No tiene goldens:
// los ids y los códigos (con sufijo al azar) cambian en cada corrida. Sus plantillas se localizan
// por el CÓDIGO, que no cambia al renombrar; el nombre sí.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { get, patch, post } from "../lib/http.mjs";
import { tokenFor } from "../lib/auth.mjs";
import { waitForReady } from "../lib/readiness.mjs";
import { query, cleanupGeneralTaskGraphByItemTitlePrefix, closeDb } from "../lib/db.mjs";
import { FIXTURE } from "../config.mjs";
import { removeAlmacenPrefix } from "../../../services/admin/kernel/storage.js";
import { ALMACEN_TEMPLATES_BUCKET } from "../../../services/admin/kernel/constants.js";

const {
  adminPersonId: ADMIN,
  gestorPersonId: GESTOR,
  usuarioPersonId: USUARIO,
  unitId: UNIT_ID,
  processId: PROCESS_ID,
} = FIXTURE;

const TITULO = "zz char mis plantillas";
const NOMBRE_A = "zz char mis plantillas acta";
// Con tilde y eñe: el nombre del archivo viaja en el multipart y tiene que llegar entero.
const NOMBRE_B = "zz char mis plantillas informe único del año";
const CODIGOS = `personal_${USUARIO}_zz-char-mis-plantillas-%`;
const CODIGO_AJENA = "char-mis-plantillas-del-gestor";
const PDF = "%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n";
const FLUJO = { entrega: [{ person_id: GESTOR }], firma: [{ person_id: ADMIN }] };
const RECHAZO = "La plantilla elegida no es tuya, está retirada o no pertenece a este proceso.";

const estado = {};

const encargoConArchivo = (nombre, titulo) => ({
  title: titulo,
  unit_id: UNIT_ID,
  recipient_person_id: GESTOR,
  flow: JSON.stringify(FLUJO),
  plantilla_file: { filename: `${nombre}.pdf`, content: PDF, contentType: "application/pdf" },
});

const encargoConPropia = (edicionId, titulo) => ({
  title: titulo,
  unit_id: UNIT_ID,
  recipient_person_id: GESTOR,
  flow: FLUJO,
  plantilla_edicion_id: edicionId,
});

const filaDe = async (edicionId) => {
  const [fila] = await query(
    `SELECT cd.code, cd.display_name, cd.template_scope, cd.owner_person_id, cd.owner_process_id,
            ed.lifecycle_state, ed.base_object_prefix
       FROM ediciones ed
       INNER JOIN catalogo_documental cd ON cd.id = ed.catalogo_documental_id
      WHERE ed.id = $1`,
    [edicionId]
  );
  return fila;
};

const todasLasDe = async (rol, personId) => {
  const res = await get(`/users/${personId}/plantillas-personales/todas`, { token: await tokenFor(rol) });
  assert.equal(res.status, 200);
  return res.body?.plantillas ?? [];
};

const limpiar = async () => {
  await cleanupGeneralTaskGraphByItemTitlePrefix(TITULO);
  const prefijos = await query(
    `SELECT ed.base_object_prefix
       FROM ediciones ed
       INNER JOIN catalogo_documental cd ON cd.id = ed.catalogo_documental_id
      WHERE cd.template_scope = 'ad_hoc' AND (cd.code LIKE $1 OR cd.code = $2)`,
    [CODIGOS, CODIGO_AJENA]
  );
  await query(
    `DELETE FROM ediciones
      WHERE catalogo_documental_id IN (
        SELECT id FROM catalogo_documental WHERE template_scope = 'ad_hoc' AND (code LIKE $1 OR code = $2)
      )`,
    [CODIGOS, CODIGO_AJENA]
  );
  await query(
    "DELETE FROM catalogo_documental WHERE template_scope = 'ad_hoc' AND (code LIKE $1 OR code = $2)",
    [CODIGOS, CODIGO_AJENA]
  );
  for (const { base_object_prefix: prefijo } of prefijos) {
    if (String(prefijo).startsWith("Users/")) {
      await removeAlmacenPrefix(ALMACEN_TEMPLATES_BUCKET, prefijo).catch(() => {});
    }
  }
};

before(async () => {
  await waitForReady();
  await limpiar();

  // Dos plantillas del usuario, nacidas como nacen: encargando con un archivo. La A se usa además
  // en un segundo encargo, para que su cuenta de entregables sea 2.
  const token = await tokenFor("usuario");
  const a = await post(`/users/${USUARIO}/general-tasks`, { token, form: encargoConArchivo(NOMBRE_A, `${TITULO} (a)`) });
  assert.equal(a.status, 200, `no se pudo crear la plantilla A: ${JSON.stringify(a.body)}`);
  estado.a = Number(a.body.plantilla_edicion_id);
  estado.entregableA = Number(a.body.task_item_id);
  estado.definicionId = Number(a.body.definition_id);
  const b = await post(`/users/${USUARIO}/general-tasks`, { token, form: encargoConArchivo(NOMBRE_B, `${TITULO} (b)`) });
  assert.equal(b.status, 200, `no se pudo crear la plantilla B: ${JSON.stringify(b.body)}`);
  estado.b = Number(b.body.plantilla_edicion_id);
  const otra = await post(`/users/${USUARIO}/general-tasks`, { token, body: encargoConPropia(estado.a, `${TITULO} (a, otra vez)`) });
  assert.equal(otra.status, 200, `no se pudo reutilizar la plantilla A: ${JSON.stringify(otra.body)}`);

  // La de OTRA persona, a mano por el mismo motivo que en el flow hermano: el gestor de la fixture
  // no tiene puesto desde el que encargar.
  const [ajena] = await query(
    `INSERT INTO catalogo_documental (code, display_name, template_scope, owner_person_id, owner_process_id)
     VALUES ($1, 'Plantilla del gestor', 'ad_hoc', $2, $3)
     RETURNING id`,
    [CODIGO_AJENA, GESTOR, PROCESS_ID]
  );
  const [edicionAjena] = await query(
    `INSERT INTO ediciones (catalogo_documental_id, storage_version, lifecycle_state, base_object_prefix, available_formats)
     VALUES ($1, '1.0.0', 'published', 'Characterization/ajena-mis-plantillas/', '{}'::jsonb)
     RETURNING id`,
    [ajena.id]
  );
  estado.ajena = Number(edicionAjena.id);
});

after(async () => {
  await limpiar();
  await closeDb();
});

// ─── 1. La lista completa ─────────────────────────────────────────────────────────────────────

test("«mis plantillas» trae todas las propias, con proceso, estado y cuántos entregables la usan", async () => {
  const mias = (await todasLasDe("usuario", USUARIO)).filter((p) => [estado.a, estado.b].includes(Number(p.edicion_id)));
  assert.deepEqual(mias.map((p) => Number(p.edicion_id)), [estado.b, estado.a], "la más reciente primero");
  const [b, a] = mias;
  assert.deepEqual(
    Object.keys(a).sort(),
    ["creada_en", "edicion_id", "encargo_libre", "entregables", "estado", "formatos", "nombre", "proceso", "proceso_id"]
  );
  // F36.P10.T2: nació en un encargo libre, así que es del proceso que los aloja y la pantalla dice
  // «Encargo libre» en vez de su nombre.
  assert.equal(a.encargo_libre, true);
  assert.equal(a.nombre, NOMBRE_A);
  assert.deepEqual(a.formatos, ["pdf"]);
  assert.equal(a.estado, "vigente");
  assert.equal(Number(a.proceso_id), PROCESS_ID);
  const [proceso] = await query("SELECT name FROM processes WHERE id = $1", [PROCESS_ID]);
  assert.equal(a.proceso, proceso.name);
  assert.equal(a.entregables, 2, "dos encargos usan la A");
  assert.equal(b.entregables, 1);
  assert.equal(b.nombre, NOMBRE_B, "el nombre conserva sus tildes");
  assert.ok(!Number.isNaN(Date.parse(a.creada_en)));
});

test("la lista de una persona no trae las de otra", async () => {
  const delGestor = (await todasLasDe("gestor", GESTOR)).map((p) => Number(p.edicion_id));
  assert.ok(delGestor.includes(estado.ajena));
  assert.ok(!delGestor.includes(estado.a) && !delGestor.includes(estado.b));
});

// ─── 2. Otra persona no puede ─────────────────────────────────────────────────────────────────

test("nadie lista, descarga, renombra ni retira en la cuenta de otro: 403, sea gestor o admin", async () => {
  for (const rol of ["gestor", "admin"]) {
    const token = await tokenFor(rol);
    const base = `/users/${USUARIO}/plantillas-personales`;
    const respuestas = [
      await get(`${base}/todas`, { token }),
      await get(`${base}/${estado.a}/archivo`, { token }),
      await patch(`${base}/${estado.a}`, { token, body: { nombre: "robada" } }),
      await post(`${base}/${estado.a}/retirar`, { token, body: {} }),
    ];
    assert.deepEqual(respuestas.map((r) => r.status), [403, 403, 403, 403], `${rol} en la cuenta del usuario`);
  }
});

test("y desde la cuenta propia, la plantilla de otro no existe: 404", async () => {
  const token = await tokenFor("gestor");
  const base = `/users/${GESTOR}/plantillas-personales/${estado.a}`;
  const respuestas = [
    await get(`${base}/archivo`, { token }),
    await patch(base, { token, body: { nombre: "robada" } }),
    await post(`${base}/retirar`, { token, body: {} }),
  ];
  assert.deepEqual(respuestas.map((r) => r.status), [404, 404, 404]);
  const fila = await filaDe(estado.a);
  assert.equal(fila.display_name, NOMBRE_A, "nadie la renombró");
  assert.equal(fila.lifecycle_state, "published", "nadie la retiró");
});

test("una plantilla institucional no se toca por aquí aunque se sepa su edición", async () => {
  const [oficial] = await query(
    `SELECT ed.id FROM ediciones ed
      INNER JOIN catalogo_documental cd ON cd.id = ed.catalogo_documental_id
      WHERE cd.template_scope = 'official' ORDER BY ed.id LIMIT 1`
  );
  assert.ok(oficial, "la fixture no trae ninguna plantilla institucional");
  const res = await post(`/users/${USUARIO}/plantillas-personales/${oficial.id}/retirar`, {
    token: await tokenFor("usuario"),
    body: {},
  });
  assert.equal(res.status, 404);
});

// ─── 3. Descargar y renombrar ─────────────────────────────────────────────────────────────────

test("su dueño descarga el archivo tal cual lo subió, con el nombre de la plantilla", async () => {
  const res = await get(`/users/${USUARIO}/plantillas-personales/${estado.a}/archivo`, { token: await tokenFor("usuario") });
  assert.equal(res.status, 200);
  assert.match(res.headers["content-type"] ?? "", /application\/pdf/);
  assert.match(res.headers["content-disposition"] ?? "", /attachment; filename=".*\.pdf"/);
  assert.equal(res.body, PDF);
});

test("renombrar exige un nombre: ni vacío ni más largo que la columna", async () => {
  const token = await tokenFor("usuario");
  const ruta = `/users/${USUARIO}/plantillas-personales/${estado.a}`;
  const vacio = await patch(ruta, { token, body: { nombre: "   " } });
  assert.equal(vacio.status, 400);
  assert.equal(vacio.body?.message, "El nombre de la plantilla no puede quedar vacío.");
  const largo = await patch(ruta, { token, body: { nombre: "x".repeat(181) } });
  assert.equal(largo.status, 400);
  assert.equal(largo.body?.message, "El nombre de la plantilla admite hasta 180 caracteres.");
  assert.equal((await filaDe(estado.a)).display_name, NOMBRE_A);
});

test("renombrar cambia el nombre visible, recortado, y deja el código y el almacén donde estaban", async () => {
  const antes = await filaDe(estado.a);
  const res = await patch(`/users/${USUARIO}/plantillas-personales/${estado.a}`, {
    token: await tokenFor("usuario"),
    body: { nombre: "  zz char   acta renombrada " },
  });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(res.body?.plantilla?.nombre, "zz char acta renombrada");
  assert.equal(res.body?.plantilla?.estado, "vigente");
  const despues = await filaDe(estado.a);
  assert.deepEqual(despues, { ...antes, display_name: "zz char acta renombrada" });
});

test("el encargo la ofrece ya con el nombre nuevo", async () => {
  const res = await get(`/users/${USUARIO}/plantillas-personales`, { token: await tokenFor("usuario") });
  const mia = (res.body?.plantillas ?? []).find((p) => Number(p.edicion_id) === estado.a);
  assert.equal(mia?.nombre, "zz char acta renombrada");
});

// ─── 4. Retirar ───────────────────────────────────────────────────────────────────────────────

test("retirar una plantilla en uso pasa su edición a `retired`, sin borrar nada", async () => {
  const antes = await filaDe(estado.a);
  const res = await post(`/users/${USUARIO}/plantillas-personales/${estado.a}/retirar`, {
    token: await tokenFor("usuario"),
    body: {},
  });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(res.body?.plantilla?.estado, "retirada");
  assert.deepEqual(await filaDe(estado.a), { ...antes, lifecycle_state: "retired" });
  const [usos] = await query("SELECT COUNT(*)::int AS n FROM task_items WHERE edicion_id = $1", [estado.a]);
  assert.equal(usos.n, 2, "los entregables que la usaban siguen apuntándola");
});

test("retirarla otra vez es un 409", async () => {
  const res = await post(`/users/${USUARIO}/plantillas-personales/${estado.a}/retirar`, {
    token: await tokenFor("usuario"),
    body: {},
  });
  assert.equal(res.status, 409);
  assert.equal(res.body?.message, "La plantilla ya estaba retirada.");
});

test("la retirada no sale en la lista del encargo, y la otra sí", async () => {
  const res = await get(`/users/${USUARIO}/plantillas-personales`, { token: await tokenFor("usuario") });
  const ids = (res.body?.plantillas ?? []).map((p) => Number(p.edicion_id));
  assert.ok(!ids.includes(estado.a), "la retirada se sigue ofreciendo");
  assert.ok(ids.includes(estado.b));
});

test("pero sigue en «mis plantillas», marcada y detrás de las vigentes", async () => {
  const mias = (await todasLasDe("usuario", USUARIO)).filter((p) => [estado.a, estado.b].includes(Number(p.edicion_id)));
  assert.deepEqual(mias.map((p) => [Number(p.edicion_id), p.estado]), [[estado.b, "vigente"], [estado.a, "retirada"]]);
  assert.equal(mias[1].entregables, 2);
});

test("encargar con la retirada se rechaza aunque se mande su id, y no crea nada", async () => {
  const res = await post(`/users/${USUARIO}/general-tasks`, {
    token: await tokenFor("usuario"),
    body: encargoConPropia(estado.a, `${TITULO} (con la retirada)`),
  });
  assert.equal(res.status, 400);
  assert.equal(res.body?.message, RECHAZO);
  const [usos] = await query("SELECT COUNT(*)::int AS n FROM task_items WHERE edicion_id = $1", [estado.a]);
  assert.equal(usos.n, 2);
});

test("el entregable que ya la usaba la conserva: sale en el panel y quien lo recibió la descarga", async () => {
  const panel = await get(`/users/${USUARIO}/process-definitions/${estado.definicionId}/panel`, { token: await tokenFor("usuario") });
  assert.equal(panel.status, 200);
  const mio = (panel.body?.tasks ?? []).flatMap((tarea) => tarea.items ?? []).find((item) => Number(item.id) === estado.entregableA);
  assert.ok(mio, "el entregable desapareció del panel al retirar su plantilla");
  assert.equal(Number(mio.edicion_id), estado.a);
  assert.equal(mio.actions?.can_download_template, true);

  const descarga = await get(
    `/users/${GESTOR}/process-definitions/${estado.definicionId}/task-items/${estado.entregableA}/template-download`,
    { token: await tokenFor("gestor") }
  );
  assert.equal(descarga.status, 200, `la descarga respondió ${descarga.status}`);
  assert.match(descarga.headers["content-type"] ?? "", /application\/zip/);
});

test("su dueño aún la descarga y la renombra; lo que no hay es retirarla dos veces", async () => {
  const token = await tokenFor("usuario");
  const archivo = await get(`/users/${USUARIO}/plantillas-personales/${estado.a}/archivo`, { token });
  assert.equal(archivo.status, 200);
  const renombrada = await patch(`/users/${USUARIO}/plantillas-personales/${estado.a}`, { token, body: { nombre: "zz char acta vieja" } });
  assert.equal(renombrada.status, 200);
  assert.equal(renombrada.body?.plantilla?.estado, "retirada");
});

test("retirar una plantilla no toca las demás", async () => {
  assert.equal((await filaDe(estado.b)).lifecycle_state, "published");
  assert.equal((await filaDe(estado.ajena)).lifecycle_state, "published");
});
