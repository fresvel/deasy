import { beforeEach, describe, expect, test, vi } from "vitest";

const get = vi.fn();
vi.mock("@/core/services/httpClient", () => ({ default: { get } }));
vi.mock("@/core/config/apiConfig", () => ({ API_ROUTES: { SIGN: "/api/deasy/v1/sign" } }));

const { pedirFirmado, urlDeFirmado } = await import("./firmado.js");

// Con llaves: si la flecha devolviera `get`, vitest lo tomaria por la limpieza del hook y lo llamaria
// al acabar cada test (y en el de fallo, ese `get` rechaza).
beforeEach(() => {
  get.mockReset();
});

describe("urlDeFirmado", () => {
  test("codifica la ruta del almacen en el parametro path", () => {
    expect(urlDeFirmado("9/FIRMAS/a b/doc ñ.pdf")).toBe(
      "/api/deasy/v1/sign/download?path=9%2FFIRMAS%2Fa%20b%2Fdoc%20%C3%B1.pdf"
    );
  });
});

describe("pedirFirmado", () => {
  test("pide la URL como blob y devuelve el blob", async () => {
    const blob = { tipo: "pdf" };
    get.mockResolvedValue({ data: blob });
    await expect(pedirFirmado("x/y.pdf")).resolves.toBe(blob);
    expect(get).toHaveBeenCalledWith("/api/deasy/v1/sign/download?path=x%2Fy.pdf", { responseType: "blob" });
  });

  test("si falla, lanza el mensaje de la pantalla y no el de axios", async () => {
    get.mockRejectedValue(new Error("Request failed with status code 404"));
    await expect(pedirFirmado("x.pdf", "No se pudo visualizar el documento firmado.")).rejects.toThrow(
      "No se pudo visualizar el documento firmado."
    );
    await expect(pedirFirmado("x.pdf")).rejects.toThrow("No se pudo descargar el documento firmado.");
  });
});
