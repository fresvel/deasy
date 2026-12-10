// ENCARGAR UN TRABAJO CON UNA PLANTILLA PROPIA, POR HTTP (frente 25, D-40 — F25.P3.T10).
//
// Una persona sube un archivo al encargar y de él nace su plantilla personal: suya y del proceso
// del encargo, con su edición ya publicada. El entregable llega a ella directamente, sin vínculo.
// La vez siguiente la elige de «mis plantillas» en vez de volver a subirla.
//
// El flow hermano, `zz_encargo_plantilla_personal`, prueba que los LECTORES sostienen un
// entregable sin vínculo y escribe sus filas a mano, porque cuando se hizo no había endpoint. Éste
// recorre el camino de verdad: todo lo que crea lo crea `POST /users/:id/general-tasks`.
//
//   1. el encargo con un PDF crea la plantilla personal, con dueño y proceso;
//   2. el entregable la usa sin vínculo, y quien lo recibe la descarga;
//   3. «mis plantillas» se la devuelve sólo a su dueño;
//   4. un segundo encargo la reutiliza, sin instrucciones (D-42);
//   5. los rechazos: tipo de archivo, plantilla ajena, ni archivo ni instrucciones, las dos a la
//      vez, y el encargo derivado;
//   6. si el encargo falla después de subir, no queda ni fila ni objeto en el almacén.
//
// ── El nombre elige la ventana ─────────────────────────────────────────────────────────────
// Escribe, así que va detrás de lo que fotografía la fixture entera, y se limpia en el `after`
// para que `zzzzzz_flow_steps_db`, que fotografía todas las recetas sin filtrar, no vea ni una
// fila suya. No tiene goldens: los ids y el código de la plantilla (que lleva un sufijo al azar)
// cambian en cada corrida, y lo que importa aquí son las relaciones, que se afirman una a una.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { get, post } from "../lib/http.mjs";
import { tokenFor } from "../lib/auth.mjs";
import { waitForReady } from "../lib/readiness.mjs";
import { query, cleanupGeneralTaskGraphByItemTitlePrefix, closeDb } from "../lib/db.mjs";
import { FIXTURE } from "../config.mjs";
import { listAlmacenObjects, removeAlmacenPrefix } from "../../../services/admin/kernel/storage.js";
import { ALMACEN_TEMPLATES_BUCKET } from "../../../services/admin/kernel/constants.js";

const {
  adminPersonId: ADMIN,
  gestorPersonId: GESTOR,
  usuarioPersonId: USUARIO,
  unitId: UNIT_ID,
  processId: PROCESS_ID,
} = FIXTURE;

const TITULO = "zz char encargo con plantilla propia";
// El nombre del archivo es el nombre de la plantilla: por él se la localiza y se la limpia.
const NOMBRE = "zz char formato propio";
const CODIGO_AJENA = "char-personal-del-gestor";
const PDF = "%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n";
// Lo elabora el gestor y lo firma el admin: quien encarga (el usuario) no es quien recibe.
const FLUJO = { entrega: [{ person_id: GESTOR }], firma: [{ person_id: ADMIN }] };

const estado = {};

const archivo = (filename = `${NOMBRE}.pdf`, contentType = "application/pdf") => ({
  filename,
  content: PDF,
  contentType,
});

// Un encargo con archivo viaja en multipart, donde todo campo es texto: el flujo va serializado.
const encargoConArchivo = (extra = {}) => ({
  title: TITULO,
  recipient_person_id: GESTOR,
  flow: JSON.stringify(FLUJO),
  plantilla_file: archivo(),
  ...extra,
});

const plantillasDe = (personId) => query(
  `SELECT cd.id, cd.code, cd.display_name, cd.propiedad, cd.owner_person_id, cd.owner_process_id,
          ed.id AS edicion_id, ed.lifecycle_state, ed.version, ed.base_object_prefix, ed.archivos
     FROM formatos cd
     INNER JOIN ediciones_de_formato ed ON ed.formato_id = cd.id
    WHERE cd.propiedad = 'personal' AND cd.owner_person_id = $1 AND cd.display_name = $2
    ORDER BY cd.id`,
  [personId, NOMBRE]
);

const objetosDe = (personId) => listAlmacenObjects(ALMACEN_TEMPLATES_BUCKET, `Users/${personId}/AdHoc/`, true);

const limpiar = async () => {
  await cleanupGeneralTaskGraphByItemTitlePrefix(TITULO);
  const prefijos = await query(
    `SELECT ed.base_object_prefix
       FROM ediciones_de_formato ed
       INNER JOIN formatos cd ON cd.id = ed.formato_id
      WHERE cd.propiedad = 'personal' AND (cd.display_name = $1 OR cd.code = $2)`,
    [NOMBRE, CODIGO_AJENA]
  );
  await query(
    `DELETE FROM ediciones_de_formato
      WHERE formato_id IN (
        SELECT id FROM formatos WHERE propiedad = 'personal' AND (display_name = $1 OR code = $2)
      )`,
    [NOMBRE, CODIGO_AJENA]
  );
  await query(
    "DELETE FROM formatos WHERE propiedad = 'personal' AND (display_name = $1 OR code = $2)",
    [NOMBRE, CODIGO_AJENA]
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

  // La plantilla de OTRA persona, para el rechazo. Ésta sí se escribe a mano: el gestor de la
  // fixture no tiene puesto en una unidad desde el que encargar, y lo que se prueba es que el
  // usuario no puede usarla, no cómo nació.
  const [ajena] = await query(
    `INSERT INTO formatos (code, display_name, propiedad, owner_person_id, owner_process_id)
     VALUES ($1, 'Plantilla del gestor', 'personal', $2, $3)
     RETURNING id`,
    [CODIGO_AJENA, GESTOR, PROCESS_ID]
  );
  const [edicionAjena] = await query(
    `INSERT INTO ediciones_de_formato (formato_id, version, lifecycle_state, base_object_prefix, archivos)
     VALUES ($1, '1.0.0', 'published', 'Characterization/ajena/', '{}'::jsonb)
     RETURNING id`,
    [ajena.id]
  );
  estado.edicionAjenaId = Number(edicionAjena.id);
});

after(async () => {
  await limpiar();
  await closeDb();
});

// ─── 1. El encargo con archivo ────────────────────────────────────────────────────────────────

test("encargar subiendo un PDF crea la tarea y devuelve la edición de la plantilla que nace", async () => {
  const token = await tokenFor("usuario");
  const res = await post(`/users/${USUARIO}/general-tasks`, { token, form: encargoConArchivo() });

  assert.equal(res.status, 200, `encargar con archivo debe responder 200: ${JSON.stringify(res.body)}`);
  estado.tareaId = Number(res.body.task_id);
  estado.entregableId = Number(res.body.task_item_id);
  estado.definicionId = Number(res.body.definition_id);
  estado.edicionId = Number(res.body.plantilla_edicion_id);
  assert.ok(estado.tareaId && estado.entregableId && estado.edicionId, "faltan ids en la respuesta");
});

test("nace UNA plantilla personal: de quien encarga, del proceso del encargo y ya publicada", async () => {
  const plantillas = await plantillasDe(USUARIO);
  assert.equal(plantillas.length, 1);
  const [plantilla] = plantillas;
  assert.equal(Number(plantilla.edicion_id), estado.edicionId);
  assert.equal(plantilla.propiedad, "personal");
  assert.equal(Number(plantilla.owner_person_id), USUARIO);
  assert.equal(Number(plantilla.owner_process_id), PROCESS_ID);
  assert.equal(plantilla.lifecycle_state, "published", "se usa en el mismo acto: no tiene borrador");
  assert.equal(plantilla.version, "1.0.0");
  assert.match(plantilla.code, new RegExp(`^personal_${USUARIO}_zz-char-formato-propio_[0-9a-f]{8}$`));
  assert.equal(plantilla.base_object_prefix, `Users/${USUARIO}/AdHoc/${plantilla.code}/1.0.0/`);
  assert.deepEqual(plantilla.archivos, {
    pdf: { entry_object_key: `${plantilla.base_object_prefix}template/pdf/` },
  });
  estado.prefijo = plantilla.base_object_prefix;
});

test("su archivo está en el almacén, con el nombre que traía", async () => {
  const objetos = await listAlmacenObjects(ALMACEN_TEMPLATES_BUCKET, estado.prefijo, true);
  // El nombre que traía, DE VERDAD: hasta F36.P6.T10 este test decía «con el nombre que traía» y
  // afirmaba el slug (`zz-char-formato-propio.pdf`). El objeto se llama como el archivo subido.
  assert.deepEqual(objetos, [`${estado.prefijo}template/pdf/${NOMBRE}.pdf`]);
});

test("una plantilla personal no se enlaza a ninguna configuración", async () => {
  const vinculos = await query("SELECT id FROM vinculos WHERE edicion_id = $1", [estado.edicionId]);
  assert.equal(vinculos.length, 0);
});

// ─── 2. El entregable ─────────────────────────────────────────────────────────────────────────

test("el entregable la usa directamente: con edición y SIN vínculo", async () => {
  const [entregable] = await query(
    `SELECT ti.vinculo_id, ti.edicion_id, ti.origen, ti.instructions, ti.created_by_person_id,
            pe.edicion_id AS edicion_resuelta, pe.emision, pe.recorrido
       FROM task_items ti
       INNER JOIN plantilla_del_entregable pe ON pe.task_item_id = ti.id
      WHERE ti.id = $1`,
    [estado.entregableId]
  );
  assert.equal(entregable.vinculo_id, null);
  assert.equal(Number(entregable.edicion_id), estado.edicionId);
  assert.equal(Number(entregable.edicion_resuelta), estado.edicionId);
  assert.equal(entregable.recorrido, "libre");
  assert.equal(entregable.emision, "multiple");
  assert.equal(entregable.origen, "persona");
  assert.equal(entregable.instructions, null, "con archivo las instrucciones son opcionales (D-42)");
  assert.equal(Number(entregable.created_by_person_id), USUARIO);
});

test("su ronda se abre con la edición personal y su recorrido de entrega lo tiene quien se eligió", async () => {
  const [version] = await query(
    "SELECT id, edicion_id FROM document_versions WHERE task_item_id = $1",
    [estado.entregableId]
  );
  assert.equal(Number(version.edicion_id), estado.edicionId);
  const turnos = await query(
    `SELECT t.persona_id
       FROM turnos t
       INNER JOIN recorridos r ON r.id = t.recorrido_id
      WHERE r.document_version_id = $1 AND r.accion = 'entrega'`,
    [version.id]
  );
  assert.deepEqual(turnos.map((turno) => Number(turno.persona_id)), [GESTOR]);
});

// El panel se mira con quien encarga: el gestor de la fixture no tiene puesto en ninguna unidad, y
// sin puesto no hay panel de proceso que abrir. La descarga de abajo sí la hace quien recibe.
test("el entregable sale en el panel con la descarga de la plantilla ofrecida", async () => {
  const token = await tokenFor("usuario");
  const res = await get(`/users/${USUARIO}/process-definitions/${estado.definicionId}/panel`, { token });
  assert.equal(res.status, 200);
  const items = (res.body?.tasks ?? []).flatMap((tarea) => tarea.items ?? []);
  const mio = items.find((item) => Number(item.id) === estado.entregableId);
  assert.ok(mio, "el entregable no está en el panel de quien lo encargó");
  assert.equal(Number(mio.edicion_id), estado.edicionId);
  assert.equal(mio.actions?.can_download_template, true, "la plantilla personal trae papel: se ofrece su descarga");
});

test("quien recibe el encargo descarga la plantilla", async () => {
  const token = await tokenFor("gestor");
  const res = await get(
    `/users/${GESTOR}/process-definitions/${estado.definicionId}/task-items/${estado.entregableId}/template-download`,
    { token }
  );
  assert.equal(res.status, 200, `la descarga respondió ${res.status}: ${JSON.stringify(res.body).slice(0, 200)}`);
  assert.match(res.headers["content-type"] ?? "", /application\/zip/);
});

// ─── 3. «Mis plantillas» ──────────────────────────────────────────────────────────────────────

test("«mis plantillas» se la devuelve a su dueño, con lo mínimo para elegirla", async () => {
  const token = await tokenFor("usuario");
  const res = await get(`/users/${USUARIO}/plantillas-personales`, { token });
  assert.equal(res.status, 200);
  const mia = (res.body?.plantillas ?? []).find((plantilla) => Number(plantilla.edicion_id) === estado.edicionId);
  assert.ok(mia, "la plantilla recién creada no sale en la lista de su dueño");
  assert.deepEqual(Object.keys(mia).sort(), ["archivos", "creada_en", "edicion_id", "nombre"]);
  assert.equal(mia.nombre, NOMBRE);
  assert.deepEqual(mia.archivos, ["pdf"]);
  assert.ok(!Number.isNaN(Date.parse(mia.creada_en)), "la fecha debe poder leerse");
});

test("a otra persona su lista no le trae la plantilla ajena", async () => {
  const token = await tokenFor("gestor");
  const res = await get(`/users/${GESTOR}/plantillas-personales`, { token });
  assert.equal(res.status, 200);
  const ids = (res.body?.plantillas ?? []).map((plantilla) => Number(plantilla.edicion_id));
  assert.ok(!ids.includes(estado.edicionId), "el gestor ve la plantilla del usuario");
  assert.ok(ids.includes(estado.edicionAjenaId), "el gestor no ve la suya");
});

test("y nadie pide la lista de otro: ni quien gestiona ni quien administra", async () => {
  for (const rol of ["gestor", "admin"]) {
    const token = await tokenFor(rol);
    const res = await get(`/users/${USUARIO}/plantillas-personales`, { token });
    assert.equal(res.status, 403, `${rol} pidió la lista del usuario y vino ${res.status}`);
  }
});

// ─── 4. Reutilizarla ──────────────────────────────────────────────────────────────────────────

test("un segundo encargo la reutiliza, sin subir nada y sin instrucciones", async () => {
  const token = await tokenFor("usuario");
  const res = await post(`/users/${USUARIO}/general-tasks`, {
    token,
    body: {
      title: `${TITULO} (segundo)`,
      unit_id: UNIT_ID,
      recipient_person_id: GESTOR,
      flow: FLUJO,
      plantilla_edicion_id: estado.edicionId,
    },
  });
  assert.equal(res.status, 200, `reutilizar la plantilla propia debe responder 200: ${JSON.stringify(res.body)}`);
  assert.equal(Number(res.body.plantilla_edicion_id), estado.edicionId);

  const [segundo] = await query("SELECT vinculo_id, edicion_id FROM task_items WHERE id = $1", [
    Number(res.body.task_item_id),
  ]);
  assert.equal(segundo.vinculo_id, null);
  assert.equal(Number(segundo.edicion_id), estado.edicionId);
  assert.equal((await plantillasDe(USUARIO)).length, 1, "reutilizar no crea otra plantilla");
});

// ─── 5. Los rechazos ──────────────────────────────────────────────────────────────────────────

test("un archivo de un tipo no admitido se rechaza, y no crea nada", async () => {
  const token = await tokenFor("usuario");
  const res = await post(`/users/${USUARIO}/general-tasks`, {
    token,
    form: encargoConArchivo({
      title: `${TITULO} (tipo)`,
      plantilla_file: archivo(`${NOMBRE}.sh`, "application/pdf"),
    }),
  });
  assert.equal(res.status, 400);
  assert.match(res.body?.message ?? "", /La plantilla solo admite PDF, Word \(\.docx\), Excel \(\.xlsx\), PowerPoint \(\.pptx\)/);
  assert.equal((await plantillasDe(USUARIO)).length, 1);
});

test("la plantilla de otra persona no se puede reutilizar", async () => {
  const token = await tokenFor("usuario");
  const res = await post(`/users/${USUARIO}/general-tasks`, {
    token,
    body: {
      title: `${TITULO} (ajena)`,
      unit_id: UNIT_ID,
      recipient_person_id: GESTOR,
      flow: FLUJO,
      plantilla_edicion_id: estado.edicionAjenaId,
    },
  });
  assert.equal(res.status, 400);
  assert.equal(res.body?.message, "La plantilla elegida no es tuya, está retirada o no pertenece a este proceso.");
  const [cuenta] = await query("SELECT COUNT(*)::int AS n FROM task_items WHERE edicion_id = $1", [estado.edicionAjenaId]);
  assert.equal(cuenta.n, 0);
});

test("sin archivo, sin plantilla propia y sin instrucciones no hay encargo (D-42)", async () => {
  const token = await tokenFor("usuario");
  const res = await post(`/users/${USUARIO}/general-tasks`, {
    token,
    body: { title: `${TITULO} (vacío)`, unit_id: UNIT_ID, recipient_person_id: GESTOR, flow: FLUJO },
  });
  assert.equal(res.status, 400);
  assert.equal(res.body?.message, "Describe lo que pides: es lo que leerá quien reciba el encargo.");
});

test("subir un archivo Y elegir una propia a la vez se rechaza: son dos caminos", async () => {
  const token = await tokenFor("usuario");
  const res = await post(`/users/${USUARIO}/general-tasks`, {
    token,
    form: encargoConArchivo({ title: `${TITULO} (las dos)`, plantilla_edicion_id: estado.edicionId }),
  });
  assert.equal(res.status, 400);
  assert.equal(res.body?.message, "Sube un archivo o elige una plantilla tuya, no las dos cosas.");
  assert.equal((await plantillasDe(USUARIO)).length, 1);
});

// F36.P4.T1 (D-50): el papel se elige igual cuelgue de donde cuelgue el encargo, así que una
// plantilla propia ya no es «sólo del encargo libre». Lo que sigue en pie es que es de su dueño y
// de UN proceso (D-40): colgado de una tarea de otro proceso, la de éste no vale.
// D-59 (F40.P6.T3): el encargo cuelga de un entregable, en su tarea. Para el caso hace falta uno del
// usuario en OTRO proceso: se crea en el periódico de pruebas y se retira al acabar.
test("colgado de un entregable de otro proceso, la plantilla propia de éste no vale", async () => {
  const [tarea] = await query(
    `INSERT INTO tasks (edicion_de_proceso_id, term_id, scope_unit_id, description, start_date, status)
     VALUES ($1, $2, $3, 'zz otra tarea (plantilla propia)', DATE '2026-01-01', 'pendiente')
     RETURNING id`,
    [FIXTURE.periodicDefinitionId, FIXTURE.semesterTermId, UNIT_ID],
  );
  const [padre] = await query(
    `INSERT INTO task_items (task_id, origen, title, instructions, responsible_position_id, start_date)
     VALUES ($1, 'persona', 'zz entregable de otro proceso', 'Del usuario.', $2, DATE '2026-01-01')
     RETURNING id`,
    [tarea.id, FIXTURE.unitPositionId],
  );
  try {
    const token = await tokenFor("usuario");
    const res = await post(`/users/${USUARIO}/general-tasks`, {
      token,
      body: {
        title: `${TITULO} (otra tarea)`,
        source_task_item_id: Number(padre.id),
        plantilla_edicion_id: estado.edicionId,
        recipient_person_id: GESTOR,
        flow: FLUJO,
      },
    });
    assert.equal(res.status, 400, JSON.stringify(res.body));
    assert.equal(res.body?.message, "La plantilla elegida no es tuya, está retirada o no pertenece a este proceso.");
  } finally {
    await query(`DELETE FROM task_item_tenures WHERE task_item_id = $1`, [padre.id]);
    await query(`DELETE FROM task_items WHERE id = $1`, [padre.id]);
    await query(`DELETE FROM tasks WHERE id = $1`, [tarea.id]);
  }
});

test("una plantilla propia y la de un vínculo del proceso, a la vez, se rechazan", async () => {
  const token = await tokenFor("usuario");
  const res = await post(`/users/${USUARIO}/general-tasks`, {
    token,
    body: {
      title: `${TITULO} (dos papeles)`,
      source_task_id: estado.tareaId,
      vinculo_id: 1,
      plantilla_edicion_id: estado.edicionId,
    },
  });
  assert.equal(res.status, 400);
  assert.equal(res.body?.message, "Elige una plantilla tuya o la del proceso, no las dos.");
});

// ─── 6. Todo o nada ───────────────────────────────────────────────────────────────────────────

test("si el encargo falla después de subir el archivo, no queda ni plantilla ni objeto", async () => {
  const antes = await objetosDe(USUARIO);
  const token = await tokenFor("usuario");
  // Un puesto de origen que no es suyo: el rechazo llega con el archivo ya subido.
  const res = await post(`/users/${USUARIO}/general-tasks`, {
    token,
    form: encargoConArchivo({ title: `${TITULO} (puesto ajeno)`, origen_position_id: "999999" }),
  });
  assert.equal(res.status, 400);
  assert.match(res.body?.message ?? "", /no es uno de tus puestos vigentes/);

  assert.equal((await plantillasDe(USUARIO)).length, 1, "la transacción deshizo el catálogo y la edición");
  assert.deepEqual(await objetosDe(USUARIO), antes, "lo subido al almacén se retiró");
});
