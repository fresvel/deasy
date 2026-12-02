import { describe, expect, it, vi } from "vitest";

vi.mock("@/core/utils/pdfjsSetup", () => ({ pdfjsLib: {} }));

const { cajaCentrada, seleccionDeCaja } = await import("./useVisorPdf.js");

describe("cajaCentrada", () => {
  const visor = { anchoVisor: 600, altoVisor: 800, ancho: 100, alto: 40 };

  it("centra la caja en el puntero", () => {
    expect(cajaCentrada({ x: 300, y: 400, ...visor })).toEqual({ left: 250, top: 380, width: 100, height: 40 });
  });

  it("no deja que la caja salga por la izquierda ni por arriba", () => {
    expect(cajaCentrada({ x: 10, y: 5, ...visor })).toMatchObject({ left: 0, top: 0 });
  });

  it("no deja que la caja salga por la derecha ni por abajo", () => {
    expect(cajaCentrada({ x: 599, y: 799, ...visor })).toMatchObject({ left: 500, top: 760 });
  });

  it("con un visor más estrecho que la caja la pega a la izquierda", () => {
    expect(cajaCentrada({ x: 30, y: 30, ...visor, anchoVisor: 50 })).toMatchObject({ left: 0 });
  });
});

describe("seleccionDeCaja", () => {
  it("pasa a puntos del PDF con el origen abajo", () => {
    const caja = { left: 100, top: 200, width: 124, height: 48 };
    const seleccion = seleccionDeCaja(caja, { pagina: 3, altoPaginaPdf: 842, aPdf: (v) => v });
    expect(seleccion).toEqual({ page: 3, x1: 100, y1: 642, x2: 224, y2: 594 });
  });

  it("aplica la conversión de píxeles a puntos", () => {
    const caja = { left: 10, top: 10, width: 20, height: 20 };
    const seleccion = seleccionDeCaja(caja, { pagina: 1, altoPaginaPdf: 100, aPdf: (v) => v / 2 });
    expect(seleccion).toEqual({ page: 1, x1: 5, y1: 95, x2: 15, y2: 85 });
  });
});
