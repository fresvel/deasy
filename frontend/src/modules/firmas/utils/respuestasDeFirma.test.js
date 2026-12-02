import { describe, expect, it } from "vitest";
import { fallaAlIniciarLote, leerRespuesta, mensajeDeError, pesoLegible } from "./respuestasDeFirma.js";

const respuestaCon = (texto, status = 200) => ({ status, text: async () => texto });

describe("leerRespuesta", () => {
  it("lee JSON", async () => {
    expect(await leerRespuesta(respuestaCon('{"jobId":"7"}'))).toEqual({ jobId: "7" });
  });

  it("descarta la página HTML de un proxy", async () => {
    expect(await leerRespuesta(respuestaCon("<html><title>413</title></html>", 413))).toEqual({});
  });

  it("conserva un texto plano como mensaje", async () => {
    expect(await leerRespuesta(respuestaCon("Servicio caído"))).toEqual({ message: "Servicio caído" });
  });

  it("un cuerpo vacío es un objeto vacío", async () => {
    expect(await leerRespuesta(respuestaCon(""))).toEqual({});
  });
});

describe("fallaAlIniciarLote", () => {
  it("prefiere lo que dice el servidor", () => {
    expect(fallaAlIniciarLote({ status: 400 }, { error: "Sin certificado" }, 10)).toBe("Sin certificado");
  });

  it("nombra el tamaño ante un 413", () => {
    expect(fallaAlIniciarLote({ status: 413 }, {}, 36.1 * 1024 * 1024)).toMatch(/36,1 MB.*HTTP 413/);
  });

  it("da el código si no hay nada más", () => {
    expect(fallaAlIniciarLote({ status: 502 }, {}, 0)).toBe("Error del servidor (502).");
  });
});

describe("mensajeDeError", () => {
  it("traduce el fallo de validación del certificado", () => {
    expect(mensajeDeError({ error: "The signer's certificate could not be validated" }, "x")).toMatch(/no validados/);
  });

  it("cae al mensaje por defecto", () => {
    expect(mensajeDeError({}, "No se pudo")).toBe("No se pudo");
  });
});

describe("pesoLegible", () => {
  it("da megas con coma decimal", () => {
    expect(pesoLegible(1.5 * 1024 * 1024)).toBe("1,5 MB");
  });
});
