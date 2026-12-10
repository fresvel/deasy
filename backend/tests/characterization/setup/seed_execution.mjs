// Setup reproducible de datos de EJECUCIÓN vía API (no vía seed SQL).
//
// La vía self-contained es la ROUTED: el "Proceso por defecto" permite crear una
// tarea ad-hoc que materializa su propio flujo (entrega + firma) en runtime.
//
// Este script, ejecutado por HTTP contra el stack, deja datos deterministas en:
//   tasks, task_items, document_versions,
//   pasos_declarados, participantes_declarados (la receta),
//   recorridos, turnos (la ejecucion, con `accion = 'entrega'`)
// El recorrido de FIRMA se abre al aprobar la entrega, y FIRMAR necesita certificado y
// microservicio: eso se aborda aparte (`scripts/verificar_firma_nueva.mjs`).
//
// Orden reproducible:
//   1) bash scripts/reset-db.sh dev
//   2) node tests/characterization/setup/bootstrap_system.mjs
//   3) node tests/characterization/setup/seed_execution.mjs
//   4) capturar/verificar golden (npm run test:char)

import { post, get } from "../lib/http.mjs";
import { tokenFor } from "../lib/auth.mjs";
import { waitForReady } from "../lib/readiness.mjs";
import { getPostgresPool } from "../../../config/postgres.js";
import { ChatConversationService } from "../../../dominios/chat/index.js";
import { FIXTURE, USERS } from "../config.mjs";

const { unitPositionId: UNIT_POSITION_ID, unitId: UNIT_ID } = FIXTURE;
const { usuarioPersonId: USUARIO_PERSON_ID, adminPersonId: ADMIN_PERSON_ID } = FIXTURE;
const { definitionId: DEFINITION_ID } = FIXTURE;

// El bootstrap siembra el Proceso por defecto como LA PUERTA PARA ENCARGAR (D-59): un vínculo sin
// plantilla, de emisión única y recorrido libre. Su entregable de cada puesto se crea cuando hace
// falta, así que al instalar no hay ninguno. Hasta el 2026-12-10 aquí se comprobaba su plantilla
// «Documento libre», que se retiró. Sólo se comprueba: si falta, el fallo debe apuntar al
// bootstrap, no a un test.
async function assertLaPuerta() {
  const pool = getPostgresPool();
  const [rows] = await pool.query(
    `SELECT v.id
       FROM vinculos v
      WHERE v.edicion_de_proceso_id = ? AND v.edicion_id IS NULL
        AND v.emision = 'unica' AND v.recorrido = 'libre'
      LIMIT 1`,
    [DEFINITION_ID]
  );
  if (!rows.length) {
    throw new Error(
      `La definición ${DEFINITION_ID} no es la puerta para encargar. ¿Corriste setup/bootstrap_system.mjs?`
    );
  }
  console.log("[setup] la puerta presente (vínculo id=%s)", rows[0].id);
}

async function main() {
  await waitForReady();
  const admin = await tokenFor("admin");

  // 0) La puerta la aporta el bootstrap; aquí solo se verifica.
  await assertLaPuerta();

  // 1) Asignar puesto vigente a la persona usuario (idempotente: el endpoint
  //    hace upsert del assignment current).
  const assign = await post(`/admin/sql/units/positions/${UNIT_POSITION_ID}/assign`, {
    token: admin,
    body: { person_id: USUARIO_PERSON_ID },
  });
  console.log("[setup] assign puesto:", assign.status, JSON.stringify(assign.body));

  // 2) Crear la tarea ad-hoc routed como la persona usuario, con flujo de
  //    entrega (usuario) y firma (admin).
  const usuario = await tokenFor("usuario");
  const task = await post(`/users/${USUARIO_PERSON_ID}/general-tasks`, {
    token: usuario,
    body: {
      title: "Informe de evento (characterization seed)",
      description: "Tarea ad-hoc determinista para golden-master.",
      unit_id: UNIT_ID,
      recipient_person_id: USUARIO_PERSON_ID,
      flow: {
        entrega: [{ person_id: USUARIO_PERSON_ID }],
        firma: [{ person_id: ADMIN_PERSON_ID }],
      },
    },
  });
  console.log("[setup] general-task:", task.status, JSON.stringify(task.body));
  if (task.status !== 200 && task.status !== 201) {
    throw new Error(`general-task falló: ${task.status} ${JSON.stringify(task.body)}`);
  }

  // 2.5) Datos de chat deterministas: una conversación de grupo admin + usuario
  //      y un mensaje de admin (materializa conversación + mensaje + notificación
  //      para usuario). Base para el golden del chat.
  //      La conversación se siembra POR EL SERVICIO del dominio y no por HTTP:
  //      `POST /chat/conversations` se retiró el 2026-12-01 (dejaba escribir a
  //      cualquier persona sin relación) y ninguna pantalla lo usaba. El mensaje
  //      sí va por la API, que es lo que materializa la notificación.
  //      Se purgan aquí (hijos primero) para que el golden sea determinista aunque
  //      este setup se reejecute sin resetear la base.
  const pool = getPostgresPool();
  for (const t of [
    "chat_notifications", "chat_message_reads", "chat_message_attachments",
    "chat_messages", "chat_conversation_participants", "chat_conversations",
  ]) {
    await pool.query(`DELETE FROM ${t}`);
  }
  const conv = await new ChatConversationService().createConversation({
    type: "group",
    title: "Chat characterization (seed)",
    participantIds: [ADMIN_PERSON_ID, USUARIO_PERSON_ID],
    createdBy: ADMIN_PERSON_ID,
  });
  const conversationId = conv?.id;
  console.log("[setup] chat conversation: id=", conversationId);
  if (conversationId) {
    const msg = await post(`/chat/conversations/${conversationId}/messages`, {
      token: admin,
      body: { content: "Mensaje determinista de prueba." },
    });
    console.log("[setup] chat message:", msg.status);
  }

  // 2.6) Datos de dossier deterministas: usuario abre su dossier (getOrCreate) y
  //      añade un título, una experiencia (con funcion_catedra array) y un
  //      artículo de investigación. Cubre arrays raíz + anidamiento de
  //      investigación + array-de-strings. Base para el golden del dossier.
  const CEDULA = USERS.usuario.cedula;
  for (const t of ["dossier_items", "dossiers"]) {
    await pool.query(`DELETE FROM ${t}`);
  }
  const dossier = await get(`/dossier/${CEDULA}`, { token: usuario });
  console.log("[setup] dossier getOrCreate:", dossier.status);
  const dTitulo = await post(`/dossier/${CEDULA}/titulos`, {
    token: usuario,
    body: { titulo: "Ing. en Tecnologías de la Información", ies: "PUCESE", nivel: "Grado", tipo: "Presencial", campo_amplio: "TIC", sreg: "REG-0001" },
  });
  const dExp = await post(`/dossier/${CEDULA}/experiencia`, {
    token: usuario,
    body: { institucion: "PUCESE", tipo: "Docencia", modalidad: "Presencial", funcion_catedra: ["Programación", "Bases de datos"] },
  });
  const dArt = await post(`/dossier/${CEDULA}/investigacion/articulos`, {
    token: usuario,
    body: { titulo: "Migración de datos", revista: "Rev. TIC", estado: "Publicado", rol: "Autor", issn: "1234-5678" },
  });
  console.log("[setup] dossier titulo/exp/articulo:", dTitulo.status, dExp.status, dArt.status);

  // 3) Comprobación de poblado.
  // Las cuatro del recorrido sustituyeron a ocho en el paso 4 de la fase 4 del frente 24, asi que
  // esta lista baja de 17 entradas a 9. `documents` salio antes: la tabla murio el 2026-08-23 y
  // llevaba desde entonces dando 404 en silencio.
  for (const t of [
    "tasks", "task_items", "task_item_tenures", "document_versions",
    "pasos_declarados", "participantes_declarados", "recorridos", "turnos",
    "document_signatures",
  ]) {
    const res = await get(`/admin/sql/${t}`, { token: admin });
    const rows = Array.isArray(res.body) ? res.body : res.body?.data ?? res.body?.rows ?? res.body;
    const count = Array.isArray(rows) ? rows.length : "?";
    console.log(`[setup] ${t}: status=${res.status} count=${count}`);
  }
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
