import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CLAVE_DE_LA_GRILLA, useGrillaDelMapa } from "./useGrillaDelMapa.js";

describe("useGrillaDelMapa", () => {
  // Las pruebas corren en node, sin navegador: el almacenamiento es un doble con lo que se usa.
  beforeEach(() => {
    const datos = new Map();
    vi.stubGlobal("localStorage", {
      getItem: (clave) => (datos.has(clave) ? datos.get(clave) : null),
      setItem: (clave, valor) => datos.set(clave, String(valor))
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("nace con la grilla puesta", () => {
    expect(useGrillaDelMapa().conGrilla.value).toBe(true);
  });

  it("quitarla se recuerda, y la recuerda también el otro mapa", () => {
    const organigrama = useGrillaDelMapa();
    organigrama.alternarGrilla();
    expect(organigrama.conGrilla.value).toBe(false);
    expect(localStorage.getItem(CLAVE_DE_LA_GRILLA)).toBe("0");
    expect(useGrillaDelMapa().conGrilla.value).toBe(false);
  });

  it("volver a ponerla también se recuerda", () => {
    const mapa = useGrillaDelMapa();
    mapa.alternarGrilla();
    mapa.alternarGrilla();
    expect(useGrillaDelMapa().conGrilla.value).toBe(true);
  });
});
