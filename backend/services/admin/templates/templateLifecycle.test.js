// Tests unitarios de `finishTemplateUpdate` — el paso 2 del update guiado.
//
// Lo que fijan (defecto 1.12): activar una configuración PUBLICA sus plantillas en borrador. Eso ya
// lo hacía el camino del CRUD (`tableHooks.js:605`) y NO lo hacía el update guiado, que publicaba
// solo la plantilla que versionaba y pasaba al gate. El char lo congela extremo a extremo; aquí se
// fija el ORDEN de las operaciones dentro de la transacción, que es la parte frágil:
//
//   1. retirar hermanas publicadas de la plantilla versionada
//   2. publicarla                                <- el gate de plantillas PUBLICADAS depende de esto
//   3. publicar el RESTO de borradores de la config
//   4. el gate
//   5. retirar la config activa anterior y activar esta
//
// El paso 3 va DESPUÉS del 2: `publishDraftTemplatesForDefinition` sólo publica lo que sigue en
// `draft`, y la versionada ya está publicada. (Hasta F25.P9.T40 el orden
// importaba además por `is_active`, que el paso 3 no tocaba; la columna se retiró.)

import test from "node:test";
import assert from "node:assert/strict";

import path from "node:path";

import TemplateLifecycleService, { esClaveDeFichero } from "./templateLifecycle.js";

const TPL_ID = 10;
const CFG_ID = 20;
const COLADO_ID = 99;

// Construye el servicio con un doble de pool/conexión que REGISTRA lo que ocurre, en orden.
// `draftRows` son los borradores que quedan enlazados a la config (sin contar la que se versiona).
// `publishedRows` son ediciones YA PUBLICADAS enlazadas a la config: no se publican, pero la regla del
// recorrido las juzga igual (F36.P8.T10). Su recorrido y sus pasos se declaran en la propia fila
// (`recorrido`/`recorridos`, `entrega`, `firma`).
// `fallaElConteo` simula que la base revienta al contar los pasos: es el modo de fallo que el
// sub-paso 4 del §0.8 vino a arreglar. Con la lectura vieja (el almacén + `catch {}`) esto se traducía en
// "0 pasos" y bloqueaba la publicación por una razón falsa; contra la base tiene que PROPAGARSE.
// `true` revienta siempre; un id revienta solo al contar ESE artifact.
const buildService = ({ draftRows = [], publishedRows = [], fillSteps = 1, signSteps = 0, fallaElConteo = false } = {}) => {
  const events = [];

  // El gate pregunta con `SELECT EXISTS(...) AS hay`. Se llamaba `has_steps` y cambio de nombre al
  // mudarse al `datos/` de `plantillas` (paso 4 de la fase 4 del frente 24): ya no cuenta pasos de una
  // cabecera, pregunta si la EDICION declara recorrido de entrega.
  // La plantilla versionada (TPL_ID) siempre trae su paso: su readiness se comprueba antes de la
  // transacción y no es lo que estos casos ejercitan. `fillSteps` describe SOLO al borrador colado.
  //
  // La regla del recorrido (`reglaDelRecorrido.js`) pregunta DOS veces por edición: pasos de entrega
  // y pasos de firma. Aquí sólo se registra la de entrega, que es la que estos casos ordenan; la de
  // firma contesta `signSteps` para el colado y cero para la versionada.
  const respondeAlConteo = (params) => {
    const deEntrega = params?.[1] === "entrega";
    if (deEntrega) events.push(`cuenta-pasos:${params?.[0]}`);
    if (fallaElConteo === true || Number(fallaElConteo) === Number(params?.[0])) {
      throw new Error("no se pudo contar los pasos: la base no responde");
    }
    const esLaVersionada = Number(params?.[0]) === TPL_ID;
    const publicada = publishedRows.find((row) => Number(row.id) === Number(params?.[0]));
    if (publicada) return [[{ hay: (deEntrega ? publicada.entrega : publicada.firma) ? 1 : 0 }]];
    if (!deEntrega) return [[{ hay: !esLaVersionada && signSteps ? 1 : 0 }]];
    const hay = esLaVersionada ? 1 : (fillSteps ? 1 : 0);
    return [[{ hay }]];
  };
  // Los recorridos de los vínculos de una edición: los del colado salen de su fila de `draftRows`
  // (`recorridos`, o `recorrido` si es uno solo); la versionada está enlazada como fija.
  const recorridosDe = (edicionId) => {
    const colado = [...draftRows, ...publishedRows].find((row) => Number(row.id) === Number(edicionId));
    const recorridos = colado ? (colado.recorridos || [colado.recorrido]) : ["fijo"];
    return recorridos.map((recorrido) => ({ recorrido }));
  };

  const connection = {
    beginTransaction: async () => { events.push("begin"); },
    commit: async () => { events.push("commit"); },
    rollback: async () => { events.push("rollback"); },
    release: () => { events.push("release"); },
    query: async (sql, params) => {
      if (sql.includes("AS hay")) {
        return respondeAlConteo(params);
      }
      if (sql.includes("SELECT pdt.recorrido")) {
        // Al activar, la regla descuenta la vigente que esta activación retira: lo pide con el id
        // de la versión, dos veces (F36.P8.T10).
        events.push(`regla:${params?.[0]}:${params?.slice(1).join(",")}`);
        return [recorridosDe(params?.[0])];
      }
      if (sql.includes("INNER JOIN ediciones ta ON ta.id = pdt.edicion_id")) {
        // TODAS las ediciones de la config, no sólo los borradores: la versionada (que a estas
        // alturas ya está publicada), los colados y las que ya estaban publicadas.
        assert.doesNotMatch(sql, /lifecycle_state = 'draft'/, "la regla no puede volver a mirar sólo borradores");
        events.push("select:ediciones-de-la-config");
        return [[
          { id: TPL_ID, lifecycle_state: "published", deliverable_name: "La versionada" },
          ...draftRows.map((row) => ({ lifecycle_state: "draft", ...row })),
          ...publishedRows.map((row) => ({ lifecycle_state: "published", ...row })),
        ]];
      }
      if (sql.includes("SET lifecycle_state = 'published'")) {
        events.push(`publica:${params[0]}`);
        return [{}];
      }
      if (sql.includes("SET status = 'active'")) {
        events.push(`activa-config:${params[0]}`);
        return [{}];
      }
      events.push(`sql-no-esperado:${sql}`);
      return [[]];
    },
  };

  const pool = {
    getConnection: async () => connection,
    query: async (sql, params) => {
      if (sql.includes("AS hay")) {
        return respondeAlConteo(params);
      }
      if (sql.includes("FROM process_definition_versions")) {
        return [[{ id: CFG_ID, process_id: 1, linea_id: 7, definition_version: "1.1.0", status: "draft" }]];
      }
      if (sql.includes("SELECT pdt.recorrido")) {
        return [recorridosDe(params?.[0])];
      }
      if (sql.includes("FROM vinculos")) {
        return [[{ id: 500 }]];
      }
      return [[]];
    },
  };

  const service = new TemplateLifecycleService(pool, {
    getByKeys: async () => ({ id: TPL_ID, lifecycle_state: "draft", storage_version: "1.1.0" }),
    retirePriorPublishedSiblings: async (_conn, id) => { events.push(`retira-hermanas:${id}`); },
    retireActiveDefinitionsInLinea: async () => { events.push("retira-config-anterior"); return 1; },
    ensureDefinitionHasActivePeriodTypesForActivation: async () => { events.push("gate:periodos"); },
    ensureDefinitionHasArtifactsForActivation: async () => { events.push("gate:entregables"); },
  });

  return { service, events };
};

const finish = (service) =>
  service.finishTemplateUpdate({ templateArtifactId: TPL_ID, configDefinitionId: CFG_ID });

// El camino que ya funcionaba: si la config no tiene más borradores, la secuencia no cambia.
test("sin mas borradores en la config, finish publica la plantilla y activa la config", async () => {
  const { service, events } = buildService();
  const result = await finish(service);

  assert.equal(result.template_lifecycle_state, "published");
  assert.equal(result.config_status, "active");
  assert.deepEqual(events, [
    // El readiness se cuenta sobre la base y FUERA de la transacción, igual que cuando lo leía de
    // el almacén: rechazar no debe costar un BEGIN/ROLLBACK.
    `cuenta-pasos:${TPL_ID}`,
    "begin",
    // SIN `gate:reglas` (frente 25, P26): exigia una fila en `process_target_rules` y la tabla se
    // retiro. El orden de los demas sigue siendo contrato.
    "gate:periodos",
    `retira-hermanas:${TPL_ID}`,
    `publica:${TPL_ID}`,
    "select:ediciones-de-la-config",
    // La regla vuelve a pasar por la versionada, ya publicada: corre sobre TODAS las ediciones de la
    // config (F36.P8.T10), descontando la vigente que esta activación retira.
    `regla:${TPL_ID}:${CFG_ID},${CFG_ID}`,
    `cuenta-pasos:${TPL_ID}`,
    "gate:entregables",
    "retira-config-anterior",
    `activa-config:${CFG_ID}`,
    "commit",
    "release",
  ]);
});

// El defecto 1.12: el borrador colado se publica ANTES del gate, no se queda dentro de una config
// que acaba de quedar activa.
test("un borrador colado en la config se publica antes del gate (1.12)", async () => {
  const { service, events } = buildService({
    draftRows: [{ id: COLADO_ID, recorrido: "fijo", deliverable_name: "Informe de evento" }],
  });
  await finish(service);

  const publicado = events.indexOf(`publica:${COLADO_ID}`);
  const gate = events.indexOf("gate:entregables");
  assert.notEqual(publicado, -1, "el borrador colado debe publicarse");
  assert.ok(publicado < gate, "debe publicarse ANTES del gate de entregables");
  assert.ok(events.indexOf(`publica:${TPL_ID}`) < publicado,
    "la plantilla versionada se publica PRIMERO");
  assert.ok(events.includes(`retira-hermanas:${COLADO_ID}`),
    "publicar el colado retira las publicadas previas de su mismo entregable");
});

// `publishDraftTemplatesForDefinition` sólo publica lo que sigue en `draft`, así que la plantilla
// versionada —ya publicada en el paso anterior— pasa por la regla pero no se vuelve a publicar.
test("la plantilla ya publicada no se re-publica en la segunda pasada", async () => {
  const { service, events } = buildService({
    draftRows: [{ id: COLADO_ID, recorrido: "fijo", deliverable_name: "Informe de evento" }],
  });
  await finish(service);

  assert.equal(events.filter((e) => e === `publica:${TPL_ID}`).length, 1, "no debe publicarse dos veces");
});

// El recorrido libre lo traza quien envía, así que se publica sin paso de entrega.
test("un borrador colado de recorrido libre se publica sin flujo de entrega", async () => {
  const { service, events } = buildService({
    draftRows: [{ id: COLADO_ID, recorrido: "libre", deliverable_name: "Tarea ad-hoc" }],
    fillSteps: 0,
  });
  await finish(service);
  assert.ok(events.includes(`publica:${COLADO_ID}`));
});

// La otra mitad de la regla (D-54, F36.P8.T4): recorrido libre y pasos declarados no se publica.
test("un borrador colado de recorrido libre que declara pasos aborta la activacion", async () => {
  for (const pasos of [{ fillSteps: 1 }, { fillSteps: 0, signSteps: 1 }]) {
    const { service, events } = buildService({
      draftRows: [{ id: COLADO_ID, recorrido: "libre", deliverable_name: "Tarea ad-hoc" }],
      ...pasos,
    });
    await assert.rejects(
      finish(service),
      /No se puede activar: la plantilla "Tarea ad-hoc" está enlazada con recorrido libre y declara pasos/
    );
    assert.ok(events.includes("rollback"));
    assert.ok(!events.includes(`publica:${COLADO_ID}`));
    assert.ok(!events.includes(`activa-config:${CFG_ID}`), "la config NO debe quedar activa");
  }
});

// El caso límite: la misma edición enlazada como fija en una versión y libre en otra. No hay pasos
// que cumplan las dos mitades de la regla, así que no se publica, tenga los que tenga.
test("un borrador colado enlazado como fijo y como libre aborta la activacion, con o sin pasos", async () => {
  for (const fillSteps of [0, 1]) {
    const { service, events } = buildService({
      draftRows: [{ id: COLADO_ID, recorridos: ["fijo", "libre"], deliverable_name: "Informe de evento" }],
      fillSteps,
    });
    await assert.rejects(finish(service), /recorrido fijo en una configuración y libre en otra/);
    assert.ok(events.includes("rollback"));
    assert.ok(!events.includes(`activa-config:${CFG_ID}`));
  }
});

// --- La regla también juzga las ediciones YA PUBLICADAS de la config (F36.P8.T10) ----------------
//
// El recorrido es del vínculo y se cambia en el borrador de versión sin tocar la edición. Hasta el
// 2026-12-08 la regla sólo corría sobre los borradores, así que una edición publicada con pasos
// enlazada como libre (o sin paso de entrega enlazada como fija) se activaba.
const PUBLICADA_ID = 55;

test("una edicion ya publicada con pasos, enlazada como libre, aborta la activacion", async () => {
  for (const pasos of [{ entrega: 1 }, { firma: 1 }]) {
    const { service, events } = buildService({
      publishedRows: [{ id: PUBLICADA_ID, recorrido: "libre", deliverable_name: "Acta", ...pasos }],
    });
    await assert.rejects(
      finish(service),
      /No se puede activar: la plantilla "Acta" está enlazada con recorrido libre y declara pasos/
    );
    assert.ok(events.includes(`regla:${PUBLICADA_ID}:${CFG_ID},${CFG_ID}`), "la regla descuenta la vigente que se retira");
    assert.ok(events.includes("rollback"));
    assert.ok(!events.includes(`activa-config:${CFG_ID}`), "la config NO debe quedar activa");
  }
});

test("una edicion ya publicada sin paso de entrega, enlazada como fija, aborta la activacion", async () => {
  const { service, events } = buildService({
    publishedRows: [{ id: PUBLICADA_ID, recorrido: "fijo", deliverable_name: "Acta", firma: 1 }],
  });
  await assert.rejects(finish(service), /No se puede activar: la plantilla "Acta" debe definir al menos un paso de flujo de entrega/);
  assert.ok(events.includes("rollback"));
  assert.ok(!events.includes(`activa-config:${CFG_ID}`));
});

test("una edicion ya publicada, fija en esta config y libre en otra, aborta la activacion", async () => {
  const { service, events } = buildService({
    publishedRows: [{ id: PUBLICADA_ID, recorridos: ["fijo", "libre"], deliverable_name: "Acta", entrega: 1 }],
  });
  await assert.rejects(finish(service), /recorrido fijo en una configuración y libre en otra/);
  assert.ok(!events.includes(`activa-config:${CFG_ID}`));
});

test("una edicion ya publicada y coherente no estorba, ni se vuelve a publicar", async () => {
  const { service, events } = buildService({
    publishedRows: [
      { id: PUBLICADA_ID, recorrido: "fijo", deliverable_name: "Acta", entrega: 1, firma: 1 },
      { id: PUBLICADA_ID + 1, recorrido: "libre", deliverable_name: "Memorando" },
    ],
  });
  await finish(service);
  assert.ok(events.includes(`activa-config:${CFG_ID}`));
  assert.ok(!events.includes(`publica:${PUBLICADA_ID}`));
  assert.ok(!events.includes(`retira-hermanas:${PUBLICADA_ID}`));
});

// --- El modo de fallo que motiva el sub-paso 4 del §0.8 -----------------------------------------
//
// Los cuatro gates contaban los pasos leyendo el `meta.yaml` del almacén dentro de un `catch {}` mudo,
// así que el almacén caído u objeto ausente valían "0 pasos" y bloqueaban la publicación con un mensaje
// que mentía sobre la causa. Contra la base ese modo de fallo no puede volver: el error SUBE.

test("si la base falla al contar los pasos, el error SUBE en vez de valer cero (finish)", async () => {
  const { service, events } = buildService({ fallaElConteo: true });

  await assert.rejects(finish(service), /la base no responde/);
  assert.ok(!events.includes("begin"), "ni siquiera se abre la transaccion");
  assert.ok(!events.some((e) => e.startsWith("publica")), "no se publica nada");
});

test("si la base falla al contar los pasos de un colado, la activacion hace rollback", async () => {
  const { service, events } = buildService({
    draftRows: [{ id: COLADO_ID, recorrido: "fijo", deliverable_name: "Informe de evento" }],
    fallaElConteo: COLADO_ID,
  });

  await assert.rejects(finish(service), /la base no responde/);
  assert.ok(events.includes("rollback"), "debe deshacerse la transaccion");
  assert.ok(!events.includes("commit"));
  assert.ok(!events.includes(`activa-config:${CFG_ID}`), "la config NO debe quedar activa");
});

// Atomicidad: publicar el resto ocurre DENTRO de la transacción, así que un borrador que no está
// listo aborta la activación entera en vez de dejar la config activa a medias.
test("un borrador colado sin paso de entrega aborta la activacion y hace rollback", async () => {
  const { service, events } = buildService({
    draftRows: [{ id: COLADO_ID, recorrido: "fijo", deliverable_name: "Informe de evento" }],
    fillSteps: 0,
  });

  await assert.rejects(finish(service), /debe definir al menos un paso de flujo de entrega/);
  assert.ok(events.includes("rollback"), "debe deshacerse la transaccion");
  assert.ok(!events.includes("commit"), "no debe confirmarse nada");
  assert.ok(!events.includes(`activa-config:${CFG_ID}`), "la config NO debe quedar activa");
});

// --- La transacción del borrador (sub-paso 3 del §0.8) ------------------------------------------
//
// `saveTemplateArtifactDraft` no tenía transacción: compensaba a mano con una pila de deshacer. El
// flujo autorado NO se podía escribir así —cuelga del artifact por FK—, y el sub-paso 3 abrió una de
// verdad alrededor de los tres efectos de base. Estos tests fijan lo único que importa de ella: que
// un fallo a mitad NO deja nada escrito, y que la escritura del flujo va DENTRO.
//
// El resto de `saveTemplateArtifactDraft` (el almacén, staging en disco, formatos) queda fuera a
// propósito: es lo que el characterization ya recorre extremo a extremo.

const DRAFT_ARTIFACT_ID = 77;

const buildDraftService = ({ falla = null, recorridos = [] } = {}) => {
  const events = [];

  const connection = {
    beginTransaction: async () => { events.push("begin"); },
    commit: async () => { events.push("commit"); },
    rollback: async () => { events.push("rollback"); },
    release: () => { events.push("release"); },
    query: async (sql) => {
      const texto = String(sql).replace(/\s+/g, " ").trim();
      if (/^SELECT process_id/i.test(texto)) return [[{ process_id: 1, linea_id: 7 }]];
      if (/^SELECT id FROM catalogo_documental/i.test(texto)) return [[]];
      if (/^INSERT INTO catalogo_documental/i.test(texto)) { events.push("insert:deliverable"); return [{ insertId: 5 }]; }
      if (/^INSERT INTO ediciones/i.test(texto)) { events.push("insert:artifact"); return [{ insertId: DRAFT_ARTIFACT_ID }]; }
      if (/^UPDATE ediciones/i.test(texto)) { events.push("update:artifact"); return [{}]; }
      if (/^UPDATE catalogo_documental/i.test(texto)) { events.push("update:deliverable"); return [{}]; }
      if (/^SELECT id FROM vinculos/i.test(texto)) return [[]];
      // Lo que pregunta la regla del recorrido antes de escribir la receta (F36.P8.T11).
      if (/^SELECT pdt\.recorrido/i.test(texto)) return [recorridos.map((recorrido) => ({ recorrido }))];
      if (/^DELETE FROM pasos_declarados/i.test(texto)) { events.push("borra:receta"); events.push("escribe:receta"); return [[]]; }
      if (/^INSERT INTO vinculos/i.test(texto)) { events.push("insert:vinculo"); return [{ insertId: 9 }]; }
      if (/pasos_declarados/i.test(texto) || /participantes_declarados/i.test(texto)) { events.push("escribe:receta"); return [[]]; }
      return [[]];
    },
  };

  const pool = { getConnection: async () => connection, query: async () => [[]] };

  const service = new TemplateLifecycleService(pool, {
    // El vínculo resuelve el proceso destino con `getByKeys`; devolver null es el camino real del
    // error "El proceso destino seleccionado no existe.", que es donde se rompía la compensación.
    getByKeys: async () => (falla === "vinculo" ? null : { id: 1 }),
    getCargoCodeMap: async () => new Map(),
    getUnitTypeNameMap: async () => new Map(),
  });

  if (falla === "flujo") {
    service._persistAuthoredFlow = async () => { throw new Error("fallo al escribir el flujo"); };
  }

  return { service, events };
};

const persistir = (service, extra = {}) =>
  service._persistDraftToDatabase({
    isEdit: false,
    almacenamiento: { storageVersion: "1.0.0", availableFormats: {} },
    identidad: { templateCode: "draft_x", displayName: "Borrador X" },
    processDefinitionId: 1,
    emision: "unica",
    recorrido: "fijo",
    workflowsDocument: { workflows: { fill: { required: true, sync_mode: "artifact_to_db", steps: [{ order: 1 }] }, signatures: { steps: [] } } },
    ...extra,
  });

test("el borrador se persiste dentro de UNA transaccion, con el flujo incluido", async () => {
  const { service, events } = buildDraftService();
  const { artifactId, pasosRetirados } = await persistir(service);

  assert.equal(artifactId, DRAFT_ARTIFACT_ID);
  assert.equal(pasosRetirados, false);
  // CUATRO SENTENCIAS DE RECETA, y eran CINCO: buscar la cabecera de entrega, crearla, borrar sus
  // pasos, insertar el paso, y buscar la de firma (que no llegaba a crearse porque el flujo no trae
  // firmas). Sin cabeceras son: borrar la receta de entrega, insertar su paso, insertar su
  // participante, y borrar la de firma --que no inserta nada, por lo mismo--.
  //
  // Lo que este caso afirma no es el numero: es que TODO cae dentro de la MISMA transaccion, entre
  // el `begin` y el `commit`. Antes la receta se compensaba a mano si algo fallaba despues.
  assert.deepEqual(events.filter((e) => e !== "borra:receta"), [
    "begin",
    "insert:deliverable",
    "insert:artifact",
    "insert:vinculo",
    ...Array(4).fill("escribe:receta"),
    "commit",
    "release",
  ]);
});

test("si falla el VINCULO, la transaccion se deshace y no se escribe el flujo", async () => {
  const { service, events } = buildDraftService({ falla: "vinculo" });

  await assert.rejects(persistir(service), /El proceso destino seleccionado no existe/);
  assert.ok(events.includes("rollback"), "debe deshacerse la transaccion");
  assert.ok(!events.includes("commit"), "no debe confirmarse nada");
  assert.ok(!events.includes("escribe:receta"), "la receta no llega a escribirse");
  assert.equal(events.at(-1), "release", "la conexion vuelve al pool pase lo que pase");
});

test("si falla al escribir el FLUJO, el artifact y el vinculo tampoco quedan escritos", async () => {
  // Esto es lo que la compensación manual no podía dar: el flujo cuelga del artifact por FK, así que
  // o se escriben los dos o ninguno.
  const { service, events } = buildDraftService({ falla: "flujo" });

  await assert.rejects(persistir(service), /fallo al escribir el flujo/);
  assert.ok(events.includes("insert:artifact"), "el INSERT llegó a ejecutarse...");
  assert.ok(events.includes("rollback"), "...y es el ROLLBACK quien lo deshace");
  assert.ok(!events.includes("commit"));
});

// Efecto lateral bueno de la transacción, y no era el objetivo: la pila de deshacer NO apilaba en
// EDICIÓN, así que una edición que fallaba al vincular dejaba aplicado el UPDATE de
// `ediciones`. Ahora también se deshace.
test("una EDICION que falla al vincular tambien se deshace (antes no)", async () => {
  const { service, events } = buildDraftService({ falla: "vinculo" });

  await assert.rejects(
    persistir(service, { isEdit: true, existingArtifact: { id: DRAFT_ARTIFACT_ID, catalogo_documental_id: 5 } }),
    /El proceso destino seleccionado no existe/,
  );
  assert.ok(events.includes("update:artifact"), "el UPDATE llegó a ejecutarse...");
  assert.ok(events.includes("rollback"), "...y ahora se deshace");
});

// F36.P8.T11 — la receta se escribe SIEMPRE y entera. Hasta el 2026-12-08 un guardado sin pasos en
// ningún lado no escribía nada: los pasos que la edición tuviera seguían en la base, y por eso no se
// podía quitar el último (este caso afirmaba `!events.includes("escribe:receta")`).
test("sin pasos en ningun lado la receta se VACIA: se borran los dos lados y no se inserta nada", async () => {
  const { service, events } = buildDraftService();
  const { pasosRetirados } = await persistir(service, { workflowsDocument: null });

  assert.equal(events.filter((e) => e === "borra:receta").length, 2, "entrega y firma");
  assert.equal(events.filter((e) => e === "escribe:receta").length, 2, "sólo los dos borrados");
  assert.equal(pasosRetirados, false, "no llegó ningún paso: no hay nada de lo que avisar");
  assert.ok(events.includes("commit"));
});

test("con recorrido libre la edicion se guarda SIN pasos aunque la peticion los traiga, y se avisa", async () => {
  const { service, events } = buildDraftService({ recorridos: ["libre"] });
  const { pasosRetirados } = await persistir(service);

  assert.equal(events.filter((e) => e === "borra:receta").length, 2);
  assert.equal(events.filter((e) => e === "escribe:receta").length, 2, "no se inserta ningún paso");
  assert.equal(pasosRetirados, true);
});

test("enlazada como fija y como libre la regla no elige: se guarda lo que llega", async () => {
  const { service, events } = buildDraftService({ recorridos: ["fijo", "libre"] });
  const { pasosRetirados } = await persistir(service);

  assert.equal(events.filter((e) => e === "escribe:receta").length, 4);
  assert.equal(pasosRetirados, false);
});

// --- `entry_object_key`: prefijo o fichero (defecto 1.18) ------------------------------------
//
// `setAvailableFormatEntry` escribe SIEMPRE un prefijo terminado en `/`, pero pueden existir filas
// antiguas que apunten a un fichero. Quien lo consume tiene que preguntar de cuál se trata, y esa
// pregunta vivía DUPLICADA en dos sitios y FALTABA en un tercero: la rama de subida hacía
// `path.basename()` a pelo. El basename de `".../template/pdf/"` es `"pdf"`, así que al editar el
// PDF se guardaba como `template/pdf/pdf`, sin extensión.
//
// Lo que hace peligroso este fallo no es el nombre feo: **el nombre del fichero entra en
// `hashDirectory`**, así que el golden `editar_ok` de `zzz_artifact_draft` llevaba congelado el
// nombre roto — y ahí se ve el arreglo.

test("una clave que apunta a un FICHERO se reconoce como tal", () => {
  assert.equal(esClaveDeFichero("System/tpl/1.0.0/template/pdf/referencia.pdf"), true);
  assert.equal(esClaveDeFichero("Seeds/latex/informe/src/main.tex.j2"), true);
  assert.equal(esClaveDeFichero("a/b/documento.DOCX"), true, "la extensión puede venir en mayúsculas");
});

test("un PREFIJO no se confunde con un fichero", () => {
  // El caso del defecto: `path.basename` de esto devuelve "pdf".
  assert.equal(esClaveDeFichero("System/draft_x/1.0.0/template/pdf/"), false);
  assert.equal(esClaveDeFichero("System/draft_x/1.0.0/template/jinja2/"), false);
});

test("una clave vacía o ausente tampoco es un fichero", () => {
  for (const vacio of [undefined, null, "", "   "]) {
    assert.equal(esClaveDeFichero(vacio), false, `${JSON.stringify(vacio)} no es un fichero`);
  }
});

test("un segmento con punto pero sin extensión al final NO cuenta", () => {
  // `main.tex.j2/` es un directorio aunque su nombre lleve puntos.
  assert.equal(esClaveDeFichero("System/tpl/1.0.0/template/main.tex.j2/"), false);
});

// --- EL DUEÑO ES SOLO DE LA PLANTILLA PERSONAL (D-40, frente 25 — 2026-12-04) --------------------
//
// La base rechaza una plantilla institucional con dueño
// (`ck_catalogo_documental_personal_con_dueno_y_proceso`). Hasta ese dia el cliente de /admin
// mandaba como dueño a quien la creaba y estos dos escritores lo guardaban.

// `_resolveDraftOwner` se retiro el 2026-12-04 (F25.P3.T10) con la rama `ad_hoc` de este guardado:
// una plantilla personal nace al encargar un trabajo (`plantillaPersonal.js`), no en este editor.

test("el guardado de borradores rechaza una plantilla personal antes de consultar nada", async () => {
  const consultas = [];
  const service = new TemplateLifecycleService(
    { query: async (sql) => { consultas.push(sql); return [[]]; } },
    { getByKeys: async () => { consultas.push("getByKeys"); return { id: 1 }; } }
  );

  await assert.rejects(
    service.saveTemplateArtifactDraft(null, { display_name: "Mio", template_scope: "ad_hoc", process_definition_id: 1 }, {}),
    /Una plantilla personal no se crea ni se edita aquí: nace al encargar un trabajo/
  );
  assert.deepEqual(consultas, [], "se rechaza en la entrada: ni base ni almacen");
});

test("la copia para una configuracion nace institucional y sin dueño", async () => {
  const inserts = [];
  const pool = {
    query: async (sql, params) => {
      const texto = String(sql).replace(/\s+/g, " ").trim();
      if (/FROM ediciones ta LEFT JOIN catalogo_documental/i.test(texto)) {
        return [[{ id: 3, template_code: "informe", display_name: "Informe", description: null, template_scope: "official" }]];
      }
      if (/^INSERT INTO catalogo_documental/i.test(texto)) {
        inserts.push({ texto, params });
        // Se corta aqui: lo que sigue es almacen y vinculo, que no son de esta prueba.
        throw new Error("corte de la prueba");
      }
      if (/FROM process_definition_versions/i.test(texto)) return [[{ process_id: 2 }]];
      if (/FROM processes/i.test(texto)) return [[{ slug: "titulacion" }]];
      return [[]];
    },
  };
  const service = new TemplateLifecycleService(pool, {});

  await assert.rejects(service.forkDeliverableForConfig({ sourceArtifactId: 3, definitionId: 8 }), /corte de la prueba/);

  assert.equal(inserts.length, 1);
  assert.doesNotMatch(inserts[0].texto, /owner_person_id|owner_process_id/);
  assert.match(inserts[0].texto, /VALUES \(\?, \?, \?, 'official'\)/);
  assert.deepEqual(inserts[0].params, ["informe__titulacion", "Informe", null]);
});

test("una plantilla personal no se copia a una configuracion", async () => {
  const sentencias = [];
  const pool = {
    query: async (sql) => {
      const texto = String(sql).replace(/\s+/g, " ").trim();
      sentencias.push(texto);
      if (/FROM ediciones ta LEFT JOIN catalogo_documental/i.test(texto)) {
        return [[{ id: 3, template_code: "mio", display_name: "Mio", template_scope: "ad_hoc" }]];
      }
      return [[]];
    },
  };
  const service = new TemplateLifecycleService(pool, {});

  await assert.rejects(
    service.forkDeliverableForConfig({ sourceArtifactId: 3, definitionId: 8 }),
    /Una plantilla personal no se puede llevar a una configuración/
  );
  assert.equal(sentencias.length, 1, "se rechaza antes de leer la configuracion o tocar el almacen");
});

// F25.P9.T19: el código nace sin `draft_`, y una plantilla nueva no se cuela en un formato que ya
// existe con su nombre: busca el primer código libre.
test("el código de una plantilla nueva es el primero libre: base, base-2, base-3…", async () => {
  const ocupados = new Set(["informe", "informe-2"]);
  const pool = { query: async (_sql, [codigo]) => [ocupados.has(codigo) ? [{ 1: 1 }] : []] };
  const service = new TemplateLifecycleService(pool, {});
  assert.equal(await service._codigoLibre("informe"), "informe-3");
  assert.equal(await service._codigoLibre("acta"), "acta");
});

// ── Lo que la base rechaza al enlazar sale como 409 con su frase (F36.P1.T1) ───────────────────────
//
// Un disparador de `vinculos` lanza `restrict_violation` (23001) con la frase ya escrita. El
// controller del borrador responde 400 a todo error sin `statusCode`, así que la regla «la emisión
// única no cabe en un proceso permanente» salía como una petición mal formada.

const vincularCon = (error) => {
  const service = new TemplateLifecycleService({ query: async () => [[]] }, {});
  const connection = {
    query: async (sql) => {
      if (/SELECT id FROM vinculos/i.test(String(sql))) return [[]];
      throw error;
    },
  };
  return service._vincularEnBorrador({ connection, definitionId: 1, templateArtifactId: 2, emision: "unica", recorrido: "fijo" });
};

test("el rechazo de un disparador al enlazar sale como 409 con la frase del esquema", async () => {
  const frase = "El proceso es permanente: un entregable de emision unica se entrega una sola vez, en un periodo, y no cabe en el. Dale emision multiple.";
  await assert.rejects(
    vincularCon(Object.assign(new Error(frase), { code: "23001" })),
    (error) => error.statusCode === 409 && error.message === frase,
  );
});

test("un fallo que no es de un disparador sube tal cual al enlazar", async () => {
  const original = new Error("connection terminated");
  await assert.rejects(vincularCon(original), (error) => error === original && error.statusCode === undefined);
});
