// Tests unitarios de los flujos de llenado y firma.
//
// Es el corazón del contrato de firma, y su lógica es silenciosa: normaliza y
// DESCARTA sin lanzar errores. Un firmante que desaparece de un flujo legal no da
// ningún síntoma hasta que alguien no puede firmar. Estos tests fijan qué se
// conserva y qué se descarta.

import test from "node:test";
import assert from "node:assert/strict";

import {
  authoredWorkflowHasSteps,
  buildStepResolver,
  buildWorkflowsDocument,
  normalizeFillSteps,
  normalizeSignatureSigner,
  normalizeSignatureSteps,
  resolveStepCargoId,
  collectAuthoredWorkflowIssues,
  webFillResolverTypesForScope,
  FILL_RESOLVER_TYPES,
  FILL_UNIT_SCOPE_TYPES,
  SIGNATURE_RESOLVER_TYPES,
  SIGNATURE_UNIT_SCOPE_TYPES,
} from "./workflows.js";

// --- authoredWorkflowHasSteps: ¿hay flujo que ESCRIBIR? ----------------------
//
// Es el predicado que decide si `_persistAuthoredFlow` inserta filas. Sustituye a los dos
// `isArtifact*WorkflowSyncEnabled` del sub-paso 8 del §0.8, que además exigían
// `sync_mode: "artifact_to_db"` — una clave del `meta.yaml` que ya no existe. Estos tests fijan que
// los otros dos términos se conservan: si alguien vuelve a añadir un tercero, el escritor deja de
// escribir EN SILENCIO, que es el modo de fallo que este sub-paso tenía que evitar.

test("authoredWorkflowHasSteps exige required y al menos un paso", () => {
  const ok = { required: true, steps: [{ order: 1 }] };
  assert.equal(authoredWorkflowHasSteps(ok), true);
  assert.equal(authoredWorkflowHasSteps({ ...ok, steps: [] }), false, "sin pasos no hay nada que escribir");
  assert.equal(authoredWorkflowHasSteps({ ...ok, required: false }), false);
  assert.equal(authoredWorkflowHasSteps({}), false);
  assert.equal(authoredWorkflowHasSteps(), false);
});

test("authoredWorkflowHasSteps NO mira sync_mode (la clave del meta.yaml retirado)", () => {
  // El documento que produce `buildWorkflowsDocument` ya no lleva `sync_mode`. Si el predicado lo
  // exigiera, el flujo autorado no se escribiría nunca y no fallaría nada.
  const doc = buildWorkflowsDocument({ fillWorkflow: { steps: [{ order: 1, name: "Entrega" }] } });
  assert.equal(Object.hasOwn(doc.workflows.fill, "sync_mode"), false, "el documento ya no emite sync_mode");
  assert.equal(authoredWorkflowHasSteps(doc.workflows.fill), true);
});

// --- buildStepResolver: qué campos emite según el tipo -----------------------

test("buildStepResolver usa task_assignee/auto_one por defecto", () => {
  assert.deepEqual(buildStepResolver({}), { type: "task_assignee", selection_mode: "auto_one" });
});

test("buildStepResolver para cargo en unidad exacta incluye unit_id, no unit_type_id", () => {
  const r = buildStepResolver({
    resolver_type: "cargo_in_scope",
    cargo_id: "4",
    unit_scope_type: "unit_exact",
    unit_id: "8",
    unit_type_id: "3",
  });
  assert.equal(r.type, "cargo_in_scope");
  assert.equal(r.cargo_id, 4);
  assert.equal(r.unit_id, 8);
  assert.equal(r.unit_scope_type, "unit_exact");
  assert.equal("unit_type_id" in r, false, "unit_exact no fija unit_type_id");
});

test("buildStepResolver para un tipo de unidad incluye unit_type_id, no unit_id", () => {
  const r = buildStepResolver({
    resolver_type: "cargo_in_scope",
    cargo_id: 4,
    unit_scope_type: "unit_type",
    unit_id: 8,
    unit_type_id: 3,
  });
  assert.equal(r.unit_type_id, 3);
  assert.equal("unit_id" in r, false, "un tipo de unidad no fija una unidad concreta");
});

// --- LOS SEIS RESOLUTORES RETIRADOS (sub-paso 8 del §0.8, decision 1) --------
//
// «Lo que la web no autora, no existe». El `meta.yaml` era el unico productor de `document_owner`,
// `position`, `manual_pick`, `context_subtree` y `context_ancestor_type`.
//
// Estos tests existen por la TRAMPA DE ORDEN que el plan avisa: retirar un tipo del catalogo mientras
// aun tuviera productor no habria fallado, habria DEGRADADO el paso en silencio a `manual_pick`, que
// resuelve a nadie. Fijan las dos mitades: que el catalogo no los acepta, y que lo dice en voz alta.

test("los cinco resolutores/ambitos retirados ya no estan en ningun catalogo", () => {
  for (const tipo of ["document_owner", "position", "manual_pick"]) {
    assert.equal(FILL_RESOLVER_TYPES.has(tipo), false, `entrega: ${tipo} sigue vivo`);
    assert.equal(SIGNATURE_RESOLVER_TYPES.has(tipo), false, `firma: ${tipo} sigue vivo`);
  }
  for (const ambito of ["context_subtree", "context_ancestor_type"]) {
    assert.equal(FILL_UNIT_SCOPE_TYPES.has(ambito), false, `entrega: ${ambito} sigue vivo`);
    assert.equal(SIGNATURE_UNIT_SCOPE_TYPES.has(ambito), false, `firma: ${ambito} sigue vivo`);
  }
});

test("los que SI tienen productor se quedan: specific_person y all_units", () => {
  // `specific_person` se retiraba solo «en plantillas institucional», y eso lo decide el gating por scope,
  // no el catalogo: en `personal` la web sí lo autora. `all_units` no lo ofrece el formulario, pero
  // `materializeRuntimeFlowForTaskItem` lo deriva en el flujo de runtime.
  assert.equal(FILL_RESOLVER_TYPES.has("specific_person"), true);
  assert.equal(webFillResolverTypesForScope("personal").has("specific_person"), true);
  assert.equal(webFillResolverTypesForScope("institucional").has("specific_person"), false);
  assert.equal(FILL_UNIT_SCOPE_TYPES.has("all_units"), true);
});

// ⚠️ ESTA PRUEBA AFIRMABA QUE `unit_subtree` SE QUEDABA «porque tiene productor», y era FALSO desde
// `P19`. Una prueba que afirma lo contrario de lo que pasa no es un hueco de cobertura: es peor que
// no tenerla, porque al leerla se da por medido lo que no lo está. Ahora afirma que NO está, que es
// lo que la base impone.
test("unit_subtree NO esta en los catalogos: P19 lo retiro de los dos lados", () => {
  assert.equal(FILL_UNIT_SCOPE_TYPES.has("unit_subtree"), false);
  assert.equal(SIGNATURE_UNIT_SCOPE_TYPES.has("unit_subtree"), false);
});

test("normalizeFillSteps LANZA ante un resolutor retirado, en vez de degradarlo en silencio", () => {
  // El fallback antiguo convertia cualquier tipo desconocido en `manual_pick`, que resuelve a NADIE:
  // el paso se materializaba y no se asignaba a nadie, sin un solo sintoma. Y desde que `manual_pick`
  // sale del catalogo, ese mismo fallback reventaria contra el CHECK de la tabla en tiempo de
  // ejecucion. Un error de autoria con el nombre del tipo dentro es lo unico que se lee.
  const conRetirado = { steps: [{ order: 1, resolver: { type: "document_owner" } }] };
  assert.throws(() => normalizeFillSteps(conRetirado), /document_owner/);
  const inventado = { steps: [{ order: 1, resolver: { type: "lo_que_sea" } }] };
  assert.throws(() => normalizeFillSteps(inventado), /lo_que_sea/);
});

test("normalizeFillSteps sigue aceptando los tres que quedan", () => {
  const ok = {
    steps: [
      { order: 1, resolver: { type: "task_assignee" } },
      { order: 2, resolver: { type: "cargo_in_scope", cargo_id: 4 } },
      { order: 3, resolver: { type: "specific_person", person_id: 7 } },
    ],
  };
  assert.deepEqual(
    normalizeFillSteps(ok).map((paso) => paso.resolverType),
    ["task_assignee", "cargo_in_scope", "specific_person"],
  );
});

test("los normalizadores dejan el ámbito vacío en todo lo que no es por cargo", () => {
  // F25.P5.T7. Antes caía un relleno —`unit_exact` en entrega, `context_exact` en firma— y la base
  // lo guardaba. Aunque el formulario traiga ámbito, unidad o tipo de una elección anterior.
  const resto = { unit_scope_type: "unit_exact", unit_id: 8, unit_type_id: 4 };
  const sinCargo = [
    { type: "task_assignee", ...resto },
    { type: "specific_person", person_id: 7, ...resto },
    { type: "ancestor_unit_head", relation_type_id: 1, niveles: 2, ...resto },
  ];
  const entrega = normalizeFillSteps({ steps: sinCargo.map((resolver, i) => ({ order: i + 1, resolver })) });
  const firma = sinCargo.map((resolver) => normalizeSignatureSigner(resolver));
  for (const parte of [...entrega, ...firma]) {
    assert.equal(parte.unitScopeType, null, `${parte.resolverType}: sin ámbito`);
    assert.equal(parte.unitId, null, `${parte.resolverType}: sin unidad`);
    assert.equal(parte.unitTypeId, null, `${parte.resolverType}: sin tipo de unidad`);
  }
  // Y el paso de firma, que copia a su firmante principal, tampoco lo rellena.
  const [paso] = normalizeSignatureSteps({ steps: [{ order: 1, signers: [{ type: "task_assignee" }] }] });
  assert.equal(paso.unitScopeType, null);

  // Por cargo, el ámbito se conserva con su columna.
  const [porCargo] = normalizeFillSteps({
    steps: [{ order: 1, resolver: { type: "cargo_in_scope", cargo_id: 4, unit_scope_type: "unit_exact", unit_id: 8 } }],
  });
  assert.equal(porCargo.unitScopeType, "unit_exact");
  assert.equal(porCargo.unitId, 8);
  const firmante = normalizeSignatureSigner({ type: "cargo_in_scope", cargo_id: 4, unit_scope_type: "unit_type", unit_type_id: 3 });
  assert.equal(firmante.unitScopeType, "unit_type");
  assert.equal(firmante.unitTypeId, 3);
});

test("buildStepResolver para persona específica solo lleva person_id", () => {
  const r = buildStepResolver({ resolver_type: "specific_person", person_id: "7" });
  assert.deepEqual(r, { type: "specific_person", selection_mode: "auto_one", person_id: 7 });
});

// --- resolveStepCargoId: id directo, o código/alias contra el catálogo -------

const cargoCodeMap = new Map([
  ["coordinador", 1],
  ["director", 4],
  ["responsable", 3],
]);

test("resolveStepCargoId prefiere el cargo_id directo", () => {
  assert.equal(resolveStepCargoId({ cargo_id: "9" }, "", cargoCodeMap), 9);
});

test("resolveStepCargoId resuelve por código contra el catálogo", () => {
  assert.equal(resolveStepCargoId({ cargo_code: "director" }, "", cargoCodeMap), 4);
});

test("resolveStepCargoId resuelve un alias antes de buscar en el catálogo", () => {
  // "director_escuela" es alias de "director" (CARGO_CODE_ALIASES).
  assert.equal(resolveStepCargoId({ cargo_code: "director_escuela" }, "", cargoCodeMap), 4);
  assert.equal(resolveStepCargoId({ cargo_code: "coordinador_carrera" }, "", cargoCodeMap), 1);
});

test("resolveStepCargoId devuelve null si el código no está en el catálogo", () => {
  assert.equal(resolveStepCargoId({ cargo_code: "inexistente" }, "", cargoCodeMap), null);
  assert.equal(resolveStepCargoId({}, "", cargoCodeMap), null);
});

// --- normalizeSignatureSigner: cómo un cargo se vuelve resoluble --------------

test("normalizeSignatureSigner resuelve el cargo requerido por alias", () => {
  const s = normalizeSignatureSigner(
    { type: "cargo_in_scope", cargo_code: "director_escuela" },
    { cargoCodeMap },
  );
  assert.equal(s.requiredCargoId, 4);
  assert.equal(s.resolverType, "cargo_in_scope");
});

test("normalizeSignatureSigner cae a valores seguros ante campos inválidos", () => {
  const s = normalizeSignatureSigner({ type: "loquesea", selection_mode: "xxx", unit_scope_type: "yyy" });
  assert.equal(s.resolverType, "cargo_in_scope");
  assert.equal(s.selectionMode, "auto_all");
  assert.equal(s.unitScopeType, "context_exact");
});

// --- normalizeSignatureSteps: los DESCARTES silenciosos ----------------------

test("normalizeSignatureSteps descarta el firmante por cargo sin cargo resoluble", () => {
  const wf = {
    steps: [
      { order: 1, signers: [{ type: "cargo_in_scope", cargo_code: "no-existe" }] },
    ],
  };
  // El único firmante no resuelve -> el paso se queda sin firmantes -> no se materializa.
  assert.deepEqual(normalizeSignatureSteps(wf, { cargoCodeMap }), []);
});

test("normalizeSignatureSteps conserva el paso si al menos un firmante resuelve", () => {
  const wf = {
    steps: [
      {
        order: 1,
        signers: [
          { type: "cargo_in_scope", cargo_code: "no-existe" },
          { type: "cargo_in_scope", cargo_code: "director" },
        ],
      },
    ],
  };
  const out = normalizeSignatureSteps(wf, { cargoCodeMap });
  assert.equal(out.length, 1);
  assert.equal(out[0].signers.length, 1, "solo sobrevive el firmante resoluble");
  assert.equal(out[0].signers[0].requiredCargoId, 4);
});

test("normalizeSignatureSteps ordena los pasos por order y espeja el firmante principal", () => {
  const wf = {
    steps: [
      { order: 2, signers: [{ type: "specific_person", person_id: 5 }] },
      { order: 1, signers: [{ type: "specific_person", person_id: 7 }] },
    ],
  };
  const out = normalizeSignatureSteps(wf);
  assert.deepEqual(out.map((s) => s.stepOrder), [1, 2]);
  assert.equal(out[0].assignedPersonId, 7, "las columnas del paso espejan el primer firmante");
});

test("normalizeSignatureSteps admite la meta antigua con un único resolver", () => {
  const wf = { steps: [{ order: 1, resolver: { type: "specific_person", person_id: 7 } }] };
  const out = normalizeSignatureSteps(wf);
  assert.equal(out.length, 1);
  assert.equal(out[0].signers[0].assignedPersonId, 7);
});

test("normalizeSignatureSteps normaliza un approval_mode inválido a 'and'", () => {
  const wf = { steps: [{ order: 1, approval_mode: "loquesea", signers: [{ type: "specific_person", person_id: 7 }] }] };
  assert.equal(normalizeSignatureSteps(wf)[0].approvalMode, "and");
});

// --- buildWorkflowsDocument: la ENTRADA del escritor directo ------------------
//
// Hasta el sub-paso 8 del §0.8 este objeto tenía dos consumidores —`buildWorkflowsYaml`, que lo
// serializaba al `meta.yaml`, y el escritor directo, que lo normaliza e inserta— y los tests de
// aquí fijaban la equivalencia entre los dos. Retirada la serialización, queda un solo consumidor y
// lo que hay que fijar es lo que el documento LLEVA, que es de donde salen las columnas.

test("buildWorkflowsDocument deriva can_reject del orden del paso", () => {
  const doc = buildWorkflowsDocument({
    fillWorkflow: { steps: [{ order: 1, name: "Entrega" }, { order: 2, name: "Revisión" }] },
  });
  // El primer paso nunca puede devolver (no hay paso anterior); el segundo sí.
  assert.equal(doc.workflows.fill.steps[0].can_reject, false);
  assert.equal(doc.workflows.fill.steps[1].can_reject, true);
});

test("buildWorkflowsDocument marca signatures.required solo si hay pasos de firma", () => {
  const sinFirmas = buildWorkflowsDocument({ signatureWorkflow: { required: true, steps: [] } });
  assert.equal(sinFirmas.workflows.signatures.required, false, "sin pasos, la firma no es requerida");
});

test("buildWorkflowsDocument conserva code y name del paso de entrega", () => {
  const doc = buildWorkflowsDocument({
    fillWorkflow: { steps: [{ order: 1, code: "entrega", name: "Entrega" }] },
  });

  assert.equal(doc.workflows.fill.steps[0].code, "entrega");
  assert.equal(doc.workflows.fill.steps[0].name, "Entrega");
});

test("normalizeFillSteps propaga code y name del paso de entrega", () => {
  // La regresión que esto evita: las columnas existían (sub-paso 1-bis) pero el normalizador las
  // descartaba, así que el nombre del paso solo vivía en el `meta.yaml` y la inversión lo perdía.
  const doc = buildWorkflowsDocument({
    fillWorkflow: { steps: [{ order: 1, code: "owner_fill", name: "Entrega del responsable" }] },
  });
  const [paso] = normalizeFillSteps(doc.workflows.fill);

  assert.equal(paso.code, "owner_fill");
  assert.equal(paso.name, "Entrega del responsable");
});

test("normalizeFillSteps deja code en null cuando el paso no lo trae", () => {
  // `buildWorkflowsDocument` solo emite `code` si el formulario lo mandó, pero SIEMPRE emite `name`
  // (con el relleno "Paso N"). Las columnas son NULLABLE justo por esto.
  const doc = buildWorkflowsDocument({ fillWorkflow: { steps: [{ order: 2 }] } });
  const [paso] = normalizeFillSteps(doc.workflows.fill);

  assert.equal(paso.code, null);
  assert.equal(paso.name, "Paso 2");
});

// --- El SLOT de firma: se asigna una vez y no se vuelve a mover (S7 del §0.4) -------------------
//
// EL TEST QUE MANDA es el primero: reordenar NO mueve el slot de un paso existente. Probado por
// mutación — devolviendo la acuñación a `firma_${order}`, ese test se pone rojo y con él los tres
// siguientes.
//
// La red es unitaria y no de caracterización a propósito: `buildWorkflowsDocument` es la función
// PURA donde se decide el slot, y por HTTP el mismo hecho exigiría autorar, releer y reguardar una
// plantilla entera para observar una columna que el contrato del editor ni siquiera publica.

const pasoFirma = (extra = {}) => ({ approval_mode: "and", signers: [{ resolver_type: "task_assignee" }], ...extra });

const slotsDe = (signatureWorkflow) =>
  buildWorkflowsDocument({ signatureWorkflow }).workflows.signatures.steps.map((step) => step.slot);

test("buildWorkflowsDocument: REORDENAR no mueve el slot de un paso que ya lo tenía", () => {
  // Los tres pasos vuelven del editor con su `code` (que es lo que el lector devuelve y el
  // formulario reenvía) y el usuario los invierte. El slot va con el PASO, no con la posición.
  const invertido = [
    pasoFirma({ order: 1, code: "firma_3", name: "Aprobado" }),
    pasoFirma({ order: 2, code: "firma_2", name: "Revisado" }),
    pasoFirma({ order: 3, code: "firma_1", name: "Elaborado" }),
  ];
  const doc = buildWorkflowsDocument({ signatureWorkflow: { required: true, steps: invertido } });

  assert.deepEqual(
    doc.workflows.signatures.steps.map((step) => [step.order, step.name, step.slot]),
    [[1, "Aprobado", "firma_3"], [2, "Revisado", "firma_2"], [3, "Elaborado", "firma_1"]],
    "el orden cambia; el slot de cada firmante NO"
  );
  // Y `code` sigue siendo el espejo del slot: es la única copia que el editor recibe de vuelta.
  assert.deepEqual(doc.workflows.signatures.steps.map((step) => step.code), ["firma_3", "firma_2", "firma_1"]);
});

test("buildWorkflowsDocument: un paso INTERCALADO no roba el slot de otro", () => {
  // El defecto medido contra la base: con `firma_${order}`, el paso nuevo en la posición 2 salía con
  // `slot = firma_2` — el mismo que ya tenía "Revisado", desplazado a la 3.
  const slots = slotsDe({
    required: true,
    steps: [
      pasoFirma({ order: 1, code: "firma_1" }),
      pasoFirma({ order: 2, name: "Nuevo intercalado" }),
      pasoFirma({ order: 3, code: "firma_2" }),
      pasoFirma({ order: 4, code: "firma_3" }),
    ],
  });

  assert.deepEqual(slots, ["firma_1", "firma_4", "firma_2", "firma_3"]);
  assert.equal(new Set(slots).size, slots.length, "ningún slot repetido");
});

test("buildWorkflowsDocument: sin slots previos acuña la MISMA secuencia de siempre", () => {
  // La compatibilidad que hace que ningún golden se mueva: una plantilla nueva, con los pasos tal y
  // como los crea el formulario (`order` y nada más), sigue dando firma_1, firma_2, firma_3.
  assert.deepEqual(
    slotsDe({ required: true, steps: [pasoFirma({ order: 1 }), pasoFirma({ order: 2 }), pasoFirma({ order: 3 })] }),
    ["firma_1", "firma_2", "firma_3"]
  );
});

test("buildWorkflowsDocument: la acuñación NO depende del `order`, sino de lo reclamado", () => {
  // Un solo paso nuevo en la posición 7 no se llama `firma_7`: se llama con el primer nombre libre.
  // Es la diferencia exacta entre "el slot es la posición" y "el slot es la identidad".
  assert.deepEqual(slotsDe({ required: true, steps: [pasoFirma({ order: 7 })] }), ["firma_1"]);
});

// --- collectAuthoredWorkflowIssues -------------------------------------------------------------
// 216 líneas de validación que decidían si se puede guardar un flujo autorado y NO tenían un solo
// test. Es la puerta de todo el editor de flujos: un falso "válido" deja pasos que no resolverán
// nunca, y un falso "inválido" bloquea al usuario sin motivo. Estos tests son su red antes de
// partir la función.

const collect = (overrides = {}) =>
  collectAuthoredWorkflowIssues({
    fillWorkflow: null,
    signatureWorkflow: null,
    ...overrides,
  });

const fillStep = (extra = {}) => ({ order: 1, resolver_type: "task_assignee", ...extra });

test("collectAuthoredWorkflowIssues: sin flujos no hay nada que objetar", () => {
  assert.deepEqual(collect(), { errors: [], warnings: [] });
  assert.deepEqual(collect({ fillWorkflow: { steps: [] } }), { errors: [], warnings: [] });
});

test("collectAuthoredWorkflowIssues: el orden debe ser entero >= 1 y sin repetir", () => {
  const sinOrden = collect({ fillWorkflow: { steps: [fillStep({ order: 0 })] } });
  assert.match(sinOrden.errors[0], /el orden debe ser un entero/);

  const duplicado = collect({
    fillWorkflow: { steps: [fillStep({ order: 1 }), fillStep({ order: 1 })] },
  });
  assert.match(duplicado.errors[0], /orden duplicado \(1\)/);
});

test("collectAuthoredWorkflowIssues: el tipo de responsable depende del ámbito de la plantilla", () => {
  const steps = [fillStep({ resolver_type: "specific_person", person_id: 1 })];
  // `specific_person` solo existe en plantillas personal.
  const oficial = collect({ fillWorkflow: { steps }, propiedad: "institucional" });
  assert.match(oficial.errors[0], /responsable no permitido/);
  assert.match(oficial.errors[0], /"Responsable del entregable", "Por cargo" o "La jefatura de una unidad superior"/);

  const personal = collect({
    fillWorkflow: { steps },
    propiedad: "personal",
    referenceIds: { personIds: new Set([1]) },
  });
  assert.deepEqual(personal.errors, []);
});

test("collectAuthoredWorkflowIssues: el ámbito de unidad también depende del tipo de plantilla", () => {
  const steps = [fillStep({ resolver_type: "cargo_in_scope", cargo_id: 7, unit_scope_type: "unit_type", unit_type_id: 3 })];
  // `unit_type` vale en institucional pero no en personal.
  assert.deepEqual(
    collect({ fillWorkflow: { steps }, propiedad: "institucional", referenceIds: { unitTypeIds: new Set([3]) } }).errors,
    []
  );
  const personal = collect({ fillWorkflow: { steps }, propiedad: "personal" });
  assert.match(personal.errors[0], /ámbito no permitido/);
});

test("collectAuthoredWorkflowIssues: valida que las referencias existan, pero solo si se le dio el catálogo", () => {
  const steps = [fillStep({ resolver_type: "specific_person", person_id: 99 })];
  const base = { fillWorkflow: { steps }, propiedad: "personal" };

  // Con catálogo poblado y la persona fuera: error.
  const conCatalogo = collect({ ...base, referenceIds: { personIds: new Set([1, 2]) } });
  assert.match(conCatalogo.errors[0], /la persona seleccionada \(99\) no existe/);

  // Sin catálogo (no se pudo cargar) NO se inventa el error: las FKs son el backstop.
  assert.deepEqual(collect(base).errors, []);

  // Y sin persona seleccionada, el error es de campo obligatorio.
  const sinPersona = collect({
    fillWorkflow: { steps: [fillStep({ resolver_type: "specific_person" })] },
    propiedad: "personal",
  });
  assert.match(sinPersona.errors[0], /requiere seleccionar una persona/);
});

test("collectAuthoredWorkflowIssues: el ámbito de contexto no resuelve si el proceso no tiene reglas", () => {
  const steps = [fillStep({ resolver_type: "cargo_in_scope", cargo_id: 7, unit_scope_type: "context_exact" })];
  const sinReglas = collect({ fillWorkflow: { steps }, processScope: { has_rules: false } });
  assert.match(sinReglas.errors[0], /no tiene reglas objetivo/);

  assert.deepEqual(collect({ fillWorkflow: { steps }, processScope: { has_rules: true } }).errors, []);
});

test("collectAuthoredWorkflowIssues: un cargo sin puesto hoy es AVISO, no error (late-binding)", () => {
  const steps = [fillStep({ resolver_type: "cargo_in_scope", cargo_id: 7, unit_scope_type: "context_exact" })];
  const resultado = collect({
    fillWorkflow: { steps },
    processScope: { has_rules: true },
    resolvableCargoIds: { ctx: new Set([1, 2]) },
  });
  // Clave: NO bloquea el guardado. El ocupante se enlaza después.
  assert.deepEqual(resultado.errors, []);
  assert.match(resultado.warnings[0], /quedará pendiente y se resolverá/);
});

test("collectAuthoredWorkflowIssues: la unidad específica exige unidad y que exista", () => {
  const sinUnidad = collect({
    fillWorkflow: { steps: [fillStep({ resolver_type: "cargo_in_scope", cargo_id: 7, unit_scope_type: "unit_exact" })] },
  });
  assert.match(sinUnidad.errors[0], /requiere seleccionar una unidad/);

  const unidadInexistente = collect({
    fillWorkflow: { steps: [fillStep({ resolver_type: "cargo_in_scope", cargo_id: 7, unit_scope_type: "unit_exact", unit_id: 42 })] },
    referenceIds: { unitIds: new Set([8]) },
  });
  assert.match(unidadInexistente.errors[0], /la unidad seleccionada \(42\) no existe/);
});

test("collectAuthoredWorkflowIssues: en entrega solo valen los modos de selección automáticos", () => {
  const manual = collect({ fillWorkflow: { steps: [fillStep({ selection_mode: "manual" })] } });
  assert.match(manual.errors[0], /modo no permitido en entrega/);
  assert.deepEqual(collect({ fillWorkflow: { steps: [fillStep({ selection_mode: "auto_all" })] } }).errors, []);
});

test("collectAuthoredWorkflowIssues: firma valida el modo de aprobación y cada firmante", () => {
  const modoMalo = collect({
    signatureWorkflow: { steps: [{ order: 1, approval_mode: "quizas", resolver_type: "cargo_in_scope", cargo_id: 7 }] },
    processScope: { has_rules: true },
  });
  assert.match(modoMalo.errors[0], /modo de aprobación inválido \(quizas\)/);

  // Multi-firmante: cada firmante se valida y el mensaje lo identifica.
  const multi = collect({
    signatureWorkflow: {
      steps: [{
        order: 1,
        approval_mode: "and",
        signers: [
          { resolver_type: "cargo_in_scope", cargo_id: 7, unit_scope_type: "context_exact" },
          { resolver_type: "specific_person", person_id: 5 },
        ],
      }],
    },
    processScope: { has_rules: true },
    propiedad: "institucional",
  });
  assert.equal(multi.errors.length, 1, JSON.stringify(multi));
  assert.match(multi.errors[0], /firmante 2: firmante no permitido/);
});

test("collectAuthoredWorkflowIssues: dos pasos de firma NO pueden declarar el mismo slot", () => {
  // La otra mitad del S7. La acuñación ya no puede producir un duplicado, así que este solo llega si
  // el cliente manda dos pasos con el mismo `code`. Se rechaza en autoría para que el usuario lea un
  // error y no la violación de `uq_signature_flow_steps_slot` que PostgreSQL le devolvería después.
  const firmante = { resolver_type: "task_assignee" };
  const duplicado = collect({
    signatureWorkflow: {
      steps: [
        { order: 1, approval_mode: "and", code: "firma_2", signers: [firmante] },
        { order: 2, approval_mode: "and", code: "firma_2", signers: [firmante] },
      ],
    },
  });
  assert.equal(duplicado.errors.length, 1, JSON.stringify(duplicado));
  assert.match(duplicado.errors[0], /slot duplicado \(firma_2\)/);

  // Y los pasos SIN slot declarado no colisionan entre sí: se lo acuña `buildWorkflowsDocument`.
  const sinSlot = collect({
    signatureWorkflow: {
      steps: [
        { order: 1, approval_mode: "and", signers: [firmante] },
        { order: 2, approval_mode: "and", signers: [firmante] },
      ],
    },
  });
  assert.deepEqual(sinSlot.errors, []);
});

test("collectAuthoredWorkflowIssues: acepta el responsable anidado además del plano", () => {
  // El formulario web manda los campos planos; la forma anidada se admite por robustez.
  const anidado = collect({
    fillWorkflow: { steps: [{ order: 1, resolver: { type: "specific_person", person_id: 99 } }] },
    propiedad: "personal",
    referenceIds: { personIds: new Set([1]) },
  });
  assert.match(anidado.errors[0], /la persona seleccionada \(99\) no existe/);
});

// --- La jefatura de la unidad N niveles arriba (D-19, F25.P5.T5) --------------------------------

test("buildStepResolver para la jefatura superior lleva relacion y niveles, y nada mas", () => {
  // El formulario puede traer restos de una eleccion anterior (cargo, unidad, tipo): no se emiten,
  // porque la base rechaza la fila que los mezcle con la subida.
  const r = buildStepResolver({
    resolver_type: "ancestor_unit_head", relation_type_id: "1", niveles: "2",
    cargo_id: 7, unit_id: 8, unit_type_id: 4, unit_scope_type: "unit_exact", person_id: 3,
  });
  assert.deepEqual(r, { type: "ancestor_unit_head", selection_mode: "auto_one", relation_type_id: 1, niveles: 2 });
  // Y al reves: otro resolutor no arrastra los campos de la subida.
  const cargo = buildStepResolver({ resolver_type: "cargo_in_scope", cargo_id: 7, relation_type_id: 1, niveles: 2 });
  assert.equal(Object.hasOwn(cargo, "relation_type_id"), false);
  assert.equal(Object.hasOwn(cargo, "niveles"), false);
});

test("la jefatura superior pasa del formulario a la fila normalizada, en entrega y en firma", () => {
  const paso = { order: 1, resolver_type: "ancestor_unit_head", relation_type_id: 1, niveles: 2 };
  const doc = buildWorkflowsDocument({
    fillWorkflow: { steps: [paso] },
    signatureWorkflow: { required: true, steps: [{ order: 1, signers: [{ ...paso, niveles: 1 }] }] },
  });
  const [entrega] = normalizeFillSteps(doc.workflows.fill);
  assert.equal(entrega.resolverType, "ancestor_unit_head");
  assert.equal(entrega.relationTypeId, 1);
  assert.equal(entrega.niveles, 2);
  assert.equal(entrega.cargoId, null);

  const [firma] = normalizeSignatureSteps(doc.workflows.signatures);
  assert.equal(firma.signers.length, 1, "un firmante sin cargo no se descarta si no es por cargo");
  assert.equal(firma.signers[0].resolverType, "ancestor_unit_head");
  assert.equal(firma.signers[0].relationTypeId, 1);
  assert.equal(firma.signers[0].niveles, 1);
});

test("collectAuthoredWorkflowIssues: la jefatura superior es de plantilla institucional, y va completa", () => {
  const referenceIds = { relationTypeIds: new Set([1]) };
  const paso = (extra = {}) => fillStep({ resolver_type: "ancestor_unit_head", relation_type_id: 1, niveles: 1, ...extra });

  // Legal en institucional, en entrega y como firmante.
  assert.deepEqual(collect({ fillWorkflow: { steps: [paso()] }, referenceIds }).errors, []);
  assert.deepEqual(
    collect({ signatureWorkflow: { steps: [{ order: 1, signers: [paso({ niveles: 10 })] }] }, referenceIds }).errors,
    []
  );

  // No en la personal: ni en entrega ni en firma.
  const personal = collect({ fillWorkflow: { steps: [paso()] }, propiedad: "personal", referenceIds });
  assert.match(personal.errors[0], /responsable no permitido/);
  const personalFirma = collect({
    signatureWorkflow: { steps: [{ order: 1, signers: [paso()] }] }, propiedad: "personal", referenceIds,
  });
  assert.match(personalFirma.errors[0], /firmante no permitido/);

  // Sin tipo de relacion, o con uno que no existe.
  assert.match(
    collect({ fillWorkflow: { steps: [paso({ relation_type_id: null })] }, referenceIds }).errors[0],
    /requiere seleccionar el tipo de relación/
  );
  assert.match(
    collect({ fillWorkflow: { steps: [paso({ relation_type_id: 99 })] }, referenceIds }).errors[0],
    /tipo de relación seleccionado \(99\) no existe/
  );

  // Niveles fuera de rango: 0, 11, sin valor y no entero.
  for (const niveles of [0, 11, null, 1.5, "abc"]) {
    const { errors } = collect({ fillWorkflow: { steps: [paso({ niveles })] }, referenceIds });
    assert.match(errors[0], /entero entre 1 y 10/, `niveles=${niveles}`);
  }
});
