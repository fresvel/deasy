// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import { effectScope } from "vue";
import { useWorkspaceChrome } from "./useWorkspaceChrome.js";

/* jsdom no trae `matchMedia`: se simula con una consulta que se puede cambiar a mano y que cuenta sus
   oyentes, para probar el cruce del umbral y la limpieza. */
const simularPantalla = (escritorio) => {
  const oyentes = new Set();
  const consulta = {
    matches: escritorio,
    addEventListener: vi.fn((_, fn) => oyentes.add(fn)),
    removeEventListener: vi.fn((_, fn) => oyentes.delete(fn))
  };
  window.matchMedia = vi.fn(() => consulta);
  return {
    consulta,
    oyentes,
    cambiarA(nuevo) {
      consulta.matches = nuevo;
      oyentes.forEach((fn) => fn({ matches: nuevo }));
    }
  };
};

const enAmbito = () => {
  const ambito = effectScope();
  const chrome = ambito.run(() => useWorkspaceChrome());
  return { ambito, chrome };
};

afterEach(() => {
  delete window.matchMedia;
});

describe("useWorkspaceChrome", () => {
  describe("el aside", () => {
    it("en escritorio esta siempre abierto, aunque se pida cerrarlo", () => {
      simularPantalla(true);
      const { asideAbierto, toggleMenu, closeMenu } = useWorkspaceChrome();
      expect(asideAbierto.value).toBe(true);
      toggleMenu();
      toggleMenu();
      closeMenu();
      expect(asideAbierto.value).toBe(true);
    });

    it("en movil arranca cerrado; el boton lo alterna y closeMenu lo cierra", () => {
      simularPantalla(false);
      const { asideAbierto, toggleMenu, closeMenu } = useWorkspaceChrome();
      expect(asideAbierto.value).toBe(false);
      toggleMenu();
      expect(asideAbierto.value).toBe(true);
      toggleMenu();
      expect(asideAbierto.value).toBe(false);
      toggleMenu();
      closeMenu();
      expect(asideAbierto.value).toBe(false);
    });

    it("sin matchMedia decide por el ancho de la ventana", () => {
      Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: 1440 });
      expect(useWorkspaceChrome().asideAbierto.value).toBe(true);
      Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: 800 });
      expect(useWorkspaceChrome().asideAbierto.value).toBe(false);
    });

    it("de movil (cerrado) a escritorio, el aside se ve abierto; al volver, cerrado", () => {
      const pantalla = simularPantalla(false);
      const { ambito, chrome } = enAmbito();
      expect(chrome.asideAbierto.value).toBe(false);
      pantalla.cambiarA(true);
      expect(chrome.asideAbierto.value).toBe(true);
      pantalla.cambiarA(false);
      expect(chrome.asideAbierto.value).toBe(false);
      ambito.stop();
    });

    it("lo abierto en movil se olvida al cruzar el umbral", () => {
      const pantalla = simularPantalla(false);
      const { ambito, chrome } = enAmbito();
      chrome.toggleMenu();
      pantalla.cambiarA(true);
      pantalla.cambiarA(false);
      expect(chrome.asideAbierto.value).toBe(false);
      ambito.stop();
    });

    it("al cerrar el ambito retira su oyente", () => {
      const pantalla = simularPantalla(true);
      const { ambito } = enAmbito();
      expect(pantalla.oyentes.size).toBe(1);
      ambito.stop();
      expect(pantalla.oyentes.size).toBe(0);
    });

    it("cada vista recibe su propio estado, no uno compartido", () => {
      simularPantalla(false);
      const a = useWorkspaceChrome();
      const b = useWorkspaceChrome();
      a.toggleMenu();
      expect(a.asideAbierto.value).toBe(true);
      expect(b.asideAbierto.value).toBe(false);
    });
  });

  describe("notificaciones", () => {
    it("arrancan cerradas; toggleNotify alterna y closeNotify cierra", () => {
      const { showNotify, toggleNotify, closeNotify } = useWorkspaceChrome();
      expect(showNotify.value).toBe(false);
      toggleNotify();
      expect(showNotify.value).toBe(true);
      closeNotify();
      expect(showNotify.value).toBe(false);
    });

    it("el menu y las notificaciones son independientes", () => {
      simularPantalla(false);
      const { menuOpen, showNotify, toggleMenu } = useWorkspaceChrome();
      toggleMenu();
      expect(showNotify.value).toBe(false);
      expect(menuOpen.value).toBe(true);
    });
  });
});
