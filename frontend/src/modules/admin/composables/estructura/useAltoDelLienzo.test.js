import { describe, expect, it } from "vitest";
import { ALTO_MINIMO, altoDisponible } from "./useAltoDelLienzo.js";

describe("altoDisponible", () => {
  it("es lo que queda desde donde empieza el lienzo hasta el pie, menos el margen", () => {
    expect(altoDisponible(1000, 144)).toBe(832);
  });
  it("si se quita lo de encima, el lienzo crece lo mismo", () => {
    expect(altoDisponible(1000, 76) - altoDisponible(1000, 144)).toBe(68);
  });
  it("no baja del mínimo aunque la ventana sea muy baja", () => {
    expect(altoDisponible(400, 144)).toBe(ALTO_MINIMO);
  });
});
