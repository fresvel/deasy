/**
 * Extrae el mensaje presentable de un error de axios.
 *
 * Existe porque el backend NO tiene un contrato unico de error, y cada vista de auth se habia adaptado
 * al suyo a mano. Hay dos formas vivas:
 *
 *   { ok: false, error: "Codigo invalido o expirado" }
 *       -> verify_email.js, reset_password.js: el mensaje HUMANO viaja en `error`, y no hay `message`.
 *
 *   { success: false, message: "Error al agregar titulo", error: "<detalle tecnico>" }
 *       -> el helper fail() de dossier_controler.js:123 y la mayoria de controllers: el mensaje humano
 *          esta en `message` y `error` es el volcado de la excepcion, que NO debe verse.
 *
 * De ahi la precedencia `message` -> `error`: cubre las dos sin mostrar nunca un stack al usuario. Con la
 * primera forma no hay `message`, asi que cae a `error`, que es el texto correcto; con la segunda gana
 * `message` y el detalle tecnico se ignora. Invertir el orden romperia la segunda forma.
 *
 * Lo correcto de verdad seria unificar el contrato en el backend; mientras tanto, la traduccion vive en
 * un solo sitio en vez de en cinco.
 *
 * EL `message` DEL PROPIO ERROR SOLO CUENTA SI NO HUBO RESPUESTA. Cuando el servidor contesto, ese
 * texto lo escribe axios --"Request failed with status code 403"--: en ingles y sin motivo. Salia en
 * pantalla cada vez que el cuerpo no traia nada aprovechable (un 502 del proxy, un fichero pedido como
 * blob) o lo traia en la clave que el llamante no miraba (F36.P5.T5: la pestaña de firmas leia solo
 * `message` y el servidor mandaba `error`). Sin respuesta --red caida, o un `throw new Error("...")`
 * propio-- el `message` si es el motivo, y se conserva.
 *
 * @param {unknown} error Error capturado (normalmente de axios).
 * @param {string} fallback Texto a usar cuando no se puede sacar nada mejor.
 * @returns {string}
 */
export const resolveApiErrorMessage = (error, fallback = "Ocurrió un error inesperado.") => {
  const data = error?.response?.data;
  // Se evalua candidato a candidato, no con `a || b`: un mensaje en blanco es truthy y se llevaria el
  // turno del siguiente, dejando al usuario con el fallback generico habiendo un motivo real disponible.
  const candidates = [data?.message, data?.error, error?.response ? null : error?.message];
  const usable = candidates.find((value) => typeof value === "string" && value.trim());
  return usable ?? fallback;
};
