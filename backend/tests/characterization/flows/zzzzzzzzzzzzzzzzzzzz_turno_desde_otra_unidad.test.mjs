// A QUIEN SE LE CONVOCA DESDE OTRA UNIDAD VE EL ENTREGABLE EN SU PANEL, Y PUEDE ACTUAR.
//
// Un turno puede caerle a alguien que no es de la unidad de la tarea:
//   · «la jefatura de una unidad superior»: el entregable de un Docente de la Carrera lo ve quien
//     dirige la Escuela;
//   · «por cargo · en una unidad concreta»: un paso que rutea a otra oficina.
//
// El menú cuelga ese proceso de la unidad del puesto del convocado, y la pantalla «Mis procesos»
// le pide al panel las tareas de ESA unidad (`?scope_unit_id=`). Hasta el 2026-12-04 el panel
// filtraba por la unidad de la TAREA, así que devolvía 0 tareas con el turno abierto: la persona
// no veía la tarjeta y no podía aprobar. Aquí se fija, por HTTP y con la misma petición que hace
// la pantalla:
//
//  1. que el panel de la jefatura y el de la otra oficina traen el entregable, con el turno;
//  2. que la jefatura devuelve y aprueba su paso por el endpoint que usa la pantalla;
//  3. LOS NEGATIVOS, que son lo que importa: este código ya tuvo un IDOR. Pedir el panel con una
//     unidad nunca devuelve más que pedirlo sin ella; el convocado para UN entregable de la tarea
//     no recibe los demás ni puede operar sus turnos; y quien no tiene turno no ve ni actúa.
//
// La configuración se arma como en `jefatura_superior`: la plantilla por HTTP, la versión vigente
// y la tarea por SQL, y el documento con el generador de siempre. Dos entregables en la misma
// tarea: el A nace con la Escuela dirigida (la jefatura queda convocada) y el B con la Escuela un
// momento sin jefatura (su turno queda aparcado: la jefatura NO participa en el B).
//
// Va el último y es autolimpiante.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { get, post } from "../lib/http.mjs";
import { tokenFor, login } from "../lib/auth.mjs";
import { waitForReady } from "../lib/readiness.mjs";
import { cleanupDraftArtifactByCode, versionVigenteDeLaLinea, query, closeDb } from "../lib/db.mjs";
import { FIXTURE, USERS } from "../config.mjs";
import { closePostgresPool, conTransaccion } from "../../../config/postgres.js";
import { ensureDocumentForTaskItem } from "../../../services/admin/generation/documents.js";

const DRAFT_PATH = "/admin/sql/ediciones/draft";
const NOMBRE = "zz char turno desde otra unidad";
const CODIGO = "zz-char-turno-desde-otra-unidad";

const PDF = "%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n";
const REFERENCE_PDF = { filename: "referencia.pdf", contentType: "application/pdf", content: PDF };

const LINEA = 9501;
const VERSION = 9531;
const VINCULO = 9541;
const TAREA = 9551;

// Las personas se leen del organigrama de ejemplo en `before`; aquí sólo se nombran.
//   docenteA / docenteB  responden de los entregables A y B, en la Carrera de la fixture
//   jefatura             dirige la Escuela, un nivel arriba (paso 2)
//   oficina              un puesto que no es jefatura en la Coordinación, dos niveles arriba (paso 3)
//   ajena                dirige la Coordinación: no tiene turno en nada de esto
const estado = { edicionId: null, org: null, A: null, B: null };
const gente = {};

const limpiar = async () => {
  const items = await query("SELECT id FROM task_items WHERE task_id = $1", [TAREA]);
  const ids = items.map((r) => Number(r.id));
  if (ids.length) {
    await query("DELETE FROM document_workflow_observations WHERE task_item_id = ANY($1::int[])", [ids]);
    await query(
      `DELETE FROM turnos WHERE recorrido_id IN (
         SELECT r.id FROM recorridos r
          INNER JOIN document_versions dv ON dv.id = r.document_version_id
          WHERE dv.task_item_id = ANY($1::int[]))`,
      [ids]
    );
    await query(
      `DELETE FROM recorridos WHERE document_version_id IN (
         SELECT id FROM document_versions WHERE task_item_id = ANY($1::int[]))`,
      [ids]
    );
    await query(
      `DELETE FROM document_version_uploads WHERE document_version_id IN (
         SELECT id FROM document_versions WHERE task_item_id = ANY($1::int[]))`,
      [ids]
    );
    await query("DELETE FROM document_versions WHERE task_item_id = ANY($1::int[])", [ids]);
    await query("DELETE FROM task_item_tenures WHERE task_item_id = ANY($1::int[])", [ids]);
    await query("DELETE FROM task_items WHERE id = ANY($1::int[])", [ids]);
  }
  await query("DELETE FROM tasks WHERE id = $1", [TAREA]);
  await query("DELETE FROM process_definition_versions WHERE linea_id = $1", [LINEA]);
  await query("DELETE FROM lineas WHERE id = $1", [LINEA]);
  await cleanupDraftArtifactByCode(CODIGO);
};

const unidadArriba = async (niveles) => {
  let unidad = FIXTURE.unitId;
  for (let i = 0; i < niveles; i += 1) {
    const [arista] = await query(
      "SELECT parent_unit_id FROM unit_arbol_vigente WHERE child_unit_id = $1 AND relation_type_id = $2",
      [unidad, estado.org]
    );
    assert.ok(arista, `la Carrera de la fixture debe tener ${niveles} niveles por encima`);
    unidad = Number(arista.parent_unit_id);
  }
  return unidad;
};

// Los puestos ocupados hoy de una unidad, jefatura o no, con su ocupante y su correo.
const ocupantes = async (unitId, esJefatura) =>
  (await query(
    `SELECT up.id AS puesto, up.unit_id, up.cargo_id, pa.person_id, e.direccion
       FROM unit_positions up
       INNER JOIN position_assignments pa ON pa.position_id = up.id AND pa.is_current = 1
       INNER JOIN emails e ON e.person_id = pa.person_id AND e.principal = 1
      WHERE up.unit_id = $1 AND up.is_unit_head = $2 AND puesto_rige(up.id)
        -- con un solo puesto vigente: es el caso que la pantalla resuelve sin ambigüedad
        AND (SELECT COUNT(*) FROM position_assignments otro
              WHERE otro.person_id = pa.person_id AND otro.is_current = 1) = 1
      ORDER BY up.id`,
    [unitId, esJefatura ? 1 : 0]
  )).map((f) => ({
    puesto: Number(f.puesto), unidad: Number(f.unit_id), cargo: Number(f.cargo_id),
    id: Number(f.person_id), correo: f.direccion,
  }));

const entrar = async (persona) => {
  if (!persona.token) {
    const res = await login({ email: persona.correo, password: USERS.usuario.password });
    assert.equal(res.status, 200, `no pude entrar como ${persona.correo}: ${JSON.stringify(res.body)}`);
    persona.token = res.body.token;
  }
  return persona.token;
};

// La petición de la pantalla «Mis procesos»: el panel de una configuración, con o sin unidad.
const panel = async (persona, unidad = null) =>
  get(`/users/${persona.id}/process-definitions/${VERSION}/panel${unidad ? `?scope_unit_id=${unidad}` : ""}`, {
    token: await entrar(persona),
  });
const entregablesDe = (res) =>
  (res.body?.tasks ?? []).flatMap((t) => (t.items ?? []).map((i) => Number(i.id))).sort((a, b) => a - b);

// El turno de entrega de una persona en un entregable, leído de la base.
const turnoDe = async (taskItemId, personaId) => {
  const [fila] = await query(
    `SELECT t.id, t.respondido, r.estado, r.paso_actual
       FROM document_versions dv
       INNER JOIN recorridos r ON r.document_version_id = dv.id AND r.accion = 'entrega'
       INNER JOIN turnos t ON t.recorrido_id = r.id
      WHERE dv.task_item_id = $1 AND t.persona_id = $2
      ORDER BY t.id DESC LIMIT 1`,
    [taskItemId, personaId]
  );
  return fila ? { id: Number(fila.id), respondido: fila.respondido, estado: fila.estado, paso: Number(fila.paso_actual) } : null;
};
const accion = async (persona, turnoId, cual, body = {}) =>
  post(`/sign/fill-requests/${turnoId}/${cual}`, { token: await entrar(persona), body });

const generarDocumento = async (persona, orden) => {
  const [fila] = await query(
    `INSERT INTO task_items (task_id, vinculo_id, start_date, responsible_position_id, assigned_person_id,
                             origin_kind, sort_order, title)
     VALUES ($1, $2, DATE '2026-01-01', $3, $4, 'process_defined', $5, $6)
     RETURNING id`,
    [TAREA, VINCULO, persona.puesto, persona.id, orden, `Turno desde otra unidad (prueba ${orden})`]
  );
  const id = Number(fila.id);
  await conTransaccion(async (conexion) => {
    const [filas] = await conexion.query(
      `SELECT ti.id, ti.task_id, ti.vinculo_id, v.edicion_id, ti.start_date, ti.end_date,
              ti.user_started_at, ti.assigned_person_id
         FROM task_items ti
         LEFT JOIN vinculos v ON v.id = ti.vinculo_id
        WHERE ti.id = ?`,
      [id]
    );
    await ensureDocumentForTaskItem(conexion, filas[0]);
  });
  return id;
};

before(async () => {
  await waitForReady();
  await limpiar();
  const [org] = await query("SELECT id FROM relation_unit_types WHERE code = 'org'");
  assert.ok(org, "la instalación debe traer la relación orgánica");
  estado.org = Number(org.id);

  const escuela = await unidadArriba(1);
  const coordinacion = await unidadArriba(2);
  const docentes = await ocupantes(FIXTURE.unitId, false);
  assert.ok(docentes.length >= 2, "la Carrera de la fixture debe tener dos puestos ocupados");
  // Los dos últimos: a los primeros otros flujos les mueven el puesto.
  [gente.docenteA, gente.docenteB] = docentes.slice(-2);
  [gente.jefatura] = await ocupantes(escuela, true);
  [gente.oficina] = await ocupantes(coordinacion, false);
  [gente.ajena] = await ocupantes(coordinacion, true);
  for (const [nombre, persona] of Object.entries({ jefatura: gente.jefatura, oficina: gente.oficina, ajena: gente.ajena })) {
    assert.ok(persona, `el organigrama de ejemplo debe traer ocupante para: ${nombre}`);
  }
  // LA MEDICIÓN QUE DISTINGUE: las tres unidades son distintas. Si coincidieran, filtrar por la
  // unidad de la tarea y por la del convocado darían lo mismo y la prueba no probaría nada.
  assert.equal(new Set([FIXTURE.unitId, gente.jefatura.unidad, gente.oficina.unidad]).size, 3);

  // La plantilla: responsable -> jefatura un nivel arriba -> un cargo en una unidad concreta.
  const res = await post(DRAFT_PATH, {
    token: await tokenFor("admin"),
    form: {
      display_name: NOMBRE,
      process_definition_id: String(await versionVigenteDeLaLinea(FIXTURE.periodicDefinitionId)),
      fill_workflow: JSON.stringify({
        required: true,
        steps: [
          { order: 1, name: "Entrega del responsable", resolver_type: "task_assignee" },
          { order: 2, name: "Visto de la jefatura de arriba", resolver_type: "ancestor_unit_head", relation_type_id: estado.org, niveles: 1 },
          {
            order: 3, name: "Visto de otra oficina", resolver_type: "cargo_in_scope",
            cargo_id: gente.oficina.cargo, unit_scope_type: "unit_exact", unit_id: gente.oficina.unidad,
          },
        ],
      }),
      pdf_file: REFERENCE_PDF,
    },
  });
  assert.equal(res.status, 200, `guardar la plantilla debe responder 200: ${JSON.stringify(res.body)}`);
  estado.edicionId = Number(res.body?.id);

  await query(`
    UPDATE ediciones SET lifecycle_state = 'published' WHERE id = ${estado.edicionId};
    INSERT INTO lineas (id, process_id, nombre, unit_naturaleza, effective_from)
      VALUES (${LINEA}, ${FIXTURE.periodicProcessId}, 'Turno desde otra unidad · prueba', 'colegiado', DATE '2020-01-01');
    INSERT INTO process_definition_versions (id, linea_id, definition_version, status, effective_from)
      VALUES (${VERSION}, ${LINEA}, '1.0.0', 'draft', DATE '2020-01-01');
    INSERT INTO process_definition_period_types (process_definition_id, term_type_id)
      VALUES (${VERSION}, (SELECT id FROM term_types WHERE code = 'SEM'));
    INSERT INTO vinculos (id, process_definition_id, edicion_id, emision, recorrido) VALUES (${VINCULO}, ${VERSION}, ${estado.edicionId}, 'unica', 'fijo');
    UPDATE process_definition_versions SET status = 'active' WHERE id = ${VERSION};
    INSERT INTO tasks (id, process_definition_id, term_id, scope_unit_id, start_date)
      VALUES (${TAREA}, ${VERSION}, ${FIXTURE.semesterTermId}, ${FIXTURE.unitId}, DATE '2026-01-01');
  `);

  estado.A = await generarDocumento(gente.docenteA, 1);
  // El B nace con la Escuela sin jefatura marcada: su turno del paso 2 queda aparcado, sin persona.
  await query("UPDATE unit_positions SET is_unit_head = 0 WHERE id = $1", [gente.jefatura.puesto]);
  try {
    estado.B = await generarDocumento(gente.docenteB, 2);
  } finally {
    await query("UPDATE unit_positions SET is_unit_head = 1 WHERE id = $1", [gente.jefatura.puesto]);
  }
});

after(async () => {
  await limpiar();
  await closePostgresPool();
  await closeDb();
});

// ── 0. El punto de partida, para que lo demás se lea ───────────────────────────────────────────

test("la jefatura tiene turno en el entregable A y no en el B; la otra oficina, en los dos", async () => {
  assert.ok(await turnoDe(estado.A, gente.jefatura.id), "la jefatura debe quedar convocada en el A");
  assert.equal(await turnoDe(estado.B, gente.jefatura.id), null, "en el B su turno quedó aparcado");
  assert.ok(await turnoDe(estado.A, gente.oficina.id));
  assert.ok(await turnoDe(estado.B, gente.oficina.id));
  assert.equal(await turnoDe(estado.A, gente.ajena.id), null);
  assert.equal(await turnoDe(estado.B, gente.ajena.id), null);
});

// ── 1. El defecto ──────────────────────────────────────────────────────────────────────────────

// Lo mismo para las dos formas de convocar desde fuera, cada una en su prueba: antes del arreglo
// fallaban las dos, así que el defecto no nació con «la jefatura de una unidad superior».
const veSuTarjeta = async (persona, esperados) => {
  const menu = await get(`/users/${persona.id}/menu`, { token: await entrar(persona) });
  assert.equal(menu.status, 200);
  // Sólo el árbol de unidades: `con_entregables` (la lista plana que carga «Mis procesos») nombra el
  // mismo proceso sin colgarlo de ninguna unidad, y no es lo que esta prueba mira.
  const { con_entregables: _plana, ...arbol } = menu.body;
  const colgados = JSON.stringify(arbol).match(new RegExp(`\\{[^{}]*"process_definition_id":${VERSION}[^{}]*\\}`, "g")) ?? [];
  assert.ok(colgados.length > 0, `${persona.correo} debe tener el proceso en su menú`);
  for (const proceso of colgados.map((texto) => JSON.parse(texto))) {
    assert.equal(proceso.unit_id, persona.unidad, "se cuelga de la unidad del puesto del convocado");
    assert.equal(proceso.access_source, "flow");
  }

  const res = await panel(persona, persona.unidad);
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.deepEqual(entregablesDe(res), esperados, `panel de ${persona.correo} en su unidad`);
  // Y trae su turno, que es de donde la tarjeta saca la acción.
  const tarjeta = res.body.tasks[0].items.find((i) => Number(i.id) === estado.A);
  const mio = tarjeta.workflow.pasos_entrega.find((p) => Number(p.assigned_person_id) === persona.id);
  assert.ok(mio?.turno_id, "el entregable viaja con el turno del convocado");
  assert.equal(tarjeta.actions.can_manage_fill, true);
};

test("la jefatura de una unidad superior: el menú la cuelga de su unidad y el panel de ESA unidad trae el entregable", async () => {
  await veSuTarjeta(gente.jefatura, [estado.A]);
});

test("por cargo en una unidad concreta que no es la de la tarea: lo mismo", async () => {
  await veSuTarjeta(gente.oficina, [estado.A, estado.B]);
});

test("quien responde del entregable lo sigue viendo en la unidad de la tarea, y sólo el suyo", async () => {
  assert.deepEqual(entregablesDe(await panel(gente.docenteA, FIXTURE.unitId)), [estado.A]);
  assert.deepEqual(entregablesDe(await panel(gente.docenteB, FIXTURE.unitId)), [estado.B]);
});

// ── 2. Lo que NO se amplía ─────────────────────────────────────────────────────────────────────

test("pedir el panel con una unidad nunca devuelve más que pedirlo sin ella", async () => {
  const unidades = [FIXTURE.unitId, gente.jefatura.unidad, gente.oficina.unidad];
  for (const persona of [gente.docenteA, gente.docenteB, gente.jefatura, gente.oficina]) {
    const sinUnidad = entregablesDe(await panel(persona));
    for (const unidad of unidades) {
      for (const id of entregablesDe(await panel(persona, unidad))) {
        assert.ok(sinUnidad.includes(id), `${persona.correo} en la unidad ${unidad} recibe el ${id}, que sin unidad no recibe`);
      }
    }
  }
  // Y sin unidad, lo de siempre: cada uno, los entregables en los que participa.
  assert.deepEqual(entregablesDe(await panel(gente.jefatura)), [estado.A]);
  assert.deepEqual(entregablesDe(await panel(gente.oficina)), [estado.A, estado.B]);
});

test("el convocado no recibe la tarea en una unidad desde la que no se le convoca", async () => {
  // La jefatura de la Escuela no es de la Coordinación, ni la otra oficina de la Escuela.
  assert.deepEqual(entregablesDe(await panel(gente.jefatura, gente.oficina.unidad)), []);
  assert.deepEqual(entregablesDe(await panel(gente.oficina, gente.jefatura.unidad)), []);
});

test("la jefatura convocada para el A no ve el B ni puede operar sus turnos ni su archivo", async () => {
  for (const unidad of [null, gente.jefatura.unidad, FIXTURE.unitId]) {
    assert.ok(!entregablesDe(await panel(gente.jefatura, unidad)).includes(estado.B));
  }
  const ajeno = await turnoDe(estado.B, gente.docenteB.id);
  for (const cual of ["start", "approve", "return", "reject"]) {
    const res = await accion(gente.jefatura, ajeno.id, cual);
    assert.ok([403, 404].includes(res.status), `${cual} sobre un turno ajeno: ${res.status}`);
  }
  const archivo = await get(
    `/users/${gente.jefatura.id}/process-definitions/${VERSION}/task-items/${estado.B}/file`,
    { token: await entrar(gente.jefatura) }
  );
  assert.ok([403, 404].includes(archivo.status), `archivo del B: ${archivo.status}`);
  assert.equal((await turnoDe(estado.B, gente.docenteB.id)).respondido, null, "el turno ajeno sigue intacto");
});

test("quien no tiene turno no ve nada, con unidad o sin ella, y no puede operar el turno de la jefatura", async () => {
  for (const unidad of [null, gente.ajena.unidad, gente.jefatura.unidad, FIXTURE.unitId]) {
    const res = await panel(gente.ajena, unidad);
    assert.equal(res.status, 404, `quien no participa no tiene panel (unidad ${unidad}): ${res.status}`);
  }
  // Otro Docente de la misma tarea tampoco: participa en el B, no en el A.
  const deLaJefatura = await turnoDe(estado.A, gente.jefatura.id);
  for (const intruso of [gente.ajena, gente.docenteB]) {
    for (const cual of ["start", "approve", "return"]) {
      const res = await accion(intruso, deLaJefatura.id, cual);
      assert.ok([403, 404].includes(res.status), `${intruso.correo} ${cual}: ${res.status}`);
    }
    const archivo = await get(
      `/users/${intruso.id}/process-definitions/${VERSION}/task-items/${estado.A}/file`,
      { token: await entrar(intruso) }
    );
    assert.ok([403, 404].includes(archivo.status), `${intruso.correo} archivo del A: ${archivo.status}`);
  }
  assert.equal((await turnoDe(estado.A, gente.jefatura.id)).respondido, null);
});

// ── 3. La jefatura actúa, por los endpoints de la pantalla ─────────────────────────────────────

const subir = async (persona, taskItemId) => {
  const form = new FormData();
  form.append("file", new Blob([Buffer.from(PDF)], { type: "application/pdf" }), "entrega.pdf");
  return post(
    `/users/${persona.id}/process-definitions/${VERSION}/task-items/${taskItemId}/upload-file`,
    { token: await entrar(persona), form }
  );
};

test("el responsable sube y envía; la jefatura lo ve en su panel y aprueba su paso", async () => {
  const delDocente = await turnoDe(estado.A, gente.docenteA.id);
  // D-56: quien entrega el paso 1 no puede devolver ni rechazar, ni en el panel ni por API.
  const delPaso1 = (await panel(gente.docenteA, FIXTURE.unitId)).body.tasks[0].items.find((i) => Number(i.id) === estado.A);
  assert.equal(delPaso1.actions.can_return, false, "quien entrega el paso 1 no ve Devolver");
  assert.equal(delPaso1.actions.can_reject, false, "ni Rechazar");
  assert.equal((await accion(gente.docenteA, delDocente.id, "reject", { note: "no" })).status, 403);
  const subida = await subir(gente.docenteA, estado.A);
  assert.equal(subida.status, 200, `subir: ${JSON.stringify(subida.body)}`);
  const envio = await accion(gente.docenteA, delDocente.id, "approve");
  assert.equal(envio.status, 200, `enviar: ${JSON.stringify(envio.body)}`);

  // Lo que la pantalla lee para ofrecer el botón: el panel de SU unidad, con el paso 2 en curso.
  const res = await panel(gente.jefatura, gente.jefatura.unidad);
  const tarjeta = res.body.tasks[0].items.find((i) => Number(i.id) === estado.A);
  assert.equal(tarjeta.workflow.paso_actual_entrega, 2);
  const mio = tarjeta.workflow.pasos_entrega.find((p) => Number(p.assigned_person_id) === gente.jefatura.id);
  assert.equal(mio.step_order, 2);
  assert.equal(mio.responded_at, null);
  // D-56: devolver y rechazar los manda el servidor, y son de quien tiene el turno del paso 2.
  assert.equal(tarjeta.actions.can_return, true, "la jefatura, en el paso 2, puede devolver");
  assert.equal(tarjeta.actions.can_reject, true, "y rechazar");

  const visto = await accion(gente.jefatura, mio.turno_id, "approve");
  assert.equal(visto.status, 200, `aprobar: ${JSON.stringify(visto.body)}`);
  const despues = await turnoDe(estado.A, gente.jefatura.id);
  assert.ok(despues.respondido, "el turno de la jefatura queda respondido");
  assert.equal(despues.paso, 3, "y el recorrido pasa a la otra oficina");

  // Tras responder lo sigue viendo —es historia suya—, y la otra oficina tiene ahora el paso.
  assert.deepEqual(entregablesDe(await panel(gente.jefatura, gente.jefatura.unidad)), [estado.A]);
  const deLaOficina = await panel(gente.oficina, gente.oficina.unidad);
  assert.equal(deLaOficina.body.tasks[0].items.find((i) => Number(i.id) === estado.A).workflow.paso_actual_entrega, 3);
});

test("la otra oficina devuelve el entregable desde el panel de su unidad", async () => {
  const mio = await turnoDe(estado.A, gente.oficina.id);
  const res = await accion(gente.oficina, mio.id, "return", { note: "Falta el anexo." });
  assert.equal(res.status, 200, `devolver: ${JSON.stringify(res.body)}`);
  // Devolver reabre el paso anterior: la jefatura vuelve a tener el suyo pendiente, y lo sigue viendo.
  assert.equal((await turnoDe(estado.A, gente.jefatura.id)).respondido, null);
  assert.deepEqual(entregablesDe(await panel(gente.jefatura, gente.jefatura.unidad)), [estado.A]);
  const [nota] = await query("SELECT message FROM document_workflow_observations WHERE task_item_id = $1", [estado.A]);
  assert.equal(nota?.message, "Falta el anexo.");
});
