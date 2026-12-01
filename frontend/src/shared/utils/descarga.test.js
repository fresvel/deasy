import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import {
  RETENCION_DESCARGA_MS,
  RETENCION_PESTANA_MS,
  abrirBlobEnPestana,
  guardarBlob,
  nombreDeContentDisposition,
} from "./descarga.js";

// El entorno de vitest es node: el DOM que tocan estas funciones se simula con lo justo.
let enlace;
let abrir;

beforeEach(() => {
  vi.useFakeTimers();
  enlace = { click: vi.fn(), remove: vi.fn() };
  abrir = vi.fn();
  vi.stubGlobal("URL", { createObjectURL: vi.fn(() => "blob:uno"), revokeObjectURL: vi.fn() });
  vi.stubGlobal("document", {
    createElement: vi.fn(() => enlace),
    body: { appendChild: vi.fn() },
  });
  vi.stubGlobal("window", { open: abrir });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("guardarBlob", () => {
  test("crea el enlace con el nombre, lo pulsa y lo quita", () => {
    const blob = { tipo: "pdf" };
    guardarBlob(blob, "informe.pdf");
    expect(URL.createObjectURL).toHaveBeenCalledWith(blob);
    expect(enlace.href).toBe("blob:uno");
    expect(enlace.download).toBe("informe.pdf");
    expect(document.body.appendChild).toHaveBeenCalledWith(enlace);
    expect(enlace.click).toHaveBeenCalledOnce();
    expect(enlace.remove).toHaveBeenCalledOnce();
  });

  test("libera la URL despues de la retencion, no en el mismo tick", () => {
    guardarBlob({}, "a.zip");
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();
    vi.advanceTimersByTime(RETENCION_DESCARGA_MS);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:uno");
  });
});

describe("abrirBlobEnPestana", () => {
  test("abre en _blank con noopener y libera al minuto", () => {
    abrirBlobEnPestana({});
    expect(abrir).toHaveBeenCalledWith("blob:uno", "_blank", "noopener,noreferrer");
    vi.advanceTimersByTime(RETENCION_PESTANA_MS - 1);
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:uno");
  });
});

describe("nombreDeContentDisposition", () => {
  test("manda filename* (UTF-8) sobre filename", () => {
    const cabecera = `attachment; filename="Informe ?nico.pdf"; filename*=UTF-8''Informe%20%C3%BAnico.pdf`;
    expect(nombreDeContentDisposition(cabecera, "x")).toBe("Informe único.pdf");
  });
  test("filename plano, con o sin comillas", () => {
    expect(nombreDeContentDisposition('attachment; filename="lote.zip"', "x")).toBe("lote.zip");
    expect(nombreDeContentDisposition("attachment; filename=lote.zip", "x")).toBe("lote.zip");
  });
  test("sin cabecera, o sin nombre, el valor por defecto", () => {
    expect(nombreDeContentDisposition(undefined, "plantilla.zip")).toBe("plantilla.zip");
    expect(nombreDeContentDisposition("", "plantilla.zip")).toBe("plantilla.zip");
    expect(nombreDeContentDisposition("inline", "plantilla.zip")).toBe("plantilla.zip");
  });
});
