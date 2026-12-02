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

test("can concede todo a un admin vía el corto-circuito de hasPermission", () => {
  assert.equal(rbac.can({ isAdmin: true }, "loquesea", "create"), true);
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
