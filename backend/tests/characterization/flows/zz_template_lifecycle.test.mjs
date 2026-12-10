// Characterization: CICLO DE VIDA DE PLANTILLAS Y ENTREGABLES (cluster del cut #8).
//
// Por qué existe: son ~1.264 L dentro de `SqlAdminService` (el mayor bloque que queda tras el
// cut #7) y sus caminos de ESCRITURA no tenían cobertura. Solo estaba caracterizado el GET de
// `activation-diff`. Todo lo demás — el update guiado, la publicación, el sync de semillas —
// se iba a mover a ciegas.
//
// Lo que fija:
//   1. El update GUIADO completo: crear borradores (plantilla + configuración clonada) y
//      publicarlos. Es el camino que encadena versionado, clonado de hijos, publicación de
//      plantillas borrador, los tres guards de activación y el retiro de la versión anterior.
//      Si el Extract Class rompe cualquiera de esos eslabones, este golden lo ve.
//   2. El diff de activación sobre el borrador recién creado.
//   3. El sync de semillas contra el almacén.
//   4. Los contratos de error de preview y de use-in-config.
//
// ⚠️ EL PREFIJO "zz_" ES DELIBERADO (misma razón que `zz_task_generation`): los flows corren en
// orden alfabético con --test-concurrency=1 y este MUTA la base — publica una plantilla, activa
// una configuración y retira la anterior. Debe correr EL ÚLTIMO. Va después de
// `zz_task_generation` porque "task" < "template".
//
// Los ids se enmascaran: las secuencias de PostgreSQL NO retroceden al borrar, así que los
// round-trips autolimpiantes de `admin_crud` las hacen avanzar y el id concreto no es estable.

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { get, post } from "../lib/http.mjs";
import { tokenFor } from "../lib/auth.mjs";
import { normalize } from "../lib/normalize.mjs";
import { matchSnapshot } from "../lib/snapshot.mjs";
import { waitForReady } from "../lib/readiness.mjs";
import { cleanupDraftArtifactByCode, closeDb, query } from "../lib/db.mjs";
import { FIXTURE } from "../config.mjs";

const SUITE = "template_lifecycle";

// EL CAMPO DE PRUEBAS ES PROPIO (2026-12-10). Hasta D-59 el update guiado corría sobre el Proceso
// por defecto y su plantilla «Documento libre»; el Proceso por defecto es ahora la puerta para
// encargar, sin plantilla que versionar, y «Documento libre» se retiró. Un proceso permanente con
// una plantilla 1.0.0 publicada, de emisión múltiple y recorrido libre: lo mismo que aquél era.
const CAMPO = { proceso: 9901, linea: 9901, version: 9911, formato: 9921, edicion: 9931, vinculo: 9941 };
const ESCENARIO = `
  INSERT INTO processes (id, name, slug, ciclo) VALUES (9901, 'Ciclo de plantillas', 'zz-char-ciclo-plantillas', 'permanente');
  INSERT INTO formatos (id, code, display_name) VALUES (9921, 'zz-char-ciclo-plantillas', 'Plantilla del ciclo');
  INSERT INTO ediciones_de_formato (id, formato_id, version, lifecycle_state, base_object_prefix, archivos)
    VALUES (9931, 9921, '1.0.0', 'published', 'pruebas/ciclo-plantillas/1.0.0/', '{}');
  INSERT INTO lineas (id, process_id, nombre, unit_naturaleza, effective_from)
    VALUES (9901, 9901, 'Ciclo de plantillas', 'colegiado', DATE '2020-01-01');
  INSERT INTO ediciones_de_proceso (id, linea_id, version, status, effective_from)
    VALUES (9911, 9901, '1.0.0', 'draft', DATE '2020-01-01');
  INSERT INTO vinculos (id, edicion_de_proceso_id, edicion_id, emision, recorrido)
    VALUES (9941, 9911, 9931, 'multiple', 'libre');
  UPDATE ediciones_de_proceso SET status = 'active' WHERE id = 9911;
`;
// Lo que deja el update guiado: la versión 1.1.0 de la configuración y de la plantilla.
const LIMPIEZA = `
  DELETE FROM pasos_declarados WHERE edicion_id IN (SELECT id FROM ediciones_de_formato WHERE formato_id = 9921);
  DELETE FROM ediciones_de_proceso WHERE linea_id = 9901;
  DELETE FROM lineas WHERE id = 9901;
  DELETE FROM ediciones_de_formato WHERE formato_id = 9921;
  DELETE FROM formatos WHERE id = 9921;
  DELETE FROM processes WHERE id = 9901;
`;

// Segundo entregable que se cuela en el borrador de configuración durante el update guiado (1.12).
// El `code` es determinista: `<slugify(display_name)>` (sin `draft_` desde F25.P9.T19).
const COLADO = {
  name: "zz char colado",
  code: "zz-char-colado",
};

// PDF mínimo pero válido en estructura (mismos bytes que `zzz_artifact_draft`, para que el
// `content_hash` sea estable si algún día se fija).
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

// Un paso de entrega válido: sin él la plantilla no supera el readiness de publicación.
const FILL_WORKFLOW = JSON.stringify({
  steps: [{ order: 1, resolver_type: "task_assignee", selection_mode: "auto_one" }],
});

before(async () => {
  await waitForReady();
  // Idempotencia: si una corrida anterior murió a medias, los restos se limpian antes de empezar.
  await cleanupDraftArtifactByCode(COLADO.code);
  await query(LIMPIEZA);
  await query(ESCENARIO);
});

after(async () => {
  await cleanupDraftArtifactByCode(COLADO.code);
  await query(LIMPIEZA);
  await closeDb();
});

// Estado compartido entre los pasos del update guiado (son un flujo, no casos sueltos).
const guided = {};

// AQUI VIVIAN DOS CASOS: el `sync` de generadores y la vista previa de la semilla. Se fueron con
// sus rutas el 2026-12-03 (F25.P7.T10): el arranque ya no sube ningun paquete al almacen y no
// queda nada que sincronizar ni previsualizar.

test("POST /admin/sql/ediciones_de_formato/use-in-config sin datos -> contrato de error", async () => {
  const token = await tokenFor("admin");
  const res = await post("/admin/sql/ediciones_de_formato/use-in-config", { token, body: {} });
  matchSnapshot(SUITE, "use_in_config_sin_datos", { status: res.status, body: normalize(res.body) });
});

// --- El update guiado, de principio a fin ------------------------------------------------------

test("POST /admin/sql/ediciones_de_formato/guided-update -> crea borrador de plantilla Y de configuración", async () => {
  const token = await tokenFor("admin");
  const templates = await get("/admin/sql/vinculos", { token });
  const link = (templates.body || []).find((v) => Number(v.id) === CAMPO.vinculo);
  assert.ok(link, "el campo de pruebas debe traer su plantilla vinculada");

  const res = await post("/admin/sql/ediciones_de_formato/guided-update", {
    token,
    body: { definition_id: link.edicion_de_proceso_id, edicion_id: link.edicion_id },
  });
  matchSnapshot(SUITE, "guided_update_start", { status: res.status, body: normalize(res.body, { maskIdKeys: true }) });
  assert.equal(res.status, 200, `guided-update debe responder 200: ${JSON.stringify(res.body)}`);

  // Lo esencial del graft: sube la versión de AMBOS y deja los dos en borrador.
  assert.equal(res.body?.template_version, "1.1.0", "la plantilla debe subir a 1.1.0");
  assert.equal(res.body?.config_version, "1.1.0", "la configuración debe subir a 1.1.0");
  guided.templateDraftId = res.body?.template_draft_id;
  guided.configDraftId = res.body?.config_draft_id;
  assert.ok(guided.templateDraftId && guided.configDraftId, "deben devolverse ambos ids de borrador");
});

test("GET /admin/sql/process_definitions/:id/activation-diff -> diff del borrador recién creado", async () => {
  const token = await tokenFor("admin");
  assert.ok(guided.configDraftId, "depende del paso anterior");
  const res = await get(`/admin/sql/process_definitions/${guided.configDraftId}/activation-diff`, { token });
  matchSnapshot(SUITE, "activation_diff_borrador", {
    status: res.status,
    topLevelKeys: Object.keys(res.body ?? {}).sort(),
  });
});

// --- Defecto 1.12: un segundo entregable SIN PUBLICAR dentro del borrador de configuración -------
//
// El update guiado versiona UNA plantilla, pero nada impide añadir otro entregable al borrador de
// configuración mientras dura la edición. Ese entregable nace en `draft` y el `finish` no lo mira:
// publica solo la suya, y el gate de activación comprueba que haya una publicada (antes, `is_active`; F25.P9.T40).
test("POST draft vinculado al borrador de configuración -> segundo entregable en borrador", async () => {
  const token = await tokenFor("admin");
  assert.ok(guided.configDraftId, "depende del paso anterior");

  const res = await post("/admin/sql/ediciones_de_formato/draft", {
    token,
    form: {
      display_name: COLADO.name,
      edicion_de_proceso_id: String(guided.configDraftId),
      // De emisión múltiple: el borrador de configuración es de un proceso permanente, y la
      // emisión única con plantilla no cabe en él (D-59). El defecto que este caso fija
      // —un entregable sin publicar dentro de la configuración que se activa— no mira la emisión.
      emision: "multiple",
      fill_workflow: FILL_WORKFLOW,
      pdf_file: REFERENCE_PDF,
    },
  });
  matchSnapshot(SUITE, "colado_creado", {
    status: res.status,
    template_code: res.body?.template_code ?? null,
  });
  assert.equal(res.status, 200, `crear el segundo borrador debe responder 200: ${JSON.stringify(res.body)}`);
  guided.coladoId = res.body?.id;
  assert.ok(guided.coladoId, "debe devolverse el id del segundo entregable");
});

test("POST /admin/sql/ediciones_de_formato/guided-update/finish -> publica la plantilla y activa la configuración", async () => {
  const token = await tokenFor("admin");
  assert.ok(guided.templateDraftId, "depende del paso anterior");

  const res = await post("/admin/sql/ediciones_de_formato/guided-update/finish", {
    token,
    body: { edicion_id: guided.templateDraftId, config_definition_id: guided.configDraftId },
  });
  matchSnapshot(SUITE, "guided_update_finish", { status: res.status, body: normalize(res.body, { maskIdKeys: true }) });
  assert.equal(res.status, 200, `finish debe responder 200: ${JSON.stringify(res.body)}`);

  // Los tres efectos que encadena: publicar, activar y retirar la anterior de la misma serie.
  assert.equal(res.body?.template_lifecycle_state, "published");
  assert.equal(res.body?.config_status, "active");
  assert.equal(res.body?.retired_previous_config, 1, "la configuración activa anterior debe retirarse");
});

// La clave del golden se llama `defecto_borrador_colado_en_activacion` a propósito y NO se renombra
// al cerrarlo (mismo criterio que `defecto_deliverable_huerfano` en `zzz_artifact_draft`): fijó
// primero el comportamiento ROTO —la configuración quedaba ACTIVA con un entregable en `draft`
// dentro, y `launch.js` no mira `lifecycle_state` en ningún sitio— y el diff de ese golden,
// de "draft" a "published", ES la prueba del arreglo. Renombrarla la borraría.
test("defecto 1.12: la configuración se activa con el segundo entregable aún en borrador", async () => {
  const token = await tokenFor("admin");
  assert.ok(guided.coladoId, "depende del paso anterior");

  const artifacts = await get("/admin/sql/ediciones_de_formato", { token });
  const colado = (artifacts.body || []).find((row) => Number(row.id) === Number(guided.coladoId));
  const definitions = await get("/admin/sql/ediciones_de_proceso", { token });
  const config = (definitions.body || []).find((row) => Number(row.id) === Number(guided.configDraftId));

  matchSnapshot(SUITE, "defecto_borrador_colado_en_activacion", {
    config_status: config?.status ?? null,
    colado_lifecycle_state: colado?.lifecycle_state ?? null,
  });
});

test("tras publicar, la configuración anterior queda retirada y la nueva activa", async () => {
  const token = await tokenFor("admin");
  const res = await get("/admin/sql/ediciones_de_proceso", { token });
  const byStatus = (res.body || []).filter((row) => Number(row.process_id) === CAMPO.proceso).reduce((acc, row) => {
    acc[row.status] = (acc[row.status] || 0) + 1;
    return acc;
  }, {});
  matchSnapshot(SUITE, "estado_configuraciones_tras_publicar", { status: res.status, byStatus });
  assert.equal(byStatus.active, 1, "solo puede quedar una configuración activa en la serie");
});

test("GET /admin/sql/process_definitions/:id/activation-diff con configuración inexistente", async () => {
  const token = await tokenFor("admin");
  const res = await get(`/admin/sql/process_definitions/${FIXTURE.definitionId + 99999}/activation-diff`, { token });
  matchSnapshot(SUITE, "activation_diff_inexistente", { status: res.status, body: normalize(res.body) });
});
