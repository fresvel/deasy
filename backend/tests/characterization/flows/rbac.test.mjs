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
import { get, post } from "../lib/http.mjs";
import { tokenFor } from "../lib/auth.mjs";
import { snapshotShape } from "../lib/normalize.mjs";
import { matchSnapshot } from "../lib/snapshot.mjs";
import { waitForReady } from "../lib/readiness.mjs";

const SUITE = "rbac";

before(async () => {
  await waitForReady();
});

test("usuario sin people.create -> POST /admin/sql/units/:id/positions -> 403", async () => {
  const token = await tokenFor("usuario");
  const res = await post("/admin/sql/units/1/positions", { token, body: {} });
  matchSnapshot(SUITE, "usuario_people_create_denied", snapshotShape(res));
});

test("usuario sin process_definitions.create -> POST /admin/process -> 403", async () => {
  const token = await tokenFor("usuario");
  const res = await post("/admin/process", { token, body: {} });
  matchSnapshot(SUITE, "usuario_process_create_denied", snapshotShape(res));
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
// recurso. Aquí sólo se fija el lado POSITIVO (gestor y admin pasan). El 403 del rol Usuario NO se
// puede fijar con la persona "usuario" de esta fixture: su puesto 25 (DOCENTE) la eleva por
// `cargo_role_map` a GestorEjecucionProcesos, que está en PROCESS_MANAGEMENT_ROLES, así que para
// la puerta ES un perfil de gestión (medido 2026-12-01: GET 200 con filas).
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
