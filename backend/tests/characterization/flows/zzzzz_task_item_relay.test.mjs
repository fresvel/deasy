// Characterization: el RELEVO de un entregable cuando cambia quién ocupa su puesto.
//
// Qué se fija aquí y por qué no estaba antes. La condición que protegía a los entregables
// "ya empezados" preguntaba por la ausencia de documento
// (`NOT EXISTS (SELECT 1 FROM documents d WHERE d.task_item_id = ti.id)`), y eso NUNCA se cumplía:
// el documento se crea al lanzar, en la misma transacción que el entregable. El backfill devolvía
// `{"reconciled":0}` SIEMPRE y los dos triggers de `position_assignments` no movían una sola fila.
// La señal correcta es `task_items.user_started_at`, que sella el `start` de un paso de entrega.
//
// Hasta el 2026-12-01 la superficie HTTP de ese guard era `POST /admin/sql/task-items/reconcile-assignments`
// (un relleno de una vez, F-B, para entregables huérfanos creados con el puesto vacante). Se retiró
// por decisión del dueño: hoy lo hace el disparador de `position_assignments` al ocupar el puesto, que
// comparte el predicado literal. Así que la FRONTERA se fija ahora por ese camino: se vuelve a dar
// el puesto a su ocupante (`POST /admin/sql/units/positions/:id/assign`, lo que hace la pantalla), y
// el disparador releva lo que está antes de la firma y NO toca lo que ya está en firma. El 404 de la
// ruta retirada lo fija `rbac.test.mjs`.
//
// Va el ÚLTIMO del orden alfabético a propósito: es el único flow que reasigna responsables de la
// fixture, y así no mueve las huellas `list_*` de admin_crud ni el espacio de trabajo de usuario.
// Es autolimpiante: el único cambio que introduce a mano (el responsable del entregable iniciado)
// se restaura, y el resto es idempotente por definición.

import { test, before } from "node:test";
import assert from "node:assert/strict";
import { get, post, put } from "../lib/http.mjs";
import { waitForReady } from "../lib/readiness.mjs";
import { tokenFor } from "../lib/auth.mjs";
import { query } from "../lib/db.mjs";

const SUITE = "task_item_relay";

const listTaskItems = async (token) => {
  const res = await get("/admin/sql/task_items", { token });
  assert.equal(res.status, 200, `list task_items debe responder 200: ${JSON.stringify(res.body)}`);
  const rows = Array.isArray(res.body) ? res.body : (res.body?.rows ?? res.body?.data ?? []);
  assert.ok(rows.length, "la fixture debe tener entregables");
  return rows;
};

const started = (rows) => {
  const row = rows.find((r) => r.user_started_at);
  assert.ok(row, "la fixture debe tener un entregable INICIADO (user_started_at sellado)");
  return row;
};

const notStarted = (rows) => rows.filter((r) => !r.user_started_at);

// ── EL RELEVO MANUAL VA POR LA RUTA DEL JEFE ─────────────────────────────────────────────────────
//
// Hasta el 2026-12-01 los traspasos de esta suite iban por `POST /admin/sql/task-items/:id/handover`,
// y el historial por `GET /admin/sql/task-items/:id/handovers`. Se retiraron en la auditoría de rutas
// (lote 3): repetían lo que hacen `POST /tarea/supervised-stuck/:id/handover` y
// `GET /users/:id/process-definitions/:def/task-items/:id/handovers`, que son las que usa la
// pantalla. El servicio que traspasa (`handoverTaskItem`) es el mismo, así que lo que se fija abajo
// no cambia: sólo cambia quién llama. Y quien llama tiene que ENCABEZAR una unidad que contenga el
// entregable (`assertSupervisesTaskItem`); ninguno de los tres usuarios de referencia encabeza
// nada, así que se entra como el jefe de la fixture que lo cubre, con el correo que el seed de
// demostración compone (cargo y unidad, `coordinador.ti@domain.com`; contraseña `Demo1234!`).
const tokensDeJefe = new Map();
const jefeDe = async (taskItemId) => {
  const [fila] = await query(
    `WITH RECURSIVE cadena AS (
       SELECT up.unit_id, 0 AS nivel
         FROM task_items ti
         JOIN unit_positions up ON up.id = ti.responsible_position_id
        WHERE ti.id = $1
       UNION
       SELECT ur.parent_unit_id, c.nivel + 1
         FROM unit_arbol_vigente ur
         JOIN relation_unit_types rt ON rt.id = ur.relation_type_id AND rt.code = 'org'
         JOIN cadena c ON c.unit_id = ur.child_unit_id
     )
     SELECT e.direccion
       FROM cadena c
       JOIN unit_positions h ON h.unit_id = c.unit_id AND h.is_unit_head = 1 AND puesto_rige(h.id)
       JOIN position_assignments pa ON pa.position_id = h.id AND pa.is_current = 1
       JOIN emails e ON e.person_id = pa.person_id AND e.principal = 1
      ORDER BY c.nivel, pa.person_id
      LIMIT 1`,
    [taskItemId],
  );
  assert.ok(fila, `el entregable ${taskItemId} debe caer en alguna unidad con jefe`);
  if (!tokensDeJefe.has(fila.direccion)) {
    const res = await post("/users/login", { body: { email: fila.direccion, password: "Demo1234!" } });
    assert.equal(res.status, 200, `el jefe ${fila.direccion} debe poder entrar`);
    tokensDeJefe.set(fila.direccion, res.body.token);
  }
  return tokensDeJefe.get(fila.direccion);
};

const relevar = async (taskItemId, body) =>
  post(`/tarea/supervised-stuck/${taskItemId}/handover`, { token: await jefeDe(taskItemId), body });

// Vuelve a dar el puesto responsable del entregable a quien ya lo ocupa. `assignUnitPosition` cierra
// la ocupación vigente y abre otra en la misma transacción, así que los dos disparadores de
// `position_assignments` corren —el de la baja y el del alta— y el relevo automático se aplica como
// cuando de verdad llega alguien. Devuelve el ocupante.
const reocuparPuestoDe = async (token, taskItemId) => {
  const [fila] = await query(
    `SELECT ti.responsible_position_id AS puesto, pa.person_id AS ocupante
       FROM task_items ti
       JOIN position_assignments pa ON pa.position_id = ti.responsible_position_id AND pa.is_current = 1
      WHERE ti.id = $1`,
    [taskItemId],
  );
  assert.ok(fila?.ocupante, `el puesto del entregable ${taskItemId} debe tener ocupante`);
  const res = await post(`/admin/sql/units/positions/${fila.puesto}/assign`, {
    token,
    body: { person_id: Number(fila.ocupante) },
  });
  assert.equal(res.status, 200, `no se pudo reocupar el puesto: ${JSON.stringify(res.body)}`);
  return Number(fila.ocupante);
};

before(async () => {
  await waitForReady();
});

// ⚠️ ESTE CASO CAMBIO DE SIGNIFICADO el 2026-08-23 (decision DR1 del dueño), y conviene leer por que.
//
// Se llamaba «un entregable YA INICIADO no lo toca el backfill». Esa regla congelaba a nombre de
// quien se fuera CUALQUIER entregable que alguien hubiera abierto, aunque no llevara nada dentro:
// bastaba pulsar «iniciar» para que ningun relevo volviera a moverlo nunca.
//
// Ahora el corte esta al ENTRAR EN LA FASE DE FIRMA, que es cuando hay gente convocada con
// solicitudes a su nombre. Lo empezado sin convocar a nadie SI se releva — y eso lo fija el caso
// siguiente, que es la otra mitad de esta frontera.
//
// La prueba seguia en verde con la regla nueva, pero POR OTRO MOTIVO: el entregable que usa acaba la
// suite en «Pendiente de firma». Pasaba por la razon correcta con el nombre equivocado, que es
// exactamente como una prueba deja de proteger sin que nadie se entere.
test("un entregable EN FASE DE FIRMA no lo toca el relevo al reocupar su puesto, aunque su responsable no lo ocupe", async () => {
  const token = await tokenFor("admin");
  const antes = started(await listTaskItems(token));
  assert.ok(
    !["Inicial", "Pendiente de llenado", "En proceso", "Observado", "Listo para firma"].includes(antes.document_status),
    `el caso exige un entregable ya en firma, y vino "${antes.document_status}"`,
  );
  const original = antes.assigned_person_id;

  // Se le pone un responsable que NO es el ocupante vigente de su puesto: sin el guard, el
  // disparador lo devolvería al ocupante al reocupar el puesto. Cualquier otra persona de la fixture vale.
  //
  // El caso se prepara por TRASPASO y no editando la tabla, y ése es el cambio del 2026-08-23:
  // `task_items.assigned_person_id` es una CACHE de la tenencia vigente y ahora es de solo lectura
  // en el editor genérico. Escribirla a mano producía un estado que el modelo dice que no existe
  // —la caché diciendo una cosa y `task_item_tenures` otra—, y esta misma prueba lo estaba
  // fabricando para montar su escenario.
  const intruso = Number(original) === 1 ? 2 : 1;
  const cambio = await relevar(antes.id, {
    to_person_id: intruso, reason: "preparación del caso: responsable ajeno al puesto",
  });
  assert.equal(cambio.status, 200, `no se pudo preparar el caso: ${JSON.stringify(cambio.body)}`);

  await reocuparPuestoDe(token, antes.id);

  const despues = started(await listTaskItems(token));
  assert.equal(
    Number(despues.assigned_person_id),
    intruso,
    "un entregable en fase de firma debe conservar su responsable: el relevo automático no le aplica",
  );

  // Round-trip autolimpiante, por el mismo camino.
  if (original) {
    await relevar(antes.id, { to_person_id: Number(original), reason: "restauración de la prueba" });
  }
});

// La caché no se escribe a mano. Es la red de la invariante: si alguien vuelve a abrir
// `assigned_person_id` en el editor genérico, se puede dejar la caché y la tenencia diciendo cosas
// distintas sin que nada se queje — que es exactamente el defecto que `task_assignments` tenía.
test("la caché del responsable es de SOLO LECTURA: se mueve por traspaso, no editando la tabla", async () => {
  const token = await tokenFor("admin");
  const filas = await listTaskItems(token);
  const item = filas[0];
  const res = await put("/admin/sql/task_items", {
    token,
    body: { keys: { id: item.id }, data: { assigned_person_id: 1 } },
  });
  assert.notEqual(res.status, 200, "el editor genérico NO debe poder escribir la caché");
  assert.notEqual(res.status, 500, "y debe rechazarlo como entrada inválida, no reventar");
});

// ── El RELEVO MANUAL (hoy `POST /tarea/supervised-stuck/:id/handover`) ──────────────────────────
//
// No tenía contrato HTTP, y costó caro: su guard leía `task_items.status` contra siete literales
// que la columna nunca tomó, así que no bloqueaba nada; y al retirarse la columna el SELECT pasó a
// fallar en ejecución, dejando el endpoint entero en 500 con la suite en verde.
//
// Este caso fija lo mínimo que no puede volver a romperse: que RESPONDE, que MUEVE al responsable
// y que deja ASIENTO. Es autolimpiante — devuelve el entregable a su responsable original.
test("relevo manual · traspasa el entregable, mueve al dueño del documento y deja asiento", async () => {
  const token = await tokenFor("admin");
  const filas = await listTaskItems(token);
  const item = filas.find((r) => r.assigned_person_id) || filas[0];
  const original = item.assigned_person_id ? Number(item.assigned_person_id) : null;
  const destino = original === 1 ? 2 : 1;

  const res = await relevar(item.id, { to_person_id: destino, reason: "prueba de contrato" });
  assert.equal(res.status, 200, `el relevo manual debe responder 200 y vino ${res.status}: ${JSON.stringify(res.body)}`);
  assert.equal(Number(res.body?.to_person_id ?? res.body?.data?.to_person_id), destino, "traspasa a quien se pidió");

  // El historial lo lee quien ahora responde del entregable, por su ruta de usuario: persona 1 es
  // el admin y 2 el gestor (ver `FIXTURE` en config.mjs).
  const [{ definicion }] = await query(
    `SELECT t.edicion_de_proceso_id AS definicion FROM task_items ti JOIN tasks t ON t.id = ti.task_id WHERE ti.id = $1`,
    [item.id],
  );
  const tokenDestino = await tokenFor(destino === 1 ? "admin" : "gestor");
  const historial = await get(
    `/users/${destino}/process-definitions/${definicion}/task-items/${item.id}/handovers`,
    { token: tokenDestino },
  );
  assert.equal(historial.status, 200, "el historial de relevos debe responder 200");
  const asientos = Array.isArray(historial.body) ? historial.body : (historial.body?.data ?? []);
  assert.ok(
    asientos.some((h) => Number(h.to_person_id) === destino && h.trigger_kind === "manual"),
    "el traspaso deja asiento con causa `manual`",
  );

  // Round-trip autolimpiante.
  if (original) {
    await relevar(item.id, { to_person_id: original, reason: "restauracion de la prueba" });
  }
});

// La OTRA MITAD de la frontera de D1, y la que el cambio del 2026-08-23 abre: un entregable cuyo
// documento ha avanzado pero AÚN NO ha entrado en la fase de firma sí se releva solo.
//
// Se usa el último estado relevable —«Listo para firma»— a propósito: es el borde exacto. El
// llenado terminó, pero todavía no se ha convocado a nadie a firmar. Un estado más y no se movería.
test("un entregable avanzado pero ANTES de la firma SÍ vuelve a su ocupante", async () => {
  const token = await tokenFor("admin");
  // EL BORDE LO PONE ESTA PRUEBA (F36.P8.T12). Hasta el 2026-12-09 lo dejaba la fixture sin
  // quererlo: los dos entregables «test IDOR» de `zz_task_generation` cuelgan de un vínculo de
  // recorrido libre y nadie les traza recorrido, y abrir su versión los daba por «Listo para firma»
  // —el defecto que dejaba atascada la emisión única y libre—. Entre F36.P8.T12 y F40.P6.T5 nacían
  // «por trazar», en Borrador; el borde lo sigue poniendo esta prueba para no depender de eso.
  // Se lleva al borde el del usuario, que tiene el puesto ocupado: el mismo estado que tenía antes.
  await query(
    `WITH mio AS (SELECT id FROM task_items WHERE title = 'Mi entregable (test IDOR)')
     UPDATE document_versions SET status = 'Listo para firma' WHERE task_item_id IN (SELECT id FROM mio)`,
  );
  await query(`UPDATE task_items SET document_status = 'Listo para firma' WHERE title = 'Mi entregable (test IDOR)'`);
  // El candidato necesita un puesto CON ocupante: reocuparlo es lo que dispara el relevo.
  const conOcupante = await query(
    `SELECT ti.id FROM task_items ti
       JOIN position_assignments pa ON pa.position_id = ti.responsible_position_id AND pa.is_current = 1
      WHERE ti.document_status = 'Listo para firma'`,
  );
  const ids = new Set(conOcupante.map((r) => Number(r.id)));
  const candidato = (await listTaskItems(token)).find((r) => ids.has(Number(r.id)));
  assert.ok(candidato, "la fixture debe dejar un entregable en el borde («Listo para firma») con su puesto ocupado");

  const original = candidato.assigned_person_id ? Number(candidato.assigned_person_id) : null;
  const intruso = original === 1 ? 2 : 1;
  const cambio = await relevar(candidato.id, {
    to_person_id: intruso, reason: "preparación del caso: responsable ajeno al puesto",
  });
  assert.equal(cambio.status, 200, `no se pudo preparar el caso: ${JSON.stringify(cambio.body)}`);

  const ocupante = await reocuparPuestoDe(token, candidato.id);

  const despues = (await listTaskItems(token)).find((r) => Number(r.id) === Number(candidato.id));
  assert.notEqual(
    Number(despues.assigned_person_id),
    intruso,
    "🔴 el relevo dejó de alcanzar a lo avanzado-pero-sin-firmar: ha vuelto el guard de «ya iniciado»",
  );
  assert.equal(
    Number(despues.assigned_person_id),
    ocupante,
    "y vuelve al ocupante vigente de su puesto",
  );
});

// ── D3: LAS SOLICITUDES SIGUEN AL RESPONSABLE (2026-08-23) ─────────────────────────────────
//
// Sin esto el entregable cambiaba de manos pero el trabajo no: el guard de la solicitud responde
// «No puedes operar un turno de entrega asignado a otro usuario», así que quien llegaba
// recibía un 403 sobre su propio entregable y quien se fue era el único que técnicamente podía
// actuar. Se midió, no se supuso.
//
// El caso monta sus dos mitades a mano —un paso `task_assignee` y otro `specific_person`— porque la
// frontera ES la decisión, y una prueba que sólo mira el lado que la fixture le regala no protege
// el otro. La lección viene del caso del puesto desactivado, donde eso mismo dejó la mitad
// importante sin cubrir.
test("relevo · la solicitud de `task_assignee` sigue al nuevo responsable; la de persona concreta NO", async () => {
  const token = await tokenFor("admin");

  // ⚠️ SE BUSCA EL ENTREGABLE POR LO QUE HACE FALTA —una solicitud abierta—, no por su estado. La
  // primera version elegia «el primero en Listo para firma» y ese NO tiene solicitudes abiertas:
  // la prueba salia por un `return` temprano y pasaba en verde con el trigger roto. Se probo por
  // mutacion, dos veces, y las dos quedaron sin detectar. Un `return` que se traga el caso es peor
  // que no tener la prueba, porque ademas la cuenta como aprobada.
  const solicitudes = await query(
    `SELECT tu.id, tu.participante_id, tu.persona_id AS assigned_person_id, dv.task_item_id
       FROM turnos tu
       JOIN recorridos r ON r.id = tu.recorrido_id AND r.accion = 'entrega'
       JOIN document_versions dv ON dv.id = r.document_version_id
      WHERE tu.respondido IS NULL
      LIMIT 1`,
  );
  assert.ok(solicitudes.length, "la fixture debe dejar alguna solicitud de entrega abierta");

  const filas = await listTaskItems(token);
  const item = filas.find((r) => Number(r.id) === Number(solicitudes[0].task_item_id));
  assert.ok(item, "el entregable de esa solicitud debe estar en la lista");

  const original = Number(item.assigned_person_id);
  const otro = original === 1 ? 2 : 1;

  // Mitad A: el paso se resuelve por el RESPONSABLE del entregable.
  // El `resolver_type` lo lleva el PARTICIPANTE desde la fase 4 del frente 24, no el paso: un paso
  // puede pedir a varias personas y cada una tiene su forma de ser encontrada.
  await query("UPDATE participantes_declarados SET resolver_type = 'task_assignee' WHERE id = $1", [
    solicitudes[0].participante_id,
  ]);
  const cambio = await relevar(item.id, {
    to_person_id: otro, reason: "D3: la solicitud debe seguir al responsable",
  });
  assert.equal(cambio.status, 200, `no se pudo preparar: ${JSON.stringify(cambio.body)}`);

  const [tras] = await query("SELECT persona_id AS assigned_person_id FROM turnos WHERE id = $1", [solicitudes[0].id]);
  assert.equal(
    Number(tras.assigned_person_id),
    otro,
    "🔴 el entregable cambió de manos y la solicitud no: quien llega recibirá un 403 sobre su propio trabajo",
  );

  // Mitad B: el paso nombra a una PERSONA CONCRETA. Heredarlo sería falsearlo.
  await query("UPDATE participantes_declarados SET resolver_type = 'specific_person' WHERE id = $1", [
    solicitudes[0].participante_id,
  ]);
  await query("UPDATE turnos SET persona_id = $1 WHERE id = $2", [otro, solicitudes[0].id]);
  const vuelta = await relevar(item.id, {
    to_person_id: original, reason: "D3: la de persona concreta NO debe moverse",
  });
  assert.equal(vuelta.status, 200);

  const [trasB] = await query("SELECT persona_id AS assigned_person_id FROM turnos WHERE id = $1", [solicitudes[0].id]);
  assert.equal(
    Number(trasB.assigned_person_id),
    otro,
    "🔴 una solicitud dirigida a una persona CONCRETA se movió con el relevo: eso la falsea",
  );

  // Autolimpieza: se devuelve el paso y la solicitud a su estado original.
  await query("UPDATE participantes_declarados SET resolver_type = $1 WHERE id = $2", [
    "specific_person", solicitudes[0].participante_id,
  ]);
  await query("UPDATE turnos SET persona_id = $1 WHERE id = $2", [
    solicitudes[0].assigned_person_id, solicitudes[0].id,
  ]);
});
