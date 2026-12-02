/**
 * UNA SECCIÓN DE LA GESTIÓN SIN NADA QUE ENSEÑAR VUELVE A LA PORTADA (F33.P4.T4). /procesos/documentos
 * con el gestor abría una pantalla «Documentos» vacía: ninguna tabla de esa sección es suya.
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("@/core/services/httpClient", () => ({ default: { get: vi.fn() } }));

const { seccionSinContenido } = await import("./gruposDeGestion.js");

describe("seccionSinContenido", () => {
  it("es verdadera si ningún panel tiene tarjetas", () => {
    expect(seccionSinContenido([{ key: "menu", items: [] }, { key: "trazabilidad", items: [] }])).toBe(true);
    expect(seccionSinContenido([{ key: "menu" }])).toBe(true);
    expect(seccionSinContenido([])).toBe(true);
  });

  it("es falsa si algún panel tiene una tarjeta, aunque sea sólo la trazabilidad", () => {
    expect(seccionSinContenido([{ key: "menu", items: [] }, { key: "trazabilidad", items: [{ table: "turnos" }] }])).toBe(false);
    expect(seccionSinContenido([{ key: "menu", items: [{ key: "x" }] }])).toBe(false);
  });
});
