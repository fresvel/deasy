import { Router } from "express";
import multer from "multer";
import os from "node:os";
import { authMiddleware } from "../../../middlewares/auth.js";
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

router.use(authMiddleware);

router.get("/conversations/:id", getConversation);
router.get("/conversations/:id/messages", listConversationMessages);
router.post("/conversations/:id/messages", createConversationMessage);
router.post("/conversations/:id/read", markConversationRead);
router.post("/conversations/:id/attachments", uploadChatAttachment.array("files", 5), uploadConversationAttachments);
router.get("/conversations/:id/messages/:messageId/attachments/:attachmentIndex", downloadConversationAttachment);

router.get("/processes/:processId/thread", getProcessThread);
router.post("/processes/:processId/thread", createOrGetProcessThread);

router.get("/units", listUnitThreads);
router.get("/units/:unitId/thread", getUnitThread);
router.post("/units/:unitId/thread", createOrGetUnitThread);

export default router;
