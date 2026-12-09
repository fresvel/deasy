import { describe, expect, it } from "vitest";
import { resolveApiErrorMessage } from "./apiError.js";

describe("resolveApiErrorMessage", () => {
  describe("las dos formas de error que el backend tiene vivas", () => {
    it("forma { ok, error }: usa error, porque ahi va el mensaje humano", () => {
      // verify_email.js:94, reset_password.js:43 — no mandan `message`.
      const error = { response: { data: { ok: false, error: "Código inválido o expirado" } } };
      expect(resolveApiErrorMessage(error)).toBe("Código inválido o expirado");
    });

    it("forma { success, message, error }: usa message y NUNCA el detalle tecnico", () => {
      // fail() de dossier_controler.js:123 — `error` es el volcado de la excepcion.
      const error = {
        response: {
          data: {
            success: false,
            message: "Error al agregar título",
            error: "TypeError: Cannot read properties of undefined (reading 'id')"
          }
        }
      };
      expect(resolveApiErrorMessage(error)).toBe("Error al agregar título");
    });

    it("forma { message } a secas", () => {
      const error = { response: { data: { message: "Certificado no encontrado." } } };
      expect(resolveApiErrorMessage(error)).toBe("Certificado no encontrado.");
    });
  });

  describe("cadena de respaldo", () => {
    it("sin cuerpo util, cae al message del propio error", () => {
      const error = { message: "Network Error" };
      expect(resolveApiErrorMessage(error)).toBe("Network Error");
    });

    it("sin nada aprovechable, usa el fallback dado", () => {
      expect(resolveApiErrorMessage({}, "No se pudo iniciar sesión")).toBe("No se pudo iniciar sesión");
    });

    it("tiene un fallback por defecto", () => {
      expect(resolveApiErrorMessage({})).toBe("Ocurrió un error inesperado.");
    });

    it("aguanta null y undefined sin reventar", () => {
      expect(resolveApiErrorMessage(null, "x")).toBe("x");
      expect(resolveApiErrorMessage(undefined, "x")).toBe("x");
    });
  });

  describe("cadenas vacias o en blanco no cuentan como mensaje", () => {
    it.each([[""], ["   "]])("data.message = %j se ignora y sigue la cadena", (value) => {
      const error = { response: { data: { message: value, error: "Motivo real" } } };
      expect(resolveApiErrorMessage(error)).toBe("Motivo real");
    });

    it("si message y error estan vacios, cae al fallback", () => {
      const error = { response: { data: { message: "", error: "" } }, message: "" };
      expect(resolveApiErrorMessage(error, "respaldo")).toBe("respaldo");
    });
  });

  describe("con respuesta del servidor, el message de axios nunca sale", () => {
    // Antes este caso esperaba "Request failed": fijaba justo la fuga (F36.P5.T5).
    it("un cuerpo que no es objeto no rompe nada y cae al fallback", () => {
      const error = { response: { status: 502, data: "<html>502 Bad Gateway</html>" }, message: "Request failed with status code 502" };
      expect(resolveApiErrorMessage(error, "No se pudo cargar.")).toBe("No se pudo cargar.");
    });

    it("un 403 sin motivo en el cuerpo cae al fallback, no al texto de axios", () => {
      const error = { response: { status: 403, data: {} }, message: "Request failed with status code 403" };
      expect(resolveApiErrorMessage(error, "Sin acceso.")).toBe("Sin acceso.");
    });

    it("un 403 con el motivo en `error` lo enseña (la forma de signature-flow)", () => {
      const error = {
        response: { status: 403, data: { error: "No participas en el recorrido de este documento." } },
        message: "Request failed with status code 403",
      };
      expect(resolveApiErrorMessage(error, "x")).toBe("No participas en el recorrido de este documento.");
    });

    it("un fichero pedido como blob no trae cuerpo legible: fallback", () => {
      const error = { response: { status: 404, data: new Blob(["{}"]) }, message: "Request failed with status code 404" };
      expect(resolveApiErrorMessage(error, "No se pudo descargar.")).toBe("No se pudo descargar.");
    });
  });
});
