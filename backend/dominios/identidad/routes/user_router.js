import { Router } from "express";
import {
  createUser,
  getUsers,
  getUserMenu,
  getUserProcessDefinitionPanel,
  getUserDocumentCenter,
  getUserGlobalSignatureCenter,
  createUserProcessTask,
  listTaskItemObservations,
  addTaskItemObservation,
  resolveTaskItemObservation,
  getMyProfile,
  updateMyProfile,
  uploadDeliverablePdf,
  downloadDeliverableTemplate,
  downloadDeliverableFile,
  resetDeliverableWorkflow,
  trazarRecorridoDelEntregable,
  listDeliverableAttachments,
  listDeliverableHandovers,
  uploadDeliverableAttachment,
  deleteDeliverableAttachment,
  downloadDeliverableAttachment,
  createGeneralTask,
  listMyPersonalTemplates,
  listAddableDeliverables,
  searchTaskRecipients,
  listFlowCatalog,
  listMySends,
  listMyReceived
} from "../controllers/user_controler.js";
import {
  descargarPlantillaPersonal,
  listarTodasMisPlantillas,
  renombrarPlantillaPersonal,
  retirarPlantillaPersonal,
  restaurarPlantillaPersonal
} from "../controllers/plantillas_personales_controller.js";
import { loginUser } from "../controllers/login_user.js";
import { recuperarCorreo } from "../controllers/recuperar_correo_controller.js";
import { pedirVerificacionDeTelefono } from "../controllers/telefono_verificacion_controller.js";
import { verificarMiCorreo, reenviarMiCodigo, cambiarMiCorreo, cambiarMiTelefono } from "../controllers/verificacion_registro_controller.js";
import { logoutUser } from "../controllers/logout_user.js";
import { refreshToken } from "../controllers/refresh_token.js";
import { getUserPhoto, updateUserPhoto } from "../controllers/user_photo_controller.js";
import { descargarEscaneoDocumento, subirEscaneoDocumento } from "../controllers/documento_escaneo_controller.js";
import { validatePassword } from "../../../middlewares/val_password.js";
import { uploadProfilePhoto } from "../../../middlewares/uploadProfilePhoto.js";
import { uploadEscaneoDocumento } from "../../../middlewares/uploadEscaneoDocumento.js";
import { handleUploadError } from "../../../middlewares/uploadError.js";
import { badRequest } from "../../../errors/HttpError.js";
import { authMiddleware } from "../../../middlewares/auth.js";
import {
  loadAccessContext,
  requirePersonAccess,
  requirePermissions,
  requireRouteUserAccess
} from "../../../middlewares/rbac.js";
import multer from "multer";
import os from "node:os";
import {
  deleteMyCertificate,
  downloadMyCertificate,
  listMyCertificates,
  setMyDefaultCertificate,
  uploadMyCertificate
} from "../controllers/user_certificate_controller.js";
import { limitaIntentos, limitaYCuenta } from "../../../middlewares/limitaIntentos.js";
import {
  PERSONAL_TEMPLATE_FILE_FIELD,
  describeRejectedPersonalTemplateFile
} from "../../../services/admin/templates/artifacts.js";

const router=new Router();

// 400 explicito en los tres `fileFilter` de este router: rechazar un fichero es culpa del cliente,
// no del servidor. Los recoge `handleUploadError`, montado al final; antes nadie los recogia y
// Express contestaba su pagina HTML con el stack trace completo.
const uploadCertificate = multer({
  dest: os.tmpdir(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const isP12 =
      file.mimetype === "application/x-pkcs12" ||
      file.mimetype === "application/octet-stream" ||
      file.originalname.toLowerCase().endsWith(".p12");
    if (file.fieldname === "certificate" && isP12) {
      return cb(null, true);
    }
    cb(badRequest("Solo se permiten certificados .p12"));
  }
});

const uploadDeliverable = multer({
  dest: os.tmpdir(),
  limits: { fileSize: 30 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const lowerName = file.originalname.toLowerCase();
    const allowedMimeTypes = new Set([
      "application/pdf",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "application/msword",
      "application/vnd.ms-excel"
    ]);
    const allowedExtensions = [".pdf", ".docx", ".xlsx", ".doc", ".xls"];
    const isAllowed =
      allowedMimeTypes.has(file.mimetype) ||
      allowedExtensions.some((extension) => lowerName.endsWith(extension));
    if (file.fieldname === "file" && isAllowed) {
      return cb(null, true);
    }
    cb(badRequest("Solo se permiten archivos PDF, Word o Excel"));
  }
});

// Anexos heterogéneos: acepta documentos, imágenes y comprimidos como evidencias/soportes.
const uploadAttachment = multer({
  dest: os.tmpdir(),
  limits: { fileSize: 50 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const lowerName = file.originalname.toLowerCase();
    const allowedExtensions = [
      ".pdf", ".doc", ".docx", ".xls", ".xlsx", ".ppt", ".pptx",
      ".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg",
      ".csv", ".txt", ".zip", ".rar", ".7z"
    ];
    if (file.fieldname === "file" && allowedExtensions.some((ext) => lowerName.endsWith(ext))) {
      return cb(null, true);
    }
    cb(badRequest("Formato de anexo no permitido."));
  }
});

// El archivo del que nace una plantilla personal al encargar (F25.P3.T10). En memoria y con el
// mismo tope que el borrador de plantilla de /admin, porque es el mismo papel; qué tipos valen lo
// dice la política de `artifacts.js`, que comparten los dos. Una petición JSON pasa de largo.
const uploadPlantillaDelEncargo = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 30 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => {
    const motivo = describeRejectedPersonalTemplateFile(file);
    return motivo ? cb(badRequest(motivo)) : cb(null, true);
  }
});

router.post('/', limitaYCuenta('registro'), validatePassword, createUser)
router.get('/', authMiddleware, loadAccessContext, requirePermissions("personas.leer"), getUsers)

// PÚBLICA, como el login: la usa quien no puede entrar. Pide la contraseña, así que no es un
// oráculo de existencia — ver `RecuperarCorreoService`.
router.post('/recuperar-correo', limitaYCuenta('recuperar_correo'), recuperarCorreo)

// Pedir una llave para verificar UN telefono propio. Devuelve ya compuestos el enlace de
// Telegram y el de WhatsApp: la pantalla no tiene que saber armarlos.
// ── El registro en tres pasos (C8) ────────────────────────────────────────────────────────────
//
// ⚠️ SIEMPRE SOBRE `me`. La ruta anterior (`POST /email/verify`) aceptaba `{ user_id, code }` SIN
// SESION: cualquiera podia probar codigos contra la cuenta de cualquiera, y de paso averiguar que
// identificadores existen. Atarlo a la sesion no sustituye al limitador de intentos --eso es C9--
// pero reduce el blanco de "cualquiera" a "el mio".
router.post('/me/verificacion/correo', authMiddleware, verificarMiCorreo)
router.post('/me/verificacion/correo/reenviar', authMiddleware, reenviarMiCodigo)

// ⚠️ CORREGIR EL DATO QUE SE ESTA VERIFICANDO. Sin estas dos, una errata en el registro es una
// cuenta MUERTA: el guard exige verificar algo que no se puede recibir, el perfil esta detras de esa
// misma puerta, y el correo y el telefono quedan OCUPADOS --asi que tampoco se puede volver a
// registrar. Cambiar el dato mientras se verifica no debilita nada: lo que se exige es PROBAR lo que
// se declare, no acertar a la primera.
router.put('/me/verificacion/correo', authMiddleware, cambiarMiCorreo)
router.put('/me/verificacion/telefono', authMiddleware, cambiarMiTelefono)

router.post(
  '/me/telefonos/:id/verificacion',
  authMiddleware,
  // Autenticada: el sujeto es la PERSONA, no su IP. Cambiar de red no da intentos nuevos.
  limitaYCuenta('emitir_llave_telefono'),
  loadAccessContext,
  pedirVerificacionDeTelefono
)

// ⚠️ DELANTE DE bcrypt, y ese orden es el punto: la comprobacion de contraseña es cara A PROPOSITO,
// asi que quien dispara contra el acceso no esta solo probando claves, esta gastando nuestro
// procesador. Contar despues no lo evita.
//
// El sujeto es el PAR correo+ip: por IP sola se caeria toda la facultad tras el NAT al quinto
// despiste de cualquiera; por cuenta sola, cualquiera bloquearia una cuenta ajena fallando adrede.
router.post('/login', limitaIntentos('login'), loginUser)
router.post('/logout', logoutUser)
router.post('/refresh-token', refreshToken)

router.get(
  '/:id/menu',
  authMiddleware,
  loadAccessContext,
  requireRouteUserAccess({ resource: "mi_cuenta", action: "leer" }),
  getUserMenu
);
router.get(
  '/:id/process-definitions/:definitionId/panel',
  authMiddleware,
  loadAccessContext,
  requireRouteUserAccess({ resource: "mis_tareas", action: "leer" }),
  getUserProcessDefinitionPanel
);
router.get(
  '/:id/document-center',
  authMiddleware,
  loadAccessContext,
  requireRouteUserAccess({ resource: "mis_documentos", action: "leer" }),
  getUserDocumentCenter
);
router.get(
  '/:id/signature-center',
  authMiddleware,
  loadAccessContext,
  requireRouteUserAccess({ resource: "firmas", action: "leer" }),
  getUserGlobalSignatureCenter
);
router.post(
  '/:id/process-definitions/:definitionId/tasks',
  authMiddleware,
  loadAccessContext,
  requireRouteUserAccess({ resource: "mis_tareas", action: "crear" }),
  createUserProcessTask
);
router.post(
  '/:id/general-tasks',
  authMiddleware,
  loadAccessContext,
  requireRouteUserAccess({ resource: "mis_tareas", action: "crear" }),
  uploadPlantillaDelEncargo.single(PERSONAL_TEMPLATE_FILE_FIELD),
  createGeneralTask
);
router.get(
  '/:id/plantillas-personales',
  authMiddleware,
  loadAccessContext,
  requireRouteUserAccess({ resource: "mis_tareas", action: "leer" }),
  listMyPersonalTemplates
);
// «Mis plantillas» (F25.P3.T17): todas las propias, su archivo, renombrar y retirar. Leer es
// `mis_tareas.leer`; renombrar y retirar, `mis_tareas.editar`, que no tiene equivalente ajeno
// (`PERMISO_SOBRE_OTRO`): nadie las toca en nombre de su dueño. Retirar no borra nada, así que no
// pide una acción `borrar` que el recurso no tiene.
router.get(
  '/:id/plantillas-personales/todas',
  authMiddleware,
  loadAccessContext,
  requireRouteUserAccess({ resource: "mis_tareas", action: "leer" }),
  listarTodasMisPlantillas
);
router.get(
  '/:id/plantillas-personales/:edicionId/archivo',
  authMiddleware,
  loadAccessContext,
  requireRouteUserAccess({ resource: "mis_tareas", action: "leer" }),
  descargarPlantillaPersonal
);
router.patch(
  '/:id/plantillas-personales/:edicionId',
  authMiddleware,
  loadAccessContext,
  requireRouteUserAccess({ resource: "mis_tareas", action: "editar" }),
  renombrarPlantillaPersonal
);
router.post(
  '/:id/plantillas-personales/:edicionId/retirar',
  authMiddleware,
  loadAccessContext,
  requireRouteUserAccess({ resource: "mis_tareas", action: "editar" }),
  retirarPlantillaPersonal,
  restaurarPlantillaPersonal
);
router.post(
  '/:id/plantillas-personales/:edicionId/restaurar',
  authMiddleware,
  loadAccessContext,
  requireRouteUserAccess({ resource: "mis_tareas", action: "editar" }),
  restaurarPlantillaPersonal
);
router.get(
  '/:id/addable-catalogo_documental',
  authMiddleware,
  loadAccessContext,
  requireRouteUserAccess({ resource: "mis_tareas", action: "crear" }),
  listAddableDeliverables
);
router.get(
  '/:id/task-recipients',
  authMiddleware,
  loadAccessContext,
  requireRouteUserAccess({ resource: "mis_tareas", action: "crear" }),
  searchTaskRecipients
);
router.get(
  '/:id/flow-catalog',
  authMiddleware,
  loadAccessContext,
  requireRouteUserAccess({ resource: "mis_tareas", action: "crear" }),
  listFlowCatalog
);
router.get(
  '/:id/my-sends',
  authMiddleware,
  loadAccessContext,
  requireRouteUserAccess({ resource: "mis_tareas", action: "leer" }),
  listMySends
);
router.get(
  '/:id/my-received',
  authMiddleware,
  loadAccessContext,
  requireRouteUserAccess({ resource: "mis_tareas", action: "leer" }),
  listMyReceived
);
router.post(
  '/:id/process-definitions/:definitionId/task-items/:taskItemId/upload-file',
  authMiddleware,
  loadAccessContext,
  requireRouteUserAccess({ resource: "mis_tareas", action: "editar" }),
  uploadDeliverable.single('file'),
  uploadDeliverablePdf
);
router.get(
  '/:id/process-definitions/:definitionId/task-items/:taskItemId/observations',
  authMiddleware,
  loadAccessContext,
  requireRouteUserAccess({ resource: "mis_tareas", action: "leer" }),
  listTaskItemObservations
);
router.post(
  '/:id/process-definitions/:definitionId/task-items/:taskItemId/observations',
  authMiddleware,
  loadAccessContext,
  requireRouteUserAccess({ resource: "mis_tareas", action: "editar" }),
  addTaskItemObservation
);
router.post(
  '/:id/process-definitions/:definitionId/task-items/:taskItemId/observations/:observationId/resolve',
  authMiddleware,
  loadAccessContext,
  requireRouteUserAccess({ resource: "mis_tareas", action: "editar" }),
  resolveTaskItemObservation
);
router.get(
  '/:id/process-definitions/:definitionId/task-items/:taskItemId/attachments',
  authMiddleware,
  loadAccessContext,
  requireRouteUserAccess({ resource: "mis_tareas", action: "leer" }),
  listDeliverableAttachments
);
// Historial de relevos del entregable (defecto 1.10). Mismos middlewares y mismo permiso que los
// anexos de la línea de arriba: quien puede LEER el entregable puede leer por qué cambió de manos.
router.get(
  '/:id/process-definitions/:definitionId/task-items/:taskItemId/handovers',
  authMiddleware,
  loadAccessContext,
  requireRouteUserAccess({ resource: "mis_tareas", action: "leer" }),
  listDeliverableHandovers
);
router.post(
  '/:id/process-definitions/:definitionId/task-items/:taskItemId/attachments',
  authMiddleware,
  loadAccessContext,
  requireRouteUserAccess({ resource: "mis_tareas", action: "editar" }),
  uploadAttachment.single('file'),
  uploadDeliverableAttachment
);
router.get(
  '/:id/process-definitions/:definitionId/task-items/:taskItemId/attachments/:attachmentId/download',
  authMiddleware,
  loadAccessContext,
  requireRouteUserAccess({ resource: "mis_tareas", action: "leer" }),
  downloadDeliverableAttachment
);
router.delete(
  '/:id/process-definitions/:definitionId/task-items/:taskItemId/attachments/:attachmentId',
  authMiddleware,
  loadAccessContext,
  requireRouteUserAccess({ resource: "mis_tareas", action: "editar" }),
  deleteDeliverableAttachment
);
router.get(
  '/:id/process-definitions/:definitionId/task-items/:taskItemId/template-download',
  authMiddleware,
  loadAccessContext,
  requireRouteUserAccess({ resource: "mis_tareas", action: "leer" }),
  downloadDeliverableTemplate
);
router.get(
  '/:id/process-definitions/:definitionId/task-items/:taskItemId/file',
  authMiddleware,
  loadAccessContext,
  requireRouteUserAccess({ resource: "mis_tareas", action: "leer" }),
  downloadDeliverableFile
);
router.post(
  '/:id/process-definitions/:definitionId/task-items/:taskItemId/reset-workflow',
  authMiddleware,
  loadAccessContext,
  requireRouteUserAccess({ resource: "mis_tareas", action: "editar" }),
  resetDeliverableWorkflow
);
// Trazar el recorrido de un entregable de recorrido libre al iniciarlo (F36.P8.T12): editar lo propio.
router.post(
  '/:id/process-definitions/:definitionId/task-items/:taskItemId/recorrido',
  authMiddleware,
  loadAccessContext,
  requireRouteUserAccess({ resource: "mis_tareas", action: "editar" }),
  trazarRecorridoDelEntregable
);

//perfil 
router.get('/me', authMiddleware, loadAccessContext, getMyProfile);
router.patch('/me', authMiddleware, loadAccessContext, requirePermissions("mi_cuenta.editar"), updateMyProfile);
router.get('/me/certificates', authMiddleware, loadAccessContext, requirePermissions("firmas.leer"), listMyCertificates);
router.post('/me/certificates', authMiddleware, loadAccessContext, requirePermissions("firmas.firmar"), uploadCertificate.single('certificate'), uploadMyCertificate);
router.put('/me/certificates/:certificateId/default', authMiddleware, loadAccessContext, requirePermissions("firmas.firmar"), setMyDefaultCertificate);
router.get('/me/certificates/:certificateId/download', authMiddleware, loadAccessContext, requirePermissions("firmas.leer"), downloadMyCertificate);
router.delete('/me/certificates/:certificateId', authMiddleware, loadAccessContext, requirePermissions("firmas.firmar"), deleteMyCertificate);

// Lectura autenticada de la foto. Basta con tener sesion activa: los avatares se
// muestran entre companeros, lo que se corta es el acceso anonimo por /uploads.
// (Decision aceptada en la auditoria de rutas; cambiar la foto si va por permiso, abajo.)
router.get('/:personId/photo', authMiddleware, loadAccessContext, getUserPhoto);

router.put(
  '/:personId/photo',
  authMiddleware,
  loadAccessContext,
  // La propia, `mi_cuenta.editar`; la de otro, `personas.editar` (PERMISO_SOBRE_OTRO).
  requirePersonAccess({ resource: "mi_cuenta", action: "editar" }),
  (req, res, next) => {
    uploadProfilePhoto.single('photo')(req, res, (err) => {
      if (err) {
        return res.status(400).json({ message: err.message || "No se pudo subir la foto." });
      }
      next();
    });
  },
  updateUserPhoto
);

// El PDF del documento de identidad escaneado.
//
// ⚠️ MAS RESTRINGIDO QUE LA FOTO, y a proposito: el avatar lo ve cualquier companero con sesion
// porque sale en listados, chat y firmas; un documento de identidad escaneado NO. Las DOS
// operaciones —leer y subir— son del titular (`mi_cuenta`, decision 3 de F33.P1.T6); el escaneo de
// OTRA persona es una categoria especial y va por `datos_sensibles` (hoy, solo el Administrador).
router.get(
  '/:personId/documento/escaneo',
  authMiddleware,
  loadAccessContext,
  requirePersonAccess({ resource: "mi_cuenta", action: "leer", ajeno: "datos_sensibles.leer" }),
  descargarEscaneoDocumento
);

router.put(
  '/:personId/documento/escaneo',
  authMiddleware,
  loadAccessContext,
  requirePersonAccess({ resource: "mi_cuenta", action: "editar", ajeno: "datos_sensibles.editar" }),
  (req, res, next) => {
    uploadEscaneoDocumento.single('escaneo')(req, res, (err) => {
      if (err) {
        return res.status(400).json({ message: err.message || "No se pudo subir el escaneo." });
      }
      next();
    });
  },
  subirEscaneoDocumento
);

// Va al final a proposito: recoge lo que multer rechaza en CUALQUIERA de las rutas de arriba.
// La foto de perfil NO pasa por aqui: `PUT /:personId/photo` envuelve su propio multer y ya
// responde JSON por su cuenta.
router.use(handleUploadError);

export default router
