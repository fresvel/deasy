import "dotenv/config"
import "./config/entornoVigente.js"; // corta el arranque si queda una variable MINIO_* sin renombrar
import http from "node:http";
import express from "express";
import realtimeGateway from "./services/realtime/RealtimeGateway.js";
import AvisoDeCanalCaido from "./services/canales/AvisoDeCanalCaido.js";
import VigilanteDeCanales from "./services/canales/VigilanteDeCanales.js";
import VencimientosDeEstructura from "./services/estructura/VencimientosDeEstructura.js";
import { userRouter, dossierRouter } from "./dominios/identidad/index.js";
import internalRouter from "./routes/internal_router.js";
import admin_router from "./routes/admin_router.js"; // Eliminar al pasar todas las funciones a empresa
import cors from "cors"
import { assertPostgresConnection } from "./config/postgres.js";
import { publishBaseSeedAssets } from "./services/system/SystemBootstrapService.js";
import { sincronizarCatalogoRbac } from "./services/system/sincronizarCatalogoRbac.js";
import DocumentosLegales from "./services/legal/DocumentosLegales.js";
import { ensurePostgresSchema } from "./database/postgres_initializer.js";
import cookieParser from "cookie-parser"
import swaggerJsdoc from "swagger-jsdoc";
import { swaggerDefinition } from "./config/swagger/definition.js";
import swaggerUi from "swagger-ui-express";
import { ROUTES, DOCS_PATH, DOCS_JSON_PATH } from "./config/apiPaths.js";
import sign_router from "./routes/sign_router.js";

import {
  systemRouter as system_router,
} from "./dominios/organizacion/index.js";
import tarea_router from "./routes/tarea_router.js"
import { chatRouter as chat_router, notificationRouter as notification_router } from "./dominios/chat/index.js";
import reset_password_router from "./routes/reset_password_router.js";
import legalRouter from "./routes/legal_router.js";
import email_router from "./routes/email_router.js";
import { authMiddleware } from "./middlewares/auth.js";
import { exigeVerificacionCompleta } from "./middlewares/exigeVerificacionCompleta.js";
import { UserRepository } from "./dominios/identidad/index.js";

const app = express();
app.set("trust proxy", 1);


const PORT = process.env.PORT || 3030


const swaggerOptions = {
  definition: swaggerDefinition,
  apis: []
};

const swaggerSpec = swaggerJsdoc(swaggerOptions);

const whitelist = new Set([
  process.env.ORIGIN1,
  process.env.ORIGIN2,
  process.env.ORIGIN3,
  "http://localhost:8080",
  "http://127.0.0.1:8080",
  "https://localhost:8443",
  "https://127.0.0.1:8443",
  "https://localhost:9443",
  "https://127.0.0.1:9443",
  "https://localhost",
  "https://127.0.0.1"
].filter(Boolean))

const isPrivateOrLoopbackHost = (hostname = "") => {
  const value = String(hostname || "").trim().toLowerCase();

  if (!value) {
    return false;
  }

  if (value === "localhost" || value === "127.0.0.1" || value === "::1") {
    return true;
  }

  if (/^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(value)) {
    return true;
  }

  if (/^192\.168\.\d{1,3}\.\d{1,3}$/.test(value)) {
    return true;
  }

  const match172 = value.match(/^172\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/);
  if (match172) {
    const secondOctet = Number(match172[1]);
    return secondOctet >= 16 && secondOctet <= 31;
  }

  return false;
};

const parseUrl = (value) => {
  try {
    return new URL(value);
  } catch {
    return null;
  }
};

const privateProxyPorts = new Set([
  String(process.env.PROXY_HTTPS_PORT || "").trim(),
  "8443",
  "9443"
].filter(Boolean));

const resolveCorsOrigin = (origin, callback) => {
  const originUrl = parseUrl(origin);
  const isPrivateProxyOrigin = Boolean(
    process.env.DEASY_ENV !== "prod" &&
    originUrl &&
    originUrl.protocol === "https:" &&
    privateProxyPorts.has(originUrl.port) &&
    isPrivateOrLoopbackHost(originUrl.hostname)
  );

  if (!origin || whitelist.has(origin) || isPrivateProxyOrigin) {
    return callback(null, true);
  }

  return callback("Error de cors: " + origin + " not authorized");
};

app.use((req, res, next) => cors({
  origin: (origin, callback) => {
    console.log(`Iniciando CORS`)
    console.log("Origin: " + origin);
    return resolveCorsOrigin(origin, callback);
  },
  credentials: true // Permite el envío de cookies y credenciales
})(req, res, next))


app.use(express.json());
app.use(cookieParser())

app.get("/health", async (req, res) => {
  try {
    await assertPostgresConnection();
    res.status(200).json({
      status: "ok",
      service: "backend",
      database: "ok",
    });
  } catch (error) {
    res.status(503).json({
      status: "error",
      service: "backend",
      database: "error",
      message: error.message,
    });
  }
});

// Swagger SOLO FUERA DE PRODUCCION (auditoria de rutas, 2026-12-01): publico, describe la API entera
// y en produccion no lo consume nadie. La variable es `DEASY_ENV`, la misma que ya decide arriba los
// origenes de CORS: `NODE_ENV` no sirve, porque la imagen publicada lleva `production` tambien en qa.
// En prod `/deasy/docs` y `/deasy/docs.json` no se montan y caen en el 404 de cualquier ruta que no
// existe.
if (process.env.DEASY_ENV !== "prod") {
  app.use(DOCS_PATH, swaggerUi.serve, swaggerUi.setup(swaggerSpec, { explorer: true }));
  app.get(DOCS_JSON_PATH, (req, res) => {
    res.setHeader("Content-Type", "application/json");
    res.send(swaggerSpec);
  });
}

app.use(ROUTES.users, userRouter)
// SOLO microservicios. Lleva su propia guarda; nginx ademas devuelve 404 desde fuera.
app.use(ROUTES.internal, internalRouter)
app.use(ROUTES.resetPassword, reset_password_router)
// PUBLICO a proposito: los textos que hay que aceptar se leen ANTES de tener cuenta.
app.use(ROUTES.legal, legalRouter)
app.use(ROUTES.email, email_router)

// ── LA PUERTA DEL REGISTRO EN TRES PASOS (C8) ────────────────────────────────────────────────
//
// ⚠️ EL GUARDIAN DEL ROUTER DE VUE NO ES UNA PUERTA. Decide que pantalla se pinta; quien tenga el
// token llama aqui directamente y se salta el navegador entero. Este repositorio ya tropezo con eso
// y lo dejo escrito donde dolio --`services/users/UserWorkspaceRepository.js`, en `getTaskItemsForTaskIds`--:
//
//     «El bloqueo era solo visual: la API los servia igual.»
//
// ⚠️ VA DESPUES DE `authMiddleware`, SIEMPRE. Sin `req.user` este middleware no tiene a quien mirar
// y dejaria pasar todo: seria una puerta pintada. Por eso se monta el par, y no solo la puerta.
//
// DONDE SE APLICA: solo en los routers donde la autenticacion ya es obligatoria para TODAS sus
// rutas. `program`, `units` y `GET /tarea?usuario=` no pedian autenticacion NINGUNA (hallazgo del
// 2026-08-31) y no tenian quien las usara: se retiraron el 2026-12-01 (F33). `tarea` conserva solo
// `/supervised-stuck`, con `authMiddleware` ruta a ruta.
//
// `users` se queda fuera a proposito: ahi viven el alta, el acceso y LOS DOS PASOS DE VERIFICACION,
// asi que cerrarlo dejaria a la gente sin poder completar lo que se le exige. Y `internal` tampoco,
// que no la llama un navegador sino `channels`, con su clave compartida.
// Al primer uso, como todo: este fichero es el punto de entrada y su cuerpo corre al final, asi
// que aqui seria inofensivo — pero la puerta `check:instancias` no tiene excepciones, y tenerla
// sin excepciones es justo lo que la hace fiable.
let _userRepositorySingleton = null;
const userRepositorySingleton = () => (_userRepositorySingleton ??= new UserRepository());
const soloVerificados = exigeVerificacionCompleta((id) => userRepositorySingleton().findById(id));
const exigeCuentaCompleta = [authMiddleware, soloVerificados];

app.use(ROUTES.admin, ...exigeCuentaCompleta, admin_router)



app.use(ROUTES.tarea, tarea_router)

app.use(ROUTES.chat, ...exigeCuentaCompleta, chat_router)
app.use(ROUTES.notifications, ...exigeCuentaCompleta, notification_router)

app.use(ROUTES.dossier, ...exigeCuentaCompleta, dossierRouter)

app.use(ROUTES.sign, ...exigeCuentaCompleta, sign_router)
app.use(ROUTES.system, system_router)

app.use(express.static("public"));




const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Publica la semilla base en el almacén EN CADA ARRANQUE (defecto 1.17).
//
// POR QUÉ AQUÍ. `publishBaseSeedAssets` solo colgaba de `ensureDefaultProcess`, que a su vez solo
// corre desde `POST /system/bootstrap/initialize` — y ese endpoint **se niega con 409 en cuanto la
// instalación deja de ser virgen**. Así que en un entorno ya bootstrapeado NO HABÍA NINGÚN CAMINO
// que llevara una semilla actualizada al almacén: ni reiniciar, ni desplegar (`apply-env.sh` solo hace
// `pull` + `up -d`), ni el `POST /generadores_de_documento/sync`, que va en la dirección contraria (lee de
// el almacén y escribe en Postgres, así que con el catálogo viejo solo consolida lo viejo).
//
// Y no era latente: crear una plantilla desde una semilla **descarga del almacén**
// (`templateLifecycle.js:1229`), así que cada plantilla nueva heredaba la semilla obsoleta. Medido:
// el arreglo de `49d41ce4` llevaba un día en el repo y estaba ausente de todas las pilas.
//
// Es SEGURO reescribir en cada arranque porque el centinela de `publishBaseSeedAssets` sigue
// protegiendo lo que el admin edita: solo se republica el catálogo `Seeds/` —que nadie toca a mano—;
// el artifact instanciado `System/` se respeta si ya existe. Coste medido: 48 PUT y ~92 KB, menos de
// un segundo contra un almacén local.
//
// Best-effort a propósito: un almacén caído NO debe impedir que el backend sirva. La función ya captura
// y devuelve `{ published: false, reason }` en vez de lanzar.
const publishSeedsOnBoot = async () => {
  const resultado = await publishBaseSeedAssets();
  if (resultado?.published) {
    console.log(`✅ Semilla base publicada en el almacén (artifact: ${resultado.artifact ? "sí" : "respetado"})`);
    return;
  }
  console.warn(`⚠️  No se pudo publicar la semilla base en el almacén (${resultado?.reason || "desconocido"}). ` +
    "El backend sigue en ejecución; las plantillas nuevas heredarían la semilla anterior.");
};

// EL ARCHIVO LEGAL, EN CADA ARRANQUE.
//
// Dos cosas, y en este orden:
//
//   1. `asegurarBuckets()` comprueba que el bucket de archivo TIENE bloqueo de objetos. La
//      comprobación es pedirle su retención, no crearlo: medido contra el almacén, pedir la creación con
//      bloqueo sobre un bucket que ya existe sin él responde «created successfully» y no bloquea
//      nada. Si no lo tiene, esto LANZA — y hace bien: el bloqueo solo se concede al crear el
//      bucket, así que no hay nada que reparar sobre la marcha, y archivar ahí produciría una
//      prueba que no lo es.
//   2. `adoptarDelArchivo()` reconstruye el índice si la tabla está vacía. La semilla del texto
//      entra por el almacén, y una fila necesita el `object_version_id`, que NO EXISTE hasta después de
//      subir el objeto: por eso no puede ser un `INSERT` del esquema. Con filas, no toca nada.
//
// Best-effort a propósito, igual que la semilla base: un almacén caído no debe impedir que el backend
// sirva. Pero se avisa MUY alto, porque mientras esto falle no hay textos que aceptar y el alta de
// personas se queda sin consentimiento que registrar.
const prepararArchivoLegal = async () => {
  try {
    const legales = new DocumentosLegales();
    await legales.asegurarBuckets();
    const adoptados = await legales.adoptarDelArchivo();
    if (adoptados.length) {
      // Se distingue INDEXADO (fila nueva, instalación virgen) de SELLADO (fila antigua que se
      // quedó sin puntero al salir el texto de la base): son dos situaciones muy distintas y quien
      // lee el arranque necesita saber cuál acaba de ocurrir.
      const detalle = adoptados.map((d) => `${d.clase} ${d.version} [${d.accion}]`).join(", ");
      console.log(`✅ Archivo legal: ${adoptados.length} documento(s) conectados con el almacén (${detalle})`);
      return;
    }
    console.log("✅ Archivo legal verificado (bloqueo de objetos activo)");
  } catch (error) {
    console.error(`⚠️  ARCHIVO LEGAL NO OPERATIVO: ${error.message}`);
    console.error("⚠️  Mientras esto falle no hay textos legales que aceptar. El backend sigue en ejecución.");
  }
};

// LOS PERMISOS NUEVOS DEL CODIGO, EN CADA ARRANQUE (frente 20, P8).
//
// Sin esto, un recurso añadido a `rbacCatalog.js` no llegaba nunca a una base ya instalada, y como una
// tabla sin permiso queda CERRADA, sus tablas se quedaban inaccesibles para todos menos AdminSistema.
// Que añade, que concede y por que no toca lo demas: `services/system/sincronizarCatalogoRbac.js`.
//
// Best-effort A PROPOSITO, y aqui no es comodidad sino que el fallo es SEGURO: si no sincroniza, lo
// nuevo sigue cerrado -- nadie ve de mas--, y la transaccion garantiza que no queda a medias. Tumbar el
// backend por eso dejaria sin servicio TODO (acceso, firmas, tareas) por unos permisos de menos.
//
// ⚠️ NUNCA LANZA, y tiene que seguir asi: se llama dentro del `try` de los reintentos, y un error que
// escapara repetiria veinte veces la inicializacion del esquema y se saltaria la semilla y el archivo
// legal. Va DESPUES del esquema porque necesita las tablas, y antes de lo demas porque no depende de
// el almacén.
const sincronizarPermisosAlArrancar = async () => {
  try {
    const resultado = await sincronizarCatalogoRbac();
    if (!resultado.instalado) {
      console.log("ℹ️  Catalogo RBAC: el sistema no esta instalado; lo siembra el bootstrap.");
      return;
    }
    if (!resultado.recursos.length && !resultado.acciones.length && !resultado.permisos.length) {
      console.log("✅ Catalogo RBAC al dia");
      return;
    }
    console.log(
      `✅ Catalogo RBAC sincronizado: ${resultado.recursos.length} recurso(s), ${resultado.acciones.length} accion(es), ` +
      `${resultado.permisos.length} permiso(s) y ${resultado.concesiones} concesion(es) nuevos ` +
      `(recursos: ${resultado.recursos.join(", ") || "ninguno"})`
    );
  } catch (error) {
    console.error(`⚠️  CATALOGO RBAC SIN SINCRONIZAR: ${error.message}`);
    console.error("⚠️  Los permisos nuevos del codigo no estan en la base y sus tablas siguen CERRADAS. " +
      "No se aplico nada a medias; se reintenta en el proximo arranque. El backend sigue en ejecucion.");
  }
};

const initializeDatabaseWithRetry = async () => {
  const shouldResetSchema = String(process.env.DB_RESET_SCHEMA_ON_START || "0") === "1";
  const maxAttempts = Number(process.env.DB_INIT_MAX_ATTEMPTS || 20);
  const retryDelayMs = Number(process.env.DB_INIT_RETRY_DELAY_MS || 3000);

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      await assertPostgresConnection(); // PostgreSQL vía el adaptador
      await ensurePostgresSchema({ reset: shouldResetSchema });
      console.log("✅ PostgreSQL inicializada correctamente");
      await sincronizarPermisosAlArrancar();
      await publishSeedsOnBoot();
      await prepararArchivoLegal();
      return;
    } catch (error) {
      const isLastAttempt = attempt === maxAttempts;
      console.error(
        `⚠️  Falló la inicialización de PostgreSQL (intento ${attempt}/${maxAttempts}): ${error.message}`
      );
      if (isLastAttempt) {
        console.error("⚠️  Se agotaron los reintentos de PostgreSQL. El backend seguirá en ejecución.");
        return;
      }
      await sleep(retryDelayMs);
    }
  }
};

const startServer = async () => {
  await initializeDatabaseWithRetry();

  const httpServer = http.createServer(app);
  realtimeGateway().init(httpServer, { corsOrigin: resolveCorsOrigin, credentials: true });

  httpServer.listen(PORT, () => {
    console.log(`Servidor iniciado en: http://localhost:${PORT}/deasy/v1/`)
    console.log(`WebSocket (Socket.IO) escuchando en: ws://localhost:${PORT}/socket.io`)
  });

  // ⚠️ EL VIGILANTE (C10). La pantalla de canales arregló que el estado mintiera; NO arregló que
  // nadie mire. El 2026-08-31 el servicio estuvo TRECE HORAS parado y la información habría estado
  // disponible todo el tiempo — para quien hubiera abierto la pantalla, y nadie la abrió.
  //
  // ⚠️ Se arranca DESPUÉS de escuchar, y con su propio umbral de 5 min: durante el arranque todo
  // parece caído, y sin eso cada despliegue mandaría una alerta.
  //
  // ⚠️ Y VIVE EN ESTE PROCESO, que está fijado a UNA instancia (`replicas: 1`, por el tiempo real).
  // Con dos, las dos vigilarían y cada aviso llegaría por duplicado. Escalar el backend exige
  // resolver esto ANTES, no después.
  new VigilanteDeCanales({
    avisador: new AvisoDeCanalCaido({ realtime: realtimeGateway() }),
  }).iniciar();

  // ⚠️ LOS VENCIMIENTOS DE LA ESTRUCTURA (frente 27). Una supresión con fecha futura no despierta a
  // ningún disparador el día que llega: nadie escribe nada. Esta tarea aplica sus efectos —revocar
  // roles, cancelar vacantes— al arrancar y después cada hora. También vive en este proceso, y
  // también cuenta con que sea UNA instancia; a diferencia del vigilante, con dos no rompería nada,
  // porque repetirla no hace daño.
  new VencimientosDeEstructura().iniciar();
};

startServer();
