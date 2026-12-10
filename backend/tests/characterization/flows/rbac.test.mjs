// Characterization: RBAC.
// Fija rechazos por permiso y por propiedad (ownership) tal cual son hoy.
//
// Desde F33.P2.T2/T3 (2026-12-01) la fixture tiene tres roles: admin = administrador +
// usuario; gestor = procesos + usuario; "usuario" = usuario. Ningún cargo da rol
// (`cargo_role_map` vacío), así que "usuario" no tiene más que lo propio (`mi_*`,
// `mis_*`, `firmas`, `chat`). Las denegaciones se fijan sobre permisos que sólo
// tiene el administrador. (Con datos: el middleware de permisos responde antes que
// el controlador, así que el body {} no dispara validación.)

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

test("usuario sin puestos.crear -> POST /admin/sql/units/:id/positions -> 403", async () => {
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
test("admin con personas.leer -> GET /users -> 200", async () => {
  const token = await tokenFor("admin");
  const res = await get("/users", { token });
  matchSnapshot(SUITE, "admin_list_users_status", { status: res.status });
});

// F32.P1.T3/T4: el CRUD genérico /admin/sql/:tabla exige PERFIL DE GESTIÓN además del permiso del
// recurso. Estas tres tablas son del recurso `ejecucion` (lo de TODOS), que desde F33.P2.T2 sólo
// tiene el Administrador (decisión 9 de F33.P1.T6): el admin pasa (200); el gestor (procesos +
// usuario) tiene perfil de gestión pero no `ejecucion.leer` (403); "usuario" ni siquiera tiene
// perfil de gestión (403, más abajo).
const TABLAS_DE_GESTION = ["tasks", "turnos", "document_versions"];

for (const tabla of TABLAS_DE_GESTION) {
  // Sólo el status, para no atar el golden a las filas.
  for (const quien of ["gestor", "admin"]) {
    test(`${quien} -> GET /admin/sql/${tabla} (ejecucion.leer)`, async () => {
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

// El usuario (sólo rol `usuario`, aunque ocupe un puesto de docente) recibe 403 en los cuatro
// métodos, y la puerta corta ANTES de mirar el cuerpo: por eso POST/PUT/DELETE van sin cuerpo válido.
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

// El RECORRIDO de firma de un documento lleva nombres y cargos: `firmas.leer` (lo tiene el rol
// `usuario`) ya no basta. Lo ven quien participa, quien responde del entregable y quien supervisa
// la ejecución (`ejecucion.leer`, `puedeVerElRecorrido`). En esta fixture sólo hay UNA versión
// documental, la del entregable de "usuario": no existe una versión en la que "usuario" no
// participe. El caso AJENO se fija con "gestor", que tiene `firmas.leer` y no participa en ella.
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

// ── F33.P2.T4 (2026-12-01): lo propio sin escape por rol ─────────────────────────────────────────
// Una sola regla (`puedeSobrePersona`, middlewares/rbac.js): el dueño con su permiso de lo propio,
// o el permiso de CONFIGURACIÓN que cubre lo de otros (`ejecucion`, `personas`, `datos_sensibles`),
// que hoy sólo tiene el Administrador. Se fija el status: el cuerpo de lo propio lo fijan
// `user_workspace` y `dossier`; el de la denegación es el mensaje genérico, que fija el primer caso.
// Desde F33.P2.T6, `admin_sobre_usuario_document_center` y `..._my_sends` son 200: hasta ese día la
// ruta le dejaba pasar y el CONTROLADOR le devolvía 403 por no ser el dueño (ver no es actuar, abajo).
const PERSONA = { admin: 1, gestor: 2, usuario: 3 };
const CEDULA = { admin: "1234567897", gestor: "0927654327", usuario: "1122334459" };
const SOBRE_PERSONA = [
  // [quien, de quién, ruta, clave]
  ["usuario", "usuario", (p) => `/users/${PERSONA[p]}/document-center`, "document_center"],
  ["admin", "usuario", (p) => `/users/${PERSONA[p]}/document-center`, "document_center"],
  ["gestor", "usuario", (p) => `/users/${PERSONA[p]}/document-center`, "document_center"],
  ["usuario", "admin", (p) => `/users/${PERSONA[p]}/my-sends`, "my_sends"],
  ["usuario", "usuario", (p) => `/users/${PERSONA[p]}/my-sends`, "my_sends"],
  ["admin", "usuario", (p) => `/users/${PERSONA[p]}/my-sends`, "my_sends"],
  ["gestor", "usuario", (p) => `/users/${PERSONA[p]}/my-sends`, "my_sends"],
  ["usuario", "admin", (p) => `/users/${PERSONA[p]}/menu`, "menu"],
  ["gestor", "usuario", (p) => `/users/${PERSONA[p]}/menu`, "menu"],
  ["admin", "usuario", (p) => `/users/${PERSONA[p]}/menu`, "menu"],
  ["usuario", "usuario", (p) => `/dossier/${CEDULA[p]}`, "dossier"],
  ["usuario", "admin", (p) => `/dossier/${CEDULA[p]}`, "dossier"],
  ["gestor", "usuario", (p) => `/dossier/${CEDULA[p]}`, "dossier"],
  ["admin", "usuario", (p) => `/dossier/${CEDULA[p]}`, "dossier"],
  // El escaneo del documento: el titular por `mi_cuenta`, el de otro por `datos_sensibles`. La
  // fixture no sube ningún escaneo: el titular y el admin pasan la puerta y llegan al 404 «sin escaneo».
  ["usuario", "usuario", (p) => `/users/${PERSONA[p]}/documento/escaneo`, "escaneo"],
  ["usuario", "admin", (p) => `/users/${PERSONA[p]}/documento/escaneo`, "escaneo"],
  ["gestor", "usuario", (p) => `/users/${PERSONA[p]}/documento/escaneo`, "escaneo"],
  ["admin", "usuario", (p) => `/users/${PERSONA[p]}/documento/escaneo`, "escaneo"],
];
for (const [quien, deQuien, ruta, clave] of SOBRE_PERSONA) {
  test(`${quien} -> GET ${ruta(deQuien)} (lo de ${deQuien})`, async () => {
    const token = await tokenFor(quien);
    const res = await get(ruta(deQuien), { token });
    matchSnapshot(SUITE, `f33_${quien}_sobre_${deQuien}_${clave}_status`, { status: res.status });
  });
}

// Cambiar la foto de OTRA persona es `personas.editar`. Sin cuerpo: la puerta responde antes que multer.
for (const quien of ["usuario", "gestor"]) {
  test(`${quien} -> PUT /users/1/photo (la del admin) -> 403`, async () => {
    const token = await tokenFor(quien);
    const res = await put("/users/1/photo", { token, body: {} });
    matchSnapshot(SUITE, `f33_${quien}_foto_ajena_denied`, snapshotShape(res));
  });
}

// `/admin/sql/meta` y `/admin/sql/stats/operation`: la misma regla que `/admin/sql/:tabla` (perfil de
// gestión = algún permiso de configuración). Hasta el 2026-12-01 decidía una lista de códigos de rol.
for (const ruta of ["/admin/sql/meta", "/admin/sql/stats/operation"]) {
  for (const quien of ["admin", "gestor", "usuario"]) {
    test(`${quien} -> GET ${ruta} (perfil de gestión)`, async () => {
      const token = await tokenFor(quien);
      const res = await get(ruta, { token });
      const clave = `f33_${quien}_${ruta.split("/").pop()}`;
      matchSnapshot(SUITE, clave, quien === "usuario" ? snapshotShape(res) : { status: res.status });
    });
  }
}

// `meta` filtra por lectura: el gestor (procesos) no ve tablas de `ejecucion` ni de `personas`.
test("gestor -> GET /admin/sql/meta: sólo las tablas que puede leer", async () => {
  const token = await tokenFor("gestor");
  const res = await get("/admin/sql/meta", { token });
  const tablas = (res.body?.tables ?? []).map((t) => t.table ?? t.name ?? t).sort();
  matchSnapshot(SUITE, "f33_gestor_meta_tablas", { tablas });
});

// ── F33.P2.T6 (2026-12-01): ver no es actuar ─────────────────────────────────────────────────────
// Ampliación de D-25: el Administrador LEE el espacio de trabajo de otra persona —centro documental,
// bandeja de firmas, envíos, recibidos, panel y el entregable con sus anexos, observaciones y
// relevos— y NADIE escribe en él en nombre de otro. Las lecturas pasan por `ejecucion.leer` en la
// ruta y en el controlador (`accesoAlTrabajoDe`, middlewares/rbac.js); las escrituras
// (`mis_tareas.crear` / `mis_tareas.editar`) ya no tienen equivalente ajeno en `PERMISO_SOBRE_OTRO`.
// Se fija el status; de las respuestas con «puedo operar» se fija además que salen cerradas.
const USUARIO_ID = PERSONA.usuario;
const ENTREGABLE = `/users/${USUARIO_ID}/process-definitions/${FIXTURE.definitionId}/task-items/${FIXTURE.taskItemId}`;
const LECTURAS_T6 = [
  ["document_center", `/users/${USUARIO_ID}/document-center`],
  ["signature_center", `/users/${USUARIO_ID}/signature-center`],
  ["my_sends", `/users/${USUARIO_ID}/my-sends`],
  ["my_received", `/users/${USUARIO_ID}/my-received`],
  ["panel", `/users/${USUARIO_ID}/process-definitions/${FIXTURE.definitionId}/panel`],
  ["anexos", `${ENTREGABLE}/attachments`],
  ["observaciones", `${ENTREGABLE}/observations`],
  ["relevos", `${ENTREGABLE}/handovers`],
];
for (const [clave, ruta] of LECTURAS_T6) {
  for (const quien of ["admin", "gestor"]) {
    test(`${quien} -> GET ${ruta} (lectura del trabajo de usuario)`, async () => {
      const token = await tokenFor(quien);
      const res = await get(ruta, { token });
      matchSnapshot(SUITE, `f33_t6_${quien}_lee_${clave}`, { status: res.status });
    });
  }
}

// Lo que la pantalla del dueño lee como «puedo operar» sale FALSO para quien mira lo de otro. Se fija
// con las observaciones, que en esta fixture tienen dos: el dueño puede añadir, el admin no. (El panel
// hace lo mismo con cada `can_*` —`soloLectura`, probado en su unitario—, pero aquí responde 404 para
// todos: la fixture no da a "usuario" acceso operativo a la definición, ver `user_workspace`.)
test("observaciones de usuario: el dueño opera, el admin sólo ve", async () => {
  const leer = async (quien) => (await get(`${ENTREGABLE}/observations`, { token: await tokenFor(quien) })).body;
  const [dueno, admin] = [await leer("usuario"), await leer("admin")];
  matchSnapshot(SUITE, "f33_t6_admin_ve_sin_actuar", {
    dueno_can_add: dueno?.can_add,
    admin_can_add: admin?.can_add,
    admin_can_resolve: (admin?.observations ?? []).some((o) => o.can_resolve),
    mismas_observaciones: (dueno?.observations ?? []).length === (admin?.observations ?? []).length,
  });
});

// Las escrituras: el admin recibe 403 de la puerta de la ruta, antes de multer y del cuerpo.
const ESCRITURAS_T6 = [
  ["subir", post, `${ENTREGABLE}/upload-file`],
  ["observar", post, `${ENTREGABLE}/observations`],
  ["resolver", post, `${ENTREGABLE}/observations/1/resolve`],
  ["reset", post, `${ENTREGABLE}/reset-workflow`],
  ["anexar", post, `${ENTREGABLE}/attachments`],
  ["borrar_anexo", del, `${ENTREGABLE}/attachments/1`],
  ["tarea_general", post, `/users/${USUARIO_ID}/general-tasks`],
  ["lanzar", post, `/users/${USUARIO_ID}/process-definitions/${FIXTURE.definitionId}/tasks`],
];
for (const [clave, llamar, ruta] of ESCRITURAS_T6) {
  test(`admin -> ${clave} en el trabajo de usuario -> 403`, async () => {
    const token = await tokenFor("admin");
    const res = await llamar(ruta, { token, body: { message: "en su nombre", title: "en su nombre" } });
    matchSnapshot(SUITE, `f33_t6_admin_escribe_${clave}_denied`, snapshotShape(res));
  });
}
