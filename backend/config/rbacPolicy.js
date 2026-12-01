import {
  ADMIN_ROLES,
  CONFIG_RESOURCES,
  MANAGEMENT_ROLES,
  OPERATIVE_READ_ROLES,
  OPERATIVE_WRITE_ROLES,
  SENSITIVE_RESOURCES,
  TABLE_RESOURCE_MAP
} from "./rbacCatalog.js";

export {
  ADMIN_ROLES,
  CONFIG_RESOURCES,
  MANAGEMENT_ROLES,
  OPERATIVE_READ_ROLES,
  OPERATIVE_WRITE_ROLES,
  SENSITIVE_RESOURCES,
  TABLE_RESOURCE_MAP
};

// El recurso que protege una tabla del editor de /admin, o NULL si no tiene -- y NULL SE NIEGA.
//
// ⚠️ HASTA EL 2026-09-10 DEVOLVIA `process_definitions` POR DEFECTO. Parecia prudente -- «algo la
// protegera»-- y era lo contrario: diecinueve tablas, cedulas y correos incluidos, quedaron
// gobernadas por el permiso de PROCESOS sin que nadie lo decidiera: el gestor de procesos editaba
// cedulas y el de talento humano, que gestiona personas, no las podia ni leer. Un valor por defecto en un control
// de acceso es un permiso que nadie ha concedido.
//
// `Object.hasOwn` y no `MAPA[nombre]`: en un objeto literal, «constructor» o «toString» devuelven
// funciones del prototipo, que son verdaderas.
export const resolveTableResource = (tableName = "") => {
  const nombre = String(tableName || "").trim();
  return Object.hasOwn(TABLE_RESOURCE_MAP, nombre) ? TABLE_RESOURCE_MAP[nombre] : null;
};

// Si los accesos a este recurso van a la bitacora `accesos_sensibles`.
export const esRecursoSensible = (resource) => SENSITIVE_RESOURCES.includes(resource);

// La accion del catalogo que pide cada metodo HTTP en el editor de /admin. Un metodo que no es de
// los cuatro no tiene accion, y sin accion no hay permiso.
export const actionForHttpMethod = (method = "GET") => {
  const normalizedMethod = String(method || "GET").toUpperCase();
  if (normalizedMethod === "GET") return "leer";
  if (normalizedMethod === "POST") return "crear";
  if (normalizedMethod === "PUT" || normalizedMethod === "PATCH") return "editar";
  if (normalizedMethod === "DELETE") return "borrar";
  return null;
};

// QUIÉN TIENE PERFIL DE GESTIÓN, y es el ÚNICO sitio del backend que lo dice (F32.P1.T3).
//
// La API de administración (`/admin/sql/:tabla`) decide por el recurso de la tabla, pero ese recurso
// no basta para separar «lo mío» de «lo de todos»: el editor no mira de quién es la fila. Hasta el
// 2026-12-01 se decidía por una lista de NOMBRES de rol (`PROCESS_MANAGEMENT_ROLES`, provisional).
// Desde F33.P2.T2 se deduce del PERMISO: tiene perfil de gestión quien tiene algún permiso sobre un
// recurso de CONFIGURACIÓN (`ambito: "configuracion"` en el catálogo). El rol `usuario` sólo tiene
// recursos propios (`mi_*`, `mis_*`, `firmas`, `chat`), así que no entra; `procesos` y
// `administrador`, sí. Un rol nuevo de área entra solo, por lo que se le conceda.
const PREFIJOS_DE_CONFIGURACION = CONFIG_RESOURCES.map((recurso) => `${recurso}.`);

export const tienePerfilDeGestion = (access) => {
  if (access?.isAdmin === true) return true;
  const permisos = Array.isArray(access?.permissions) ? access.permissions : [];
  return permisos.some((permiso) =>
    PREFIJOS_DE_CONFIGURACION.some((prefijo) => String(permiso).startsWith(prefijo)));
};
