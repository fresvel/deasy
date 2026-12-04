// La jefatura de la unidad N niveles arriba (frente 25, F25.P5.T5 — D-19).
//
// Un paso del recorrido puede decir «la jefatura de la unidad que está N niveles arriba de la del
// documento», sin nombrar cargo ni unidad. Aquí se fijan tres cosas:
//
//  1. EL IDA Y VUELTA DEL EDITOR, por HTTP: se guarda una plantilla con ese paso en entrega y en
//     firma, se reabre y vuelve igual. Y lo que el servidor rechaza al guardar.
//
//  2. LAS DOS RESTRICCIONES DE LA BASE, contra SQL y no por HTTP, por la misma razón que
//     `grafos_sin_ciclo`: valen por cualquier vía, y por HTTP la validación responde antes. Cada
//     caso es una cadena que PostgreSQL ejecuta como transacción implícita y que termina en error,
//     así que no deja nada.
//
//  3. A QUIÉN LE CAE EL TURNO en un documento real. El generador es el de siempre
//     (`ensureDocumentForTaskItem`, el mismo que usa el lanzamiento y que ya llama
//     `zz_task_generation`); lo que se arma por SQL es la configuración vigente que usa la
//     plantilla, igual que hace `dos_versiones` con las suyas.
//
//     El organigrama de ejemplo, de abajo arriba por la relación orgánica:
//       Carrera de TI (unidad de la fixture) -> Escuela EHIC -> Coordinación CAE -> Dirección DDE
//       -> Prorrectorado, y ahí se acaba.
//
// Va el último (un `z` más que nadie): publica una edición, mueve secuencias y, en dos casos, deja
// un momento sin jefatura a la Escuela. Lo deshace todo al terminar.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { get, post } from "../lib/http.mjs";
import { tokenFor } from "../lib/auth.mjs";
import { waitForReady } from "../lib/readiness.mjs";
import { cleanupDraftArtifactByCode, versionVigenteDeLaLinea, query, closeDb } from "../lib/db.mjs";
import { FIXTURE } from "../config.mjs";
import { closePostgresPool, conTransaccion } from "../../../config/postgres.js";
import {
  ensureDocumentForTaskItem,
  ensureFillFlowForDocumentVersion,
} from "../../../services/admin/generation/documents.js";

const DRAFT_PATH = "/admin/sql/ediciones/draft";
const NOMBRE = "zz char jefatura superior";
const CODIGO = "draft_zz-char-jefatura-superior";
const NOMBRE_RECHAZADA = "zz char jefatura rechazada";
const CODIGO_RECHAZADA = "draft_zz-char-jefatura-rechazada";

const REFERENCE_PDF = {
  filename: "referencia.pdf",
  contentType: "application/pdf",
  content:
    "%PDF-1.4\n" +
    "1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n" +
    "2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n" +
    "3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\n" +
    "trailer<</Root 1 0 R>>\n" +
    "%%EOF\n",
};

// La configuración vigente que usa la plantilla, y su tarea en la unidad de la fixture.
const LINEA = 9401;
const VERSION = 9431;
const VINCULO = 9441;
const TAREA = 9451;

const estado = { edicionId: null, org: null, fill: null, signature: null, items: [] };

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
    await query("DELETE FROM task_items WHERE id = ANY($1::int[])", [ids]);
  }
  await query("DELETE FROM tasks WHERE id = $1", [TAREA]);
  // La edición vuelve a borrador antes de soltar la versión: el candado de «una versión vigente
  // sólo usa ediciones publicadas» se comprueba al confirmar, y aquí ya no queda versión que mire.
  await query("DELETE FROM process_definition_versions WHERE linea_id = $1", [LINEA]);
  await query("DELETE FROM lineas WHERE id = $1", [LINEA]);
  await cleanupDraftArtifactByCode(CODIGO);
  await cleanupDraftArtifactByCode(CODIGO_RECHAZADA);
};

before(async () => {
  await waitForReady();
  await limpiar();
  const [org] = await query("SELECT id FROM relation_unit_types WHERE code = 'org'");
  assert.ok(org, "la instalación debe traer la relación orgánica");
  estado.org = Number(org.id);
});

after(async () => {
  await limpiar();
  await closePostgresPool();
  await closeDb();
});

const subida = (niveles, extra = {}) => ({
  resolver_type: "ancestor_unit_head",
  relation_type_id: estado.org,
  niveles,
  ...extra,
});

const guardar = async (nombre, fill, signature = null) => {
  const token = await tokenFor("admin");
  const form = {
    display_name: nombre,
    process_definition_id: String(await versionVigenteDeLaLinea(FIXTURE.definitionId)),
    fill_workflow: JSON.stringify(fill),
    pdf_file: REFERENCE_PDF,
  };
  if (signature) form.signature_workflow = JSON.stringify(signature);
  return post(DRAFT_PATH, { token, form });
};

// ── 1. El ida y vuelta del editor ──────────────────────────────────────────────────────────────

test("se guarda una plantilla con la jefatura superior en entrega y en firma", async () => {
  estado.fill = {
    required: true,
    steps: [
      { order: 1, name: "Entrega del responsable", resolver_type: "task_assignee" },
      { order: 2, name: "Visto de la jefatura de arriba", ...subida(1) },
      { order: 3, name: "Visto dos niveles arriba", ...subida(2) },
      { order: 4, name: "Visto donde ya no hay organigrama", ...subida(10) },
    ],
  };
  estado.signature = {
    required: true,
    steps: [{
      order: 1, code: "firma_jefatura", name: "Firma de la jefatura", approval_mode: "and", required: true,
      signers: [subida(2), { resolver_type: "task_assignee" }],
    }],
  };
  const res = await guardar(NOMBRE, estado.fill, estado.signature);
  assert.equal(res.status, 200, `guardar debe responder 200: ${JSON.stringify(res.body)}`);
  estado.edicionId = Number(res.body?.id);
  assert.ok(estado.edicionId, "debe devolverse la edición creada");
});

test("al reabrirla vuelve igual: relación y niveles, sin cargo ni ubicación", async () => {
  const token = await tokenFor("admin");
  const res = await get(`/admin/sql/ediciones/${estado.edicionId}/schema`, { token });
  assert.equal(res.status, 200, JSON.stringify(res.body));

  const quien = (o) => ({
    resolver_type: o.resolver_type, relation_type_id: o.relation_type_id, niveles: o.niveles,
    cargo_id: o.cargo_id, unit_id: o.unit_id, unit_type_id: o.unit_type_id, person_id: o.person_id,
  });
  const vacio = { cargo_id: null, unit_id: null, unit_type_id: null, person_id: null };
  assert.deepEqual(res.body.fill_workflow.steps.map(quien), [
    { resolver_type: "task_assignee", relation_type_id: null, niveles: null, ...vacio },
    { resolver_type: "ancestor_unit_head", relation_type_id: estado.org, niveles: 1, ...vacio },
    { resolver_type: "ancestor_unit_head", relation_type_id: estado.org, niveles: 2, ...vacio },
    { resolver_type: "ancestor_unit_head", relation_type_id: estado.org, niveles: 10, ...vacio },
  ]);
  assert.deepEqual(res.body.signature_workflow.steps[0].signers.map(quien), [
    { resolver_type: "ancestor_unit_head", relation_type_id: estado.org, niveles: 2, ...vacio },
    { resolver_type: "task_assignee", relation_type_id: null, niveles: null, ...vacio },
  ]);
});

test("en la base queda completa y sola: sin cargo, sin unidad y sin tipo de unidad", async () => {
  const filas = await query(
    `SELECT p.accion, p.orden, pa.resolver_type, pa.relation_type_id, pa.niveles,
            pa.cargo_id, pa.unit_id, pa.unit_type_id, pa.persona_id, pa.unit_scope_type
       FROM pasos_declarados p
       INNER JOIN participantes_declarados pa ON pa.paso_id = p.id
      WHERE p.edicion_id = $1 AND pa.resolver_type = 'ancestor_unit_head'
      ORDER BY p.accion, p.orden, pa.orden`,
    [estado.edicionId]
  );
  assert.deepEqual(
    filas.map((f) => [f.accion, Number(f.orden), Number(f.relation_type_id), Number(f.niveles)]),
    [["entrega", 2, estado.org, 1], ["entrega", 3, estado.org, 2], ["entrega", 4, estado.org, 10], ["firma", 1, estado.org, 2]]
  );
  for (const f of filas) {
    assert.deepEqual([f.cargo_id, f.unit_id, f.unit_type_id, f.persona_id], [null, null, null, null]);
  }
  // El ámbito no significa nada para este resolutor: guarda el valor de relleno de cada lado, el
  // mismo que guardan «responsable del entregable» y «persona concreta» (hasta F25.P5.T7).
  assert.deepEqual(
    [...new Set(filas.map((f) => `${f.accion}:${f.unit_scope_type}`))].sort(),
    ["entrega:unit_exact", "firma:context_exact"]
  );
});

test("lo que el editor arrastre de otra opción no llega a la base", async () => {
  // El formulario puede traer cargo, unidad o tipo de una elección anterior. El servidor escribe
  // sólo lo que la opción elegida usa; si los escribiera, la restricción rechazaría la fila.
  const res = await guardar(NOMBRE_RECHAZADA, {
    required: true,
    steps: [{ order: 1, name: "Con restos", ...subida(1, { cargo_id: 1, unit_id: FIXTURE.unitId, unit_type_id: FIXTURE.unitTypeId, unit_scope_type: "unit_exact" }) }],
  });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  const [fila] = await query(
    `SELECT pa.cargo_id, pa.unit_id, pa.unit_type_id, pa.relation_type_id, pa.niveles
       FROM pasos_declarados p INNER JOIN participantes_declarados pa ON pa.paso_id = p.id
      WHERE p.edicion_id = $1`,
    [Number(res.body.id)]
  );
  assert.deepEqual(
    [fila.cargo_id, fila.unit_id, fila.unit_type_id, Number(fila.relation_type_id), Number(fila.niveles)],
    [null, null, null, estado.org, 1]
  );
  await cleanupDraftArtifactByCode(CODIGO_RECHAZADA);
});

const RECHAZOS_AL_GUARDAR = [
  ["sin tipo de relación", { relation_type_id: null }, /requiere seleccionar el tipo de relación/],
  ["con un tipo de relación que no existe", { relation_type_id: 999999 }, /no existe, está inactivo o no es de herencia/],
  ["con cero niveles", { niveles: 0 }, /entero entre 1 y 10/],
  ["con once niveles", { niveles: 11 }, /entero entre 1 y 10/],
  ["sin niveles", { niveles: null }, /entero entre 1 y 10/],
];
for (const [caso, extra, patron] of RECHAZOS_AL_GUARDAR) {
  test(`guardar la jefatura superior ${caso} se rechaza con su mensaje, en entrega y en firma`, async () => {
    const paso = { order: 1, name: "Rechazado", ...subida(1, extra) };
    const enEntrega = await guardar(NOMBRE_RECHAZADA, { required: true, steps: [paso] });
    assert.equal(enEntrega.status, 422, JSON.stringify(enEntrega.body));
    assert.match(JSON.stringify(enEntrega.body), patron);

    const enFirma = await guardar(
      NOMBRE_RECHAZADA,
      { required: true, steps: [{ order: 1, name: "Entrega", resolver_type: "task_assignee" }] },
      { required: true, steps: [{ order: 1, name: "Firma", signers: [subida(1, extra)] }] }
    );
    assert.equal(enFirma.status, 422, JSON.stringify(enFirma.body));
    assert.match(JSON.stringify(enFirma.body), patron);

    const restos = await query("SELECT 1 FROM catalogo_documental WHERE code = $1", [CODIGO_RECHAZADA]);
    assert.equal(restos.length, 0, "un guardado rechazado no deja plantilla");
  });
}

// Sólo se sube por una relación de herencia (dueño, 2026-12-04). «Es órgano de» existe y está
// activa, pero no hace jerarquía: por ella un órgano subiría a la jefatura de su unidad.
test("guardar la jefatura superior por una relación que no es de herencia se rechaza", async () => {
  const [organo] = await query(
    "SELECT id FROM relation_unit_types WHERE is_active = 1 AND is_inheritance_allowed = 0 ORDER BY id LIMIT 1"
  );
  assert.ok(organo, "la fixture trae una relación activa que no es de herencia");
  const paso = { order: 1, name: "Rechazado", ...subida(1, { relation_type_id: Number(organo.id) }) };
  const res = await guardar(NOMBRE_RECHAZADA, { required: true, steps: [paso] });
  assert.equal(res.status, 422, JSON.stringify(res.body));
  assert.match(JSON.stringify(res.body), /no es de herencia/);
  const restos = await query("SELECT 1 FROM catalogo_documental WHERE code = $1", [CODIGO_RECHAZADA]);
  assert.equal(restos.length, 0, "un guardado rechazado no deja plantilla");
});

// ── 2. Las dos restricciones, contra la base ───────────────────────────────────────────────────

const FIN = `DO $$ BEGIN RAISE EXCEPTION 'fin_de_prueba'; END $$;`;
const errorDe = async (sentencia) => {
  try {
    await query(`${sentencia}\n${FIN}`);
  } catch (error) {
    return error;
  }
  return assert.fail("la cadena tenía que terminar en error");
};
// Un participante más en el segundo paso de entrega de la plantilla guardada.
const participante = (columnas) => {
  const nombres = ["paso_id", "orden", ...Object.keys(columnas)];
  const valores = [
    `(SELECT id FROM pasos_declarados WHERE edicion_id = ${estado.edicionId} AND accion = 'entrega' AND orden = 2)`,
    "9",
    ...Object.values(columnas),
  ];
  return `INSERT INTO participantes_declarados (${nombres.join(", ")}) VALUES (${valores.join(", ")});`;
};
const entra = async (columnas) => {
  const error = await errorDe(participante(columnas));
  assert.match(error.message, /fin_de_prueba/, `tenía que entrar y la base dijo: ${error.message}`);
};
const rechaza = async (patron, columnas) => {
  const error = await errorDe(participante(columnas));
  assert.match(error.message, patron);
};
const SUBIDA = () => ({ resolver_type: "'ancestor_unit_head'", relation_type_id: estado.org, niveles: 1 });

test("la base acepta la subida completa, de 1 a 10 niveles", async () => {
  await entra(SUBIDA());
  await entra({ ...SUBIDA(), niveles: 10 });
});

test("la subida va completa: sin relación o sin niveles no entra", async () => {
  await rechaza(/ck_participantes_subida/, { resolver_type: "'ancestor_unit_head'", niveles: 1 });
  await rechaza(/ck_participantes_subida/, { resolver_type: "'ancestor_unit_head'", relation_type_id: estado.org });
});

test("la subida va sola: con cargo, con unidad o con tipo de unidad no entra", async () => {
  await rechaza(/ck_participantes_subida/, { ...SUBIDA(), cargo_id: "(SELECT min(id) FROM cargos)" });
  await rechaza(/ck_participantes_subida/, { ...SUBIDA(), unit_id: FIXTURE.unitId });
  // Aquí saltan dos restricciones a la vez (la del tipo de unidad también lo prohíbe); vale cualquiera.
  await rechaza(/ck_participantes_(subida|tipo_solo_su_ambito)/, { ...SUBIDA(), unit_type_id: FIXTURE.unitTypeId });
});

test("relación y niveles sólo en su resolutor: en los otros tres no entran", async () => {
  await rechaza(/ck_participantes_subida/, { resolver_type: "'task_assignee'", niveles: 1 });
  await rechaza(/ck_participantes_subida/, { resolver_type: "'task_assignee'", relation_type_id: estado.org });
  await rechaza(/ck_participantes_subida/, {
    resolver_type: "'specific_person'", persona_id: FIXTURE.usuarioPersonId, relation_type_id: estado.org, niveles: 1,
  });
  await rechaza(/ck_participantes_subida/, {
    resolver_type: "'cargo_in_scope'", cargo_id: "(SELECT min(id) FROM cargos)", unit_scope_type: "'all_units'",
    relation_type_id: estado.org, niveles: 1,
  });
});

test("el techo de la subida: ni cero ni once niveles", async () => {
  await rechaza(/ck_participantes_niveles/, { ...SUBIDA(), niveles: 0 });
  await rechaza(/ck_participantes_niveles/, { ...SUBIDA(), niveles: 11 });
  await rechaza(/ck_participantes_niveles/, { ...SUBIDA(), niveles: -1 });
});

test("el tipo de relación tiene que existir", async () => {
  await rechaza(/fk_participantes_declarados_tipo_relacion/, { ...SUBIDA(), relation_type_id: 999999 });
});

// ── 3. A quién le cae el turno en un documento real ────────────────────────────────────────────

// La configuración vigente que usa la plantilla guardada arriba, y una tarea en la Carrera de la
// fixture. La línea es del mismo proceso en el que se guardó la plantilla —un formato pertenece a
// un proceso y la base no lo deja enlazar en otro—; aquí no se lanza, así que su reparto no
// interviene.
const armarConfiguracion = async () => {
  await query(`
    UPDATE ediciones SET lifecycle_state = 'published' WHERE id = ${estado.edicionId};
    INSERT INTO lineas (id, process_id, nombre, unit_naturaleza, effective_from)
      VALUES (${LINEA}, (SELECT l.process_id FROM lineas l INNER JOIN process_definition_versions v ON v.linea_id = l.id WHERE v.id = ${FIXTURE.definitionId}), 'Jefatura superior · prueba', 'colegiado', DATE '2020-01-01');
    INSERT INTO process_definition_versions (id, linea_id, definition_version, status, effective_from)
      VALUES (${VERSION}, ${LINEA}, '1.0.0', 'draft', DATE '2020-01-01');
    INSERT INTO process_definition_period_types (process_definition_id, term_type_id)
      VALUES (${VERSION}, (SELECT id FROM term_types WHERE code = 'PERM'));
    INSERT INTO vinculos (id, process_definition_id, edicion_id, item_mode) VALUES (${VINCULO}, ${VERSION}, ${estado.edicionId}, 'single');
    UPDATE process_definition_versions SET status = 'active' WHERE id = ${VERSION};
    INSERT INTO tasks (id, process_definition_id, term_id, scope_unit_id, start_date)
      VALUES (${TAREA}, ${VERSION}, (SELECT id FROM terms ORDER BY id LIMIT 1), ${FIXTURE.unitId}, DATE '2026-01-01');
  `);
};

// Un entregable de la tarea para un puesto y quien lo ocupa, con su documento: lo que hace el
// lanzamiento.
const generarDocumento = async (puestoId, orden) => {
  const [fila] = await query(
    `INSERT INTO task_items (task_id, vinculo_id, start_date, responsible_position_id, assigned_person_id,
                             origin_kind, sort_order, title)
     VALUES ($1, $2, DATE '2026-01-01', $3,
             (SELECT person_id FROM position_assignments WHERE position_id = $3 AND is_current = 1),
             'process_defined', $4, $5)
     RETURNING id`,
    [TAREA, VINCULO, puestoId, orden, `Jefatura superior (prueba ${orden})`]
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
  estado.items.push(id);
  return id;
};

// Los turnos de entrega del documento de un entregable: orden del paso, correo de la persona (o
// nulo si quedó aparcado) y si quedó a la espera de que alguien lo tome.
const turnosDe = async (taskItemId) => {
  const filas = await query(
    `SELECT p.orden, e.direccion, t.persona_id, t.manual
       FROM document_versions dv
       INNER JOIN recorridos r ON r.document_version_id = dv.id AND r.accion = 'entrega'
       INNER JOIN turnos t ON t.recorrido_id = r.id
       INNER JOIN participantes_declarados pa ON pa.id = t.participante_id
       INNER JOIN pasos_declarados p ON p.id = pa.paso_id
       LEFT JOIN emails e ON e.person_id = t.persona_id AND e.principal = 1
      WHERE dv.task_item_id = $1
      ORDER BY p.orden, t.id`,
    [taskItemId]
  );
  return filas.map((f) => [Number(f.orden), f.direccion ?? null, Number(f.manual)]);
};

// Quién ocupa hoy la jefatura de la unidad que está N niveles arriba de la de la fixture, leído del
// organigrama por otro camino que el del resolutor: subiendo de padre en padre, sin recursión.
const jefaturaArriba = async (niveles) => {
  let unidad = FIXTURE.unitId;
  for (let i = 0; i < niveles; i += 1) {
    const [arista] = await query(
      "SELECT parent_unit_id FROM unit_arbol_vigente WHERE child_unit_id = $1 AND relation_type_id = $2",
      [unidad, estado.org]
    );
    if (!arista) return null;
    unidad = Number(arista.parent_unit_id);
  }
  const [fila] = await query(
    `SELECT e.direccion
       FROM unit_positions up
       INNER JOIN position_assignments pa ON pa.position_id = up.id AND pa.is_current = 1
       INNER JOIN emails e ON e.person_id = pa.person_id AND e.principal = 1
      WHERE up.unit_id = $1 AND up.is_unit_head = 1 AND puesto_rige(up.id)`,
    [unidad]
  );
  return fila?.direccion ?? null;
};

// Un puesto de la Carrera de la fixture que no sea la jefatura y tenga ocupante hoy. No se usa el
// puesto fijo de la fixture: este flujo corre el último, y para entonces otros ya lo han dejado
// vacante o suprimido.
const puestoOcupado = async (salto) => {
  const filas = await query(
    `SELECT up.id
       FROM unit_positions up
       INNER JOIN position_assignments pa ON pa.position_id = up.id AND pa.is_current = 1
      WHERE up.unit_id = $1 AND up.is_unit_head = 0 AND puesto_rige(up.id)
      ORDER BY up.id`,
    [FIXTURE.unitId]
  );
  assert.ok(filas.length > salto, "la Carrera de la fixture debe tener tres puestos ocupados");
  return Number(filas[salto].id);
};

test("el entregable de un Docente de la Carrera llega a quien dirige la Escuela y a la jefatura de la Coordinación", async () => {
  await armarConfiguracion();
  const item = await generarDocumento(await puestoOcupado(0), 1);

  // El organigrama de ejemplo dice quiénes son, y se comprueba aparte para que un cambio de la
  // siembra se lea aquí y no como un fallo del resolutor.
  assert.equal(await jefaturaArriba(1), "director.ehic@domain.com");
  assert.equal(await jefaturaArriba(2), "coordinador.cae@domain.com");
  assert.equal(await jefaturaArriba(10), null, "diez niveles arriba de una Carrera no hay unidad");

  const [responsable] = await query(
    `SELECT e.direccion FROM task_items ti
      INNER JOIN emails e ON e.person_id = ti.assigned_person_id AND e.principal = 1
      WHERE ti.id = $1`,
    [item]
  );
  assert.ok(responsable?.direccion, "el entregable debe nacer con responsable");

  assert.deepEqual(await turnosDe(item), [
    [1, responsable.direccion, 0],            // quien debe el entregable
    [2, "director.ehic@domain.com", 0],       // 1 nivel: la Escuela
    [3, "coordinador.cae@domain.com", 0],     // 2 niveles: la Coordinación. Una persona, no la cadena
    [4, null, 1],                             // 10 niveles: no hay unidad; el turno queda aparcado
  ]);
});

// Deja a la Escuela sin jefatura de una de las dos formas, genera otro documento y lo repone.
const sinJefaturaEnLaEscuela = async (quitar, reponer, puestoId, orden) => {
  const [jefatura] = await query(
    `SELECT up.id AS puesto, pa.id AS ocupacion
       FROM unit_arbol_vigente ur
       INNER JOIN unit_positions up ON up.unit_id = ur.parent_unit_id AND up.is_unit_head = 1
       INNER JOIN position_assignments pa ON pa.position_id = up.id AND pa.is_current = 1
      WHERE ur.child_unit_id = $1 AND ur.relation_type_id = $2`,
    [FIXTURE.unitId, estado.org]
  );
  assert.ok(jefatura, "la Escuela de la fixture debe tener jefatura ocupada");
  await query(quitar, [quitar.includes("position_assignments") ? jefatura.ocupacion : jefatura.puesto]);
  try {
    return await generarDocumento(puestoId, orden);
  } finally {
    await query(reponer, [reponer.includes("position_assignments") ? jefatura.ocupacion : jefatura.puesto]);
  }
};

test("si la unidad de arriba no tiene ningún puesto marcado como jefatura, el turno queda aparcado", async () => {
  const item = await sinJefaturaEnLaEscuela(
    "UPDATE unit_positions SET is_unit_head = 0 WHERE id = $1",
    "UPDATE unit_positions SET is_unit_head = 1 WHERE id = $1",
    await puestoOcupado(1), 2
  );
  const turnos = await turnosDe(item);
  assert.deepEqual(turnos[1], [2, null, 1], "sin jefatura en la Escuela no se convoca a nadie");
  // Y no se sube «hasta encontrar»: el paso de dos niveles sigue yendo a la Coordinación.
  assert.deepEqual(turnos[2], [3, "coordinador.cae@domain.com", 0]);
});

test("si la jefatura de arriba está vacante, el turno queda aparcado, y se ocupa al asegurar el recorrido de nuevo", async () => {
  const item = await sinJefaturaEnLaEscuela(
    "UPDATE position_assignments SET is_current = 0 WHERE id = $1",
    "UPDATE position_assignments SET is_current = 1 WHERE id = $1",
    await puestoOcupado(2), 3
  );
  assert.deepEqual((await turnosDe(item))[1], [2, null, 1], "con la jefatura vacante no se convoca a nadie");

  // Repuesta la jefatura, volver a asegurar el recorrido —lo que hace cada lanzamiento— reutiliza
  // el turno aparcado para quien ahora sí la ocupa. Es lo mismo que pasa con un cargo sin ocupante.
  const [version] = await query("SELECT id FROM document_versions WHERE task_item_id = $1", [item]);
  await conTransaccion((conexion) => ensureFillFlowForDocumentVersion(conexion, Number(version.id)));
  assert.deepEqual((await turnosDe(item))[1], [2, "director.ehic@domain.com", 0]);
});
