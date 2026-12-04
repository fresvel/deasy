import { test } from "node:test";
import assert from "node:assert/strict";
import { errorDelFirmador } from "./rabbit_signer.js";

test("la contraseña equivocada del certificado es un 422 con su code, no un 500", () => {
  const error = errorDelFirmador({
    status: "error",
    code: "CERTIFICADO_CLAVE_INCORRECTA",
    message: "La contraseña del certificado no es correcta."
  });
  assert.equal(error.statusCode, 422);
  assert.equal(error.code, "CERTIFICADO_CLAVE_INCORRECTA");
  assert.equal(error.message, "La contraseña del certificado no es correcta.");
});

test("los cuatro rechazos del certificado salen como 422", () => {
  for (const code of ["CERTIFICADO_CLAVE_INCORRECTA", "CERTIFICADO_INVALIDO", "CERTIFICADO_NO_VIGENTE", "CERTIFICADO_NO_VALIDADO"]) {
    assert.equal(errorDelFirmador({ code, message: "x" }).statusCode, 422, code);
  }
});

test("un error sin code, o con uno que no se conoce, sigue siendo un fallo del servicio", () => {
  for (const respuesta of [{ message: "firma rota" }, { code: "otro", message: "firma rota" }]) {
    const error = errorDelFirmador(respuesta);
    assert.equal(error.statusCode, undefined);
    assert.equal(error.code, undefined);
    assert.equal(error.message, "firma rota");
  }
});

test("sin mensaje, el texto por defecto", () => {
  assert.equal(errorDelFirmador({}).message, "El signer respondió con error.");
});
