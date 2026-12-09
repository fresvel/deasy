// EL ÁMBITO DE UN PARTICIPANTE SÓLO EXISTE CUANDO EL PASO ES «POR CARGO» (F25.P5.T7, D-19).
//
// `participantes_declarados.unit_scope_type` dice dónde se busca un cargo. Para «responsable del
// entregable», «persona concreta» y «la jefatura de una unidad superior» no significa nada, y va
// vacío. Antes era obligatoria y los dos escritores dejaban un relleno —`unit_exact` en entrega,
// `context_exact` en firma—, así que la misma clase de participante quedaba escrita de dos formas.
//
// Tres cosas, contra la base:
//   1. el editor de plantilla (HTTP): «responsable del entregable» y «la jefatura superior» quedan
//      con el ámbito vacío aunque el formulario lo mande, y el paso por cargo conserva el suyo; al
//      reabrir vuelve igual;
//   2. la base rechaza por SQL el relleno en un resolutor sin cargo, y un paso por cargo sin ámbito;
//   3. en toda la base, al final de la corrida, no queda un relleno.
//
// La «persona concreta» del recorrido definido al encargar se mira en `default_process_routed`, que
// es donde el usuario de la fixture tiene puesto vigente para encargar: aquí, al final de la
// corrida, ya no lo tiene.
//
// Es autolimpiante.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { get, post } from "../lib/http.mjs";
import { tokenFor } from "../lib/auth.mjs";
import { waitForReady } from "../lib/readiness.mjs";
import {
  cleanupDraftArtifactByCode,
  versionVigenteDeLaLinea,
  query,
  closeDb,
} from "../lib/db.mjs";
import { FIXTURE } from "../config.mjs";

const DRAFT_PATH = "/admin/sql/ediciones_de_formato/draft";
const NOMBRE = "zz char ambito del participante";
const CODIGO = "zz-char-ambito-del-participante";

const { usuarioPersonId: USUARIO, unitId: UNIT_ID } = FIXTURE;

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

const estado = { edicionId: null, org: null, cargo: null };

const limpiar = async () => {
  await cleanupDraftArtifactByCode(CODIGO);
};

before(async () => {
  await waitForReady();
  await limpiar();
  const [org] = await query("SELECT id FROM relation_unit_types WHERE code = 'org'");
  assert.ok(org, "la instalación debe traer la relación orgánica");
  estado.org = Number(org.id);
  // El cargo del puesto de la fixture.
  const [puesto] = await query("SELECT cargo_id FROM unit_positions WHERE id = $1", [FIXTURE.unitPositionId]);
  assert.ok(puesto?.cargo_id, "el puesto de la fixture debe tener cargo");
  estado.cargo = Number(puesto.cargo_id);
});

after(async () => {
  await limpiar();
  await closeDb();
});

// ── 1. El editor de plantilla ──────────────────────────────────────────────────────────────────

// Lo que un formulario anterior a este cambio mandaba en TODO paso, fuera o no por cargo.
const RESTO_DEL_FORMULARIO = { unit_scope_type: "context_exact" };

test("el editor guarda el ámbito sólo en el paso por cargo, en entrega y en firma", async () => {
  const subida = { resolver_type: "ancestor_unit_head", relation_type_id: estado.org, niveles: 1 };
  const porCargoEnLaUnidad = { resolver_type: "cargo_in_scope", cargo_id: estado.cargo, unit_scope_type: "context_exact" };
  const porCargoEnUnaUnidad = {
    resolver_type: "cargo_in_scope", cargo_id: estado.cargo, unit_scope_type: "unit_exact", unit_id: UNIT_ID,
  };
  const token = await tokenFor("admin");
  const res = await post(DRAFT_PATH, {
    token,
    form: {
      display_name: NOMBRE,
      process_definition_id: String(await versionVigenteDeLaLinea(FIXTURE.periodicDefinitionId)),
      fill_workflow: JSON.stringify({
        required: true,
        steps: [
          { order: 1, name: "Entrega del responsable", resolver_type: "task_assignee", ...RESTO_DEL_FORMULARIO },
          { order: 2, name: "Visto por cargo en la unidad", ...porCargoEnLaUnidad },
          { order: 3, name: "Visto por cargo en una unidad", ...porCargoEnUnaUnidad },
          { order: 4, name: "Visto de la jefatura de arriba", ...subida, ...RESTO_DEL_FORMULARIO },
        ],
      }),
      signature_workflow: JSON.stringify({
        required: true,
        steps: [{
          order: 1, code: "firma_ambito", name: "Firma", approval_mode: "and", required: true,
          signers: [
            { resolver_type: "task_assignee", ...RESTO_DEL_FORMULARIO },
            porCargoEnLaUnidad,
            { ...subida, ...RESTO_DEL_FORMULARIO },
          ],
        }],
      }),
      pdf_file: REFERENCE_PDF,
    },
  });
  assert.equal(res.status, 200, `guardar debe responder 200: ${JSON.stringify(res.body)}`);
  estado.edicionId = Number(res.body?.id);
  assert.ok(estado.edicionId, "debe devolverse la edición creada");

  const filas = await query(
    `SELECT p.accion, p.orden, pa.orden AS parte, pa.resolver_type, pa.unit_scope_type, pa.unit_id
       FROM pasos_declarados p
       INNER JOIN participantes_declarados pa ON pa.paso_id = p.id
      WHERE p.edicion_id = $1
      ORDER BY p.accion, p.orden, pa.orden`,
    [estado.edicionId]
  );
  assert.deepEqual(
    filas.map((f) => [f.accion, Number(f.orden), Number(f.parte), f.resolver_type, f.unit_scope_type, f.unit_id]),
    [
      ["entrega", 1, 1, "task_assignee", null, null],
      ["entrega", 2, 1, "cargo_in_scope", "context_exact", null],
      ["entrega", 3, 1, "cargo_in_scope", "unit_exact", UNIT_ID],
      ["entrega", 4, 1, "ancestor_unit_head", null, null],
      ["firma", 1, 1, "task_assignee", null, null],
      ["firma", 1, 2, "cargo_in_scope", "context_exact", null],
      ["firma", 1, 3, "ancestor_unit_head", null, null],
    ]
  );
});

test("al reabrirla, sólo el paso por cargo trae ámbito", async () => {
  assert.ok(estado.edicionId, "depende del paso anterior");
  const token = await tokenFor("admin");
  const res = await get(`/admin/sql/ediciones_de_formato/${estado.edicionId}/schema`, { token });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  const ambito = (o) => [o.resolver_type, o.unit_scope_type, o.unit_id];
  assert.deepEqual(res.body.fill_workflow.steps.map(ambito), [
    ["task_assignee", null, null],
    ["cargo_in_scope", "context_exact", null],
    ["cargo_in_scope", "unit_exact", UNIT_ID],
    ["ancestor_unit_head", null, null],
  ]);
  assert.deepEqual(res.body.signature_workflow.steps[0].signers.map(ambito), [
    ["task_assignee", null, null],
    ["cargo_in_scope", "context_exact", null],
    ["ancestor_unit_head", null, null],
  ]);
});

// ── 2. La base lo impone ───────────────────────────────────────────────────────────────────────

// Sentencia + un error final en la MISMA cadena: PostgreSQL ejecuta la cadena entera en una
// transacción implícita, así que si la sentencia entra, el error final la deshace. Lo que se mira es
// CUÁL de los dos errores sale. Es el mismo recurso que usa el flujo de la jefatura superior.
const FIN = `DO $$ BEGIN RAISE EXCEPTION 'fin_de_prueba'; END $$;`;
const errorDe = async (sentencia) => {
  try {
    await query(`${sentencia}\n${FIN}`);
  } catch (error) {
    return error;
  }
  return assert.fail("la cadena tenía que terminar en error");
};
// Un participante más en el primer paso de entrega de la plantilla guardada arriba.
const participante = (columnas) => {
  const nombres = ["paso_id", "orden", ...Object.keys(columnas)];
  const valores = [
    `(SELECT id FROM pasos_declarados WHERE edicion_id = ${estado.edicionId} AND accion = 'entrega' AND orden = 1)`,
    "9",
    ...Object.values(columnas),
  ];
  return `INSERT INTO participantes_declarados (${nombres.join(", ")}) VALUES (${valores.join(", ")});`;
};
const entra = async (columnas) => {
  const error = await errorDe(participante(columnas));
  assert.match(error.message, /fin_de_prueba/, `tenía que entrar y la base dijo: ${error.message}`);
};
const rechaza = async (columnas) => {
  const error = await errorDe(participante(columnas));
  assert.match(error.message, /ck_participantes_ambito/, JSON.stringify(columnas));
};
const AMBITOS = ["unit_exact", "context_exact", "unit_type", "all_units"];
const SIN_CARGO = () => ({
  task_assignee: { resolver_type: "'task_assignee'" },
  specific_person: { resolver_type: "'specific_person'", persona_id: USUARIO },
  ancestor_unit_head: { resolver_type: "'ancestor_unit_head'", relation_type_id: estado.org, niveles: 1 },
});
const POR_CARGO = () => ({ resolver_type: "'cargo_in_scope'", cargo_id: estado.cargo });

test("la base acepta los tres resolutores sin cargo con el ámbito vacío", async () => {
  assert.ok(estado.edicionId, "depende del primer paso");
  for (const columnas of Object.values(SIN_CARGO())) {
    await entra(columnas);
    // Y vacío es también lo que queda si no se nombra la columna: no tiene valor por defecto.
    await entra({ ...columnas, unit_scope_type: "NULL" });
  }
});

test("la base rechaza el relleno: un ámbito en un resolutor sin cargo, cualquiera de los cuatro", async () => {
  assert.ok(estado.edicionId, "depende del primer paso");
  for (const columnas of Object.values(SIN_CARGO())) {
    for (const ambito of AMBITOS) {
      await rechaza({ ...columnas, unit_scope_type: `'${ambito}'` });
    }
  }
});

test("la base rechaza una unidad en un resolutor sin cargo", async () => {
  assert.ok(estado.edicionId, "depende del primer paso");
  await rechaza({ ...SIN_CARGO().task_assignee, unit_id: UNIT_ID });
  await rechaza({ ...SIN_CARGO().specific_person, unit_id: UNIT_ID });
});

test("la base rechaza un paso por cargo sin ámbito", async () => {
  assert.ok(estado.edicionId, "depende del primer paso");
  await rechaza(POR_CARGO());
  await rechaza({ ...POR_CARGO(), unit_scope_type: "NULL" });
  // Ni la unidad ni el tipo de unidad sustituyen al ámbito.
  await rechaza({ ...POR_CARGO(), unit_id: UNIT_ID });
});

test("la base sigue aceptando el paso por cargo con cada ámbito y su columna", async () => {
  assert.ok(estado.edicionId, "depende del primer paso");
  await entra({ ...POR_CARGO(), unit_scope_type: "'all_units'" });
  await entra({ ...POR_CARGO(), unit_scope_type: "'context_exact'" });
  await entra({ ...POR_CARGO(), unit_scope_type: "'unit_exact'", unit_id: UNIT_ID });
  await entra({ ...POR_CARGO(), unit_scope_type: "'unit_type'", unit_type_id: FIXTURE.unitTypeId });
  // Y sigue rechazando el ámbito sin su columna, o con la de otro.
  await rechaza({ ...POR_CARGO(), unit_scope_type: "'unit_exact'" });
  await rechaza({ ...POR_CARGO(), unit_scope_type: "'context_exact'", unit_id: UNIT_ID });
  await rechaza({ ...POR_CARGO(), unit_scope_type: "'unit_type'" });
});

// ── 3. Y en toda la base no queda ningún relleno ───────────────────────────────────────────────

test("ningún participante de la base lleva ámbito sin ser por cargo, ni es por cargo sin ámbito", async () => {
  // Cubre lo que sembraron el bootstrap, la fixture y todos los flujos anteriores de la corrida.
  const [cuenta] = await query(
    `SELECT COUNT(*) FILTER (WHERE resolver_type <> 'cargo_in_scope' AND unit_scope_type IS NOT NULL) AS relleno,
            COUNT(*) FILTER (WHERE resolver_type = 'cargo_in_scope' AND unit_scope_type IS NULL) AS sin_ambito,
            COUNT(*) AS total
       FROM participantes_declarados`
  );
  assert.ok(Number(cuenta.total) > 0, "la base debe tener participantes que mirar");
  assert.equal(Number(cuenta.relleno), 0);
  assert.equal(Number(cuenta.sin_ambito), 0);
});
