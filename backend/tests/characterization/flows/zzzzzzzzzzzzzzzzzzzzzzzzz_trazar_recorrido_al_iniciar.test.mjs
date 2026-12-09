// TRAZAR EL RECORRIDO AL INICIAR: la cuarta casilla de D-54, emisión única y recorrido libre
// (F36.P8.T12, respuesta del dueño en F36.P8.T9).
//
// ── Por qué nace este fichero (2026-12-09) ─────────────────────────────────────────────────
// Medido el 2026-12-08 en la pila C: un vínculo único + libre, lanzado en un semestre, creaba un
// entregable por persona con 0 pasos. `ensureFillFlowForDocumentVersion` leía «sin pasos» como
// «no hay nada que entregar» y lo dejaba «Listo para firma» sin recorrido; la persona lo veía en
// «En espera», con «Responsable actual no resuelto» y ninguna acción. Ningún golden lo recorría:
// el único sitio donde se trazaba un recorrido libre era al crear un encargo.
//
// ── Qué fija ───────────────────────────────────────────────────────────────────────────────
//  1. Al lanzar, el entregable nace «por trazar»: sin recorrido, en «Borrador», y el panel le
//     ofrece a quien lo recibe —y sólo a él— trazarlo.
//  2. El servidor rechaza: trazarlo quien no responde de él (403), iniciarlo sin decir quién lo
//     elabora (400) y rehacerlo una vez trazado (409).
//  3. Trazado (elabora él, firma el coordinador), el turno arranca y el entregable avanza como
//     cualquier otro: sube su PDF, lo entrega y el recorrido de firma se abre para el coordinador.
//
// Sin goldens a propósito: son afirmaciones sobre códigos y estados, y un golden del panel
// arrastraría ids y fechas de los flujos anteriores. El escenario se arma por SQL y se lanza por la
// API, como `proceso_periodico`. Va el último: lanza y hace avanzar las secuencias.
//
//   proceso 9701 (Semestre) · línea 9701 (docentes de la unidad de la fixture)
//     versión 9711 vigente -> vínculo 9741 -> edición 9731, emisión ÚNICA, recorrido LIBRE (sin pasos)
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { get, post } from "../lib/http.mjs";
import { tokenFor, login } from "../lib/auth.mjs";
import { waitForReady } from "../lib/readiness.mjs";
import { query, closeDb } from "../lib/db.mjs";
import { FIXTURE } from "../config.mjs";

const VERSION = 9711;
const FIRMA = "coordinador.ti@domain.com";
const CLAVE = "Demo1234!";

const PDF = "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n"
  + "3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n";

const ESCENARIO = `
  INSERT INTO processes (id, name, slug) VALUES (9701, 'Trazar al iniciar', 'zz-char-trazar-al-iniciar')
    ON CONFLICT (id) DO NOTHING;
  INSERT INTO process_vigencias (id, process_id, vigente_desde, inicio_origen)
    VALUES (9701, 9701, DATE '2020-01-01', 'carga_inicial')
    ON CONFLICT (id) DO NOTHING;
  INSERT INTO catalogo_documental (id, code, display_name)
    VALUES (9721, 'zz-char-trazar-al-iniciar', 'Informe de recorrido libre');
  INSERT INTO ediciones (id, catalogo_documental_id, storage_version, lifecycle_state, base_object_prefix, available_formats)
    VALUES (9731, 9721, '1.0.0', 'published', 'pruebas/trazar-al-iniciar/1.0.0/', '{}');
  INSERT INTO lineas (id, process_id, nombre, cargo_id, unit_scope_type, unit_id, effective_from)
    VALUES (9701, 9701, 'Trazar al iniciar', (SELECT id FROM cargos WHERE code = '${FIXTURE.unitPositionCargoCode}'),
            'unit_exact', ${FIXTURE.unitId}, DATE '2020-01-01');
  INSERT INTO process_definition_versions (id, linea_id, definition_version, status, effective_from)
    VALUES (${VERSION}, 9701, '1.0.0', 'draft', DATE '2020-01-01');
  INSERT INTO process_definition_period_types (process_definition_id, term_type_id)
    VALUES (${VERSION}, (SELECT id FROM term_types WHERE code = 'SEM'));
  INSERT INTO vinculos (id, process_definition_id, edicion_id, emision, recorrido)
    VALUES (9741, ${VERSION}, 9731, 'unica', 'libre');
  UPDATE process_definition_versions SET status = 'active' WHERE id = ${VERSION};
`;

// Lo lanzado se va con su tarea; el escenario, con su línea. El orden es el de las claves ajenas
// (el mismo que `cleanupGeneralTaskGraphByItemTitlePrefix`). El proceso y su vida se quedan: una vida
// que ya empezó a regir no se borra (`rechazar_borrado_de_vida_empezada`), y por eso se insertan con
// ON CONFLICT.
const limpiar = async () => {
  const tareas = (await query("SELECT id FROM tasks WHERE process_definition_id = $1", [VERSION])).map((f) => Number(f.id));
  const items = tareas.length
    ? (await query("SELECT id FROM task_items WHERE task_id = ANY($1::int[])", [tareas])).map((f) => Number(f.id))
    : [];
  const versiones = items.length
    ? (await query("SELECT id FROM document_versions WHERE task_item_id = ANY($1::int[])", [items])).map((f) => Number(f.id))
    : [];
  if (versiones.length) {
    await query("DELETE FROM document_workflow_observations WHERE document_version_id = ANY($1::int[])", [versiones]);
    await query("DELETE FROM document_signatures WHERE document_version_id = ANY($1::int[])", [versiones]);
    await query("DELETE FROM document_version_uploads WHERE document_version_id = ANY($1::int[])", [versiones]);
    await query("DELETE FROM turnos WHERE recorrido_id IN (SELECT id FROM recorridos WHERE document_version_id = ANY($1::int[]))", [versiones]);
    await query("DELETE FROM recorridos WHERE document_version_id = ANY($1::int[])", [versiones]);
    await query("DELETE FROM document_attachments WHERE document_version_id = ANY($1::int[])", [versiones]);
    await query("DELETE FROM document_versions WHERE id = ANY($1::int[])", [versiones]);
  }
  if (items.length) {
    await query("DELETE FROM pasos_declarados WHERE task_item_id = ANY($1::int[])", [items]);
    await query("DELETE FROM task_item_tenures WHERE task_item_id = ANY($1::int[])", [items]);
    await query("DELETE FROM task_items WHERE id = ANY($1::int[])", [items]);
  }
  if (tareas.length) await query("DELETE FROM tasks WHERE id = ANY($1::int[])", [tareas]);
  await query(`
    DELETE FROM process_runs WHERE process_definition_id = ${VERSION};
    DELETE FROM process_definition_versions WHERE linea_id = 9701;
    DELETE FROM lineas WHERE id = 9701;
    DELETE FROM ediciones WHERE catalogo_documental_id = 9721;
    DELETE FROM catalogo_documental WHERE id = 9721;
  `);
};

const estado = {};
const itemsDelPanel = (panel) => (panel?.tasks || []).flatMap((tarea) => tarea.items || []);
const sesion = async (email) => {
  const res = await login({ email, password: CLAVE });
  assert.equal(res.status, 200, `no entra ${email}: ${JSON.stringify(res.body)}`);
  return res.body.token;
};
const rutaDe = (personId) => `/users/${personId}/process-definitions/${VERSION}/task-items/${estado.itemId}`;
const trazar = (personId, token, body) => post(`${rutaDe(personId)}/recorrido`, { token, body });
const panelDe = async (personId, token) => {
  const res = await get(`/users/${personId}/process-definitions/${VERSION}/panel`, { token });
  assert.equal(res.status, 200, `el panel de ${personId}: ${res.status} ${JSON.stringify(res.body)}`);
  return itemsDelPanel(res.body).find((item) => Number(item.id) === estado.itemId);
};

before(async () => {
  await waitForReady();
  await limpiar();
  await query(ESCENARIO);
});
after(async () => {
  await limpiar();
  await closeDb();
});

test("trazar al iniciar · el lanzamiento crea el entregable sin recorrido, en Borrador", async () => {
  const res = await post(`/admin/process-definitions/${VERSION}/launch`, {
    token: await tokenFor("admin"),
    body: { term_id: FIXTURE.semesterTermId },
  });
  assert.equal(res.status, 200, `lanzar: ${JSON.stringify(res.body)}`);
  assert.ok(Number(res.body?.task_items_created) >= 1, "el lanzamiento debe crear al menos un entregable");

  const [fila] = await query(
    `SELECT ti.id, ti.assigned_person_id, em.direccion AS correo, dv.id AS version_id, dv.status,
            (SELECT COUNT(*)::int FROM recorridos r WHERE r.document_version_id = dv.id) AS recorridos
       FROM task_items ti
       INNER JOIN tasks t ON t.id = ti.task_id
       INNER JOIN document_versions dv ON dv.task_item_id = ti.id
       INNER JOIN emails em ON em.person_id = ti.assigned_person_id AND em.principal = 1
      WHERE t.process_definition_id = $1
      ORDER BY ti.id
      LIMIT 1`,
    [VERSION]
  );
  assert.ok(fila, "el entregable lanzado no tiene versión o su responsable no tiene correo");
  Object.assign(estado, { itemId: Number(fila.id), responsable: Number(fila.assigned_person_id), correo: fila.correo, versionId: Number(fila.version_id) });
  assert.equal(fila.status, "Borrador", "🔴 sin recorrido trazado volvió a nacer «Listo para firma»");
  assert.equal(fila.recorridos, 0, "no hay recorrido que abrir hasta que se trace");

  const [firma] = await query("SELECT person_id FROM emails WHERE direccion = $1", [FIRMA]);
  assert.ok(firma, `${FIRMA} no existe en los datos de ejemplo`);
  estado.firmante = Number(firma.person_id);
  assert.notEqual(estado.firmante, estado.responsable);
});

test("trazar al iniciar · el panel se lo ofrece a quien lo recibe, por trazar", async () => {
  assert.ok(estado.itemId, "depende del paso anterior");
  estado.token = await sesion(estado.correo);
  const mio = await panelDe(estado.responsable, estado.token);
  assert.ok(mio, "el entregable no está en el panel de quien lo recibe");
  assert.equal(mio.recorrido, "libre");
  assert.equal(mio.recorrido_por_trazar, true);
  assert.equal(mio.actions?.can_trace_route, true, "🔴 a quien lo recibe no se le ofrece trazar el recorrido");
  assert.deepEqual(mio.workflow?.turnos_entrega, [], "todavía no hay turnos");
});

test("trazar al iniciar · quien no responde de él no lo traza (403)", async () => {
  assert.ok(estado.token, "depende del paso anterior");
  const res = await trazar(estado.firmante, await sesion(FIRMA), {
    flow: { entrega: [{ person_id: estado.firmante }] },
  });
  assert.equal(res.status, 403, `🔴 un tercero trazó el recorrido: ${res.status} ${JSON.stringify(res.body)}`);
  assert.equal(res.body?.message, "Sólo quien responde de este entregable traza su recorrido.");
});

test("trazar al iniciar · sin decir quién lo elabora no se inicia (400) y no deja nada escrito", async () => {
  assert.ok(estado.token, "depende del paso anterior");
  for (const body of [{}, { flow: { entrega: [] } }, { flow: { firma: [{ signers: [{ person_id: estado.firmante }] }] } }]) {
    const res = await trazar(estado.responsable, estado.token, body);
    assert.equal(res.status, 400, `${JSON.stringify(body)}: ${res.status} ${JSON.stringify(res.body)}`);
    assert.equal(res.body?.message, "Para iniciar este entregable traza su recorrido: indica al menos quién lo elabora.");
  }
  const [pasos] = await query("SELECT COUNT(*)::int AS n FROM pasos_declarados WHERE task_item_id = $1", [estado.itemId]);
  assert.equal(pasos.n, 0, "🔴 un intento rechazado dejó pasos escritos");
});

test("trazar al iniciar · elabora él y firma el coordinador: el turno arranca", async () => {
  assert.ok(estado.token, "depende del paso anterior");
  const res = await trazar(estado.responsable, estado.token, {
    flow: {
      entrega: [{ person_id: estado.responsable }],
      firma: [{ signers: [{ person_id: estado.firmante }] }],
    },
  });
  assert.equal(res.status, 200, `trazar: ${JSON.stringify(res.body)}`);
  assert.deepEqual(
    [res.body?.pasos_entrega, res.body?.pasos_firma, res.body?.document_version_id],
    [1, 1, estado.versionId]
  );
  estado.turnoId = Number(res.body?.turno_iniciado);
  assert.ok(estado.turnoId, "el primer paso es suyo: «Iniciar» lo inicia");

  const mio = await panelDe(estado.responsable, estado.token);
  assert.equal(mio.recorrido_por_trazar, false);
  assert.equal(mio.actions?.can_trace_route, false);
  const turno = (mio.workflow?.turnos_entrega || []).find((t) => Number(t.id) === estado.turnoId);
  assert.ok(turno, "el turno iniciado viaja en el panel");
  assert.equal(turno.status || turno.estado, "en_progreso");
  assert.ok(mio.user_started_at, "el entregable queda iniciado");
});

test("trazar al iniciar · trazado, no se rehace por esta vía (409)", async () => {
  assert.ok(estado.turnoId, "depende del paso anterior");
  const res = await trazar(estado.responsable, estado.token, {
    flow: { entrega: [{ person_id: estado.firmante }] },
  });
  assert.equal(res.status, 409, `🔴 rehízo el recorrido: ${res.status} ${JSON.stringify(res.body)}`);
  assert.equal(res.body?.message, "El recorrido de este entregable ya está trazado y no se rehace al iniciarlo.");
});

test("trazar al iniciar · sube su PDF, lo entrega y la firma se abre para el coordinador", async () => {
  assert.ok(estado.turnoId, "depende del paso anterior");
  const base = rutaDe(estado.responsable);
  const subida = await post(`${base}/upload-file`, {
    token: estado.token,
    form: { file: { filename: "entrega.pdf", content: PDF, contentType: "application/pdf" } },
  });
  assert.equal(subida.status, 200, `subir: ${JSON.stringify(subida.body)}`);

  const entrega = await post(`/sign/fill-requests/${estado.turnoId}/approve`, { token: estado.token, body: {} });
  assert.equal(entrega.status, 200, `entregar: ${JSON.stringify(entrega.body)}`);
  assert.equal(entrega.body?.status, "completado");

  const firmas = await query(
    `SELECT tu.persona_id, tu.estado
       FROM recorridos r
       INNER JOIN turnos tu ON tu.recorrido_id = r.id
      WHERE r.document_version_id = $1 AND r.accion = 'firma'`,
    [estado.versionId]
  );
  assert.deepEqual(
    firmas.map((t) => [Number(t.persona_id), t.estado]),
    [[estado.firmante, "pendiente"]],
    "🔴 entregado el archivo, la firma no se abrió para quien se eligió al iniciar"
  );
});
