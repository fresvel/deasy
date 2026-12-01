// `tienePerfilDeGestion` decide quién pasa a `/admin/sql/:tabla` (F32.P1.T3). Desde F33.P2.T2 se deduce
// de los PERMISOS, no de una lista de nombres de rol: tiene perfil de gestión quien tiene algún permiso
// sobre un recurso de configuración. El usuario sólo tiene recursos propios, y no entra.
import { strict as assert } from "node:assert";
import { describe, it } from "node:test";

import { CONFIG_RESOURCES, ROLE_PERMISSION_MATRIX, permissionCode } from "./rbacCatalog.js";
import { tienePerfilDeGestion } from "./rbacPolicy.js";

const permisosDe = (...roles) => roles.flatMap((rol) =>
  Object.entries(ROLE_PERMISSION_MATRIX[rol]).flatMap(([recurso, acciones]) =>
    acciones.map((accion) => permissionCode(recurso, accion))));

describe("tienePerfilDeGestion", () => {
  it("el administrador tiene perfil de gestión, por sus permisos y por isAdmin", () => {
    assert.equal(tienePerfilDeGestion({ permissions: permisosDe("administrador", "usuario") }), true);
    assert.equal(tienePerfilDeGestion({ isAdmin: true, permissions: [] }), true);
  });

  it("Procesos tiene perfil de gestión", () => {
    assert.equal(tienePerfilDeGestion({ permissions: permisosDe("procesos", "usuario") }), true);
  });

  it("el usuario NO, aunque escriba en lo suyo (mis_tareas, mi_dossier, firmas)", () => {
    const permisos = permisosDe("usuario");
    assert.ok(permisos.includes("mis_tareas.crear"));
    assert.equal(tienePerfilDeGestion({ permissions: permisos }), false);
  });

  it("basta UN permiso de configuración, aunque sea de lectura: un rol de área nuevo entra solo", () => {
    for (const recurso of CONFIG_RESOURCES) {
      assert.equal(tienePerfilDeGestion({ permissions: [`${recurso}.leer`] }), true, recurso);
    }
  });

  it("no decide por el nombre del rol: un nombre sin permisos no entra", () => {
    assert.equal(tienePerfilDeGestion({ roleNames: ["Administrador"], roleCodes: ["procesos"], permissions: [] }), false);
  });

  it("un prefijo parecido no cuela (procesos_x no es procesos)", () => {
    assert.equal(tienePerfilDeGestion({ permissions: ["procesosx.leer", "mi_cuenta.leer"] }), false);
  });

  it("sin contexto o sin permisos, no", () => {
    assert.equal(tienePerfilDeGestion(undefined), false);
    assert.equal(tienePerfilDeGestion({}), false);
    assert.equal(tienePerfilDeGestion({ permissions: "procesos.leer" }), false);
  });
});
