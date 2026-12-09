// UN ENTREGABLE DE PLANTILLA PERSONAL, DE PUNTA A PUNTA (frente 25, D-40 — F25.P3.T15).
//
// Un entregable llega a su plantilla por su vínculo (institucional) o directamente (personal), y
// nunca por los dos. Hasta el 2026-12-04 todo el código suponía el vínculo: diecisiete consultas
// lo unían para saber la edición o el modo, y tres guardas cortaban el recorrido si faltaba. Este
// flow recorre lo que un entregable SIN vínculo tiene que conservar:
//
//   1. aparece en el panel de quien lo debe, y en «mis envíos» de quien lo encargó;
//   2. su plantilla se puede descargar;
//   3. abre su recorrido de entrega;
//   4. y, al quedar listo para firma, abre el de firma.
//
// ── Por qué el entregable se inserta por SQL ──────────────────────────────────────────────
// Cuando se escribió no existía el endpoint para crear una plantilla personal y encargar con ella.
// Existe desde F25.P3.T10 y lo recorre por HTTP el flow hermano, `zz_encargo_con_plantilla_propia`.
// Éste se queda como está porque prueba otra cosa: que el modelo y los LECTORES sostienen un
// entregable sin vínculo venga de donde venga, y para eso la plantilla, su edición, la tarea y el
// entregable se escriben aquí a mano. Su documento lo materializa `ensureDocumentForTaskItem`, la
// MISMA función que llaman el lanzamiento y los dos caminos de encargo dentro de su transacción.
// Lo demás va por HTTP.
//
// ── Las reglas de la base, en el mismo fichero ─────────────────────────────────────────────
// La segunda mitad provoca los rechazos contra SQL, en transacciones que se deshacen solas: la
// regla vive en la base justamente para que valga por cualquier vía de escritura.
//
// ── El nombre elige la ventana ─────────────────────────────────────────────────────────────
// Escribe, así que va detrás de lo que fotografía la fixture entera, y se limpia en el `after`
// para que `zzzzzz_flow_steps_db`, que fotografía todas las recetas sin filtrar, no vea ni una
// fila suya. Los ids no se escriben a mano: salen de las secuencias y se localizan por el título
// y por el código de la plantilla.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { get, put } from "../lib/http.mjs";
import { tokenFor } from "../lib/auth.mjs";
import { waitForReady } from "../lib/readiness.mjs";
import { query, cleanupGeneralTaskGraphByItemTitlePrefix, closeDb } from "../lib/db.mjs";
import { FIXTURE } from "../config.mjs";
import { putAlmacenObjectFromText, removeAlmacenPrefix } from "../../../services/admin/kernel/storage.js";
import { closePostgresPool, conTransaccion } from "../../../config/postgres.js";
import { ensureDocumentForTaskItem } from "../../../services/admin/generation/documents.js";
import { ALMACEN_TEMPLATES_BUCKET } from "../../../services/admin/kernel/constants.js";

const { gestorPersonId: GESTOR, usuarioPersonId: USUARIO, unitId: UNIT_ID, processId: PROCESS_ID } = FIXTURE;

const TITULO = "zz char plantilla personal";
const CODIGO = "char-plantilla-personal";
const PREFIJO = `Users/${USUARIO}/Characterization/${CODIGO}/1.0.0/`;
const FORMATOS = JSON.stringify({ pdf: { entry_object_key: `${PREFIJO}template/pdf/` } });

const estado = {};

const limpiar = async () => {
  await cleanupGeneralTaskGraphByItemTitlePrefix(TITULO);
  await query(
    `DELETE FROM ediciones
      WHERE catalogo_documental_id IN (SELECT id FROM catalogo_documental WHERE code = $1)`,
    [CODIGO]
  );
  await query("DELETE FROM catalogo_documental WHERE code = $1", [CODIGO]);
  await removeAlmacenPrefix(ALMACEN_TEMPLATES_BUCKET, PREFIJO).catch(() => {});
};

before(async () => {
  await waitForReady();
  await limpiar();

  // El papel de la plantilla, en el almacén: es lo que la descarga empaqueta.
  await putAlmacenObjectFromText(
    ALMACEN_TEMPLATES_BUCKET,
    `${PREFIJO}template/pdf/plantilla.pdf`,
    "%PDF-1.4\n%%EOF\n",
    "application/pdf"
  );

  // La plantilla personal: de una persona y de un proceso, el «Proceso por defecto».
  const [plantilla] = await query(
    `INSERT INTO catalogo_documental (code, display_name, template_scope, owner_person_id, owner_process_id)
     VALUES ($1, 'Mi plantilla de prueba', 'ad_hoc', $2, $3)
     RETURNING id`,
    [CODIGO, USUARIO, PROCESS_ID]
  );
  const [edicion] = await query(
    `INSERT INTO ediciones (catalogo_documental_id, storage_version, lifecycle_state, base_object_prefix, available_formats)
     VALUES ($1, '1.0.0', 'published', $2, $3::jsonb)
     RETURNING id`,
    [plantilla.id, PREFIJO, FORMATOS]
  );
  estado.plantillaId = Number(plantilla.id);
  estado.edicionId = Number(edicion.id);

  // La tarea, en la configuración vigente del Proceso por defecto y en el periodo Permanente (D-52).
  const [definicion] = await query(
    `SELECT pdv.id
       FROM process_definition_versions pdv
       INNER JOIN lineas lin ON lin.id = pdv.linea_id
      WHERE lin.process_id = $1 AND pdv.status = 'active'
      ORDER BY pdv.id DESC LIMIT 1`,
    [PROCESS_ID]
  );
  estado.definicionId = Number(definicion.id);
  const [puesto] = await query(
    `SELECT up.id
       FROM position_assignments pa
       INNER JOIN unit_positions up ON up.id = pa.position_id
      WHERE pa.person_id = $1 AND pa.is_current = 1 AND up.unit_id = $2
      ORDER BY up.id LIMIT 1`,
    [USUARIO, UNIT_ID]
  );
  assert.ok(puesto, "la fixture debe dar al usuario un puesto vigente en su unidad");
  const [periodo] = await query(
    `SELECT trm.id FROM terms trm
       INNER JOIN term_types tt ON tt.id = trm.term_type_id
      WHERE tt.code = 'PERM' ORDER BY trm.id LIMIT 1`
  );
  assert.ok(periodo, "la fixture debe traer el periodo Permanente");
  const [tarea] = await query(
    `INSERT INTO tasks (process_definition_id, term_id, scope_unit_id, start_date)
     VALUES ($1, $2, $3, CURRENT_DATE)
     RETURNING id`,
    [estado.definicionId, periodo.id, UNIT_ID]
  );

  // EL ENTREGABLE: sin vínculo, con la edición de la plantilla personal.
  const [entregable] = await query(
    `INSERT INTO task_items (
       task_id, vinculo_id, edicion_id, origin_kind, title, sort_order, created_by_person_id,
       target_unit_id, responsible_position_id, assigned_person_id, start_date
     ) VALUES ($1, NULL, $2, 'user_added', $3, 1, $4, $5, $6, $4, CURRENT_DATE)
     RETURNING id`,
    [tarea.id, estado.edicionId, TITULO, USUARIO, UNIT_ID, puesto.id]
  );
  estado.tareaId = Number(tarea.id);
  estado.entregableId = Number(entregable.id);

  // Su recorrido, definido al enviar como en todo encargo: lo elabora el usuario y lo firma el gestor.
  for (const [accion, persona, slot] of [["entrega", USUARIO, null], ["firma", GESTOR, "firma_1"]]) {
    const [paso] = await query(
      `INSERT INTO pasos_declarados (accion, task_item_id, orden) VALUES ($1, $2, 1) RETURNING id`,
      [accion, estado.entregableId]
    );
    await query(
      `INSERT INTO participantes_declarados (paso_id, orden, resolver_type, persona_id, slot)
       VALUES ($1, 1, 'specific_person', $2, $3)`,
      [paso.id, persona, slot]
    );
  }
});

after(async () => {
  await limpiar();
  await closeDb();
  await closePostgresPool();
});

const recorrido = async (accion) => {
  const [fila] = await query(
    `SELECT r.id, r.estado
       FROM recorridos r
       INNER JOIN document_versions dv ON dv.id = r.document_version_id
      WHERE dv.task_item_id = $1 AND r.accion = $2`,
    [estado.entregableId, accion]
  );
  if (!fila) return null;
  const turnos = await query("SELECT persona_id FROM turnos WHERE recorrido_id = $1 ORDER BY id", [fila.id]);
  return { ...fila, personas: turnos.map((turno) => Number(turno.persona_id)) };
};

// ─── 1. El punto único ────────────────────────────────────────────────────────────────────────

test("la vista resuelve la edición directa y la da como de emisión múltiple y recorrido libre", async () => {
  const [fila] = await query(
    "SELECT vinculo_id, edicion_id, emision, recorrido FROM plantilla_del_entregable WHERE task_item_id = $1",
    [estado.entregableId]
  );
  assert.equal(fila.vinculo_id, null);
  assert.equal(Number(fila.edicion_id), estado.edicionId);
  assert.equal(fila.recorrido, "libre");
  assert.equal(fila.emision, "multiple");
});

test("la vista sigue dando una fila por entregable, y la de los institucionales no cambia", async () => {
  const [cuenta] = await query(
    `SELECT (SELECT COUNT(*) FROM task_items)::int AS entregables,
            (SELECT COUNT(*) FROM plantilla_del_entregable)::int AS filas,
            (SELECT COUNT(*) FROM plantilla_del_entregable pe
               INNER JOIN vinculos v ON v.id = pe.vinculo_id
              WHERE pe.edicion_id = v.edicion_id AND pe.emision = v.emision AND pe.recorrido = v.recorrido)::int AS por_vinculo,
            (SELECT COUNT(*) FROM task_items WHERE vinculo_id IS NOT NULL)::int AS con_vinculo`
  );
  assert.equal(cuenta.filas, cuenta.entregables);
  assert.equal(cuenta.por_vinculo, cuenta.con_vinculo);
});

// ─── 2. El recorrido de entrega ───────────────────────────────────────────────────────────────

test("al nacer su documento se abre el recorrido de ENTREGA, con la edición personal", async () => {
  await conTransaccion(async (conexion) => {
    // La fila que consume el materializador, con la edición resuelta por la vista: es lo que
    // proyectan los caminos de encargo (`loadFreeTaskItemRow`).
    const [filas] = await conexion.query(
      `SELECT ti.id, ti.task_id, pe.edicion_id, ti.assigned_person_id, ti.target_unit_id,
              ti.responsible_position_id
         FROM task_items ti
         INNER JOIN plantilla_del_entregable pe ON pe.task_item_id = ti.id
        WHERE ti.id = ?`,
      [estado.entregableId]
    );
    await ensureDocumentForTaskItem(conexion, filas[0]);
  });

  const [version] = await query(
    "SELECT id, edicion_id, status FROM document_versions WHERE task_item_id = $1",
    [estado.entregableId]
  );
  estado.versionId = Number(version.id);
  assert.equal(Number(version.edicion_id), estado.edicionId, "la ronda se abre con la edición de la plantilla personal");

  const entrega = await recorrido("entrega");
  assert.ok(entrega, "sin vínculo el recorrido de entrega no se abría: la guarda cortaba en silencio");
  assert.deepEqual(entrega.personas, [USUARIO]);
});

// ─── 3. El panel y los envíos ─────────────────────────────────────────────────────────────────

test("el entregable aparece en el panel de quien lo debe, con su plantilla y su modo", async () => {
  const token = await tokenFor("usuario");
  const res = await get(`/users/${USUARIO}/process-definitions/${estado.definicionId}/panel`, { token });
  assert.equal(res.status, 200);
  const items = (res.body?.tasks ?? []).flatMap((tarea) => tarea.items ?? []);
  const mio = items.find((item) => Number(item.id) === estado.entregableId);
  assert.ok(mio, "el entregable de plantilla personal no está en el panel");
  assert.equal(Number(mio.edicion_id), estado.edicionId);
  assert.equal(mio.recorrido, "libre");
  assert.equal(mio.template_artifact_name, TITULO);
  assert.equal(mio.workflow?.turnos_entrega?.length, 1, "el panel trae su turno de entrega");
  assert.equal(mio.workflow?.total_pasos_firma, 1, "y su paso de firma declarado");
});

test("y en «mis envíos» de quien lo encargó", async () => {
  const token = await tokenFor("usuario");
  const res = await get(`/users/${USUARIO}/my-sends`, { token });
  assert.equal(res.status, 200);
  assert.ok(
    (res.body?.sends ?? []).some((envio) => Number(envio.id) === estado.entregableId),
    "la lista de envíos unía con el vínculo y dejaba fuera al entregable de plantilla personal"
  );
});

// ─── 4. La descarga de la plantilla ───────────────────────────────────────────────────────────

test("su plantilla se descarga", async () => {
  const token = await tokenFor("usuario");
  const res = await get(
    `/users/${USUARIO}/process-definitions/${estado.definicionId}/task-items/${estado.entregableId}/template-download`,
    { token }
  );
  assert.equal(res.status, 200, `la descarga respondió ${res.status}: ${JSON.stringify(res.body).slice(0, 200)}`);
  assert.match(res.headers["content-type"] ?? "", /application\/zip/);
});

test("quien no participa no puede descargarla", async () => {
  const token = await tokenFor("admin");
  const res = await get(
    `/users/${FIXTURE.adminPersonId}/process-definitions/${estado.definicionId}/task-items/${estado.entregableId}/template-download`,
    { token }
  );
  assert.equal(res.status, 404);
});

// ─── 5. El recorrido de firma ─────────────────────────────────────────────────────────────────

test("al quedar listo para firma se abre el recorrido de FIRMA, con quien se eligió", async () => {
  const admin = await tokenFor("admin");
  // La firma exige un PDF en working; el guard mira la extensión, no que el objeto exista.
  const res = await put("/admin/sql/document_versions", {
    token: admin,
    body: {
      keys: { id: estado.versionId },
      data: { working_file_path: "Unidades/characterization/personal.pdf", status: "Listo para firma" },
    },
  });
  assert.ok(res.status < 400, `pasar a listo para firma debe funcionar: ${res.status} ${JSON.stringify(res.body)}`);

  const firma = await recorrido("firma");
  assert.ok(firma, "sin vínculo el recorrido de firma no se abría: la guarda decía que no había plantilla");
  assert.deepEqual(firma.personas, [GESTOR]);
});

test("y quien firma lo recibe entre sus pendientes", async () => {
  const token = await tokenFor("gestor");
  const res = await get(`/users/${GESTOR}/my-received`, { token });
  assert.equal(res.status, 200);
  const recibido = (res.body?.received ?? []).find((fila) => Number(fila.id) === estado.entregableId);
  assert.ok(recibido, "la bandeja de recibidos unía con el vínculo y dejaba fuera a este entregable");
});

// ─── 6. Las reglas de la base ─────────────────────────────────────────────────────────────────
//
// Cada caso va en UNA cadena de sentencias, que PostgreSQL ejecuta como una transacción implícita:
// el error de la última lo deshace todo. Los que deben entrar terminan con `fin_de_prueba`.

const FIN = `DO $$ BEGIN RAISE EXCEPTION 'fin_de_prueba'; END $$;`;
const errorDe = async (...sentencias) => {
  try {
    await query([...sentencias, FIN].join("\n"));
  } catch (error) {
    return error;
  }
  throw new Error("la transacción de prueba terminó sin error: habría dejado filas en la base");
};
const esRechazoDelCheck = (error, restriccion) => {
  assert.equal(error.code, "23514", `se esperaba el rechazo de un CHECK y llegó: ${error.message}`);
  assert.equal(error.constraint, restriccion);
};

const otroEntregable = ({ vinculo = "NULL", edicion = "NULL", origen = "user_added", instrucciones = "NULL" }) =>
  `INSERT INTO task_items (task_id, vinculo_id, edicion_id, origin_kind, title, instructions, responsible_position_id, start_date)
   SELECT task_id, ${vinculo}, ${edicion}, '${origen}', 'zz regla', ${instrucciones}, responsible_position_id, start_date
     FROM task_items WHERE id = ${estado.entregableId};`;

const UN_VINCULO = "(SELECT MIN(id) FROM vinculos)";
const EDICION_INSTITUCIONAL = "(SELECT edicion_id FROM vinculos ORDER BY id LIMIT 1)";

test("un segundo entregable con la misma plantilla personal entra", async () => {
  const error = await errorDe(otroEntregable({ edicion: estado.edicionId }));
  assert.equal(error.message, "fin_de_prueba");
});

test("un entregable sin vínculo, sin edición y sin instrucciones se rechaza", async () => {
  esRechazoDelCheck(await errorDe(otroEntregable({})), "ck_task_items_vinculo_o_edicion");
  esRechazoDelCheck(await errorDe(otroEntregable({ instrucciones: "'   '" })), "ck_task_items_vinculo_o_edicion");
});

// D-50 (F36.P4.T2): el encargo sólo con instrucciones no apunta a ninguna plantilla. Lo identifican
// dos hechos de la fila: lo creó una persona y lleva escrito lo que se pide.
test("un encargo sólo con instrucciones entra sin vínculo y sin edición", async () => {
  const error = await errorDe(otroEntregable({ instrucciones: "'Lo que se pide.'" }));
  assert.equal(error.message, "fin_de_prueba");
});

test("lo que nace de un lanzamiento no entra sin vínculo, aunque lleve instrucciones", async () => {
  esRechazoDelCheck(
    await errorDe(otroEntregable({ origen: "process_defined", instrucciones: "'Lo que se pide.'" })),
    "ck_task_items_vinculo_o_edicion"
  );
});

test("un entregable con vínculo Y con edición se rechaza: nunca los dos", async () => {
  esRechazoDelCheck(
    await errorDe(otroEntregable({ vinculo: UN_VINCULO, edicion: estado.edicionId })),
    "ck_task_items_vinculo_o_edicion"
  );
});

test("lo que nace de un lanzamiento no puede llevar plantilla personal", async () => {
  esRechazoDelCheck(
    await errorDe(otroEntregable({ edicion: estado.edicionId, origen: "process_defined" })),
    "ck_task_items_plantilla_personal_solo_en_encargo"
  );
});

test("una plantilla institucional no se usa directamente: va por su vínculo", async () => {
  const error = await errorDe(otroEntregable({ edicion: EDICION_INSTITUCIONAL }));
  assert.match(error.message, /es institucional: un entregable la usa por su vinculo/);
});

test("una plantilla personal de OTRO proceso no sirve para esta tarea", async () => {
  const error = await errorDe(
    `INSERT INTO processes (id, name, slug) VALUES (9451, 'Otro proceso', 'char-otro-proceso');
     INSERT INTO catalogo_documental (id, code, display_name, template_scope, owner_person_id, owner_process_id)
     VALUES (9452, 'char-personal-de-otro', 'De otro proceso', 'ad_hoc', ${USUARIO}, 9451);
     INSERT INTO ediciones (id, catalogo_documental_id, storage_version, base_object_prefix, available_formats)
     VALUES (9453, 9452, '1.0.0', 'Users/x/', '{}'::jsonb);`,
    otroEntregable({ edicion: 9453 })
  );
  assert.match(error.message, /pertenece a otro proceso que la tarea/);
});

test("una plantilla personal en uso no cambia de proceso", async () => {
  const error = await errorDe(
    `INSERT INTO processes (id, name, slug) VALUES (9451, 'Otro proceso', 'char-otro-proceso');
     UPDATE catalogo_documental SET owner_process_id = 9451 WHERE id = ${estado.plantillaId};`
  );
  assert.match(error.message, /ya se uso en 1 entregable\(s\)/);
});

test("ni deja de ser personal", async () => {
  const error = await errorDe(
    `UPDATE catalogo_documental
        SET template_scope = 'official', owner_person_id = NULL, owner_process_id = NULL
      WHERE id = ${estado.plantillaId};`
  );
  assert.match(error.message, /ya se uso en 1 entregable\(s\)/);
});

test("renombrarla sí se puede: el disparador sólo mira el proceso y la propiedad", async () => {
  const error = await errorDe(
    `UPDATE catalogo_documental SET display_name = 'Otro nombre' WHERE id = ${estado.plantillaId};`
  );
  assert.equal(error.message, "fin_de_prueba");
});
