import { randomUUID } from "node:crypto";
import HttpError from "../../errors/HttpError.js";
import {
  consumeRabbitMessages,
  ensureRabbitQueue,
  publishRabbitMessage
} from "./rabbitmq_http.js";

const SIGN_REQUEST_QUEUE = process.env.SIGN_REQUEST_QUEUE || "deasy.sign.request";
const SIGN_VALIDATE_REQUEST_QUEUE = process.env.SIGN_VALIDATE_REQUEST_QUEUE || "deasy.sign.validate.request";
const SIGN_RESPONSE_QUEUE_PREFIX = process.env.SIGN_RESPONSE_QUEUE_PREFIX || "deasy.sign.response";
const SIGN_TIMEOUT_MS = Number(process.env.SIGN_TIMEOUT_MS || 120000);
const SIGN_POLL_MS = Number(process.env.SIGN_POLL_MS || 1000);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// LOS RECHAZOS DEL CERTIFICADO SON DE QUIEN FIRMA, NO DEL SERVIDOR. Hasta el 2026-12-04 cualquier
// respuesta de error del firmador se lanzaba como `Error` pelado y salia como 500: una contraseña
// mal escrita respondia «error del servidor» con el texto de `cryptography` en ingles. El firmador
// marca ahora con un `code` lo que la persona puede corregir (`CertificadoRechazado` y
// `codigo_de_rechazo` en `signer/app.py`), y aqui se vuelve un 422 que lleva ese `code`.
// Lo que llega SIN `code` sigue siendo un fallo del servicio, y un 500.
const RECHAZOS_DEL_CERTIFICADO = new Set([
  "CERTIFICADO_CLAVE_INCORRECTA",
  "CERTIFICADO_INVALIDO",
  "CERTIFICADO_NO_VIGENTE",
  "CERTIFICADO_NO_VALIDADO"
]);

export const errorDelFirmador = (message) => {
  const texto = message?.message || "El signer respondió con error.";
  if (RECHAZOS_DEL_CERTIFICADO.has(message?.code)) {
    return new HttpError(texto, 422, message.code);
  }
  return new Error(texto);
};

const requestSignerQueueJob = async (queue, payload) => {
  const correlationId = randomUUID();
  const responseQueue = `${SIGN_RESPONSE_QUEUE_PREFIX}.${correlationId}`;

  await ensureRabbitQueue(responseQueue);
  await publishRabbitMessage(queue, {
    ...payload,
    correlationId,
    responseQueue
  });

  const startedAt = Date.now();
  while (Date.now() - startedAt < SIGN_TIMEOUT_MS) {
    const messages = await consumeRabbitMessages(responseQueue, 1);
    const message = messages[0]?.payload;
    if (message) {
      if (message.status === "success") {
        return message;
      }
      throw errorDelFirmador(message);
    }
    await sleep(SIGN_POLL_MS);
  }

  throw new Error("Tiempo de espera agotado para la respuesta del signer.");
};

export const requestSignerJob = async (payload) =>
  requestSignerQueueJob(SIGN_REQUEST_QUEUE, payload);

export const requestSignerValidationJob = async (payload) =>
  requestSignerQueueJob(SIGN_VALIDATE_REQUEST_QUEUE, payload);
