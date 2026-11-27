import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RETARDO_AL_SALIR, useHoverDelNodo } from "./useHoverDelNodo.js";

describe("useHoverDelNodo", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("entrar enciende al instante y salir espera antes de apagar", () => {
    const { hover, entra, sale } = useHoverDelNodo();
    entra();
    expect(hover.value).toBe(true);
    sale();
    vi.advanceTimersByTime(RETARDO_AL_SALIR - 1);
    expect(hover.value).toBe(true);
    vi.advanceTimersByTime(1);
    expect(hover.value).toBe(false);
  });

  it("volver a entrar durante la espera lo deja encendido: es cruzar el hueco hasta el botón", () => {
    const { hover, entra, sale } = useHoverDelNodo();
    entra();
    sale();
    vi.advanceTimersByTime(RETARDO_AL_SALIR / 2);
    entra();
    vi.advanceTimersByTime(RETARDO_AL_SALIR * 2);
    expect(hover.value).toBe(true);
  });
});
