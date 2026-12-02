// @vitest-environment jsdom

/**
 * EN ESCRITORIO LA BARRA LATERAL NO SE PLIEGA (F33.P3.T15, ampliación de D-26).
 *
 * Hasta el 2026-12-01 la barra cerrada era un rail de 88 px (`deasy-sidebar--collapsed`) que se
 * desplegaba al pasar el ratón o el foco (`deasy-sidebar--peek`), y un clic fuera la plegaba. Todo eso
 * se retiró con el botón de tres rayas en escritorio. Lo que este fichero fija es que no vuelva: ni
 * clases de estado, ni plegado por clic fuera, ni oyente global de `click`.
 */

import { describe, expect, it, vi } from "vitest";
import { mount } from "@vue/test-utils";
import AppWorkspaceSidebar from "./AppWorkspaceSidebar.vue";

const montar = (props = {}, opciones = {}) =>
  mount(AppWorkspaceSidebar, {
    props,
    ...opciones,
    global: {
      stubs: {
        SMenu: { template: "<div><slot /></div>" },
        UserProfile: true,
        RouterLink: true
      }
    }
  });

const barra = (wrapper) => wrapper.find(".deasy-sidebar");

describe("AppWorkspaceSidebar — sin rail plegado ni vistazo", () => {
  it.each([true, false])("con show=%s la barra no lleva clase de estado", (show) => {
    expect(barra(montar({ show })).classes()).toEqual(["deasy-sidebar"]);
  });

  it("el raton y el foco no cambian nada", async () => {
    const wrapper = montar({ show: false });
    for (const evento of ["mouseenter", "focusin", "mouseleave", "focusout"]) {
      await barra(wrapper).trigger(evento);
      expect(barra(wrapper).classes()).toEqual(["deasy-sidebar"]);
    }
    expect(wrapper.emitted("close-mobile")).toBeUndefined();
  });
});

describe("AppWorkspaceSidebar — un clic fuera no la pliega", () => {
  it("pulsar fuera con la barra abierta no emite nada", () => {
    const wrapper = montar({ show: true }, { attachTo: document.body });
    const fuera = document.createElement("button");
    document.body.appendChild(fuera);
    fuera.click();
    expect(wrapper.emitted("close-mobile")).toBeUndefined();
    fuera.remove();
    wrapper.unmount();
  });

  it("no registra ningun oyente global de `click`", () => {
    const poner = vi.spyOn(window, "addEventListener");
    montar({ show: true }).unmount();
    expect(poner.mock.calls.filter(([tipo]) => tipo === "click")).toEqual([]);
    poner.mockRestore();
  });
});
