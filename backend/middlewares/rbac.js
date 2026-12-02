import RbacService from "../services/auth/RbacService.js";
import {
  actionForHttpMethod,
  CONFIG_RESOURCES,
  PERMISO_SOBRE_OTRO,
  resolveTableResource,
  tienePerfilDeGestion
} from "../config/rbacPolicy.js";
import { PERMISSION_CATALOG } from "../config/rbacCatalog.js";
import { SQL_TABLE_MAP } from "../config/sqlTables.js";

let _rbacService = null;
const rbacService = () => (_rbacService ??= new RbacService());

const getAuthenticatedUserId = (req) => Number(req.user?.uid || req.auth?.userId || 0);

const can = (access, resource, action) => rbacService().can(access, resource, action);
const tienePermiso = (access, permissionCode) => rbacService().hasPermission(access, permissionCode);

const deny = (res, message = "No tienes permisos para realizar esta accion.") =>
  res.status(403).json({ message });

const ensureAccessContext = async (req, res) => {
  if (req.auth?.access) {
    return req.auth;
  }

  const userId = getAuthenticatedUserId(req);
  const context = await rbacService().getUserAccessContext(userId);
  if (!context) {
    res.status(401).json({ message: "Usuario autenticado no disponible o inactivo." });
    return null;
  }

  req.auth = context;
  req.access = context.access;
  return context;
};

export const loadAccessContext = async (req, res, next) => {
  try {
    const context = await ensureAccessContext(req, res);
    if (!context) return;
    next();
  } catch (error) {
    console.error("Error cargando contexto RBAC:", error);
    res.status(500).json({ message: "No se pudo resolver permisos del usuario." });
  }
};

export const requirePermissions = (requirements, options = {}) => async (req, res, next) => {
  try {
    const context = await ensureAccessContext(req, res);
    if (!context) return;

    const required = Array.isArray(requirements) ? requirements : [requirements];
    const validRequired = required.filter(Boolean);
    const isAllowed = options.all
      ? validRequired.every((permission) => tienePermiso(context.access, permission))
      : validRequired.some((permission) => tienePermiso(context.access, permission));

    if (isAllowed) {
      next();
      return;
    }

    deny(res);
  } catch (error) {
    console.error("Error validando permisos:", error);
    res.status(500).json({ message: "No se pudo validar permisos." });
  }
};

// ── LO PROPIO Y LO DE OTRA PERSONA: UNA SOLA REGLA (F33.P2.T4) ──────────────────────────────────
//
// Pasa el DUEÑO del recurso con su permiso de lo propio (`mis_tareas.leer`), o quien tenga el permiso
// de CONFIGURACION que cubre lo de otros (`ejecucion.leer`). Nada mas: ni nombres ni codigos de rol.
// Hasta el 2026-12-01 cada uno de los cuatro middlewares de abajo llevaba su propio escape por rol
// (una lista de roles «elevados» de lectura y otra de escritura), y tres rutas de `user_router`
// pasaban la suya a mano.
//
// El permiso ajeno sale de `PERMISO_SOBRE_OTRO` (config/rbacCatalog.js), salvo que la ruta declare
// otro (el escaneo del documento: `datos_sensibles`). Un permiso propio sin equivalente ajeno no se
// abre a nadie sobre lo de otro.
export const puedeSobrePersona = (access, { esDueno, propio, ajeno = PERMISO_SOBRE_OTRO[propio] }) => {
  if (esDueno === true && tienePermiso(access, propio)) return true;
  return Boolean(ajeno) && tienePermiso(access, ajeno);
};

const PERMISOS_DEL_CATALOGO = new Set(PERMISSION_CATALOG.map((permiso) => permiso.code));
const PREFIJOS_DE_CONFIGURACION = CONFIG_RESOURCES.map((recurso) => `${recurso}.`);

// Se comprueba AL DECLARAR la ruta: un permiso mal escrito no puede llegar a abrir nada en ejecucion.
// Un permiso ajeno AUSENTE no es un error: es una accion que sobre lo de otro no se abre a nadie
// (las escrituras del espacio de trabajo, F33.P2.T6). Se devuelve `null` y la ruta queda del dueño.
const permisoDeRuta = (codigo, debeSerDeConfiguracion) => {
  if (debeSerDeConfiguracion && !codigo) return null;
  if (!PERMISOS_DEL_CATALOGO.has(codigo)) {
    throw new Error(`El permiso ${codigo} no existe en el catalogo RBAC.`);
  }
  if (debeSerDeConfiguracion && !PREFIJOS_DE_CONFIGURACION.some((prefijo) => codigo.startsWith(prefijo))) {
    throw new Error(`Lo de otra persona se abre con un permiso de configuracion, y ${codigo} no lo es.`);
  }
  return codigo;
};

// `esDueno(req, context)` es lo UNICO que cambia entre los cuatro middlewares de abajo: como se
// reconoce al dueño en la URL (id de cuenta, cedula, id de persona).
const requireSobrePersona = ({ esDueno, resource, action, ajeno, etiqueta }) => {
  const propio = permisoDeRuta(`${resource}.${action}`, false);
  const permisoAjeno = permisoDeRuta(ajeno ?? PERMISO_SOBRE_OTRO[propio] ?? null, true);
  return async (req, res, next) => {
    try {
      const context = await ensureAccessContext(req, res);
      if (!context) return;
      if (puedeSobrePersona(context.access, { esDueno: esDueno(req, context), propio, ajeno: permisoAjeno })) {
        next();
        return;
      }
      deny(res);
    } catch (error) {
      console.error(`Error validando acceso por ${etiqueta}:`, error);
      res.status(500).json({ message: "No se pudo validar acceso del usuario." });
    }
  };
};

const mismoEntero = (a, b) => {
  const objetivo = Number(a);
  return Number.isInteger(objetivo) && objetivo > 0 && objetivo === Number(b);
};

// ── VER NO ES ACTUAR (F33.P2.T6, ampliacion de D-25 del 2026-12-01) ─────────────────────────────
//
// El espacio de trabajo de la persona de la URL (`/users/:id/...`): centro documental, bandeja de
// firmas, envios, recibidos, panel y entregables con sus anexos, observaciones y relevos.
//   · LEERLO: su dueño con el permiso de lo propio, o quien tenga el ajeno de `PERMISO_SOBRE_OTRO`
//     (`ejecucion.leer`). Es la MISMA regla de la ruta, `puedeSobrePersona`: el controlador la
//     repite porque es quien decide de quien son las filas que devuelve.
//   · OPERAR en el (subir, observar, resolver, anexar, reiniciar, crear tareas): SOLO el dueño. No
//     hay permiso que lo abra sobre otro, ni siquiera al Administrador. Por eso `puedeOperar` sale de
//     `esDueno` y no de un permiso: la ruta de la escritura ya exigio el permiso de lo propio.
// Lo que la pantalla lee como «puedo operar» (`can_*`, `actions`) sale de `puedeOperar`.
export const accesoAlTrabajoDe = (req, { propio = "mis_tareas.leer" } = {}) => {
  const quienLlama = Number(req.user?.uid || req.auth?.userId || 0);
  const esDueno = mismoEntero(req.params?.id, quienLlama);
  const access = req.auth?.access ?? req.access;
  return {
    esDueno,
    puedeLeer: Boolean(access) && puedeSobrePersona(access, { esDueno, propio }),
    puedeOperar: esDueno
  };
};

export const requireRouteUserAccess = ({ idParam = "id", resource = "mi_cuenta", action = "leer", ajeno } = {}) =>
  requireSobrePersona({
    esDueno: (req, context) => mismoEntero(req.params?.[idParam], context.userId),
    resource,
    action,
    ajeno,
    etiqueta: "usuario"
  });

export const requireCedulaAccess = ({ cedulaParam = "cedula", resource = "mi_cuenta", action = "leer", ajeno } = {}) =>
  requireSobrePersona({
    esDueno: (req, context) => {
      const objetivo = String(req.params?.[cedulaParam] || "").trim();
      return Boolean(objetivo) && String(context.cedula || "").trim() === objetivo;
    },
    resource,
    action,
    ajeno,
    etiqueta: "cedula"
  });

/**
 * Como `requireCedulaAccess`, pero comparando el ID DE LA PERSONA.
 *
 * Existe porque el `:cedula` de la URL dejo de significar lo que dice: lo que se resolvia era el
 * NUMERO DEL DOCUMENTO PRINCIPAL, sea cedula o pasaporte. Y un pasaporte CAMBIA DE NUMERO al
 * renovarse, asi que la direccion de la foto de una persona cambiaba con su documento. El id no
 * cambia nunca.
 *
 * Se compara como NUMERO y no como texto: `"7"` y `7` son la misma persona, y una comparacion de
 * cadenas los habria dado por distintos — dejando al dueño fuera de su propia foto.
 */
export const requirePersonAccess = ({ personParam = "personId", resource = "mi_cuenta", action = "leer", ajeno } = {}) =>
  requireSobrePersona({
    esDueno: (req, context) => mismoEntero(req.params?.[personParam], context.userId),
    resource,
    action,
    ajeno,
    etiqueta: "persona"
  });

export const requireDossierAccess = (action = "leer") => requireCedulaAccess({ resource: "mi_dossier", action });

// Corta a quien no tiene perfil de gestión ANTES de mirar la tabla, el método o el cuerpo
// (F32.P1.T3). Quién lo tiene lo dice `tienePerfilDeGestion`, en `config/rbacPolicy.js`.
export const requirePerfilDeGestion = async (req, res, next) => {
  try {
    const context = await ensureAccessContext(req, res);
    if (!context) return;
    if (tienePerfilDeGestion(context.access)) {
      next();
      return;
    }
    deny(res, "La API de administracion es solo para perfiles de gestion.");
  } catch (error) {
    console.error("Error validando perfil de gestion:", error);
    res.status(500).json({ message: "No se pudo validar el perfil de gestion." });
  }
};

export const requireSqlAdminPermission = (options = {}) => async (req, res, next) => {
  try {
    const context = await ensureAccessContext(req, res);
    if (!context) return;

    const tableName = req.params?.table || options.table || "";
    const resource = options.resource || resolveTableResource(tableName);
    const action = options.action || actionForHttpMethod(req.method);

    if (!resource) {
      // Una tabla que el editor NO SIRVE sigue su camino, y el servicio responde 400 «Tabla no
      // soportada»: es la verdad y no expone nada, porque no hay filas detras. Lo que se CIERRA es una
      // tabla que el editor SI sirve y a la que nadie dio recurso -- antes caia a
      // `process_definitions`; ver `resolveTableResource`--.
      if (!Object.hasOwn(SQL_TABLE_MAP, tableName)) {
        next();
        return;
      }
      deny(res, `La tabla ${tableName} no tiene recurso asignado y queda cerrada.`);
      return;
    }

    if (can(context.access, resource, action)) {
      // El recurso viaja con la peticion: el controlador lo necesita para saber si el acceso va a la
      // bitacora, y recalcularlo alli seria una segunda fuente de verdad.
      req.recursoRbac = resource;
      next();
      return;
    }

    deny(res, `No tienes permiso ${resource}.${action} para esta operacion.`);
  } catch (error) {
    console.error("Error validando permiso SQL admin:", error);
    res.status(500).json({ message: "No se pudo validar permisos administrativos." });
  }
};
