// Characterization: BORRADOR DE PLANTILLA (`saveTemplateArtifactDraft`).
//
// Por qué existe: es la función más compleja del backend (541 L, CC 158 según Sonar) y no
// tenía NINGÚN golden. El cut #8 la movió literalmente de fichero; el siguiente paso es
// partirla, y partir a ciegas 541 líneas que escriben en cinco sitios (catalogo_documental,
// ediciones, el vínculo a configuración, los flujos sincronizados y el almacén) es
// exactamente lo que esta red de seguridad impide.
//
// ⚠️ EL PREFIJO "zzz_" ES DELIBERADO. Los flows corren en orden alfabético con
// --test-concurrency=1 y este MUTA la base. "zz_artifact_draft" habría corrido el PRIMERO de
// los zz_ ("artifact" < "task" < "template") y habría movido las secuencias y los conteos que
// observan `zz_task_generation` y `zz_template_lifecycle`. Con "zzz_" corre el ÚLTIMO y no
// puede perturbar ningún golden existente.
//
// Qué se fija:
//   1. Los contratos de error de la fase de validación (la mitad de las ramas, y baratos).
//   2. Que `routed` NO exige flujo de entrega (los demás modos sí).
//   3. El camino feliz de CREAR (POST) y de EDITAR (PUT), con su contrato de respuesta.
//   4. El DEFECTO DE COMPENSACIÓN: una creación que falla después del INSERT en `catalogo_documental`
//      deja la fila huérfana. Se fija el comportamiento ROTO a propósito (patrón §3.1.b de la
//      auditoría): cuando se corrija, el diff del golden SERÁ la prueba del arreglo.
//
// Sobre el enmascarado: sólo se enmascara `id`. Medido contra dev, `storage_version`,
// `base_object_prefix` y `content_hash` son DETERMINISTAS — `content_hash` sale idéntico entre
// corridas con la base reseteada y el almacén en distinto estado, y la versión se calcula de la BASE
// (`getNextStorageVersionForTemplateCode` une ediciones→catalogo_documental por `code`), no de
// el almacén. Con el round-trip autolimpiante vuelve a 1.0.0 en cada corrida. Fijarlos literalmente
// convierte el golden en una huella byte a byte del schema.json y el fichero subido.
//
// El contrato de la semilla YA NO entra en esa huella (D-41, 2026-12-03): crear una plantilla dejo de
// copiar el paquete del generador, asi que `available_formats` no trae `jinja2`, `generador_id` nace
// nulo y `content_hash` cambio. Ese movimiento del golden es la prueba del cambio.

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { get, post, put } from "../lib/http.mjs";
import { tokenFor } from "../lib/auth.mjs";
import { normalize } from "../lib/normalize.mjs";
import { matchSnapshot } from "../lib/snapshot.mjs";
import { waitForReady } from "../lib/readiness.mjs";
import { cleanupDraftArtifactByCode, findDeliverableByCode, versionVigenteDeLaLinea, esBorradorDeLaLineaDe, closeDb } from "../lib/db.mjs";
import { FIXTURE } from "../config.mjs";

const SUITE = "artifact_draft";

const DRAFT_PATH = "/admin/sql/ediciones/draft";

// `templateCode` es determinista: `<slugify(display_name)>` (sin `draft_` desde F25.P9.T19). Cada caso que escribe usa un
// nombre propio para que el defecto del huérfano no contamine el camino feliz (que reusaría la
// fila `catalogo_documental` por `code`).
const NAMES = {
  happy: "zzz char draft",
  routed: "zzz char routed",
  orphan: "zzz char huerfano",
};
const CODES = {
  happy: "zzz-char-draft",
  routed: "zzz-char-routed",
  orphan: "zzz-char-huerfano",
};

// PDF mínimo pero válido en estructura. Bytes fijos → `content_hash` estable.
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

// Un paso de entrega válido: el responsable del entregable lo llena.
const FILL_WORKFLOW = JSON.stringify({
  steps: [{ order: 1, resolver_type: "task_assignee", selection_mode: "auto_one" }],
});

// Sólo `id` es volátil (las secuencias de PostgreSQL no retroceden al borrar, así que una
// segunda corrida sin reset daría otro id). Todo lo demás se fija literal a propósito.
const DRAFT_OPTS = { extraMask: ["id"] };

// La versión destino se resuelve en el `before`: es la VIGENTE de la línea del fixture, y el
// servidor cuelga la plantilla de su borrador de trabajo (ver `versionVigenteDeLaLinea`).
let destino = String(FIXTURE.periodicDefinitionId);

const draftForm = (overrides = {}) => ({
  display_name: NAMES.happy,
  process_definition_id: destino,
  fill_workflow: FILL_WORKFLOW,
  pdf_file: REFERENCE_PDF,
  ...overrides,
});

before(async () => {
  await waitForReady();
  destino = String(await versionVigenteDeLaLinea(FIXTURE.periodicDefinitionId));
  // Idempotencia: si una corrida anterior murió a medias, los restos se limpian antes de empezar.
  for (const code of Object.values(CODES)) {
    await cleanupDraftArtifactByCode(code);
  }
});

after(async () => {
  for (const code of Object.values(CODES)) {
    await cleanupDraftArtifactByCode(code);
  }
  await closeDb();
});

// --- Contratos de error de la validación (no escriben nada) -------------------------------------

test("POST draft sin nombre -> contrato de error", async () => {
  const token = await tokenFor("admin");
  const res = await post(DRAFT_PATH, { token, form: draftForm({ display_name: "" }) });
  matchSnapshot(SUITE, "error_sin_nombre", { status: res.status, body: normalize(res.body) });
});

// AQUI SE CARACTERIZABA «sin cedula del propietario -> error». Se fue el 2026-12-04 (D-40): una
// plantilla institucional no tiene dueño, asi que /admin ya no lo manda y el servidor no lo pide.

test("POST draft sin proceso destino -> contrato de error", async () => {
  const token = await tokenFor("admin");
  const res = await post(DRAFT_PATH, { token, form: draftForm({ process_definition_id: "" }) });
  matchSnapshot(SUITE, "error_sin_proceso", { status: res.status, body: normalize(res.body) });
});

test("POST draft sin documento de referencia -> contrato de error", async () => {
  const token = await tokenFor("admin");
  const res = await post(DRAFT_PATH, { token, form: draftForm({ pdf_file: undefined }) });
  matchSnapshot(SUITE, "error_sin_documento", { status: res.status, body: normalize(res.body) });
});

test("POST draft sin paso de flujo de entrega -> contrato de error", async () => {
  const token = await tokenFor("admin");
  const res = await post(DRAFT_PATH, { token, form: draftForm({ fill_workflow: undefined }) });
  matchSnapshot(SUITE, "error_sin_paso_de_flujo", { status: res.status, body: normalize(res.body) });
});

test("PUT draft de un artifact inexistente -> contrato de error", async () => {
  const token = await tokenFor("admin");
  const res = await put(`${DRAFT_PATH}/999999`, { token, form: draftForm() });
  matchSnapshot(SUITE, "error_artifact_inexistente", { status: res.status, body: normalize(res.body) });
});

test("PUT draft sobre una plantilla PUBLICADA -> guard de inmutabilidad", async () => {
  const token = await tokenFor("admin");
  const list = await get("/admin/sql/ediciones", { token });
  const published = (list.body || []).find((row) => String(row.lifecycle_state || "published") !== "draft");
  assert.ok(published, "la fixture debe traer al menos una plantilla no-borrador");

  const res = await put(`${DRAFT_PATH}/${published.id}`, { token, form: draftForm() });
  // El id del artifact publicado depende de lo que dejaron los flows anteriores: se fija el
  // contrato (status + mensaje), no el id.
  matchSnapshot(SUITE, "error_publicada_inmutable", { status: res.status, body: normalize(res.body) });
});

// --- El camino feliz: crear y editar -------------------------------------------------------------

const happy = {};

test("POST draft con PDF y un paso de entrega -> crea el borrador", async () => {
  const token = await tokenFor("admin");
  const res = await post(DRAFT_PATH, { token, form: draftForm() });
  matchSnapshot(SUITE, "crear_ok", { status: res.status, body: normalize(res.body, DRAFT_OPTS) });
  assert.equal(res.status, 200, `crear el borrador debe responder 200: ${JSON.stringify(res.body)}`);

  happy.id = res.body?.id;
  assert.ok(happy.id, "debe devolverse el id del artifact creado");
});

test("el borrador creado queda en lifecycle_state=draft y vinculado al proceso", async () => {
  const token = await tokenFor("admin");
  assert.ok(happy.id, "depende del paso anterior");

  const artifacts = await get("/admin/sql/ediciones", { token });
  const created = (artifacts.body || []).find((row) => Number(row.id) === Number(happy.id));
  const links = await get("/admin/sql/vinculos", { token });
  const link = (links.body || []).find((row) => Number(row.edicion_id) === Number(happy.id));

  matchSnapshot(SUITE, "crear_efectos", {
    lifecycle_state: created?.lifecycle_state ?? null,
    storage_version: created?.storage_version ?? null,
    vinculado_al_proceso: await esBorradorDeLaLineaDe(Number(link?.process_definition_id), FIXTURE.periodicDefinitionId),
    emision: link?.emision ?? null,
    recorrido: link?.recorrido ?? null,
  });
});

test("PUT draft sobre el borrador recién creado -> lo actualiza sin cambiar de versión", async () => {
  const token = await tokenFor("admin");
  assert.ok(happy.id, "depende del paso anterior");

  const res = await put(`${DRAFT_PATH}/${happy.id}`, {
    token,
    form: draftForm({ description: "editado por el characterization test" }),
  });
  matchSnapshot(SUITE, "editar_ok", { status: res.status, body: normalize(res.body, DRAFT_OPTS) });
  assert.equal(res.status, 200, `editar el borrador debe responder 200: ${JSON.stringify(res.body)}`);
  assert.equal(res.body?.id, happy.id, "editar NO crea un artifact nuevo");
  assert.equal(res.body?.storage_version, "1.0.0", "editar un borrador NO sube la versión de almacenamiento");
});

// --- `routed` no autora flujo --------------------------------------------------------------------

test("POST draft con recorrido=libre y SIN flujo -> se permite (el flujo es de runtime)", async () => {
  const token = await tokenFor("admin");
  const res = await post(DRAFT_PATH, {
    token,
    form: draftForm({ display_name: NAMES.routed, emision: "multiple", recorrido: "libre", fill_workflow: undefined }),
  });
  matchSnapshot(SUITE, "routed_sin_flujo_ok", { status: res.status, body: normalize(res.body, DRAFT_OPTS) });
  assert.equal(res.status, 200, `routed sin flujo debe responder 200: ${JSON.stringify(res.body)}`);
});

// La otra mitad de la regla del recorrido (D-54, F36.P8.T4): con recorrido libre la plantilla no
// declara pasos. El fail-fast rechaza antes de subir nada, así que no deja restos que limpiar.
test("POST draft con recorrido=libre y CON flujo de entrega -> contrato de error", async () => {
  const token = await tokenFor("admin");
  const res = await post(DRAFT_PATH, {
    token,
    form: draftForm({ emision: "multiple", recorrido: "libre" }),
  });
  matchSnapshot(SUITE, "error_libre_con_pasos", { status: res.status, body: normalize(res.body) });
  assert.equal(res.status, 400, `libre con pasos debe rechazarse: ${JSON.stringify(res.body)}`);
});

// --- COMPENSACIÓN DE UNA CREACIÓN FALLIDA --------------------------------------------------------

// La clave del golden se llama `defecto_deliverable_huerfano` a propósito y NO se renombra: fijó
// primero el comportamiento ROTO (la fila `catalogo_documental` sobrevivía a la creación fallida) y el
// diff de ese golden — de la fila a `null` — ES la prueba del arreglo. Renombrarla la borraría.
test("POST draft con proceso inexistente -> falla y NO deja el deliverable huérfano", async () => {
  const token = await tokenFor("admin");
  const res = await post(DRAFT_PATH, {
    token,
    form: draftForm({ display_name: NAMES.orphan, process_definition_id: "999999" }),
  });

  // Aquí no hay transacción: el `catch` compensa a mano. Debe deshacer TODO lo que insertó esta
  // llamada — vínculo, artifact y deliverable — o el siguiente intento con el mismo nombre reusaría
  // la fila por `code` y se quedaría SIN VÍNCULO para siempre. (Hasta el 2026-10-04 el daño se
  // enunciaba como «con `owner_process_id` NULL»; esa columna se retiró, el daño es el mismo.)
  const huerfano = await findDeliverableByCode(CODES.orphan);

  matchSnapshot(SUITE, "defecto_deliverable_huerfano", {
    status: res.status,
    body: normalize(res.body),
    deliverable_superviviente: huerfano,
  });
  assert.equal(huerfano, null, "una creación fallida no debe dejar el deliverable atrás");
});

test("reintentar tras la creación fallida -> el deliverable nace con su vínculo", async () => {
  const token = await tokenFor("admin");
  // Este es el daño real que causaba el huérfano: el reintento lo reusaba por `code` y se quedaba
  // sin la pertenencia. Silencioso y permanente. Lo que se mira es el VÍNCULO, porque desde el
  // 2026-10-04 es donde vive la pertenencia (frente 23, F1.2) — antes se miraba la copia que el
  // entregable guardaba, `owner_process_id`.
  const res = await post(DRAFT_PATH, { token, form: draftForm({ display_name: NAMES.orphan }) });
  assert.equal(res.status, 200, `el reintento debe responder 200: ${JSON.stringify(res.body)}`);

  const deliverable = await findDeliverableByCode(CODES.orphan);
  matchSnapshot(SUITE, "reintento_tras_fallo", {
    status: res.status,
    deliverable_owner: deliverable,
  });
});
