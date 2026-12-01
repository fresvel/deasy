// `tienePerfilDeGestion` decide quién pasa a `/admin/sql/:tabla` (F32.P1.T3). Fija las tres
// respuestas del dueño: el admin y el gestor de procesos entran; el usuario, no — aunque tenga
// permisos sobre `documents` y `process_execution` para lo suyo, que es justo lo que le abría la API.
import { strict as assert } from "node:assert";
import { describe, it } from "node:test";

import { ROLE_PERMISSION_MATRIX } from "./rbacCatalog.js";
import { tienePerfilDeGestion } from "./rbacPolicy.js";

describe("tienePerfilDeGestion", () => {
  it("el admin (AdminSistema) tiene perfil de gestión", () => {
    assert.equal(tienePerfilDeGestion({ roleNames: ["AdminSistema", "Usuario"] }), true);
  });

  it("el gestor de procesos tiene perfil de gestión", () => {
    assert.equal(tienePerfilDeGestion({ roleNames: ["GestorProcesos", "Usuario"] }), true);
  });

  it("el usuario NO, aunque escriba en documents y process_execution", () => {
    assert.ok(ROLE_PERMISSION_MATRIX.Usuario.documents.includes("create"));
    assert.ok(ROLE_PERMISSION_MATRIX.Usuario.process_execution.includes("create"));
    assert.equal(tienePerfilDeGestion({ roleNames: ["Usuario"] }), false);
  });

  it("los gestores que no son de procesos quedan fuera (F32.P2.T2)", () => {
    for (const rol of ["Auditor", "GestorSeguridad", "GestorTalentoHumano", "GestorUnidades", "GestorAcademico", "GestorContratacion"]) {
      assert.equal(tienePerfilDeGestion({ roleNames: [rol, "Usuario"] }), false, rol);
    }
  });

  it("el ejecutor (GestorEjecucionProcesos, que todo DOCENTE recibe por su cargo) NO (F32.P2.T8)", () => {
    assert.equal(tienePerfilDeGestion({ roleNames: ["GestorEjecucionProcesos", "Usuario"] }), false);
  });

  it("sin contexto o sin roles, no", () => {
    assert.equal(tienePerfilDeGestion(undefined), false);
    assert.equal(tienePerfilDeGestion({}), false);
    assert.equal(tienePerfilDeGestion({ roleNames: "AdminSistema" }), false);
  });
});
