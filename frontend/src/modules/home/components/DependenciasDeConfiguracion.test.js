// @vitest-environment jsdom

import { describe, expect, it } from "vitest";
import { mount } from "@vue/test-utils";
import DependenciasDeConfiguracion from "./DependenciasDeConfiguracion.vue";

// Las tres cuentas de referencia, con los permisos que les da el catálogo (D-25): el usuario sólo lo
// propio; el gestor, además, escribir en procesos; el administrador, `isAdmin` y la configuración.
const PROPIOS = ["mi_cuenta.leer", "mi_dossier.editar", "mis_tareas.leer", "mis_documentos.leer", "firmas.firmar"];
const cuenta = ({ isAdmin = false, permissions = [] }) => ({ access: { isAdmin, permissions }, permissions });
const USUARIO = cuenta({ permissions: PROPIOS });
const GESTOR = cuenta({ permissions: [...PROPIOS, "procesos.leer", "procesos.editar", "plantillas.crear"] });
const ADMIN = cuenta({ isAdmin: true, permissions: [...PROPIOS, "estructura.crear", "personas.editar"] });

const DEPENDENCIAS = {
  rules: [{ id: 1, display_label: "Regla de reparto" }],
  period_types: [{ id: 2, term_type_name: "Semestral" }],
  templates: [{ id: 3, template_artifact_name: "Informe final" }]
};

const montar = (user) => mount(DependenciasDeConfiguracion, { props: { dependencies: DEPENDENCIAS, user } });
const titulo = (w) => w.find("h2").exists() ? w.find("h2").text() : null;

describe("DependenciasDeConfiguracion", () => {
  it("no sale a quien sólo es usuario", () => {
    const w = montar(USUARIO);
    expect(w.find("article").exists()).toBe(false);
    expect(w.text()).not.toContain("Dependencias de la configuración");
  });

  it("sale al gestor de procesos, con reglas, periodos y paquetes", () => {
    const w = montar(GESTOR);
    expect(titulo(w)).toBe("Dependencias de la configuración");
    expect(w.text()).toContain("Regla de reparto");
    expect(w.text()).toContain("Semestral");
    expect(w.text()).toContain("Informe final");
  });

  it("sale al administrador", () => {
    expect(titulo(montar(ADMIN))).toBe("Dependencias de la configuración");
  });

  it("sin cuenta no sale", () => {
    expect(montar(null).find("article").exists()).toBe(false);
  });

  it("sin dependencias, cada columna dice que no hay", () => {
    const w = mount(DependenciasDeConfiguracion, { props: { dependencies: {}, user: GESTOR } });
    expect(w.text()).toContain("Sin reglas activas para tu alcance.");
    expect(w.text()).toContain("Sin tipos de periodo activos.");
    expect(w.text()).toContain("Sin plantillas vinculadas.");
  });
});
