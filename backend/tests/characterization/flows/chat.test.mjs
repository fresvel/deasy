// Characterization: chat / notificaciones.
//
// El setup crea una conversación de grupo (admin + usuario) con un mensaje, lo
// que materializa conversación + mensaje + notificación. Este golden fija ese
// comportamiento observable — es la RED DE SEGURIDAD para migrar el chat de
// MongoDB a PostgreSQL relacional: el mismo golden debe pasar antes (Mongo) y
// después (SQL).
//
// Se enmascaran los ids opacos (Mongo ObjectId hoy / enteros tras migrar) con
// maskIdKeys, pero se CONSERVAN los person_id (deterministas, del bootstrap) y el
// contenido/título/tipo, que es lo que de verdad fija la conducta.

import { test, before, after } from "node:test";
import { get, post } from "../lib/http.mjs";
import { tokenFor } from "../lib/auth.mjs";
import { snapshotShape } from "../lib/normalize.mjs";
import { matchSnapshot } from "../lib/snapshot.mjs";
import { waitForReady } from "../lib/readiness.mjs";
import { query, closeDb } from "../lib/db.mjs";
import { FIXTURE } from "../config.mjs";

const SUITE = "chat";
// Conserva las referencias a personas (deterministas) y enmascara ids opacos.
const CHAT_OPTS = {
  maskIdKeys: true,
  keep: ["person_id", "recipient_person_id", "sender_person_id", "created_by"],
};

// La conversación sembrada se busca por su título en la base. Antes salía de `GET /chat/conversations`,
// que se retiró el 2026-12-01 (auditoría de rutas, lote 3): ninguna pantalla listaba las
// conversaciones así —el chat entra por el hilo del proceso o de la unidad—. Lo que la lista
// comprobaba de cada conversación (participantes, resumen, `unread_count`) sigue fijado aquí con
// `GET /chat/conversations/:id`, que devuelve la misma forma.
let conversationId = null;
before(async () => {
  await waitForReady();
  const filas = await query(`SELECT id FROM chat_conversations WHERE title = $1`, ["Chat characterization (seed)"]);
  conversationId = filas[0]?.id;
  if (!conversationId) throw new Error("no hay conversación: ¿corriste el setup?");
});

after(async () => {
  await closeDb();
});

test("GET /chat/conversations/:id (admin, creador) -> conversación con mensaje", async () => {
  const token = await tokenFor("admin");
  const res = await get(`/chat/conversations/${conversationId}`, { token });
  matchSnapshot(SUITE, "conversation_admin", snapshotShape(res, CHAT_OPTS));
});

test("GET /chat/conversations/:id (usuario, participante) -> misma conversación, un no leído", async () => {
  const token = await tokenFor("usuario");
  const res = await get(`/chat/conversations/${conversationId}`, { token });
  matchSnapshot(SUITE, "conversation_usuario", snapshotShape(res, CHAT_OPTS));
});

test("GET /chat/conversations/:id/messages -> el mensaje sembrado", async () => {
  const token = await tokenFor("admin");
  const res = await get(`/chat/conversations/${conversationId}/messages`, { token });
  matchSnapshot(SUITE, "messages_admin", snapshotShape(res, CHAT_OPTS));
});

test("GET /chat/conversations/:id sin token -> 401", async () => {
  const res = await get(`/chat/conversations/${conversationId}`);
  matchSnapshot(SUITE, "conversation_no_token", snapshotShape(res));
});

// --- Flujo de MARCAR LEÍDO (mutación) — va DESPUÉS de los tests que dependen
//     del estado no-leído (unread=1, notif sin leer). Determinista porque los
//     tests de un mismo archivo corren en orden y el setup recrea el estado.
//     La notificación que materializó el mensaje se ve aquí: marcar la
//     conversación leída devuelve las notificaciones que cerró. Las rutas que
//     listaban y marcaban notificaciones sueltas (`/notifications`,
//     `/chat/notifications`) se retiraron el 2026-12-01: las notificaciones
//     llegan por Socket.IO y ninguna pantalla las pedía por HTTP. ---

test("POST /chat/conversations/:id/read (usuario) -> marca la conversación leída", async () => {
  const token = await tokenFor("usuario");
  const res = await post(`/chat/conversations/${conversationId}/read`, { token });
  matchSnapshot(SUITE, "mark_conversation_read", snapshotShape(res, CHAT_OPTS));
});

test("GET /chat/conversations/:id (usuario) tras marcar leído -> unread_count 0", async () => {
  const token = await tokenFor("usuario");
  const res = await get(`/chat/conversations/${conversationId}`, { token });
  matchSnapshot(SUITE, "conversation_usuario_after_read", snapshotShape(res, CHAT_OPTS));
});

// --- Process thread (el tipo más complejo: scope + stable_key + participantes
//     derivados del contexto del proceso). Va AL FINAL porque crea una nueva
//     conversación; idempotente por stable_key (setup limpia entre corridas). ---

test("GET /chat/processes/:id/thread antes de crear -> 404 con contexto", async () => {
  const token = await tokenFor("usuario");
  const res = await get(`/chat/processes/${FIXTURE.processId}/thread?scope_unit_id=${FIXTURE.unitId}`, { token });
  matchSnapshot(SUITE, "process_thread_missing", snapshotShape(res, CHAT_OPTS));
});

test("POST /chat/processes/:id/thread -> crea el process_thread con scope", async () => {
  const token = await tokenFor("usuario");
  const res = await post(`/chat/processes/${FIXTURE.processId}/thread?scope_unit_id=${FIXTURE.unitId}`, { token, body: {} });
  matchSnapshot(SUITE, "process_thread_created", snapshotShape(res, CHAT_OPTS));
});

test("POST /chat/units/:unitId/thread -> crea el unit_thread con scope", async () => {
  const token = await tokenFor("usuario");
  const res = await post(`/chat/units/${FIXTURE.unitId}/thread`, { token, body: {} });
  matchSnapshot(SUITE, "unit_thread_created", snapshotShape(res, CHAT_OPTS));
});
