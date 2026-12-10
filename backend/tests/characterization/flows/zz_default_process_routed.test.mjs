// Characterization: EL PROCESO POR DEFECTO DE PUNTA A PUNTA — crear un entregable `routed` y
// comprobar que el flujo que se materializa es EL QUE EL USUARIO DEFINIÓ AL ENVIAR.
//
// Por qué existe (sub-paso 7 de `docs/planes/plan-maestro-2026-08.md` §0.8). El sub-paso 7 borró
// `BASE_META_YAML`, el `meta.yaml` escrito a mano dentro del bootstrap. Su criterio de cierre era
// que el `count(*)` de flujos colgados del vínculo del Proceso por defecto pasara de 1 a 0 — y lo
// hizo: la clave `vinculo_competidor` se quedó en `[]`, y ninguna otra de este fichero se movió.
// Esa clave **ya no existe**: la fase 2 del frente 24 borró la columna que vigilaba (ver más abajo).
// **El riesgo de ese paso era romper el Proceso por defecto**, y esta prueba es la que lo recorre
// entero; sigue siendo la red que protege el desmontaje del sub-paso 8.
//
// EL PROCESO POR DEFECTO ES EL PARAGUAS DE LO QUE NO PERTENECE A NINGÚN PROCESO: cualquier persona,
// en cualquier momento, crea ahí una tarea ad-hoc («haz el informe de este evento»). Su vínculo es
// `item_mode = 'routed'`, y eso significa exactamente una cosa: **el flujo NO está predefinido — el
// usuario lo define al enviar** (`CLAUDE.md` §«Modos de emisión», `docs/arquitecturas/modelo-emision-entregables.md`).
//
// ⚠️ ESTO NO DUPLICA `zzzzzz_flow_steps_db`. Aquel flow FOTOGRAFÍA en sus claves `runtime_*` el
// flujo que la FIXTURE dejó sembrado (lo crea `setup/seed_execution.mjs` antes de que corra nadie):
// es un grupo de control estático. Este EJERCITA el camino de usuario —dos POST reales, con dos
// flujos distintos que nadie ha visto antes— y comprueba que lo que llega a la base es lo que se
// pidió. Uno mira una foto vieja; el otro dispara la cámara.
//
// ⚠️ EL NOMBRE NO ES DECORATIVO, Y NO ES «AL FINAL» COMO LOS OTROS TRES QUE ESCRIBEN. Los flows
// corren en orden alfabético con `--test-concurrency=1`, así que el prefijo elige la ventana, y esta
// prueba tiene ventana por LOS DOS LADOS:
//
//   · **Techo (por qué no antes):** escribe mucho. Un solo POST toca OCHO tablas (tasks,
//     task_items, las cuatro de flujo de runtime, documents, document_versions, document_fill_flows,
//     fill_requests). Va detrás de todo lo que fotografía la fixture entera —`admin_crud`,
//     `execution`, `tasks`, `user_workspace`—, que es lo que le da la `zz_`.
//
//   · **Suelo — YA NO, y conviene saber por qué lo hubo.** `zz_template_lifecycle` ejecuta el UPDATE
//     GUIADO del Proceso por defecto: clona la configuración v1.0.0 en una v1.1.0, la activa y JUBILA
//     la anterior. Y `cloneProcessDefinitionChildren` copiaba del vínculo solo `edicion_id`
//     y `sort_order`, así que **`item_mode` no viajaba y la columna caía a su `DEFAULT 'single'`**:
//     a partir de ese flow la configuración ACTIVA del Proceso por defecto no tenía ya ningún vínculo
//     `routed`, el modo derivado respondía «Este entregable es de instancia única: no admite réplicas
//     ni envíos» y el camino que esta prueba existe para cubrir dejaba de ser alcanzable. **Corregido:
//     el clon conserva `item_mode`** (`processDefinitionVersion.js`, con unitarios propios en
//     `processDefinitionVersion.test.js`). El golden que lo demuestra es
//     `flow_steps_db :: plantilla_entrega`, donde la configuración clonada (`edicion_de_proceso_id: 5`)
//     pasó de `single` a `routed`. **No muevas este fichero de sitio igualmente**: renombrarlo cambia
//     las claves de sus goldens, y el techo de abajo sigue mandando.
//
// La ventana es `user_workspace` < **ESTE** < `zz_task_generation` < `zz_template_lifecycle`
// ('d' < 'ta' < 'te'), y sirve porque los dos `zz_*` siguientes no leen nada de lo que esta prueba
// escribe: lanzan la definición sin periodo, y un lanzamiento sólo mira las tareas que tienen
// corrida — el encargo libre tampoco tiene periodo, pero no tiene corrida (D-52, D-58).
//
// Es autolimpiante: `cleanupGeneralTaskGraphByItemTitlePrefix` borra el grafo completo en el
// `after`, y también en el `before` por si una corrida anterior murió a medias. Por eso los flows
// que corren DESPUÉS —incluido `zzzzzz_flow_steps_db`, que fotografía TODOS los flujos de runtime
// sin filtrar por entregable— no ven ni una fila de esta prueba.
//
// ⚠️ El `item_mode` que se perdía al clonar era un DEFECTO de producción, no un detalle del arnés:
// actualizar un proceso convertía en `single` todos sus entregables `routed` y `replicated`, en
// silencio. Ya está arreglado (ver el «Suelo» de arriba). Lo que el arreglo NO hace es reparar las
// filas que ya se convirtieron en una instalación existente; en dev da igual, porque
// `test:char:run` resetea y re-siembra la fixture entera antes de cada tanda.
//
// EL ORÁCULO ES LA BASE, y aquí no hay alternativa: la respuesta del endpoint es una lista de ids.
// La propiedad que define el modo `routed` —de QUÉ cuelga el flujo materializado— no la expone
// ninguna ruta. Es la segunda excepción declarada en `lib/db.mjs`.
//
// LAS CUATRO PROPIEDADES QUE SE FIJAN, y por qué esas:
//
//   1. **El flujo cuelga del ENTREGABLE.** `task_item_id` relleno y `edicion_id` en NULL.
//      Es LA definición de `routed`: un flujo que colgara de la edición sería `single`.
//      Aquí decía que `vinculo_id` iba relleno TAMBIÉN —la fila llevaba dos portadores porque el
//      segundo AFINABA al primero—, y la fase 2 del frente 24 **borró esa columna**: un routed
//      cuelga del entregable y de nada más, y el `CHECK` `ck_fill_flow_templates_un_portador` exige
//      exactamente un portador. La resolución sigue siendo por PRIORIDAD y no por «qué columna está
//      rellena», pero ahora son DOS escalones, no tres.
//
//   2. **Los pasos son los que el usuario mandó, en su orden.** No basta con que exista un flujo:
//      tiene que ser ESE. Se comparan persona a persona contra lo enviado, que es más fuerte que el
//      golden — un golden congela lo que hay, esto exige que sea lo que se pidió.
//
//   3. **El documento se gobierna por el flujo de runtime.** Era la propiedad que el sub-paso 7
//      ponía en riesgo: el vínculo del Proceso por defecto llevaba un flujo sembrado por el sync
//      desde `BASE_META_YAML`, con un paso `document_owner`. Si el escalonado hubiera fallado, las
//      solicitudes de llenado habrían ido al dueño en vez de a quien eligió el usuario.
//      La mitad NEGATIVA de esta comprobación —«y NO por el del vínculo»— se retiró en la fase 2 del
//      frente 24, y no por quedarse vacua: **el rival ya no puede existir**. Sin columna
//      `vinculo_id` no hay dónde escribirlo, así que lo que antes vigilaba una lista de rivales lo
//      garantiza hoy el esquema. Queda la positiva, que es la que afirma algo.
//
//   4. **El estado en que queda el entregable.** Qué documento y qué versión se crean y con qué
//      estado, más las solicitudes de llenado que se abren. Es el resultado observable del camino
//      entero; si el sub-paso 7 dejara el entregable sin flujo, el documento no llegaría a
//      «Pendiente de llenado» y no habría ni una solicitud, y eso se ve aquí antes que en ningún
//      otro sitio.
//
// LOS DOS ORÍGENES DEL ENCARGO SE CUBREN. Desde F36.P4.T1 (D-50) son UN solo camino de
// `GeneralTaskService` (`encargar`), y lo único que cambia es de qué tarea cuelga:
//   · «free»    — sin `source_task_id`: crea la TAREA en el Proceso por defecto (periodo Permanente).
//   · «derived» — con `source_task_id`: cuelga de una tarea que YA existe, y aquí con el papel de un
//     vínculo de recorrido libre de su proceso.
// Los nombres «free» y «derived» quedan en los títulos de los casos y en las claves de los goldens;
// el campo `mode` ya no viaja. El segundo se cuelga de la tarea que crea el primero, así que el
// orden de los casos es una dependencia real, no una preferencia.
//
// SOBRE EL ENMASCARADO. Se enmascaran los ids ESTRUCTURALES (los de fila y los que cuelgan una fila
// de otra), porque su valor depende de qué secuencias movieron los flows anteriores. Los ids con
// significado de NEGOCIO no: `assigned_person_id`,
// `created_by_person_id`, `responsible_position_id`, `origin_unit_id`, `unit_id`, `cargo_id` y los
// del JSONB `signers` **son el «quién»**, y el «quién» es justo lo que este camino promete respetar.
// `start_date`/`end_date` SÍ se enmascaran: la tarea libre los pone a la fecha de hoy
// (`GeneralTaskService.js:403`) y sin enmascarar el golden caducaría a medianoche.

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { get, post } from "../lib/http.mjs";
import { tokenFor } from "../lib/auth.mjs";
import { normalize, snapshotShape } from "../lib/normalize.mjs";
import { matchSnapshot } from "../lib/snapshot.mjs";
import { waitForReady } from "../lib/readiness.mjs";
import { query, cleanupGeneralTaskGraphByItemTitlePrefix, closeDb } from "../lib/db.mjs";
import { FIXTURE } from "../config.mjs";

const SUITE = "default_process_routed";

const { adminPersonId: ADMIN, gestorPersonId: GESTOR, usuarioPersonId: USUARIO } = FIXTURE;
const { unitId: UNIT_ID, definitionId: DEFINITION_ID } = FIXTURE;

// Prefijo común de los dos entregables. Es la llave del teardown: por el título se sube a la tarea
// y se borra el grafo entero, sin recordar ningún id.
const PREFIX = "zz char routed";
const FREE_TITLE = `${PREFIX} libre`;
const FREE_DESCRIPTION = "Entregable ad-hoc con flujo definido al enviar.";
const DERIVED_TITLE = `${PREFIX} derivado`;

const MASK_OPTS = {
  maskIdKeys: true,
  extraMask: ["start_date", "end_date"],
  keep: [
    "edicion_de_proceso_id",
    "definition_id",
    "assigned_person_id",
    "created_by_person_id",
    "recipient_person_id",
    "responsible_position_id",
    "target_unit_id",
    "origin_unit_id",
    "unit_id",
    "unit_type_id",
    "relation_type_id",
    "cargo_id",
    "position_id",
    "required_cargo_id",
    // El JSONB `signers`, que lleva el «quién» DENTRO. `materializeRuntimeFlowForTaskItem`
    // (`generation/documents.js:288`) lo serializa en snake_case.
    "person_id",
  ],
};

// --- Lectura del oráculo -------------------------------------------------------------------------

// ── LA RECETA DE RUNTIME, EN UNA PAREJA DE TABLAS (frente 24, fase 4, paso 4) ───────────────────
//
// Aqui habia dos lectores de cabecera+pasos con dos juegos de columnas distintos. Hoy un «flujo» de
// runtime es una LISTA DE PASOS con sus participantes: no hay cabecera que leer, porque el paso
// lleva su propio origen.
const PASO_COLUMNAS = `
  p.id, p.accion, p.edicion_id, p.task_item_id, p.orden, p.code, p.nombre`;
const PARTICIPANTE_COLUMNAS = `
  pa.id, pa.orden, pa.resolver_type, pa.persona_id, pa.cargo_id,
  pa.unit_scope_type, pa.unit_id, pa.slot`;

async function readRuntimeReceta(taskItemId, accion) {
  const pasos = await query(
    `SELECT ${PASO_COLUMNAS} FROM pasos_declarados p
      WHERE p.task_item_id = $1 AND p.accion = $2::text
      ORDER BY p.orden, p.id`,
    [taskItemId, accion],
  );
  const salida = [];
  for (const paso of pasos) {
    const participantes = await query(
      `SELECT ${PARTICIPANTE_COLUMNAS} FROM participantes_declarados pa
        WHERE pa.paso_id = $1 ORDER BY pa.orden, pa.id`,
      [paso.id],
    );
    salida.push({ ...paso, participantes });
  }
  return salida;
}

const readRuntimeFillFlow = (taskItemId) => readRuntimeReceta(taskItemId, "entrega");
const readRuntimeSignatureFlow = (taskItemId) => readRuntimeReceta(taskItemId, "firma");

// El entregable tal como queda: la fila del `task_item`, su documento, su versión, la instancia de
// flujo de llenado y las solicitudes abiertas. Es el «estado resultante» del punto 4.
async function readEntregable(taskItemId) {
  // `edicion_id` sale del VINCULO desde el 2026-10-04 (frente 23, F2.1): `task_items` ya
  // no guarda su copia. Se proyecta con el MISMO nombre para que el golden no se mueva — y que no
  // se mueva es justo la prueba de que la columna era una copia.
  const [item] = await query(
    `SELECT ti.id, ti.task_id, ti.vinculo_id, pdt.edicion_id,
            ti.origen, ti.title,
            ti.sort_order, ti.created_by_person_id, ti.source_task_item_id, ti.target_unit_id,
            ti.responsible_position_id, ti.assigned_person_id, ti.document_status, ti.origin_unit_id,
            ti.start_date, ti.end_date, ti.user_started_at
       FROM task_items ti
       LEFT JOIN vinculos pdt ON pdt.id = ti.vinculo_id
      WHERE ti.id = $1`,
    [taskItemId],
  );
  // `documents` DESAPARECIO (2026-08-23): era una cascara 1:1 sobre el entregable sin ni una
  // columna propia, y las versiones cuelgan ya directamente de el. Se conserva la forma
  // `{ document: ... }` del resultado —lo leen media docena de asserts— con el propio entregable
  // haciendo de documento, que es exactamente lo que el modelo dice ahora.
  const document = item ? { id: item.id, task_item_id: item.id } : null;
  const versions = document
    ? await query(
        `SELECT id, task_item_id, version, version_minor, version_label, edicion_id, payload_object_path, working_file_path,
                final_file_path, format, status
           FROM document_versions WHERE task_item_id = $1 ORDER BY version, id`,
        [document.id],
      )
    : [];
  const versionIds = versions.map((row) => row.id);
  const fillFlows = versionIds.length
    ? await query(
        `SELECT id, document_version_id, estado AS status, paso_actual AS current_step_order
           FROM recorridos WHERE document_version_id = ANY($1::int[]) AND accion = 'entrega' ORDER BY id`,
        [versionIds],
      )
    : [];
  const requests = fillFlows.length
    ? await query(
        `SELECT tu.id, tu.recorrido_id AS recorrido_id, tu.participante_id,
                tu.persona_id AS assigned_person_id, tu.estado AS status, tu.manual AS is_manual,
                p.orden AS step_order
           FROM turnos tu
           INNER JOIN participantes_declarados pa ON pa.id = tu.participante_id
           INNER JOIN pasos_declarados p ON p.id = pa.paso_id
          WHERE tu.recorrido_id = ANY($1::int[])
          ORDER BY p.orden, tu.id`,
        [fillFlows.map((row) => row.id)],
      )
    : [];
  return { task_item: item ?? null, document: document ?? null, versions, fill_flows: fillFlows, fill_requests: requests };
}

// El título genérico `Documento <id>` lleva DENTRO un autoincremental, así que no puede ir crudo al
// golden: su valor depende de cuántos entregables crearon los flows anteriores, no del
// comportamiento. Se colapsa aquí, justo antes de fotografiar, y la forma del título —genérico o
// no— se comprueba aparte con una aserción, que es donde ese hecho SÍ significa algo.
const TITULO_GENERICO = /^Documento \d+$/;
// `sinAutoincrementalEnElTitulo` VIVIO AQUI hasta el 2026-08-23. Normalizaba el «Documento <id>»
// con el que nacia el documento de una tarea LIBRE, porque el id es autoincremental y el golden
// habria caducado en cuanto otro flow moviera la secuencia. Con `documents` retirada no hay titulo
// de documento que normalizar: el titulo es el del ENTREGABLE, y ese lo pone quien lo crea.
const sinAutoincrementalEnElTitulo = (resultado) => resultado;

// EL COMPETIDOR YA NO PUEDE EXISTIR, y por eso aquí no se lee nada. Hubo una función
// `readVinculoCompetidor` y un golden `vinculo_competidor` que fotografiaban los recorridos colgados
// del vínculo del Proceso por defecto: el sub-paso 7 los dejó a cero y esto vigilaba que siguieran a
// cero. La fase 2 del frente 24 borró la columna `vinculo_id` de las dos cabeceras, así que el rival
// no está a cero por vigilancia sino por construcción: **ya no hay dónde escribirlo**, y el `CHECK`
// `ck_fill_flow_templates_un_portador` lo remata exigiendo exactamente un portador. Un golden que
// afirma `[]` sobre una columna que no existe no vigila nada; lo que vigila ahora es el esquema.

// --- Aserciones compartidas por los dos modos -----------------------------------------------------

// Punto 1: la propiedad que DEFINE `routed`. Se comprueba sobre la fila CRUDA, antes de normalizar:
// `normalize` enmascara las claves de id **aunque valgan null**, así que en el golden no se
// distingue un `edicion_id` vacío de uno relleno.
// ⚠️ SE COMPRUEBA SOBRE CADA PASO, no sobre una cabecera. Desde el paso 4 de la fase 4 no hay
// cabecera: el ORIGEN lo lleva el paso, con un `CHECK` que exige exactamente uno de los dos. Así que
// lo que antes era una fila que mirar son ahora N, y la propiedad se comprueba en todas. La
// aserción de `is_active` se fue con la cabecera: vaciar un lado hoy BORRA sus pasos.
const cuelgaDelEntregable = (pasos, { taskItemId }, lado) => {
  assert.ok(pasos?.length, `${lado}: el envío routed debe materializar una receta`);
  for (const paso of pasos) {
    assert.equal(Number(paso.task_item_id), Number(taskItemId), `${lado}: el paso cuelga del ENTREGABLE`);
    assert.equal(paso.edicion_id, null, `${lado}: y NO de la plantilla — eso sería 'single'`);
    assert.ok(
      !("vinculo_id" in paso),
      `${lado}: el portador por vínculo ya no existe — un routed cuelga del entregable y de nada más`,
    );
  }
};

// Punto 2: los pasos son los que se mandaron, en su orden, y cada uno con UN participante —el
// constructor de entrega es una lista plana de personas y cada una es un paso—.
//
// ⚠️ AQUI SE COMPROBABA `can_reject`, que el escritor DERIVABA del orden (`order > 1`). La columna se
// retiró en el paso 4 de la fase 4: la escribían tres sitios, no la leía nadie, y había TRES reglas
// distintas para la misma idea —la columna, el guard (que no mira ni el orden ni la columna) y el
// frontend (que decide por `resolver_type`)—. El modo `free` sigue mandando DOS pasos: ahora lo que
// demuestran es el orden.
const pasosDeEntregaSegunLoEnviado = (pasos, personIds, lado) => {
  assert.equal(pasos.length, personIds.length, `${lado}: un paso por persona enviada`);
  pasos.forEach((paso, index) => {
    assert.equal(Number(paso.orden), index + 1, `${lado}: los pasos conservan el orden enviado`);
    assert.equal(paso.participantes.length, 1, `${lado}: un paso de entrega pide a UNA persona`);
    const parte = paso.participantes[0];
    assert.equal(parte.resolver_type, "specific_person", `${lado}: persona concreta, elegida al enviar`);
    assert.equal(Number(parte.persona_id), personIds[index], `${lado}: el paso ${index + 1} es de quien se eligió`);
    assert.equal(parte.slot, null, `${lado}: un paso de entrega no tiene hueco en el papel`);
  });
};

// Una persona concreta no tiene ámbito: no busca un cargo en ningún sitio (F25.P5.T7). Antes el
// escritor dejaba un relleno, `unit_exact` en entrega y `context_exact` en firma.
const personaConcretaSinAmbito = (pasos, lado) => {
  const partes = pasos.flatMap((paso) => paso.participantes);
  assert.ok(partes.length, `${lado}: hay participantes que mirar`);
  for (const parte of partes) {
    assert.equal(parte.resolver_type, "specific_person", `${lado}: persona concreta`);
    assert.equal(parte.unit_scope_type, null, `${lado}: sin ámbito`);
    assert.equal(parte.unit_id, null, `${lado}: sin unidad`);
  }
};

// Punto 3: el documento se gobierna por el flujo de RUNTIME, no por el del vínculo. Es la propiedad
// que el sub-paso 7 puede romper sin que se caiga nada más, y se comprueba en las dos direcciones.
const gobiernaElFlujoDeRuntime = (estado, flow, lado) => {
  assert.equal(estado.fill_flows.length, 1, `${lado}: un recorrido de entrega`);
  // ⚠️ EL RECORRIDO YA NO APUNTA A UNA CABECERA, y por eso esto cambio de forma en la fase 4 del
  // frente 24: antes se comparaba `document_fill_flows.fill_flow_template_id` con la cabecera que
  // el usuario definio. Sin cabecera, lo que demuestra lo mismo --y mejor-- es que los TURNOS
  // cuelguen de participantes cuyo paso tiene por origen ESTE entregable: si se gobernara por la
  // receta de la edicion, el origen seria otro.
  assert.ok(estado.fill_requests.length, `${lado}: el recorrido tiene turnos`);
  assert.ok(
    estado.fill_requests.every((t) => Number(t.recorrido_id) === Number(estado.fill_flows[0].id)),
    `${lado}: todos los turnos son de ese recorrido`,
  );
};

// Y su consecuencia visible: a quién se le pide llenar. Si el escalonado fallara, la solicitud iría
// al `document_owner` del flujo del vínculo, que es UNA sola y para el dueño del documento.
const solicitudesParaQuienSeEligio = (estado, personIds, lado) => {
  assert.deepEqual(
    estado.fill_requests.map((row) => Number(row.assigned_person_id)),
    personIds,
    `${lado}: las solicitudes de llenado son para las personas elegidas, en su orden`,
  );
  for (const row of estado.fill_requests) {
    assert.equal(Number(row.is_manual), 0, `${lado}: resueltas, no pendientes de asignar a mano`);
  }
};

// --- Ciclo de vida --------------------------------------------------------------------------------

const estado = { freeTaskId: null, freeItemId: null, derivedItemId: null };

before(async () => {
  await waitForReady();
  await cleanupGeneralTaskGraphByItemTitlePrefix(PREFIX);
});

after(async () => {
  await cleanupGeneralTaskGraphByItemTitlePrefix(PREFIX);
  await closeDb();
});

// --- 0) El vínculo routed del Proceso por defecto -------------------------------------------------

// Hasta el 2026-12-10 el Proceso por defecto ofrecía aquí su vínculo de emisión múltiple y
// recorrido libre, con la plantilla «Documento libre», y el modo `derived` lo instanciaba. Con D-59
// el Proceso por defecto es la PUERTA PARA ENCARGAR: un vínculo de emisión única, sin plantilla, que
// nadie emite a mano. No queda nada agregable en él.
test("el Proceso por defecto no ofrece nada agregable: es la puerta, y no se emite a mano", async () => {
  const token = await tokenFor("usuario");
  const res = await get(`/users/${USUARIO}/addable-formatos?definition_id=${DEFINITION_ID}`, { token });
  assert.equal(res.status, 200, `addable-formatos debe responder 200: ${JSON.stringify(res.body)}`);
  assert.deepEqual(res.body?.formatos ?? [], [], "la puerta no es un entregable que se añada");
  matchSnapshot(SUITE, "sin_vinculo_agregable", snapshotShape(res, MASK_OPTS));
});

// --- 1) Modo FREE: la tarea ad-hoc completa -------------------------------------------------------
//
// El camino que describe `CLAUDE.md`: cualquier usuario, en cualquier momento, crea una tarea que no
// pertenece a ningún proceso. El flujo va DENTRO de la petición porque no existe en ninguna parte
// hasta que él lo escribe.

// Entrega en DOS pasos (gestor y luego el propio usuario) y firma del admin. Dos pasos de entrega no
// es adorno: es lo único que demuestra el `can_reject` derivado del orden.
const FREE_ENTREGA = [GESTOR, USUARIO];
const FREE_FIRMA = [ADMIN];

test("free · POST /users/:id/general-tasks crea la tarea ad-hoc con su flujo definido al enviar", async () => {
  const token = await tokenFor("usuario");
  const res = await post(`/users/${USUARIO}/general-tasks`, {
    token,
    body: {
      title: FREE_TITLE,
      description: FREE_DESCRIPTION,
      // Sin entregable de origen: sale de la puerta del puesto principal (D-59).
      // El destinatario es el GESTOR, no el creador: así el dueño del documento y el autor son
      // personas distintas y el golden no puede confundirlos.
      recipient_person_id: GESTOR,
      flow: {
        entrega: FREE_ENTREGA.map((personId) => ({ person_id: personId })),
        firma: FREE_FIRMA.map((personId) => ({ person_id: personId })),
      },
    },
  });
  assert.equal(res.status, 200, `crear la tarea libre debe responder 200: ${JSON.stringify(res.body)}`);
  estado.freeTaskId = Number(res.body?.task_id);
  estado.freeItemId = Number(res.body?.task_item_id);
  assert.ok(estado.freeTaskId && estado.freeItemId, "deben devolverse los ids de la tarea y del entregable");
  matchSnapshot(SUITE, "free_respuesta", snapshotShape(res, MASK_OPTS));

  // D-59 (F40.P6.T3): el encargo libre ya no crea una tarea. Cuelga de la PUERTA del puesto desde
  // el que se encarga —el principal del usuario—, en la tarea de la puerta, que no tiene periodo
  // (D-58). Las fechas son del entregable.
  const [fila] = await query(
    `SELECT t.term_id, ti.start_date, ti.end_date, padre.responsible_position_id AS puesto_de_la_puerta,
            pde.es_puerta AS padre_es_puerta, padre.task_id AS tarea_del_padre
       FROM task_items ti
       JOIN tasks t ON t.id = ti.task_id
       JOIN task_items padre ON padre.id = ti.source_task_item_id
       JOIN plantilla_del_entregable pde ON pde.task_item_id = padre.id
      WHERE ti.id = $1`,
    [estado.freeItemId],
  );
  assert.ok(fila, "el encargo libre tiene padre");
  assert.equal(fila.padre_es_puerta, true, "y su padre es la puerta para encargar");
  assert.equal(Number(fila.tarea_del_padre), estado.freeTaskId, "en la tarea de la puerta");
  assert.equal(Number(fila.puesto_de_la_puerta), FIXTURE.unitPositionId, "la del puesto principal del usuario");
  assert.equal(fila.term_id, null, "que no tiene periodo");
  assert.ok(fila.start_date, "con su propia fecha de inicio");
  assert.equal(fila.end_date, null, "y, sin vencimiento pedido, sin fecha de fin (F36.P3.T9)");
});

// ─── El camino LEGACY, cerrado el 2026-08-23 ───────────────────────────────────────────────
// Antes se admitia un envio SIN flujo si traia destinatario, y entonces NO se materializaba ningun
// flujo de firma: el unico rastro del destinatario era la columna `target_person_id`. Esa rama era
// lo que impedia retirarla.
//
// La interfaz no la podia producir —`useGeneralTask.js:110` manda flujo siempre que el modo sea
// routed o free— asi que cerrarla no rompio ninguna prueba... y por eso mismo NADIE la vigilaba.
// Este caso existe para que reabrirla se note.
// ─── El camino sin flujo, ELIMINADO el 2026-08-23 ─────────────────────────────────────────
// Antes se admitia un envio SIN flujo si traia destinatario, y entonces NO se materializaba ningun
// flujo de firma: el unico rastro de a quien iba dirigido el documento era la columna
// `target_person_id`. Esa rama era lo que impedia retirarla.
//
// Decision del dueño (2026-08-23): ese caso NO EXISTE en la institucion. Solo hay una forma de
// enviar — diciendo quien elabora y quien firma— y de ese flujo se deriva el destinatario.
//
// La interfaz ya lo hacia asi, asi que cerrarlo no rompio ninguna prueba... y por eso mismo NADIE
// lo vigilaba. Este caso existe para que reabrirlo se note.
test("free · un envio SIN flujo se rechaza: el destinatario vive en el flujo, no en una columna", async () => {
  const token = await tokenFor("usuario");
  const res = await post(`/users/${USUARIO}/general-tasks`, {
    token,
    body: {
      title: `${FREE_TITLE} (sin flujo)`,
      // Con descripción: sin ella saldría antes el rechazo de D-42, y éste caracteriza el del flujo.
      description: FREE_DESCRIPTION,
      unit_id: UNIT_ID,
      recipient_person_id: GESTOR,   // traer destinatario ya NO basta
    },
  });
  assert.ok(res.status >= 400, `esperaba un rechazo y vino ${res.status}`);
  assert.notEqual(res.status, 500, "un guard de entrada no debe salir por 500");
  await matchSnapshot(SUITE, "free_sin_flujo_rechazado", snapshotShape(res, MASK_OPTS));
});

// D-42 (2026-12-03): un encargo lleva siempre un archivo o unas instrucciones. Sin vínculo no hay
// plantilla configurada que traiga el papel, así que la descripción es obligatoria.
test("free · un encargo SIN descripción se rechaza: sin archivo, es lo que lee quien lo recibe", async () => {
  const token = await tokenFor("usuario");
  const res = await post(`/users/${USUARIO}/general-tasks`, {
    token,
    body: {
      title: `${FREE_TITLE} (sin descripción)`,
      unit_id: UNIT_ID,
      recipient_person_id: GESTOR,
      flow: { entrega: [{ person_id: GESTOR }], firma: [{ person_id: ADMIN }] },
    },
  });
  assert.equal(res.status, 400, `esperaba 400 y vino ${res.status}`);
  await matchSnapshot(SUITE, "free_sin_descripcion_rechazado", snapshotShape(res, MASK_OPTS));
});

test("free · el flujo de ENTREGA cuelga del ENTREGABLE y es el que definió el usuario", async () => {
  assert.ok(estado.freeItemId, "depende del paso anterior");
  const pasos = await readRuntimeFillFlow(estado.freeItemId);
  cuelgaDelEntregable(pasos, { taskItemId: estado.freeItemId, }, "free/entrega");
  pasosDeEntregaSegunLoEnviado(pasos, FREE_ENTREGA, "free/entrega");
  personaConcretaSinAmbito(pasos, "free/entrega");
  matchSnapshot(SUITE, "free_flujo_entrega", normalize(pasos, MASK_OPTS));
});

test("free · el flujo de FIRMA cuelga del ENTREGABLE y es el que definió el usuario", async () => {
  assert.ok(estado.freeItemId, "depende del paso anterior");
  const pasos = await readRuntimeSignatureFlow(estado.freeItemId);
  cuelgaDelEntregable(pasos, { taskItemId: estado.freeItemId, }, "free/firma");
  assert.equal(pasos.length, FREE_FIRMA.length, "free/firma: un paso por firmante enviado");
  assert.equal(Number(pasos[0].participantes[0].persona_id), ADMIN, "free/firma: firma quien se eligió");
  assert.equal(pasos[0].participantes[0].slot, "firma_1", "free/firma: y su hueco en el papel");
  personaConcretaSinAmbito(pasos, "free/firma");
  matchSnapshot(SUITE, "free_flujo_firma", normalize(pasos, MASK_OPTS));
});

test("free · el entregable resultante: documento, versión y solicitudes de llenado", async () => {
  assert.ok(estado.freeItemId, "depende del paso anterior");
  const resultado = await readEntregable(estado.freeItemId);
  // D-50 (F36.P4.T2): un encargo sólo con instrucciones NO APUNTA A NINGUNA PLANTILLA. Antes
  // instanciaba el «Documento libre» por el vínculo del Proceso por defecto. Se comprueba sobre la
  // fila cruda, porque el golden enmascara los ids aunque valgan null.
  assert.equal(resultado.task_item.vinculo_id, null, "free: el encargo sin papel no lleva vínculo");
  assert.equal(resultado.task_item.edicion_id, null, "free: ni edición");
  assert.equal(resultado.versions[0].edicion_id, null, "free: y su versión no nace de ninguna plantilla");
  const [fila] = await query(
    "SELECT origen, instructions FROM task_items WHERE id = $1",
    [estado.freeItemId],
  );
  assert.equal(fila.origen, "persona", "free: lo creó una persona");
  assert.equal(fila.instructions, FREE_DESCRIPTION, "free: y lo que se pide son sus instrucciones");
  // EL DOCUMENTO YA NO TIENE PROPIETARIO PROPIO, y la historia de esa columna cabe en dos pasos.
  // Primero dejó de ser el destinatario: su cascada empezaba en el «Para:», o sea que respondía del
  // documento QUIEN LO RECIBE. Y después desapareció entera (2026-08-23), porque una vez que
  // empezaba en `assigned_person_id` no era un hecho del documento sino una COPIA del entregable —y
  // sólo la refrescaba uno de los cuatro caminos de relevo. Quien responde se pregunta al
  // entregable, que es donde está su tenencia.
  assert.equal(
    Number(resultado.task_item.assigned_person_id),
    USUARIO,
    "quien responde del entregable es quien lo ELABORA, no quien lo recibe",
  );
  assert.equal(resultado.versions.length, 1, "se crea UNA versión");
  // La RONDA 1, entera (2026-08-23). Era «0.1», y ese número mentía: sugería «primera corrección»
  // cuando es el primer intento completo del flujo. Las correcciones son el segundo dígito y las
  // lleva `document_version_uploads`, una fila por subida del archivo.
  assert.equal(Number(resultado.versions[0].version), 1, "la ronda inicial es la 1");
  assert.equal(Number(resultado.versions[0].version_minor), 0, "y aún sin correcciones");
  assert.equal(resultado.versions[0].status, "Pendiente de llenado", "y queda esperando a que la llenen");
  // LA ASIMETRÍA DE TÍTULOS MURIÓ CON LA COLUMNA (2026-08-23), y este caso guarda su lápida.
  //
  // Aquí se congelaba un defecto real: la tarea LIBRE titulaba su documento «Documento <id>» y la
  // derivada usaba el nombre de la plantilla, porque `loadFreeTaskItemRow` no seleccionaba
  // `template_artifact_name` y `loadDerivedTaskItemRow` sí, así que la materialización caía al
  // nombre de relleno. Dos caminos, dos títulos, para lo mismo.
  //
  // `documents.title` se retiró sin sucesor: se escribía y NO la leía nadie. El título que se
  // enseña es el del ENTREGABLE, que es uno solo — así que el defecto no se arregló, se disolvió.
  // Ojo con la forma: la tarea libre guarda «titulo\n\ndescripcion» en la misma columna, asi que se
  // comprueba el ARRANQUE. Que las dos cosas compartan campo es otra deuda, pero es la de siempre y
  // no la toca este cambio.
  assert.ok(
    String(resultado.task_item.title).startsWith(FREE_TITLE),
    `free: el título que vale es el del entregable, y es el que se pidió (vino "${resultado.task_item.title}")`,
  );
  matchSnapshot(SUITE, "free_entregable", normalize(sinAutoincrementalEnElTitulo(resultado), MASK_OPTS));
});

test("free · el documento lo gobierna el flujo de RUNTIME, no el predefinido del vínculo", async () => {
  assert.ok(estado.freeItemId, "depende del paso anterior");
  const flow = await readRuntimeFillFlow(estado.freeItemId);
  const resultado = await readEntregable(estado.freeItemId);
  gobiernaElFlujoDeRuntime(resultado, flow, "free");
  solicitudesParaQuienSeEligio(resultado, FREE_ENTREGA, "free");
});

// --- 2) «Derived»: un encargo que cuelga de una tarea que ya existe ---------------------------------
//
// El mismo camino que el caso anterior (`encargar`), con otra ancla: no crea tarea, toma la unidad,
// la configuración y el periodo de la TAREA ORIGEN, y su papel es el vínculo de recorrido libre que
// se elige por id. Se cuelga de la tarea que creó el caso anterior, así que la dependencia de orden
// es real.

const DERIVED_ENTREGA = [ADMIN];
// Un paso con DOS firmantes y `at_least` — es lo único que ejercita `approval_mode`,
// `required_signers_min` y el JSONB `signers` con más de un elemento.
const DERIVED_FIRMA = [
  { signers: [{ person_id: GESTOR }, { person_id: USUARIO }], approval_mode: "at_least", required_min: 1 },
  { person_id: ADMIN },
];

test("derived · POST /users/:id/general-tasks añade el entregable routed a la tarea existente", async () => {
  const token = await tokenFor("usuario");
  assert.ok(estado.freeItemId, "depende del encargo creado en modo free");
  const res = await post(`/users/${USUARIO}/general-tasks`, {
    token,
    body: {
      title: DERIVED_TITLE,
      // Sin vínculo (D-59): el encargo lleva instrucciones o una plantilla personal, y cuelga de su
      // padre —aquí, el encargo anterior: se anidan—. Hasta el 2026-12-10 instanciaba el vínculo
      // del Proceso por defecto en la tarea del encargo libre.
      description: "Encargo derivado de la tarea ad-hoc, con dos firmantes en un paso.",
      source_task_item_id: estado.freeItemId,
      recipient_person_id: ADMIN,
      flow: {
        entrega: DERIVED_ENTREGA.map((personId) => ({ person_id: personId })),
        firma: DERIVED_FIRMA,
      },
    },
  });
  assert.equal(res.status, 200, `añadir el entregable debe responder 200: ${JSON.stringify(res.body)}`);
  assert.equal(res.body?.recorrido, "libre", "el encargo traza su recorrido al enviarlo");
  assert.equal(res.body?.emision, "multiple", "y de emisión múltiple");
  estado.derivedItemId = Number(res.body?.task_item_id);
  assert.equal(Number(res.body?.source_task_item_id), estado.freeItemId, "cuelga del encargo anterior");
  assert.equal(Number(res.body?.task_id), estado.freeTaskId, "en la tarea de su padre");
  assert.ok(estado.derivedItemId, "debe devolverse el id del entregable creado");
  matchSnapshot(SUITE, "derived_respuesta", snapshotShape(res, MASK_OPTS));
});

test("derived · el flujo de ENTREGA cuelga del ENTREGABLE y es el que definió el usuario", async () => {
  assert.ok(estado.derivedItemId, "depende del paso anterior");
  const pasos = await readRuntimeFillFlow(estado.derivedItemId);
  cuelgaDelEntregable(pasos, { taskItemId: estado.derivedItemId, }, "derived/entrega");
  pasosDeEntregaSegunLoEnviado(pasos, DERIVED_ENTREGA, "derived/entrega");
  matchSnapshot(SUITE, "derived_flujo_entrega", normalize(pasos, MASK_OPTS));
});

test("derived · el flujo de FIRMA conserva los DOS firmantes del paso y su modo de aprobación", async () => {
  assert.ok(estado.derivedItemId, "depende del paso anterior");
  const pasos = await readRuntimeSignatureFlow(estado.derivedItemId);
  cuelgaDelEntregable(pasos, { taskItemId: estado.derivedItemId, }, "derived/firma");
  assert.equal(pasos.length, 2, "derived/firma: dos pasos de firma");
  const [multiple, unico] = pasos;

  // LOS DOS FIRMANTES SON DOS FILAS, y eso es lo que el paso 4 cambia aquí. Antes vivían dentro del
  // JSONB `signers` —sin `CHECK`, con dos convenciones de nombre vivas y mandando sobre las columnas
  // del paso— y había que parsearlo para leerlos. Ahora son participantes con columnas tipadas.
  assert.deepEqual(
    multiple.participantes.map((parte) => Number(parte.persona_id)),
    [GESTOR, USUARIO],
    "los dos firmantes del paso son los enviados, en su orden",
  );
  // Y CADA UNO TIENE SU HUECO. Es el fallo que la bajada del `slot` al participante cierra: con un
  // hueco por paso, la maqueta imprimía el token del primero y el segundo no tenía marca en el PDF,
  // así que el firmador lanzaba `Token marker not found`.
  assert.deepEqual(
    multiple.participantes.map((parte) => parte.slot),
    ["firma_1", "firma_1_2"],
    "un firmante, un hueco: con uno solo el segundo no tendría marca en el papel",
  );
  // `approval_mode` y `required_signers_min` se retiraron con el cupo (§10 del plan): un paso está
  // aprobado cuando firman TODOS los suyos. El envío los sigue mandando y se IGNORAN.
  assert.equal(unico.participantes.length, 1, "el segundo paso pide a una sola persona");
  assert.equal(Number(unico.participantes[0].persona_id), ADMIN, "y es quien se eligió");
  matchSnapshot(SUITE, "derived_flujo_firma", normalize(pasos, MASK_OPTS));
});

test("derived · el entregable resultante: documento, versión y solicitudes de llenado", async () => {
  assert.ok(estado.derivedItemId, "depende del paso anterior");
  const resultado = await readEntregable(estado.derivedItemId);
  assert.equal(resultado.task_item.origen, "persona", "el entregable es añadido por el usuario");
  assert.equal(Number(resultado.task_item.created_by_person_id), USUARIO, "el creador queda como autor");
  // EL DOCUMENTO YA NO TIENE PROPIETARIO PROPIO, y la historia de esa columna cabe en dos pasos.
  // Primero dejó de ser el destinatario: su cascada empezaba en el «Para:», o sea que respondía del
  // documento QUIEN LO RECIBE. Y después desapareció entera (2026-08-23), porque una vez que
  // empezaba en `assigned_person_id` no era un hecho del documento sino una COPIA del entregable —y
  // sólo la refrescaba uno de los cuatro caminos de relevo. Quien responde se pregunta al
  // entregable, que es donde está su tenencia.
  assert.equal(
    Number(resultado.task_item.assigned_person_id),
    USUARIO,
    "quien responde del entregable es quien lo ELABORA, no quien lo recibe",
  );
  assert.equal(resultado.versions.length, 1, "se crea UNA versión");
  // La RONDA 1, entera (2026-08-23). Era «0.1», y ese número mentía: sugería «primera corrección»
  // cuando es el primer intento completo del flujo. Las correcciones son el segundo dígito y las
  // lleva `document_version_uploads`, una fila por subida del archivo.
  assert.equal(Number(resultado.versions[0].version), 1, "la ronda inicial es la 1");
  assert.equal(Number(resultado.versions[0].version_minor), 0, "y aún sin correcciones");
  assert.equal(resultado.versions[0].status, "Pendiente de llenado", "y queda esperando a que la llenen");
  // La otra mitad de la asimetría: aquí SÍ se hereda el título del entregable (ver el caso `free`).
  // Mismo cambio que en el caso `free`: ya no hay título del documento, hay título del entregable.
  assert.ok(
    String(resultado.task_item.title).startsWith(DERIVED_TITLE),
    `derived: el título es el del entregable (vino "${resultado.task_item.title}")`,
  );
  matchSnapshot(SUITE, "derived_entregable", normalize(sinAutoincrementalEnElTitulo(resultado), MASK_OPTS));
});

test("derived · el documento lo gobierna el flujo de RUNTIME, no el predefinido del vínculo", async () => {
  assert.ok(estado.derivedItemId, "depende del paso anterior");
  const flow = await readRuntimeFillFlow(estado.derivedItemId);
  const resultado = await readEntregable(estado.derivedItemId);
  gobiernaElFlujoDeRuntime(resultado, flow, "derived");
  solicitudesParaQuienSeEligio(resultado, DERIVED_ENTREGA, "derived");
});

