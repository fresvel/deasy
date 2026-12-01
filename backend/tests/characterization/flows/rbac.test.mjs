// Characterization: RBAC.
// Fija rechazos por permiso y por propiedad (ownership) tal cual son hoy.
// Estos 403 son comportamiento que la migración/refactor NO debe alterar.
//
// NOTA de acoplamiento con el setup: setup/seed_execution.mjs asigna a la
// persona "usuario" (id 3) un puesto que le confiere el rol
// GestorEjecucionProcesos (gana people.read, documents.*, process_execution.*,
// etc.). Por eso las denegaciones se fijan sobre el LÍMITE admin — permisos que
// ni el usuario base ni el GestorEjecucionProcesos tienen (people.create,
// process_definitions.create) — de modo que el 403 es estable corra o no el
// setup. (Con datos: el middleware de permisos responde antes que el
// controlador, así que el body {} no dispara validación.)

import { test, before } from "node:test";
import { get, post, put, del } from "../lib/http.mjs";
import { tokenFor } from "../lib/auth.mjs";
import { snapshotShape } from "../lib/normalize.mjs";
import { matchSnapshot } from "../lib/snapshot.mjs";
import { waitForReady } from "../lib/readiness.mjs";
import { FIXTURE } from "../config.mjs";

const SUITE = "rbac";

before(async () => {
  await waitForReady();
});

test("usuario sin people.create -> POST /admin/sql/units/:id/positions -> 403", async () => {
  const token = await tokenFor("usuario");
  const res = await post("/admin/sql/units/1/positions", { token, body: {} });
  matchSnapshot(SUITE, "usuario_people_create_denied", snapshotShape(res));
});

test("usuario accede a document-center ajeno (id admin=1) -> 403 (ownership)", async () => {
  const token = await tokenFor("usuario");
  const res = await get("/users/1/document-center", { token });
  matchSnapshot(SUITE, "usuario_others_document_center_denied", snapshotShape(res));
});

test("sin token en ruta protegida -> 401 token requerido", async () => {
  const res = await get("/users");
  matchSnapshot(SUITE, "no_token_denied", snapshotShape(res));
});

// Caso positivo: el admin SÍ pasa el gate. Fijamos solo el status para no atar
// el golden a la lista completa de personas (eso lo cubre processes/tasks).
test("admin con people.read -> GET /users -> 200", async () => {
  const token = await tokenFor("admin");
  const res = await get("/users", { token });
  matchSnapshot(SUITE, "admin_list_users_status", { status: res.status });
});

// F32.P1.T3/T4: el CRUD genérico /admin/sql/:tabla exige PERFIL DE GESTIÓN además del permiso del
// recurso. Gestor y admin pasan; "usuario" no. En esta fixture "usuario" ocupa el puesto 25
// (DOCENTE), que por `cargo_role_map` le da GestorEjecucionProcesos: hasta F32.P2.T8 (2026-12-01)
// ese rol contaba como gestión y el docente leía estas tablas enteras. Ya no.
const TABLAS_DE_GESTION = ["tasks", "turnos", "document_versions"];

for (const tabla of TABLAS_DE_GESTION) {
  // Sólo el status, para no atar el golden a las filas.
  for (const quien of ["gestor", "admin"]) {
    test(`${quien} con perfil de gestión -> GET /admin/sql/${tabla} -> 200`, async () => {
      const token = await tokenFor(quien);
      const res = await get(`/admin/sql/${tabla}`, { token });
      matchSnapshot(SUITE, `${quien}_sql_${tabla}_get_status`, { status: res.status });
    });
  }
}

// F32.P1.T2: el filtro del firmante es una ruta propia del dominio firmas, abierta al usuario.
test("usuario -> GET /sign/signer-filters -> 200", async () => {
  const token = await tokenFor("usuario");
  const res = await get("/sign/signer-filters", { token });
  matchSnapshot(SUITE, "usuario_signer_filters_status", { status: res.status });
});

test("usuario -> GET /sign/signer-filters/units sin unit_type_id -> 400", async () => {
  const token = await tokenFor("usuario");
  const res = await get("/sign/signer-filters/units", { token });
  matchSnapshot(SUITE, "usuario_signer_filters_units_sin_tipo", snapshotShape(res));
});

// El docente (rol Usuario + GestorEjecucionProcesos por su cargo) recibe 403 en los cuatro métodos,
// y la puerta corta ANTES de mirar el cuerpo: por eso POST/PUT/DELETE van sin cuerpo válido.
const METODOS = { get, post, put, delete: del };
for (const tabla of TABLAS_DE_GESTION) {
  for (const [metodo, llamar] of Object.entries(METODOS)) {
    test(`usuario (docente) -> ${metodo.toUpperCase()} /admin/sql/${tabla} -> 403`, async () => {
      const token = await tokenFor("usuario");
      const res = await llamar(`/admin/sql/${tabla}`, { token });
      matchSnapshot(SUITE, `usuario_sql_${tabla}_${metodo}_denied`, { status: res.status, body: res.body });
    });
  }
}

// Rutas RETIRADAS el 2026-12-01 (F33): servían datos SIN sesión y nadie las usaba. `GET /tarea?usuario=`
// devolvía las tareas de cualquier persona con sólo su cédula; `/program` y `/units` listaban y creaban
// unidades. Lo que las sustituye está protegido: `/admin/sql/units/*`, `/admin/sql/processes/*` y
// `/tarea/supervised-stuck`. Se fija que ya no existen, sin token, para que no vuelvan.
const RUTAS_RETIRADAS = [
  ["get", `/tarea?usuario=${"1122334459"}`],
  ["get", "/program"],
  ["get", "/units"],
  ["post", "/program"],
  ["post", "/units"],
];
for (const [metodo, ruta] of RUTAS_RETIRADAS) {
  test(`sin token -> ${metodo.toUpperCase()} ${ruta} -> ya no existe`, async () => {
    const res = await (metodo === "get" ? get : post)(ruta, {});
    const clave = `retirada_${metodo}_${ruta.split("?")[0].replace(/\W+/g, "_")}`;
    matchSnapshot(SUITE, clave, { status: res.status });
  });
}

// `POST /admin/program` y `POST /admin/process` se retiraron el mismo día: creaban una unidad y un
// proceso por el editor genérico, igual que `/admin/sql/units` y `/admin/sql/processes`, y nadie las
// llamaba. Bajo `/admin` toda ruta exige sesión, así que sin token darían 401 aunque no existieran:
// se prueba con el token del admin, que pasaría cualquier permiso, y debe dar 404.
for (const ruta of ["/admin/program", "/admin/process"]) {
  test(`admin -> POST ${ruta} -> ya no existe`, async () => {
    const token = await tokenFor("admin");
    const res = await post(ruta, { token, body: {} });
    matchSnapshot(SUITE, `retirada_admin_post_${ruta.replace(/\W+/g, "_")}`, { status: res.status });
  });
}

// Retiradas el 2026-12-01 (auditoría de rutas): `GET /users/validate/cedula/:cedula` y
// `/validate/whatsapp/:phone` eran públicas, sin consumidor, llamaban a un servicio externo DE PAGO
// y la de cédula devolvía el nombre completo de cualquier persona. Sin token: si volvieran, sin
// sesión darían otra cosa que 404.
for (const ruta of ["/users/validate/cedula/1122334459", "/users/validate/whatsapp/593991234567"]) {
  test(`sin token -> GET ${ruta} -> ya no existe`, async () => {
    const res = await get(ruta, {});
    matchSnapshot(SUITE, `retirada_get_${ruta.split("/").slice(0, 4).join("_").replace(/\W+/g, "_")}`, { status: res.status });
  });
}

// `POST /chat/conversations` dejaba abrir una conversación con CUALQUIER persona, sin relación de
// proceso ni de unidad. Ninguna pantalla la usaba. Todo `/chat` exige sesión, así que se prueba con
// el admin: debe dar 404, no 401.
test("admin -> POST /chat/conversations -> ya no existe", async () => {
  const token = await tokenFor("admin");
  const res = await post("/chat/conversations", { token, body: { type: "group", participant_ids: [3] } });
  matchSnapshot(SUITE, "retirada_post_chat_conversations", { status: res.status });
});

// Lote 3 de la auditoría de rutas (2026-12-01): rutas sin consumidor o que repetían a otra.
//   · `/notifications` y `/chat/notifications` (listar y marcar leídas): las notificaciones llegan
//     por Socket.IO y ninguna pantalla las pedía; marcar leída una conversación sigue cerrando las
//     suyas (`POST /chat/conversations/:id/read`, en `chat.test.mjs`).
//   · `GET /chat/conversations`: el chat entra por el hilo del proceso o de la unidad.
//   · `/admin/sql/task-items/stuck`, `/:id/handover` y `/:id/handovers`: repetían
//     `/tarea/supervised-stuck`, `/tarea/supervised-stuck/:id/handover` y el historial de la ruta de
//     usuario, que son las que usa la pantalla (las cubre `zzzzz_task_item_relay.test.mjs`).
//   · `/admin/sql/process_definitions/:id/linea-scope`: su clave de frontend ya se había retirado.
//   · `POST /admin/sql/task-items/reconcile-assignments`: un relleno de una vez (F-B) para entregables
//     huérfanos creados con el puesto vacante; hoy lo hace el disparador de `position_assignments`
//     al ocupar el puesto (lo fija `zzzzz_task_item_relay.test.mjs`). Retirada por decisión del dueño.
// Todas viven bajo sesión, así que se prueban con el token del admin: deben dar 404, no 401.
// `POST /sign/batch` se fija en `zzzz_sign_batch.test.mjs`, con el resto de `/sign`.
const RETIRADAS_LOTE_3 = [
  ["get", "/notifications"],
  ["post", "/notifications/read"],
  ["get", "/chat/notifications"],
  ["post", "/chat/notifications/read"],
  ["get", "/chat/conversations"],
  ["get", "/admin/sql/task-items/stuck"],
  ["post", `/admin/sql/task-items/1/handover`],
  ["get", `/admin/sql/task-items/1/handovers`],
  ["get", `/admin/sql/process_definitions/${FIXTURE.definitionId}/linea-scope`],
  ["post", "/admin/sql/task-items/reconcile-assignments"],
];
for (const [metodo, ruta] of RETIRADAS_LOTE_3) {
  test(`admin -> ${metodo.toUpperCase()} ${ruta} -> ya no existe`, async () => {
    const token = await tokenFor("admin");
    const res = await (metodo === "get" ? get : post)(ruta, { token, ...(metodo === "post" ? { body: {} } : {}) });
    const clave = `retirada_${metodo}_${ruta.replace(/\d+/g, "id").replace(/\W+/g, "_")}`;
    matchSnapshot(SUITE, clave, { status: res.status });
  });
}

// El RECORRIDO de firma de un documento lleva nombres y cargos: `signature_flows.read` (lo tiene
// el rol `Usuario`) ya no basta. Lo ven quien participa, quien responde del entregable y quien
// administra las firmas (`puedeVerElRecorrido`). En esta fixture sólo hay UNA versión documental,
// la del entregable de "usuario": no existe una versión en la que "usuario" no participe. El caso
// AJENO se fija con "gestor", que tiene `signature_flows.read` y no participa en ella.
const versionDeLaFixture = async () => {
  const admin = await tokenFor("admin");
  const dvs = await get("/admin/sql/document_versions", { token: admin });
  const rows = Array.isArray(dvs.body) ? dvs.body : dvs.body?.data ?? dvs.body?.rows;
  const dvId = rows?.[0]?.id;
  if (!dvId) throw new Error("no hay document_version: ¿corriste el setup?");
  return dvId;
};

for (const [quien, clave] of [
  ["usuario", "signature_flow_propio_usuario"],
  ["gestor", "signature_flow_ajeno_gestor_denied"],
  ["admin", "signature_flow_admin"],
]) {
  test(`${quien} -> GET /sign/documents/:dv/signature-flow`, async () => {
    const dvId = await versionDeLaFixture();
    const token = await tokenFor(quien);
    const res = await get(`/sign/documents/${dvId}/signature-flow`, { token });
    matchSnapshot(SUITE, clave, quien === "gestor" ? snapshotShape(res) : { status: res.status });
  });
}
