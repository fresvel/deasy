// Tests unitarios del cálculo de permisos del backend (RbacService).
//
// Es la fuente de verdad de la autorización. Desde F33.P2.T4 decide sólo por PERMISO: sin
// `hasAnyRole` y sin el comodín `manage`. Su espejo del frontend
// (frontend/src/core/utils/accessControl.js) conserva ambos hasta F33.P3.
//
// hasPermission/can no tocan `this.pool`, así que se instancia sin BD.

import test from "node:test";
import assert from "node:assert/strict";

import RbacService from "./RbacService.js";

const rbac = new RbacService(null);

// --- hasPermission -----------------------------------------------------------

test("hasPermission concede a un access con isAdmin lo que el catalogo declara y no es propio, sin mirar la lista", () => {
  assert.equal(rbac.hasPermission({ isAdmin: true, permissions: [] }, "personas.leer"), true);
  assert.equal(rbac.hasPermission({ isAdmin: true, permissions: [] }, "ejecucion.editar"), true);
  assert.equal(rbac.hasPermission({ isAdmin: true, permissions: [] }, "plantillas.borrar"), true);
});

// F33.P4.T4 (D-25, «cada recurso con solo sus acciones»): `isAdmin` no inventa acciones. `ejecucion`
// declara leer y editar; crear y borrar no existen, y el administrador tampoco los tiene.
test("isAdmin NO concede una accion que el catalogo no declara", () => {
  const admin = { isAdmin: true, permissions: [] };
  for (const codigo of ["ejecucion.crear", "ejecucion.borrar", "bitacora.editar", "lanzamientos.borrar", "cualquier.cosa"]) {
    assert.equal(rbac.hasPermission(admin, codigo), false, codigo);
  }
});

// F33.P2.T7: el Administrador solo administra. `isAdmin` no abre lo propio; lo abre el permiso, que
// solo da el rol Usuario.
test("isAdmin NO abre lo propio: una cuenta con solo Administrador no tiene espacio de trabajo", () => {
  const soloAdmin = { isAdmin: true, permissions: ["personas.leer", "ejecucion.leer"] };
  for (const codigo of ["mi_cuenta.leer", "mi_dossier.editar", "mis_tareas.crear", "mis_documentos.leer", "firmas.firmar", "chat.leer"]) {
    assert.equal(rbac.hasPermission(soloAdmin, codigo), false, codigo);
  }
});

test("un Administrador que ademas es Usuario tiene lo propio por el permiso de su rol Usuario", () => {
  const adminYUsuario = { isAdmin: true, permissions: ["mi_cuenta.leer", "chat.leer"] };
  assert.equal(rbac.hasPermission(adminYUsuario, "mi_cuenta.leer"), true);
  assert.equal(rbac.hasPermission(adminYUsuario, "chat.leer"), true);
  assert.equal(rbac.hasPermission(adminYUsuario, "chat.escribir"), false);
});

test("hasPermission exige que el código esté en la lista de permisos", () => {
  const access = { isAdmin: false, permissions: ["users.read", "documents.update"] };
  assert.equal(rbac.hasPermission(access, "users.read"), true);
  assert.equal(rbac.hasPermission(access, "users.delete"), false);
});

test("hasPermission rechaza un código vacío", () => {
  assert.equal(rbac.hasPermission({ isAdmin: true }, ""), false);
  assert.equal(rbac.hasPermission({ isAdmin: true }, null), false);
});

test("hasPermission es seguro ante un access nulo o sin permisos", () => {
  assert.equal(rbac.hasPermission(null, "users.read"), false);
  assert.equal(rbac.hasPermission({}, "users.read"), false);
});

// --- can: la lógica core espejada con el frontend ----------------------------

test("can concede si existe el permiso exacto de la acción", () => {
  const access = { permissions: ["units.create"] };
  assert.equal(rbac.can(access, "units", "create"), true);
});

test("can NO acepta el comodín manage: el catálogo declara cada acción (F33.P2.T4)", () => {
  const access = { permissions: ["units.manage"] };
  assert.equal(rbac.can(access, "units", "create"), false);
  assert.equal(rbac.can(access, "units", "read"), false);
});

test("can rechaza si no está el permiso exacto", () => {
  const access = { permissions: ["units.read"] };
  assert.equal(rbac.can(access, "units", "create"), false);
});

test("can rechaza recurso o acción vacíos", () => {
  const access = { permissions: ["units.create"] };
  assert.equal(rbac.can(access, "", "create"), false);
  assert.equal(rbac.can(access, "units", ""), false);
});

test("can concede a un admin, por isAdmin, solo las acciones declaradas del recurso", () => {
  assert.equal(rbac.can({ isAdmin: true }, "estructura", "crear"), true);
  assert.equal(rbac.can({ isAdmin: true }, "ejecucion", "crear"), false);
  assert.equal(rbac.can({ isAdmin: true }, "loquesea", "create"), false);
});

// --- Ya no hay decisión por rol (F33.P2.T4) -----------------------------------

test("RbacService ya no ofrece hasAnyRole", () => {
  assert.equal(typeof rbac.hasAnyRole, "undefined");
});

// --- getUserAccess: el administrador y el rol base se reconocen por CÓDIGO ----

const poolCon = ({ asignados = [], base = null, permisos = [] }) => {
  const consultas = [];
  return {
    consultas,
    async query(sql, params) {
      consultas.push({ sql, params });
      if (sql.includes("FROM role_assignments ra")) return [asignados];
      if (sql.includes("FROM roles") && sql.includes("WHERE code = ?")) return [base ? [base] : []];
      if (sql.includes("FROM role_permissions rp")) return [permisos.map((code) => ({ code }))];
      throw new Error(`consulta no prevista: ${sql}`);
    }
  };
};

test("getUserAccess: un administrador RENOMBRADO sigue siendo administrador", async () => {
  const pool = poolCon({ asignados: [{ id: 1, code: "administrador", name: "Dirección del sistema" }], permisos: ["seguridad.leer"] });
  const access = await new RbacService(pool).getUserAccess(7);
  assert.equal(access.isAdmin, true);
  assert.deepEqual(access.roleCodes, ["administrador"]);
  assert.deepEqual(access.roleNames, ["Dirección del sistema"]);
});

test("getUserAccess: la lista del administrador es la EFECTIVA, sus concedidos primero y luego el catalogo de configuracion", async () => {
  const pool = poolCon({ asignados: [{ id: 1, code: "administrador", name: "Administrador" }, { id: 3, code: "usuario", name: "Usuario" }], permisos: ["seguridad.leer", "mi_cuenta.leer"] });
  const access = await new RbacService(pool).getUserAccess(7);
  assert.deepEqual(access.permissions.slice(0, 2), ["seguridad.leer", "mi_cuenta.leer"]);
  assert.ok(access.permissions.includes("ejecucion.editar"));
  assert.ok(!access.permissions.includes("ejecucion.crear"));
  assert.ok(!access.permissions.includes("mis_tareas.crear"), "lo propio no se añade");
  assert.equal(access.permissions.filter((p) => p === "seguridad.leer").length, 1, "sin duplicados");
});

test("getUserAccess: sin rol vigente recibe el rol BASE, buscado por su código y no por su nombre", async () => {
  const pool = poolCon({ base: { id: 3, code: "usuario", name: "Personal" }, permisos: ["mi_cuenta.leer"] });
  const access = await new RbacService(pool).getUserAccess(7);
  const consulta = pool.consultas.find(({ sql }) => sql.includes("WHERE code = ?"));
  assert.deepEqual(consulta.params, ["usuario"]);
  assert.deepEqual(access.roleCodes, ["usuario"]);
  assert.equal(access.roles[0].source, "fallback");
  assert.deepEqual(access.permissions, ["mi_cuenta.leer"]);
  assert.equal(access.isAdmin, false);
});
