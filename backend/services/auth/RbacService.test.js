// Tests unitarios del cálculo de permisos del backend (RbacService).
//
// Es la fuente de verdad de la autorización. Su ESPEJO en el frontend es
// frontend/src/core/utils/accessControl.js — misma lógica core (`res.action ||
// res.manage`), con una diferencia intencional: aquí `access.isAdmin` viene
// precomputado; allí se deriva de los roles. Si alguna de las dos deriva, su test
// falla y el de la otra no, lo que hace visible la divergencia en revisión.
//
// hasAnyRole/hasPermission/can no tocan `this.pool`, así que se instancia sin BD.

import test from "node:test";
import assert from "node:assert/strict";

import RbacService from "./RbacService.js";

const rbac = new RbacService(null);

// --- hasPermission -----------------------------------------------------------

test("hasPermission concede todo a un access con isAdmin, sin mirar la lista", () => {
  assert.equal(rbac.hasPermission({ isAdmin: true, permissions: [] }, "cualquier.cosa"), true);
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

test("can concede si existe el permiso .manage del recurso", () => {
  // manage es el comodín: cubre cualquier acción sobre el recurso.
  const access = { permissions: ["units.manage"] };
  assert.equal(rbac.can(access, "units", "create"), true);
  assert.equal(rbac.can(access, "units", "delete"), true);
  assert.equal(rbac.can(access, "units", "read"), true);
});

test("can rechaza si no hay ni el permiso exacto ni el .manage", () => {
  const access = { permissions: ["units.read"] };
  assert.equal(rbac.can(access, "units", "create"), false);
});

test("can rechaza recurso o acción vacíos", () => {
  const access = { permissions: ["units.manage"] };
  assert.equal(rbac.can(access, "", "create"), false);
  assert.equal(rbac.can(access, "units", ""), false);
});

test("can concede todo a un admin vía el corto-circuito de hasPermission", () => {
  assert.equal(rbac.can({ isAdmin: true }, "loquesea", "create"), true);
});

// --- hasAnyRole: por CODIGO de rol (F33.P2.T1) --------------------------------

test("hasAnyRole detecta la intersección por código de rol", () => {
  const access = { roleNames: ["Usuario", "Procesos"], roleCodes: ["usuario", "procesos"] };
  assert.equal(rbac.hasAnyRole(access, ["procesos"]), true);
  assert.equal(rbac.hasAnyRole(access, ["administrador"]), false);
});

test("hasAnyRole no mira el nombre: un rol renombrado sigue siendo el mismo", () => {
  const access = { roleNames: ["Dirección del sistema"], roleCodes: ["administrador"] };
  assert.equal(rbac.hasAnyRole(access, ["administrador"]), true);
  assert.equal(rbac.hasAnyRole({ roleNames: ["administrador"], roleCodes: [] }, ["administrador"]), false);
});

test("hasAnyRole es seguro ante access nulo o lista vacía", () => {
  assert.equal(rbac.hasAnyRole(null, ["usuario"]), false);
  assert.equal(rbac.hasAnyRole({ roleCodes: ["usuario"] }, []), false);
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
