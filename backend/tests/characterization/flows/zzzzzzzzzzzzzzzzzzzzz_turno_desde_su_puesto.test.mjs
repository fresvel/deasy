// QUIEN OCUPA VARIOS PUESTOS VE EL PROCESO BAJO EL PUESTO DESDE EL QUE SE LA CONVOCA (F36.P6.T1).
//
// «La jefatura de una unidad superior» no declara unidad: la persona sale del organigrama. Mientras
// ocupa UN puesto, el menú deduce su unidad de ese puesto (`turno_desde_otra_unidad` lo fija). En
// cuanto ocupa DOS ya no hay «su puesto», y el turno no recordaba por cuál se la encontró: el menú
// caía al cargo y a la unidad del ENTREGABLE —Docente, la Carrera—, que no son los suyos, y el
// proceso no aparecía en su menú con el turno abierto.
//
// Ahora el turno anota el puesto (`turnos.puesto_id`) y aquí se fija, por HTTP:
//
//  1. que el turno de la jefatura guarda el puesto de jefatura, y el del responsable ninguno;
//  2. que el menú cuelga el proceso de ESE puesto y no del otro que la persona ocupa;
//  3. que el panel de esa unidad trae el entregable, y el de la otra unidad no;
//  4. que si la persona deja el puesto anotado, el dato deja de creerse: no la cuelga de un puesto
//     que ya no es suyo.
//
// La configuración se arma como en `turno_desde_otra_unidad`. El segundo puesto de la jefatura se
// crea aquí, en la unidad dos niveles arriba, y se borra al terminar. Va el último y es autolimpiante.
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
const NOMBRE = "zz char turno desde su puesto";
const CODIGO = "zz-char-turno-desde-su-puesto";

const PDF = "%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n";
const REFERENCE_PDF = { filename: "referencia.pdf", contentType: "application/pdf", content: PDF };

const LINEA = 9601;
const VERSION = 9631;
const VINCULO = 9641;
const TAREA = 9651;
const PUESTO_EXTRA = 9661;
const OCUPACION_EXTRA = 9671;

const estado = { edicionId: null, org: null, entregable: null, otraUnidad: null };
const gente = {};

const limpiar = async () => {
  const items = await query("SELECT id FROM task_items WHERE task_id = $1", [TAREA]);
  const ids = items.map((r) => Number(r.id));
  if (ids.length) {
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
    await query("DELETE FROM document_versions WHERE task_item_id = ANY($1::int[])", [ids]);
    await query("DELETE FROM task_item_tenures WHERE task_item_id = ANY($1::int[])", [ids]);
    await query("DELETE FROM task_items WHERE id = ANY($1::int[])", [ids]);
  }
  await query("DELETE FROM tasks WHERE id = $1", [TAREA]);
  await query("DELETE FROM process_definition_versions WHERE linea_id = $1", [LINEA]);
  await query("DELETE FROM lineas WHERE id = $1", [LINEA]);
  await query("DELETE FROM position_assignments WHERE id = $1", [OCUPACION_EXTRA]);
  await query("DELETE FROM unit_positions WHERE id = $1", [PUESTO_EXTRA]);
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

const ocupantes = async (unitId, esJefatura) =>
  (await query(
    `SELECT up.id AS puesto, up.unit_id, up.cargo_id, pa.person_id, e.direccion
       FROM unit_positions up
       INNER JOIN position_assignments pa ON pa.position_id = up.id AND pa.is_current = 1
       INNER JOIN emails e ON e.person_id = pa.person_id AND e.principal = 1
      WHERE up.unit_id = $1 AND up.is_unit_head = $2 AND puesto_rige(up.id)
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

const panel = async (persona, unidad = null) =>
  get(`/users/${persona.id}/process-definitions/${VERSION}/panel${unidad ? `?scope_unit_id=${unidad}` : ""}`, {
    token: await entrar(persona),
  });
const entregablesDe = (res) =>
  (res.body?.tasks ?? []).flatMap((t) => (t.items ?? []).map((i) => Number(i.id))).sort((a, b) => a - b);

// Dónde cuelga el menú este proceso: la unidad de cada aparición en el árbol (no en la lista plana).
const dondeCuelga = async (persona) => {
  const menu = await get(`/users/${persona.id}/menu`, { token: await entrar(persona) });
  assert.equal(menu.status, 200);
  const colgado = [];
  for (const unidad of menu.body.units ?? []) {
    for (const cargo of unidad.cargos ?? []) {
      for (const proceso of cargo.processes ?? []) {
        if (Number(proceso.process_definition_id) === VERSION) {
          colgado.push({ bajo: Number(unidad.id), cargo: Number(cargo.id), unit_id: Number(proceso.unit_id), fuente: proceso.access_source });
        }
      }
    }
  }
  return colgado;
};

const turnosDelEntregable = async () =>
  query(
    `SELECT t.persona_id, t.puesto_id
       FROM document_versions dv
       INNER JOIN recorridos r ON r.document_version_id = dv.id AND r.accion = 'entrega'
       INNER JOIN turnos t ON t.recorrido_id = r.id
      WHERE dv.task_item_id = $1
      ORDER BY t.id`,
    [estado.entregable]
  );

before(async () => {
  await waitForReady();
  await limpiar();
  const [org] = await query("SELECT id FROM relation_unit_types WHERE code = 'org'");
  assert.ok(org, "la instalación debe traer la relación orgánica");
  estado.org = Number(org.id);

  const escuela = await unidadArriba(1);
  estado.otraUnidad = await unidadArriba(2);
  const docentes = await ocupantes(FIXTURE.unitId, false);
  assert.ok(docentes.length >= 1, "la Carrera de la fixture debe tener un puesto ocupado");
  gente.docente = docentes.at(-1);
  [gente.jefatura] = await ocupantes(escuela, true);
  assert.ok(gente.jefatura, "la Escuela de la fixture debe tener jefatura ocupada");
  assert.equal(new Set([FIXTURE.unitId, gente.jefatura.unidad, estado.otraUnidad]).size, 3);

  // EL SEGUNDO PUESTO de quien dirige la Escuela: uno más, que no es jefatura, en la unidad de
  // arriba. Con el cargo del Docente a propósito: es el cargo que el menú arrastraba del entregable,
  // y así se ve que no se la cuelga de él.
  await query(
    `INSERT INTO unit_positions (id, unit_id, slot_no, cargo_id, title) VALUES ($1, $2, 9661, $3, 'Puesto de prueba')`,
    [PUESTO_EXTRA, estado.otraUnidad, gente.docente.cargo]
  );
  // SIN VIDA A PROPÓSITO (`position_vigencias`): una vida que empezó a regir no se borra, y esta
  // prueba se limpia entera. El puesto no «rige», así que el menú no lo lista entre los suyos; pero
  // la ocupación cuenta, y es lo que hace que la persona deje de tener «un solo puesto».
  await query(
    `INSERT INTO position_assignments (id, position_id, person_id, start_date) VALUES ($1, $2, $3, DATE '2026-01-01')`,
    [OCUPACION_EXTRA, PUESTO_EXTRA, gente.jefatura.id]
  );

  const res = await post(DRAFT_PATH, {
    token: await tokenFor("admin"),
    form: {
      display_name: NOMBRE,
      process_definition_id: String(await versionVigenteDeLaLinea(FIXTURE.definitionId)),
      fill_workflow: JSON.stringify({
        required: true,
        steps: [
          { order: 1, name: "Entrega del responsable", resolver_type: "task_assignee" },
          { order: 2, name: "Visto de la jefatura de arriba", resolver_type: "ancestor_unit_head", relation_type_id: estado.org, niveles: 1 },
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
      VALUES (${LINEA}, (SELECT l.process_id FROM lineas l INNER JOIN process_definition_versions v ON v.linea_id = l.id WHERE v.id = ${FIXTURE.definitionId}), 'Turno desde su puesto · prueba', 'colegiado', DATE '2020-01-01');
    INSERT INTO process_definition_versions (id, linea_id, definition_version, status, effective_from)
      VALUES (${VERSION}, ${LINEA}, '1.0.0', 'draft', DATE '2020-01-01');
    INSERT INTO process_definition_period_types (process_definition_id, term_type_id)
      VALUES (${VERSION}, (SELECT id FROM term_types WHERE code = 'PERM'));
    INSERT INTO vinculos (id, process_definition_id, edicion_id) VALUES (${VINCULO}, ${VERSION}, ${estado.edicionId});
    UPDATE process_definition_versions SET status = 'active' WHERE id = ${VERSION};
    INSERT INTO tasks (id, process_definition_id, term_id, scope_unit_id, start_date)
      VALUES (${TAREA}, ${VERSION}, (SELECT id FROM terms ORDER BY id LIMIT 1), ${FIXTURE.unitId}, DATE '2026-01-01');
  `);

  const [fila] = await query(
    `INSERT INTO task_items (task_id, vinculo_id, start_date, responsible_position_id, assigned_person_id,
                             origin_kind, sort_order, title)
     VALUES ($1, $2, DATE '2026-01-01', $3, $4, 'process_defined', 1, 'Turno desde su puesto (prueba)')
     RETURNING id`,
    [TAREA, VINCULO, gente.docente.puesto, gente.docente.id]
  );
  estado.entregable = Number(fila.id);
  await conTransaccion(async (conexion) => {
    const [filas] = await conexion.query(
      `SELECT ti.id, ti.task_id, ti.vinculo_id, v.edicion_id, ti.start_date, ti.end_date,
              ti.user_started_at, ti.assigned_person_id
         FROM task_items ti
         LEFT JOIN vinculos v ON v.id = ti.vinculo_id
        WHERE ti.id = ?`,
      [estado.entregable]
    );
    await ensureDocumentForTaskItem(conexion, filas[0]);
  });
});

after(async () => {
  await limpiar();
  await closePostgresPool();
  await closeDb();
});

test("la jefatura ocupa dos puestos, en dos unidades", async () => {
  const [{ total }] = await query(
    "SELECT COUNT(*)::int AS total FROM position_assignments WHERE person_id = $1 AND is_current = 1",
    [gente.jefatura.id]
  );
  assert.equal(total, 2, "sin dos puestos la prueba no distingue nada");
});

test("el turno anota el puesto desde el que se convoca: el de jefatura; el del responsable, ninguno", async () => {
  const turnos = await turnosDelEntregable();
  const porPersona = Object.fromEntries(turnos.map((t) => [Number(t.persona_id), t.puesto_id === null ? null : Number(t.puesto_id)]));
  assert.equal(porPersona[gente.jefatura.id], gente.jefatura.puesto);
  assert.equal(porPersona[gente.docente.id], null, "al responsable no se le encuentra por un puesto");
});

// EL DEFECTO, reproducido: un turno sin puesto anotado es lo que había antes de la columna (y lo que
// queda en los turnos anteriores a ella). Con dos puestos, el proceso no aparece en el menú.
test("sin el puesto anotado, quien ocupa dos puestos no tiene el proceso en su menú", async () => {
  const anotados = await query(
    `UPDATE turnos SET puesto_id = NULL
      WHERE persona_id = $2
        AND recorrido_id IN (
          SELECT r.id FROM recorridos r
           INNER JOIN document_versions dv ON dv.id = r.document_version_id
           WHERE dv.task_item_id = $1)
      RETURNING id`,
    [estado.entregable, gente.jefatura.id]
  );
  try {
    assert.deepEqual(await dondeCuelga(gente.jefatura), []);
    assert.deepEqual(entregablesDe(await panel(gente.jefatura, gente.jefatura.unidad)), []);
  } finally {
    await query("UPDATE turnos SET puesto_id = $1 WHERE id = ANY($2::int[])", [
      gente.jefatura.puesto, anotados.map((t) => Number(t.id)),
    ]);
  }
});

test("el menú cuelga el proceso del puesto de jefatura, y no del otro que ocupa", async () => {
  const colgado = await dondeCuelga(gente.jefatura);
  assert.deepEqual(colgado, [
    { bajo: gente.jefatura.unidad, cargo: gente.jefatura.cargo, unit_id: gente.jefatura.unidad, fuente: "flow" },
  ]);
});

test("el panel de la unidad de su jefatura trae el entregable; el de su otra unidad, no", async () => {
  const suyo = await panel(gente.jefatura, gente.jefatura.unidad);
  assert.equal(suyo.status, 200, JSON.stringify(suyo.body));
  assert.deepEqual(entregablesDe(suyo), [estado.entregable]);
  assert.deepEqual(entregablesDe(await panel(gente.jefatura, estado.otraUnidad)), []);
  // Con unidad nunca se recibe más que sin ella.
  assert.deepEqual(entregablesDe(await panel(gente.jefatura)), [estado.entregable]);
});

test("si deja el puesto anotado, el dato deja de creerse: no se la cuelga de un puesto que ya no ocupa", async () => {
  const [ocupacion] = await query(
    "SELECT id FROM position_assignments WHERE position_id = $1 AND person_id = $2 AND is_current = 1",
    [gente.jefatura.puesto, gente.jefatura.id]
  );
  await query("UPDATE position_assignments SET is_current = 0 WHERE id = $1", [ocupacion.id]);
  try {
    const colgado = await dondeCuelga(gente.jefatura);
    for (const aparicion of colgado) {
      assert.notEqual(aparicion.bajo, gente.jefatura.unidad, "ya no ocupa ese puesto");
    }
    // Y el panel de esa unidad deja de traerlo por esa vía: el puesto anotado ya no cuenta.
    assert.deepEqual(entregablesDe(await panel(gente.jefatura, gente.jefatura.unidad)), []);
  } finally {
    await query("UPDATE position_assignments SET is_current = 1 WHERE id = $1", [ocupacion.id]);
  }
});
