import { Router } from "express";
import multer from "multer";
import os from "node:os";
import { authMiddleware } from "../../../middlewares/auth.js";
import { loadAccessContext, requirePermissions } from "../../../middlewares/rbac.js";
import {
  createConversationMessage,
  createOrGetProcessThread,
  createOrGetUnitThread,
  downloadConversationAttachment,
  getConversation,
  getProcessThread,
  getUnitThread,
  listConversationMessages,
  listUnitThreads,
  markConversationRead,
  uploadConversationAttachments
} from "../controllers/chat_controller.js";

const router = new Router();
const uploadChatAttachment = multer({
  dest: os.tmpdir(),
  limits: {
    fileSize: 100 * 1024 * 1024,
    files: 5
  }
});

router.use(authMiddleware, loadAccessContext);

// El chat es un recurso del catalogo (`chat`, decision 6 de F33.P1.T6): `chat.leer` para leer y abrir
// una conversacion, `chat.escribir` para publicar en ella. El permiso dice QUIEN usa el chat; QUE
// conversacion puede ver lo sigue diciendo su participacion, que comprueba cada servicio.
// Abrir el hilo de un proceso o de una unidad (`POST .../thread`) es `leer`: lo crea si no existe,
// pero no publica nada que otro lea. Marcar leida una conversacion, tambien.
const leer = requirePermissions("chat.leer");
const escribir = requirePermissions("chat.escribir");

router.get("/conversations/:id", leer, getConversation);
router.get("/conversations/:id/messages", leer, listConversationMessages);
router.post("/conversations/:id/messages", escribir, createConversationMessage);
router.post("/conversations/:id/read", leer, markConversationRead);
router.post("/conversations/:id/attachments", escribir, uploadChatAttachment.array("files", 5), uploadConversationAttachments);
router.get("/conversations/:id/messages/:messageId/attachments/:attachmentIndex", leer, downloadConversationAttachment);

router.get("/processes/:processId/thread", leer, getProcessThread);
router.post("/processes/:processId/thread", leer, createOrGetProcessThread);

router.get("/units", leer, listUnitThreads);
router.get("/units/:unitId/thread", leer, getUnitThread);
router.post("/units/:unitId/thread", leer, createOrGetUnitThread);

export default router;
