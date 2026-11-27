/**
 * Cómo se traduce lo que un canal sabe de sí mismo a un veredicto que una pantalla pueda pintar.
 *
 * ── POR QUÉ ESTO NO ES UN BOOLEANO ──────────────────────────────────────────────────────────────
 *
 * Porque un booleano ya mintió. `CanalTelegram` devolvía `conectado: true` mientras el sondeo
 * llevaba horas fallando con `EAI_AGAIN api.telegram.org`: la bandera decía «arranqué y nadie me
 * paró», que no es lo mismo que «funciono». La pantalla habría pintado un verde sobre un canal
 * muerto — y eso es exactamente lo que costó trece horas de silencio el 2026-08-31.
 *
 * Así que se devuelven DOS cosas: el veredicto y **QUÉ LO RESPALDA**. Sin lo segundo, quien pinta no
 * puede distinguir una prueba de una suposición, y acaba pintándolas igual.
 */

/** El veredicto. */
export const SALUD = Object.freeze({
  SANO: "sano",
  /** Dice estar bien, pero no hay nada que lo confirme — o arrastra un error. */
  DEGRADADO: "degradado",
  /** WhatsApp esperando que alguien escanee. No es un fallo: es una tarea pendiente. */
  SIN_VINCULAR: "sin_vincular",
  /**
   * ⚠️ DISTINTO DE `CAIDO` A PROPÓSITO: un canal bloqueado NO SE ARREGLA REINICIANDO. Es
   * `BANEO_TEMPORAL` (WhatsApp bloqueó la cuenta un tiempo), `SESION_TOMADA` (otro proceso abrió la
   * misma sesión) o `CLIENTE_ANTICUADO` (WhatsApp cambió y whatsmeow se quedó atrás). Cada uno pide
   * una acción distinta de una persona.
   */
  BLOQUEADO: "bloqueado",
  CAIDO: "caido",
  DESCONOCIDO: "desconocido",
});

/** Qué respalda el veredicto. Es lo que decide si la pantalla puede pintar verde. */
export const EVIDENCIA = Object.freeze({
  /** El bucle de Telegram respondió. Es el nivel más alto: el sondeo **es** la recepción. */
  SONDEO: "sondeo",
  /** La plataforma contestó a una pregunta directa: el transporte dice cómo está la sesión AHORA. */
  PLATAFORMA: "plataforma",
  /** ⚠️ SÓLO la bandera interna del canal. Con esto NUNCA se pinta verde. */
  AFIRMACION: "afirmacion",
});

/**
 * Lo que el transporte de WhatsApp dice de la sesión. Los nombres los pone el servicio `whatsapp`
 * (`whatsapp/tablon.go`) y viajan CRUDOS hasta la pantalla; si cambias uno, cámbialo en los dos
 * sitios y en `semaforo.js` del frontend.
 *
 * Hasta el 2026-11-26 aquí estaban los `WAState` de `whatsapp-web.js` (`TOS_BLOCK`, `CONFLICT`,
 * `DEPRECATED_VERSION`…). Se fueron con la librería.
 */
export const PLATAFORMA = Object.freeze({
  CONECTADA: "CONNECTED",
  DESCONECTADA: "DESCONECTADO",
  /** El servidor dejó de contestar al latido. La sesión puede seguir viva; no se sabe. */
  SIN_LATIDO: "SIN_LATIDO",
  /** WhatsApp bloqueó la cuenta durante un tiempo. Trae cuándo caduca. */
  BANEO_TEMPORAL: "BANEO_TEMPORAL",
  /** Otro proceso abrió esta misma sesión, y WhatsApp sólo deja una conexión por dispositivo. */
  SESION_TOMADA: "SESION_TOMADA",
  /** WhatsApp ya no acepta la versión de whatsmeow con la que está compilado el transporte. */
  CLIENTE_ANTICUADO: "CLIENTE_ANTICUADO",
  /** No es de WhatsApp: es `channels` diciendo que el servicio `whatsapp` no le contesta. */
  TRANSPORTE_CAIDO: "TRANSPORTE_CAIDO",
});

/** Los que significan «esto no se arregla solo». */
export const ESTADOS_BLOQUEADO = Object.freeze([
  PLATAFORMA.BANEO_TEMPORAL,
  PLATAFORMA.SESION_TOMADA,
  PLATAFORMA.CLIENTE_ANTICUADO,
]);
