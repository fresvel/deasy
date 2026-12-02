// El recurso que protege cada tabla del editor de /admin LO DICE EL BACKEND, en `/admin/sql/meta`.
//
// ⚠️ AQUI HABIA UNA COPIA A MANO DE LAS 53 ENTRADAS del mapa del backend, sin ninguna prueba que las
// comparara -- el contenedor del backend ni siquiera ve este codigo--, y con un valor por defecto,
// `process_definitions`. Las dos cosas se retiraron en el frente 20 (P8), cuando se midio que ese
// defecto habia dejado diecinueve tablas, cedulas incluidas, bajo el permiso de procesos. Ahora cada
// vista que carga `meta` registra lo que dice el backend, y una tabla sin registrar NO se puede leer
// ni escribir: se esconde, que es lo mismo que respondera el backend.
const recursosDeTabla = new Map();

export const registrarRecursosDeTablas = (tablas = []) => {
  recursosDeTabla.clear();
  for (const tabla of tablas) {
    if (tabla?.table && tabla?.resource) {
      recursosDeTabla.set(String(tabla.table), String(tabla.resource));
    }
  }
};

export const getStoredUser = () => {
  if (typeof window === "undefined") return null;
  const raw = window.localStorage.getItem("user");
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
};

// Guarda el usuario de la sesion en `localStorage` SIN `datos_personales`.
//
// `GET /users/me` y `PATCH /users/me` le devuelven al titular sus datos personales, y entre ellos
// el genero y la autoidentificacion etnica, que la LOPDP (Art. 4) cuenta como SENSIBLES. Sirven
// para pintar y editar el perfil EN ESA PANTALLA; no para quedarse en el navegador sin fecha de
// caducidad, al alcance de cualquier script de la pagina y de quien use el equipo despues.
//
// Lo que se lee de aqui --roles, permisos, nombre, foto-- no los necesita. Quien quiera los datos
// personales los pide a `/users/me`, que es la unica fuente.
//
// `globalThis` y no `window`: es el mismo objeto en el navegador, y en las pruebas (entorno node, con
// un `localStorage` de mentira) `window` no existe y la escritura se perderia en silencio.
export const storeUser = (user) => {
  const almacen = globalThis.localStorage;
  if (!almacen || !user) return;
  const { datos_personales, ...guardable } = user;
  almacen.setItem("user", JSON.stringify(guardable));
};

const normalizeList = (values = []) =>
  Array.isArray(values)
    ? values.map((value) => String(value || "").trim()).filter(Boolean)
    : [];

export const getUserPermissions = (user = getStoredUser()) => {
  const accessPermissions = normalizeList(user?.access?.permissions);
  const publicPermissions = normalizeList(user?.permissions);
  return [...new Set([...accessPermissions, ...publicPermissions])];
};

// ── QUIÉN PUEDE QUÉ: UNA SOLA DEFINICIÓN (F33.P3.T1, D-21) ─────────────────────────────────────────
//
// ESPEJO de `RbacService.hasPermission`/`can` (backend/services/auth/RbacService.js): esto sólo decide
// qué se ENSEÑA; qué se PERMITE lo decide el backend. Aquí se mira SÓLO LA LISTA: el permiso
// `recurso.accion` está en los permisos de la cuenta. La lista la manda el backend ya EFECTIVA
// (F33.P4.T4): al administrador le añade lo que `isAdmin` le concede, que son los permisos que el
// catálogo DECLARA y no son de lo propio. Hasta el 2026-12-01 aquí `isAdmin` valía por cualquier
// acción no propia, también las que el catálogo no declara, y el admin veía «Agregar», «Editar» y
// «Eliminar» en tablas de `ejecucion`, que sólo declara leer y editar (contra D-25). El frontend no
// tiene catálogo, así que no puede reproducir esa regla: la recibe hecha.
//
// Aquí no se nombra ningún rol, ni por nombre ni por código. Hasta el 2026-12-01 había una lista de
// roles (`hasAnyRole`), el comodín `recurso.manage` (el catálogo de D-25 ya no lo tiene: un comodín que
// nadie concede sólo sirve para concederlo sin querer) y cuatro predicados por rol (`isAdminUser`,
// `canAccessAdmin`, `canAccessProcessManagement`, `canAccessUserSpace`), más un `isAuditorView` de un
// rol que ya no existe.
const esAdministrador = (user) => user?.access?.isAdmin === true;

export const puede = (recurso, accion, user = getStoredUser()) => {
  if (!recurso || !accion) return false;
  return getUserPermissions(user).includes(`${recurso}.${accion}`);
};

// Escribir es cualquier acción que no sea leer (crear, editar, borrar, firmar, publicar…).
const LEER = "leer";
const separar = (permiso) => {
  const punto = permiso.lastIndexOf(".");
  return punto > 0 ? [permiso.slice(0, punto), permiso.slice(punto + 1)] : [permiso, ""];
};
const algunPermiso = (user, cumple) =>
  getUserPermissions(user).some((permiso) => cumple(...separar(permiso)));

export const puedeEscribir = (recurso, user = getStoredUser()) =>
  Boolean(recurso) && algunPermiso(user, (r, a) => r === recurso && a !== LEER);

// ── LOS TRES PERFILES, DEDUCIDOS DE LOS PERMISOS ─────────────────────────────────────────────────
//
// Los recursos de lo PROPIO son los de `ambito: "propio"` de backend/config/rbacCatalog.js (D-25); todo
// lo demás es CONFIGURACIÓN, por área. La configuración de procesos son sus tres recursos.
export const RECURSOS_PROPIOS = Object.freeze(["mi_cuenta", "mi_dossier", "mis_tareas", "mis_documentos", "firmas", "chat"]);
export const RECURSOS_DE_PROCESOS = Object.freeze(["procesos", "plantillas", "lanzamientos"]);
const esPropio = (recurso) => RECURSOS_PROPIOS.includes(recurso);
const esDeProcesos = (recurso) => RECURSOS_DE_PROCESOS.includes(recurso);

// ESPACIO DE USUARIO (`/home`, `/perfil` y sus hijas): algún permiso sobre lo propio, de cualquier
// acción. Se mira la LISTA, sin el comodín del administrador: el comodín abre la configuración, no le da
// a nadie trabajo propio. Desde F33.P2.T7 el rol administrador no tiene nada propio: una cuenta que sólo
// administra no entra y el router la manda a /admin.
export const tieneEspacioDeUsuario = (user = getStoredUser()) =>
  algunPermiso(user, (recurso) => esPropio(recurso));

// GESTIÓN DE PROCESOS (`/procesos`): poder ESCRIBIR en procesos, plantillas o lanzamientos. Escribir y
// no leer, por la regla 2 del dueño (D-21): la gestión enseña lo que se puede modificar.
export const gestionaProcesos = (user = getStoredUser()) =>
  esAdministrador(user) || algunPermiso(user, (recurso, accion) => esDeProcesos(recurso) && accion !== LEER);

// GESTIÓN DEL SISTEMA (`/admin`): poder ESCRIBIR en algún recurso de configuración que no sea de
// procesos. Leer no basta: el rol Procesos lee la estructura, los puestos y el calendario para
// configurar, y eso no le da la gestión del sistema.
export const gestionaElSistema = (user = getStoredUser()) =>
  esAdministrador(user) ||
  algunPermiso(user, (recurso, accion) => !esPropio(recurso) && !esDeProcesos(recurso) && accion !== LEER);

export const perfilesDe = (user = getStoredUser()) => ({
  espacioDeUsuario: tieneEspacioDeUsuario(user),
  gestionDeProcesos: gestionaProcesos(user),
  gestionDelSistema: gestionaElSistema(user)
});

// Tablas runtime: registros materializados/actualizados por los flujos del sistema. Se agrupan aparte
// (bloque "Trazabilidad y soporte") y sus acciones de escritura quedan restringidas (ver AdminTableManager).
export const TRACEABILITY_TABLES = new Set([
  "task_items",
  "task_item_tenures",
  "document_versions",
  // Las subidas de cada versión: las escribe `DeliverableUploadService` al entregar, nunca /admin.
  "document_version_uploads",
  // LA EJECUCION DEL RECORRIDO, que son DOS tablas desde el paso 4 de la fase 4 del frente 24.
  // Eran cuatro --instancia y solicitud, por lado-- y las cuatro se retiraron.
  "recorridos",
  "turnos",
  "document_signatures",
  // La bitacora de accesos sensibles: la escribe el sistema, nunca una persona desde /admin.
  "accesos_sensibles"
]);

export const isTraceabilityTable = (tableName) =>
  TRACEABILITY_TABLES.has(String(tableName || "").trim());

export const resolveAdminTableResource = (tableName = "") =>
  recursosDeTabla.get(String(tableName || "").trim()) ?? null;

const recursoDeTabla = (tableName) => resolveAdminTableResource(tableName);

export const canReadAdminTable = (tableName, user = getStoredUser()) =>
  puede(recursoDeTabla(tableName), "leer", user);

export const canCreateAdminTable = (tableName, user = getStoredUser()) =>
  puede(recursoDeTabla(tableName), "crear", user);

export const canUpdateAdminTable = (tableName, user = getStoredUser()) =>
  puede(recursoDeTabla(tableName), "editar", user);

export const canDeleteAdminTable = (tableName, user = getStoredUser()) =>
  puede(recursoDeTabla(tableName), "borrar", user);

// Una tabla de la gestión se ENSEÑA si se puede crear, editar o borrar en ella (F33.P3.T2, regla 2 de
// D-21). Las que sólo se leen no salen en el menú: si una pantalla de configuración necesita leerlas
// (los desplegables de una clave ajena), las pide por debajo con `all-tables`.
export const canWriteAdminTable = (tableName, user = getStoredUser()) =>
  ["crear", "editar", "borrar"].some((accion) => puede(recursoDeTabla(tableName), accion, user));

// La ruta de entrada tras iniciar sesión: el espacio de usuario si lo tiene --también el administrador
// que además es usuario (F32.P2.T3)--; si no, la gestión que tenga; y sin ninguna, salir. El sistema
// va antes que los procesos: quien lo administra gestiona todo desde /admin (F33.P3.T9), y /procesos
// lo devolvería allí.
export const getDefaultAuthenticatedRoute = (user = getStoredUser()) => {
  if (tieneEspacioDeUsuario(user)) return "/home";
  if (gestionaElSistema(user)) return "/admin";
  if (gestionaProcesos(user)) return "/procesos";
  return "/logout";
};
