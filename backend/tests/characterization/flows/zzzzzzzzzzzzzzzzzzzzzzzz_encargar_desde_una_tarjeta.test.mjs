// ENCARGAR DESDE UNA TARJETA DEL TABLERO (D-50, D-55, F36.P4.T1).
//
// Pedir algo a otra persona es UNA acción con UN camino en el servidor. Lo único que cambia es de
// qué tarea cuelga: una nueva del «Proceso por defecto» (el encargo libre, que cubren
// `zz_default_process_routed` y `zzzz…_encargo_sin_cargo`) o la tarea de la tarjeta desde la que
// se encarga, enlazado a su entregable por `source_task_item_id`. Este fichero fija el segundo
// origen, sobre los procesos periódicos de los datos de ejemplo:
//
//   · «Informe de gestión docente» (emisión única, recorrido fijo): la tarjeta del docente, desde
//     la que encarga algo a otra persona.
//   · «Requerimiento docente» (emisión múltiple, recorrido fijo): la «otra entrega» del coordinador,
//     que NO es un encargo (D-48) y sigue por su propia función.
//
// HASTA ESTA TAREA el alta desde una tarjeta era un camino heredado: creaba con recorrido fijo,
// asignado a quien lo pulsaba y sobre el vínculo del «Documento libre» del Proceso por defecto, así
// que caía en «Enviados» de «Encargo» sin destinatario y con un papel de otro proceso.
//
// Va el último (más `z` que ningún otro) porque LANZA dos procesos de ejemplo en el semestre: los
// flujos anteriores cuentan con que no estén lanzados.

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { get, post } from "../lib/http.mjs";
import { tokenFor, login } from "../lib/auth.mjs";
import { waitForReady } from "../lib/readiness.mjs";
import { query, closeDb } from "../lib/db.mjs";
import { FIXTURE } from "../config.mjs";

const UNIDAD = FIXTURE.unitId;
const SEMESTRE = FIXTURE.semesterTermId;
const TITULO = "zz char encargo desde una tarjeta";
const RECIBE = "coordinador.ti@domain.com";

const estado = {
  informe: null, // { definitionId, taskId, itemId, personId, email }
  requerimiento: null, // { definitionId, taskId, vinculoId }
  recibeId: null,
  encargoId: null,
};

const itemsDelPanel = (panel) => (panel?.tasks || []).flatMap((tarea) => tarea.items || []);
const sesionDe = async (email) => {
  const sesion = await login({ email, password: "Demo1234!" });
  assert.equal(sesion.status, 200, `no entra ${email}: ${JSON.stringify(sesion.body)}`);
  return sesion.body.token;
};

// Lanza las configuraciones activas de un proceso de ejemplo y devuelve su tarea en la unidad del fixture.
const lanzar = async (nombre) => {
  const candidatas = await query(
    `SELECT pdv.id
       FROM process_definition_versions pdv
       INNER JOIN lineas lin ON lin.id = pdv.linea_id
       INNER JOIN processes p ON p.id = lin.process_id
      WHERE p.name = $1 AND pdv.status = 'active'
      ORDER BY pdv.id ASC`,
    [nombre]
  );
  assert.ok(candidatas.length, `los datos de ejemplo no traen «${nombre}» activo`);
  const admin = await tokenFor("admin");
  for (const candidata of candidatas) {
    const res = await post(`/admin/process-definitions/${candidata.id}/launch`, { token: admin, body: { term_id: SEMESTRE } });
    assert.ok([200, 201].includes(res.status), `lanzar «${nombre}» (${candidata.id}): ${JSON.stringify(res.body)}`);
  }
  const [tarea] = await query(
    `SELECT t.id, t.process_definition_id
       FROM tasks t
       INNER JOIN process_definition_versions pdv ON pdv.id = t.process_definition_id
       INNER JOIN lineas lin ON lin.id = pdv.linea_id
       INNER JOIN processes p ON p.id = lin.process_id
      WHERE p.name = $1 AND t.scope_unit_id = $2 AND t.term_id = $3
      ORDER BY t.id DESC LIMIT 1`,
    [nombre, UNIDAD, SEMESTRE]
  );
  assert.ok(tarea, `«${nombre}» no dejó tarea en la unidad ${UNIDAD}`);
  return { definitionId: Number(tarea.process_definition_id), taskId: Number(tarea.id) };
};

before(async () => {
  await waitForReady();
});

after(async () => {
  await closeDb();
});

test("tarjeta · los dos procesos periódicos de ejemplo se lanzan y dejan su tarea en la unidad", async () => {
  const informe = await lanzar("Informe de gestión docente");
  const [item] = await query(
    `SELECT ti.id, ti.assigned_person_id, em.direccion
       FROM task_items ti
       INNER JOIN emails em ON em.person_id = ti.assigned_person_id
      WHERE ti.task_id = $1 AND ti.origin_kind = 'process_defined' AND em.direccion LIKE 'docente.%'
      ORDER BY ti.id ASC LIMIT 1`,
    [informe.taskId]
  );
  assert.ok(item, "el informe no dejó la tarjeta de ningún docente");
  estado.informe = { ...informe, itemId: Number(item.id), personId: Number(item.assigned_person_id), email: item.direccion };

  const requerimiento = await lanzar("Requerimiento docente");
  const [vinculo] = await query(
    "SELECT id, emision, recorrido FROM vinculos WHERE process_definition_id = $1 ORDER BY sort_order, id LIMIT 1",
    [requerimiento.definitionId]
  );
  assert.deepEqual([vinculo?.emision, vinculo?.recorrido], ["multiple", "fijo"], "el requerimiento es de emisión múltiple y recorrido fijo");
  estado.requerimiento = { ...requerimiento, vinculoId: Number(vinculo.id) };

  const [recibe] = await query("SELECT person_id FROM emails WHERE direccion = $1 LIMIT 1", [RECIBE]);
  estado.recibeId = Number(recibe.person_id);
});

test("tarjeta · encargar cuelga de la tarea de la tarjeta, enlazado a su entregable, sin plantilla", async () => {
  assert.ok(estado.informe && estado.recibeId, "depende del paso anterior");
  const { personId, email, taskId, itemId, definitionId } = estado.informe;
  const res = await post(`/users/${personId}/general-tasks`, {
    token: await sesionDe(email),
    body: {
      title: TITULO,
      description: "Envíame el anexo del informe.",
      source_task_id: taskId,
      source_task_item_id: itemId,
      recipient_person_id: estado.recibeId,
      start_date: "2026-12-10",
      end_date: "2026-12-20",
      flow: { entrega: [{ person_id: estado.recibeId }], firma: [{ person_id: personId }] },
    },
  });
  assert.equal(res.status, 200, `encargar desde la tarjeta: ${JSON.stringify(res.body)}`);
  assert.deepEqual(
    [res.body.task_id, res.body.source_task_item_id, res.body.definition_id, res.body.term_id, res.body.recipient_person_id],
    [taskId, itemId, definitionId, SEMESTRE, estado.recibeId],
    "cuelga de la tarea de la tarjeta, en su configuración y su periodo, para quien se eligió"
  );
  assert.deepEqual([res.body.emision, res.body.recorrido], ["multiple", "libre"]);
  assert.equal("mode" in res.body, false, "la respuesta ya no habla de modos");
  estado.encargoId = Number(res.body.task_item_id);

  const [fila] = await query(
    `SELECT ti.task_id, ti.vinculo_id, ti.edicion_id, ti.origin_kind, ti.source_task_item_id,
            ti.created_by_person_id, ti.instructions,
            to_char(ti.start_date, 'YYYY-MM-DD') AS inicio, to_char(ti.end_date, 'YYYY-MM-DD') AS fin
       FROM task_items ti WHERE ti.id = $1`,
    [estado.encargoId]
  );
  assert.deepEqual(fila, {
    task_id: taskId,
    vinculo_id: null,
    edicion_id: null,
    origin_kind: "user_added",
    source_task_item_id: itemId,
    created_by_person_id: personId,
    instructions: "Envíame el anexo del informe.",
    inicio: "2026-12-10",
    fin: "2026-12-20",
  }, "🔴 el encargo desde una tarjeta volvió a apuntar a una plantilla, o perdió su origen o sus fechas");

  const [tareas] = await query("SELECT COUNT(*)::int AS n FROM tasks WHERE description LIKE $1", [`${TITULO}%`]);
  assert.equal(tareas.n, 0, "encargar desde una tarjeta no crea ninguna tarea");
});

test("tarjeta · quien encarga lo ve en «Enviados» de «Encargo», con el origen en su tarea", async () => {
  assert.ok(estado.encargoId, "depende del paso anterior");
  const { personId, email, definitionId } = estado.informe;
  const token = await sesionDe(email);
  const panel = await get(`/users/${personId}/process-definitions/${definitionId}/panel`, { token });
  assert.equal(panel.status, 200);
  const items = itemsDelPanel(panel.body);
  const encargo = items.find((item) => Number(item.id) === estado.encargoId);
  assert.ok(encargo, "el encargo no está en el panel del proceso de su tarea");
  assert.deepEqual(
    [encargo.bandeja, encargo.lado, encargo.encargo_origen, encargo.process_name],
    ["encargo", "enviado", "tarea", "Informe de gestión docente"]
  );
  // La tarjeta de la que sale sigue en el tablero: no es un encargo.
  const tarjeta = items.find((item) => Number(item.id) === estado.informe.itemId);
  assert.equal(tarjeta?.bandeja, null, "la obligación de la que sale el encargo sigue en el tablero");

  const menu = await get(`/users/${personId}/menu`, { token });
  const deEncargos = (menu.body?.bandejas || []).find((bandeja) => bandeja.encargo);
  assert.ok(
    deEncargos?.definiciones.some((d) => Number(d.process_definition_id) === definitionId),
    "🔴 la bandeja «Encargo» no carga el proceso de la tarea: el encargo no se vería en «Enviados»"
  );
});

test("tarjeta · quien lo recibe lo ve en «Recibidos» de «Encargo», esperando por él", async () => {
  assert.ok(estado.encargoId, "depende del paso anterior");
  const token = await sesionDe(RECIBE);
  const panel = await get(`/users/${estado.recibeId}/process-definitions/${estado.informe.definitionId}/panel`, { token });
  assert.equal(panel.status, 200);
  const encargo = itemsDelPanel(panel.body).find((item) => Number(item.id) === estado.encargoId);
  assert.ok(encargo, "el encargo no está en el panel de quien lo recibe");
  assert.deepEqual(
    [encargo.bandeja, encargo.lado, encargo.encargo_origen, encargo.espera_por_mi],
    ["encargo", "recibido", "tarea", true]
  );
});

test("tarjeta · un entregable de origen que no es de esa tarea se rechaza", async () => {
  assert.ok(estado.encargoId, "depende del paso anterior");
  const { personId, email, itemId } = estado.informe;
  const res = await post(`/users/${personId}/general-tasks`, {
    token: await sesionDe(email),
    body: {
      title: `${TITULO} (origen ajeno)`,
      description: "Algo.",
      source_task_id: estado.requerimiento.taskId,
      source_task_item_id: itemId,
      flow: { entrega: [{ person_id: estado.recibeId }], firma: [] },
    },
  });
  assert.equal(res.status, 400);
  assert.equal(res.body?.message, "El entregable de origen no pertenece a la tarea indicada.");
});

test("tarjeta · sin recorrido no hay encargo, cuelgue de donde cuelgue", async () => {
  assert.ok(estado.informe, "depende del paso anterior");
  const { personId, email, taskId, itemId } = estado.informe;
  const res = await post(`/users/${personId}/general-tasks`, {
    token: await sesionDe(email),
    body: { title: `${TITULO} (sin recorrido)`, description: "Algo.", source_task_id: taskId, source_task_item_id: itemId },
  });
  assert.equal(res.status, 400);
  assert.match(String(res.body?.message), /necesita su flujo/);
});

// ─── La otra entrega de una obligación de emisión múltiple y recorrido fijo NO es un encargo ───

test("otra entrega · el coordinador agrega un requerimiento más: recorrido fijo, sin destinatario ni flujo", async () => {
  assert.ok(estado.requerimiento, "depende del primer paso");
  const { taskId, vinculoId, definitionId } = estado.requerimiento;
  const token = await sesionDe(RECIBE);
  const res = await post(`/users/${estado.recibeId}/general-tasks`, {
    token,
    body: { title: "zz char requerimiento — un docente", source_task_id: taskId, vinculo_id: vinculoId },
  });
  assert.equal(res.status, 200, `otra entrega: ${JSON.stringify(res.body)}`);
  assert.deepEqual([res.body.emision, res.body.recorrido, res.body.recipient_person_id], ["multiple", "fijo", null]);

  const panel = await get(`/users/${estado.recibeId}/process-definitions/${definitionId}/panel`, { token });
  const entrega = itemsDelPanel(panel.body).find((item) => Number(item.id) === Number(res.body.task_item_id));
  assert.ok(entrega, "la otra entrega no está en el panel de su proceso");
  assert.deepEqual(
    [entrega.relacion, entrega.bandeja, entrega.emision, entrega.recorrido],
    ["obligacion", null, "multiple", "fijo"],
    "🔴 la otra entrega de una obligación salió del tablero o pasó por encargo"
  );
});

// F36.P2.T5: la obligación es de quien la línea se la reparte. El docente de la tarjeta del informe
// tiene un puesto en la misma unidad —lo único que el servidor exigía— y recibió 200 con un
// entregable creado (medido el 2026-12-09). Es la regla con la que el menú decide a quién ofrecerla.
test("otra entrega · a quien la línea no le reparte la obligación el servidor le responde 403 y no crea nada", async () => {
  assert.ok(estado.requerimiento && estado.informe, "depende del primer paso");
  const { taskId, vinculoId } = estado.requerimiento;
  const { personId, email } = estado.informe;
  const token = await sesionDe(email);

  const menu = await get(`/users/${personId}/menu`, { token });
  assert.deepEqual(menu.body?.emisiones_multiples, [], "la pantalla no le ofrece la obligación al docente");

  const [antes] = await query("SELECT COUNT(*)::int AS n FROM task_items WHERE task_id = $1 AND vinculo_id = $2", [taskId, vinculoId]);
  const res = await post(`/users/${personId}/general-tasks`, {
    token,
    body: { title: "zz char requerimiento — de quien no le toca", source_task_id: taskId, vinculo_id: vinculoId },
  });
  assert.equal(res.status, 403, `🔴 el servidor aceptó la entrega de quien no tiene la obligación: ${JSON.stringify(res.body)}`);
  assert.match(String(res.body?.message), /no te corresponde/);
  const [despues] = await query("SELECT COUNT(*)::int AS n FROM task_items WHERE task_id = $1 AND vinculo_id = $2", [taskId, vinculoId]);
  assert.equal(despues.n, antes.n, "no se creó ningún entregable");

  // Y a quien sí se la reparte, el menú se la ofrece: las dos respuestas salen de la misma regla.
  const delCoordinador = await get(`/users/${estado.recibeId}/menu`, { token: await sesionDe(RECIBE) });
  assert.ok(
    (delCoordinador.body?.emisiones_multiples || []).some((una) =>
      Number(una.source_task_id) === taskId && Number(una.vinculo_id) === vinculoId),
    "el menú del coordinador ofrece la obligación que el servidor le acepta"
  );
});
