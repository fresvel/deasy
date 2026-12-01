import {
  ADMIN_ROLES,
  MANAGEMENT_ROLES,
  OPERATIVE_READ_ROLES,
  OPERATIVE_WRITE_ROLES,
  PROCESS_MANAGEMENT_ROLES,
  SENSITIVE_RESOURCES,
  TABLE_RESOURCE_MAP
} from "./rbacCatalog.js";

export {
  ADMIN_ROLES,
  MANAGEMENT_ROLES,
  OPERATIVE_READ_ROLES,
  OPERATIVE_WRITE_ROLES,
  PROCESS_MANAGEMENT_ROLES,
  SENSITIVE_RESOURCES,
  TABLE_RESOURCE_MAP
};

// El recurso que protege una tabla del editor de /admin, o NULL si no tiene -- y NULL SE NIEGA.
//
// ⚠️ HASTA EL 2026-09-10 DEVOLVIA `process_definitions` POR DEFECTO. Parecia prudente -- «algo la
// protegera»-- y era lo contrario: diecinueve tablas, cedulas y correos incluidos, quedaron
// gobernadas por el permiso de PROCESOS sin que nadie lo decidiera. GestorProcesos editaba cedulas y
// GestorTalentoHumano, que gestiona personas, no las podia ni leer. Un valor por defecto en un control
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

export const actionForHttpMethod = (method = "GET") => {
  const normalizedMethod = String(method || "GET").toUpperCase();
  if (normalizedMethod === "GET") return "read";
  if (normalizedMethod === "POST") return "create";
  if (normalizedMethod === "PUT" || normalizedMethod === "PATCH") return "update";
  if (normalizedMethod === "DELETE") return "delete";
  return "manage";
};

// QUIÉN TIENE PERFIL DE GESTIÓN, y es el ÚNICO sitio del backend que lo dice (F32.P1.T3).
//
// La API de administración (`/admin/sql/:tabla`) decidía sólo por el permiso del RECURSO de la
// tabla, y el rol `Usuario` tiene `documents`, `fill_flows`, `signature_flows` y `process_execution`
// para SUS documentos: medido el 2026-12-01, `usuario@domain.com` leía `tasks`, `turnos` y
// `document_versions` enteras, sin filtrar por dueño. El permiso por recurso no basta para separar
// «lo mío» de «lo de todos»; hace falta saber además si quien pide es un perfil de gestión.
//
// ⚠️ PROVISIONAL, por nombre de rol. Por decisión del dueño (F32.P2.T2, 2026-12-01) la gestión es
// «por hoy sólo para el gestor de procesos», más el admin (AdminSistema). La lista es
// `PROCESS_MANAGEMENT_ROLES`, que hasta hoy no usaba nadie. Quedan FUERA a sabiendas: Auditor,
// GestorSeguridad, GestorTalentoHumano, GestorUnidades, GestorAcademico y GestorContratacion.
// Y GestorEjecucionProcesos, el rol que todo DOCENTE recibe por su cargo: ejecuta, no gestiona
// (F32.P2.T8, 2026-12-01).
// La definición por PERMISO que pide D-21 es F32.P2.T4/T5: cuando llegue, se sustituye el cuerpo de
// esta función y nada más — el middleware y el router la llaman por su nombre.
export const tienePerfilDeGestion = (access) => {
  const roles = Array.isArray(access?.roleNames) ? access.roleNames : [];
  return roles.some((rol) => PROCESS_MANAGEMENT_ROLES.includes(rol));
};
