// Tests unitarios del gate de publicación por id: `publishTemplateArtifact`. Eran dos; el de activar
// (`setTemplateArtifactActive`) se fue con `ediciones.is_active` (F25.P9.T40).
//
// POR QUÉ EXISTEN, y por qué no bastaba con lo que había. Estos dos gates NO los toca ningún
// characterization: `test:char:run` recorre el update guiado y la creación de borradores, pero
// nunca activa ni publica una plantilla por id. Comprobado con grep sobre
// `tests/characterization/flows/`. Hasta el sub-paso 4 del §0.8 su readiness no tenía red de
// ninguna clase, así que la mudanza del `meta.yaml` a la base se habría hecho a ciegas.
//
// Lo que fijan es lo que el sub-paso 4 cambia y lo que NO cambia:
//   · el readiness se cuenta sobre la BASE (no sobre el almacén);
//   · un error al contar SUBE, en vez de valer "0 pasos" — el defecto que motiva el sub-paso;
//   · la regla del recorrido es la de todos los caminos que publican: `reglaDelRecorrido.js` (D-54,
//     F36.P8.T4). Aquí preguntaba «TODOS los vínculos son de recorrido libre», que no era lo que
//     preguntaban los otros dos gates; sus casos puros están en `reglaDelRecorrido.test.js`.

import test from "node:test";
import assert from "node:assert/strict";

import TemplateArtifactService from "./templateArtifact.js";

const ART_ID = 7;

// Doble de pool que responde a las tres consultas que el camino toca: los modos de los vínculos, el
// EXISTS del readiness y los UPDATE. Registra lo que ocurre para poder afirmar el orden.
const buildService = ({ recorridos = ["fijo"], hasSteps = 1, fallaElConteo = false, artifact = {} } = {}) => {
  const events = [];

  const responder = async (sql, params = []) => {
    const texto = String(sql).replace(/\s+/g, " ").trim();
    if (texto.includes("AS hay")) {
      // La regla pregunta por los pasos de entrega y por los de firma; se registra la de entrega.
      if (params[1] === "entrega") events.push(`cuenta-pasos:${params[0]}`);
      if (fallaElConteo) throw new Error("no se pudo contar los pasos: la base no responde");
      return [[{ hay: params[1] === "entrega" ? hasSteps : 0 }]];
    }
    if (texto.startsWith("SELECT pdt.recorrido")) {
      events.push("consulta-modos");
      return [recorridos.map((recorrido) => ({ recorrido }))];
    }
    if (texto.startsWith("SELECT catalogo_documental_id")) {
      return [[{ catalogo_documental_id: 3 }]];
    }
    if (texto.includes("SET lifecycle_state = 'published'")) {
      events.push("publica");
      return [{}];
    }
    events.push(`sql-no-esperado:${texto}`);
    return [[]];
  };

  const connection = {
    beginTransaction: async () => { events.push("begin"); },
    commit: async () => { events.push("commit"); },
    rollback: async () => { events.push("rollback"); },
    release: () => { events.push("release"); },
    query: responder,
  };

  const pool = { getConnection: async () => connection, query: responder };

  const service = new TemplateArtifactService(pool, {
    getByKeys: async () => ({
      id: ART_ID,
      lifecycle_state: "draft",
      template_code: "tpl_x",
      storage_version: "1.0.0",
      ...artifact,
    }),
  });

  return { service, events };
};

// --- Publicar ----------------------------------------------------------------------------------

test("publicar exige el paso de entrega antes de abrir la transaccion", async () => {
  const { service, events } = buildService({ hasSteps: 1 });
  const resultado = await service.publishTemplateArtifact(ART_ID);

  assert.equal(resultado.lifecycle_state, "published");
  assert.ok(events.indexOf(`cuenta-pasos:${ART_ID}`) < events.indexOf("begin"),
    "rechazar no debe costar un BEGIN/ROLLBACK");
  assert.deepEqual(events.slice(-3), ["publica", "commit", "release"]);
});

test("publicar sin paso de entrega se rechaza sin abrir transaccion", async () => {
  const { service, events } = buildService({ hasSteps: 0 });

  await assert.rejects(
    () => service.publishTemplateArtifact(ART_ID),
    /No se puede publicar: la plantilla debe definir al menos un paso de flujo de entrega/,
  );
  assert.ok(!events.includes("begin"));
  assert.ok(!events.includes("publica"));
});

test("publicar una plantilla enlazada con recorrido libre no exige paso de entrega", async () => {
  const { service, events } = buildService({ recorridos: ["libre"], hasSteps: 0 });
  await service.publishTemplateArtifact(ART_ID);

  assert.ok(events.includes("publica"));
});

test("publicar una plantilla enlazada con recorrido libre que declara pasos se rechaza", async () => {
  const { service, events } = buildService({ recorridos: ["libre"], hasSteps: 1 });

  await assert.rejects(
    () => service.publishTemplateArtifact(ART_ID),
    /No se puede publicar: la plantilla está enlazada con recorrido libre y declara pasos/,
  );
  assert.ok(!events.includes("begin"));
  assert.ok(!events.includes("publica"));
});

test("publicar una plantilla enlazada como fija y como libre se rechaza, con o sin pasos", async () => {
  for (const hasSteps of [0, 1]) {
    const { service, events } = buildService({ recorridos: ["fijo", "libre"], hasSteps });
    await assert.rejects(
      () => service.publishTemplateArtifact(ART_ID),
      /recorrido fijo en una configuración y libre en otra/,
    );
    assert.ok(!events.includes("publica"));
  }
});

test("si la base falla al contar, publicar propaga el error", async () => {
  const { service, events } = buildService({ fallaElConteo: true });

  await assert.rejects(() => service.publishTemplateArtifact(ART_ID), /la base no responde/);
  assert.ok(!events.includes("begin"));
});

test("una plantilla ya publicada no vuelve a pasar por el readiness", async () => {
  const { service, events } = buildService({ artifact: { lifecycle_state: "published" }, hasSteps: 0 });
  const resultado = await service.publishTemplateArtifact(ART_ID);

  assert.equal(resultado.changed, false);
  assert.deepEqual(events, []);
});

// --- La lectura del recorrido ya no trae campos (F25.P7.T16) ------------------------------------

test("la lectura de una edicion devuelve su recorrido y ningun `fields`", async () => {
  const service = new TemplateArtifactService(
    { query: async () => [[]] },
    { getByKeys: async () => ({ id: ART_ID, base_object_prefix: "System/tpl_x/1.0.0/", template_code: "tpl_x", display_name: "Plantilla X" }) },
  );
  const resultado = await service.getTemplateArtifactSchema(ART_ID);
  assert.equal("fields" in resultado, false);
  assert.deepEqual(resultado.fill_workflow?.steps ?? [], []);
});
