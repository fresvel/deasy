import realtimeGateway from "../../../services/realtime/RealtimeGateway.js";
import { logChatInfo } from "./chat_logging.js";

/**
 * Publica eventos de chat en tiempo real a través del gateway de WebSockets
 * (Socket.IO). Sustituye al antiguo broker EMQX: los topics MQTT se mapean a
 * rooms de Socket.IO (conversation:{id}, chat:user:{id}, process:{id}).
 *
 * Se conserva la firma pública `publishMessageCreated(payload)` y su retorno
 * `{ published, publications }` para no tocar a quienes lo consumen
 * (controllers/chat/chat_controller.js).
 */
export default class ChatRealtimePublisherService {
  // ⚠️ LA PASARELA SE RESUELVE AL USARLA, NO AL CONSTRUIR, y no es un detalle de estilo.
  //
  // Antes el parametro por defecto era `gateway = realtimeGateway`, y como `chat_controller` hace
  // `new ChatRealtimePublisherService()` AL CARGAR EL MODULO, esa referencia se leia durante la carga.
  // Mientras `services/realtime/RealtimeGateway.js` importaba tres ficheros de chat directamente
  // funcionaba por casualidad: el controller no entraba en su cadena de inicializacion. Al pasar los
  // imports por `dominios/chat/index.js` (F7.4, 2026-10-07) el barril arrastra tambien los routers, y
  // con ellos el controller, asi que la pasarela se leia a medio inicializar:
  //
  //     ReferenceError: Cannot access 'realtimeGateway' before initialization
  //
  // El ciclo chat <-> realtime ya existia --es uno de los cinco pares mutuos medidos el 2026-10-04--;
  // lo que hizo el barril fue volverlo FATAL. La respuesta no es debilitar la puerta del dominio: es
  // que un servicio no dependa de otro modulo EN TIEMPO DE CARGA. `this.gateway` solo se usa dentro de
  // los metodos, asi que resolverlo ahi es equivalente y quita el acoplamiento de orden.
  constructor(gateway = null) {
    this.gatewayInyectada = gateway;
    this.enabled = String(process.env.CHAT_REALTIME_ENABLED || "true").trim().toLowerCase() !== "false";
  }

  // Sigue admitiendo inyeccion —es como se prueba— pero si no se inyecta nada, se resuelve el
  // singleton la primera vez que hace falta.
  get gateway() {
    return this.gatewayInyectada ?? realtimeGateway();
  }

  async publishMessageCreated(payload) {
    if (!this.enabled) {
      return { published: false, reason: "disabled_by_env" };
    }

    if (!this.gateway?.isReady?.()) {
      return { published: false, reason: "gateway_not_ready" };
    }

    const conversationId = payload?.conversation?.id;
    const messageId = payload?.message?.id;
    if (!conversationId || !messageId) {
      return { published: false, reason: "missing_message_context" };
    }

    const publications = [];
    const envelope = {
      event: "chat.message.created",
      conversation: payload.conversation,
      message: payload.message,
      recipient_person_ids: payload.recipient_person_ids || []
    };

    // Hilo de la conversación.
    this.gateway.emitToConversation(conversationId, "chat.message.created", envelope);
    publications.push({ room: `conversation:${conversationId}`, event: "chat.message.created" });

    // Notificación dirigida a cada destinatario (room chat:user:{personId}, sólo con `chat.leer`).
    const uniqueRecipientIds = Array.from(
      new Set(
        (payload.recipient_person_ids || [])
          .map((value) => Number(value))
          .filter((value) => Number.isFinite(value) && value > 0)
      )
    );

    for (const recipientPersonId of uniqueRecipientIds) {
      this.gateway.emitChatToUser(recipientPersonId, "chat.notification.created", {
        event: "chat.notification.created",
        conversation_id: conversationId,
        message_id: messageId,
        recipient_person_id: recipientPersonId,
        title: payload?.conversation?.title || "Chat del proceso",
        body: payload?.message?.content || "Nuevo mensaje"
      });
      publications.push({ room: `chat:user:${recipientPersonId}`, event: "chat.notification.created" });
    }

    // Thread del proceso, si la conversación está ligada a uno.
    const processId = Number(
      payload?.conversation?.scope?.process_id
      || payload?.conversation?.process_id
      || 0
    );
    if (processId > 0) {
      this.gateway.emitToProcess(processId, "chat.message.created", envelope);
      publications.push({ room: `process:${processId}`, event: "chat.message.created" });
    }

    logChatInfo("chat.realtime.published", {
      conversation_id: conversationId,
      message_id: messageId,
      publications_count: publications.length
    });

    return {
      published: true,
      publications
    };
  }
}
