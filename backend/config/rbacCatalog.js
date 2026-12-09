// EL CATALOGO RBAC (frente 33, D-24 y D-25). Es la unica fuente: lo siembra el bootstrap
// (`seedBaseRbacCatalog`, que ademas BORRA lo que aqui ya no esta) y lo repone el arranque
// (`sincronizarCatalogoRbac`, que añade lo que falta y solo retira lo que `AMBITOS_VEDADOS` veda).
//
// TRES ROLES Y NINGUNO MAS (D-24). Cada uno con un CODIGO FIJO ademas del nombre que se ve: el
// sistema reconoce a sus roles por el codigo --el administrador de `/setup`, el rol base que recibe
// quien no tiene ninguno--, asi que renombrar un rol en /admin no reabre la instalacion ni deja a
// nadie sin permisos. Hasta el 2026-12-01 `/setup` contaba administradores por el TEXTO
// `AdminSistema` y `RbacService` daba `Usuario` por nombre.
//
// CADA RECURSO DECLARA SOLO SUS ACCIONES (D-25). Antes los permisos salian de recursos × 5 acciones
// (100 permisos, la mitad sin nadie que los mirara) y un mismo recurso --`documents`,
// `process_execution`, `signature_flows`-- abria lo propio y lo de todos. Ahora hay dos clases:
//   · LO PROPIO (`ambito: "propio"`): el trabajo de quien llama; el servicio filtra por el.
//   · LA CONFIGURACION (`ambito: "configuracion"`), por area: cada area sera un rol (D-23).
// Tener algun recurso de configuracion es lo que hace a alguien PERFIL DE GESTION
// (`tienePerfilDeGestion`, en rbacPolicy.js).

export const ADMIN_ROLE_CODE = "administrador";
export const BASE_ROLE_CODE = "usuario";
export const PROCESOS_ROLE_CODE = "procesos";

export const ROLE_CATALOG = [
  {
    code: ADMIN_ROLE_CODE,
    name: "Administrador",
    description: "Administra el sistema: configuración, seguridad, personas y la supervisión de lo de cualquiera. No trabaja: para eso usa su rol de Usuario."
  },
  {
    code: BASE_ROLE_CODE,
    name: "Usuario",
    description: "Su propio trabajo: cuenta, expediente, tareas, documentos, firmas y chat."
  },
  {
    code: PROCESOS_ROLE_CODE,
    name: "Procesos",
    description: "Configura procesos, plantillas y lanzamientos. No ejecuta: para eso usa su rol de Usuario."
  }
];

export const ACTION_CATALOG = [
  { code: "leer", name: "Leer", description: "Consultar registros." },
  { code: "crear", name: "Crear", description: "Crear registros." },
  { code: "editar", name: "Editar", description: "Modificar registros." },
  { code: "borrar", name: "Borrar", description: "Eliminar registros." },
  { code: "firmar", name: "Firmar", description: "Firmar documentos y gestionar los certificados propios." },
  { code: "pedir", name: "Pedir", description: "Pedir firmas a otras personas." },
  { code: "escribir", name: "Escribir", description: "Escribir mensajes." },
  { code: "vincular", name: "Vincular", description: "Ver el código de vinculación de un canal." },
  { code: "redactar", name: "Redactar", description: "Crear y editar borradores." },
  { code: "publicar", name: "Publicar", description: "Publicar y retirar." }
];

const CRUD = ["leer", "crear", "editar", "borrar"];

export const RESOURCE_CATALOG = [
  // ── Lo propio ────────────────────────────────────────────────────────────────────────────────
  { code: "mi_cuenta", ambito: "propio", acciones: ["leer", "editar"], name: "Mi cuenta", description: "Datos de la cuenta propia, foto y escaneo del documento propios." },
  { code: "mi_dossier", ambito: "propio", acciones: CRUD, name: "Mi expediente", description: "El expediente profesional propio y sus evidencias." },
  { code: "mis_tareas", ambito: "propio", acciones: ["leer", "crear", "editar"], name: "Mis tareas", description: "Tareas y entregables propios: panel, envíos, recibidos, entrega y llenado." },
  { code: "mis_documentos", ambito: "propio", acciones: ["leer"], name: "Mis documentos", description: "Los documentos propios y su descarga." },
  { code: "firmas", ambito: "propio", acciones: ["leer", "firmar", "pedir"], name: "Firmas", description: "Firmar, validar, pedir firmas y los certificados propios." },
  { code: "chat", ambito: "propio", acciones: ["leer", "escribir"], name: "Chat", description: "Conversaciones de proceso y de unidad en las que participa." },

  // ── La configuracion, por area ───────────────────────────────────────────────────────────────
  { code: "procesos", ambito: "configuracion", acciones: CRUD, name: "Procesos", description: "Procesos, líneas, configuraciones, vigencias y relaciones." },
  // Tuvo una accion mas, `codigo` (editar las fuentes LaTeX de una plantilla), hasta el
  // 2026-12-03: se fue con el editor de codigo (F25.P7.T12).
  { code: "plantillas", ambito: "configuracion", acciones: CRUD, name: "Plantillas", description: "Ediciones, vínculos y los pasos y participantes declarados." },
  // LOS GENERADORES SON DEL ADMINISTRADOR (D-41, F25.P9.T12). Un generador es un servicio que produce
  // el documento, y lo asigna quien administra el sistema; quien configura procesos sube su plantilla
  // y no lo ve. Iba dentro de `plantillas`, que el rol Procesos tiene entero, y por eso le salian la
  // pestaña «Generadores» y la columna «Generador». Es un recurso de configuracion que la matriz no
  // le concede a Procesos: lo tiene solo el administrador. Respuesta del dueño (2026-12-04): «Si, es
  // solo del admin».
  { code: "generadores", ambito: "configuracion", acciones: CRUD, name: "Generadores de documento", description: "Los servicios que producen un documento y a qué plantilla se asigna cada uno." },
  { code: "lanzamientos", ambito: "configuracion", acciones: ["leer", "crear"], name: "Lanzamientos", description: "Lanzar procesos y generar sus tareas en un periodo." },
  // Supervision de lo de TODOS. Sin `reconciliar`: la ruta se retiro (decision 4 de F33.P1.T6).
  { code: "ejecucion", ambito: "configuracion", acciones: ["leer", "editar"], name: "Ejecución", description: "Tareas, entregables, turnos, versiones y firmas de todas las personas." },
  { code: "estructura", ambito: "configuracion", acciones: CRUD, name: "Estructura", description: "Unidades, tipos, relaciones, vigencias, equivalencias y actos." },
  // CORREGIR LA ESTRUCTURA NO ES EDITARLA (frente 27, D-05): reescribe algo que ya rigio. `crear`
  // registra una correccion; `leer` lee su bitacora. Una correccion no se edita ni se borra.
  { code: "correcciones", ambito: "configuracion", acciones: ["leer", "crear"], name: "Correcciones de la estructura", description: "Corregir, con motivo, lo que ya rigió; y leer su bitácora." },
  { code: "puestos", ambito: "configuracion", acciones: CRUD, name: "Puestos", description: "Cargos, puestos y ocupaciones." },
  { code: "personas", ambito: "configuracion", acciones: CRUD, name: "Personas", description: "Personas, correos, teléfonos, direcciones y certificados de otras personas." },
  // ⚠️ LOS DOS RECURSOS SENSIBLES (frente 20, P8): sus accesos van a la bitacora `accesos_sensibles`,
  // cuyo CHECK nombra estos dos codigos. No se renombran sin cambiar el CHECK.
  {
    code: "datos_sensibles",
    ambito: "configuracion",
    acciones: ["leer", "editar"],
    name: "Datos sensibles",
    description: "Categorías especiales de la LOPDP (Art. 25): documentos de identidad, etnia, discapacidad.",
    sensible: true
  },
  // Reserva de `cuentas_bancarias` (P6 de persona-datos-completos-2026-09): aun no protege tablas,
  // y la bitacora ya lo admite. Decision 7 de F33.P1.T6.
  { code: "datos_pago", ambito: "configuracion", acciones: ["leer", "editar"], name: "Datos de pago", description: "Cuentas bancarias para pagos.", sensible: true },
  { code: "bitacora", ambito: "configuracion", acciones: ["leer"], name: "Bitácora de accesos", description: "Quién leyó o cambió datos sensibles y de pago, y cuándo." },
  { code: "empleo", ambito: "configuracion", acciones: CRUD, name: "Empleo", description: "Vacantes, postulaciones, ofertas, contratos y sus orígenes." },
  { code: "seguridad", ambito: "configuracion", acciones: CRUD, name: "Seguridad", description: "Roles, recursos, acciones, permisos y asignaciones." },
  { code: "calendario", ambito: "configuracion", acciones: CRUD, name: "Calendario", description: "Tipos de periodo y periodos." },
  { code: "catalogos", ambito: "configuracion", acciones: CRUD, name: "Catálogos", description: "Geografía, vocabularios de persona, categorías de visa, estados de firma y la institución." },
  // `leer` ENSEÑA EL ESTADO; `vincular` ENSEÑA EL QR, y quien escanea el QR decide que cuenta de
  // WhatsApp es el canal de la institucion. Ver docs/arquitecturas/pestana-de-canales.md §7.
  { code: "canales", ambito: "configuracion", acciones: ["leer", "vincular"], name: "Canales de mensajería", description: "Estado de Telegram y WhatsApp, y el código de vinculación." },
  // Quien redacta no publica: publicar sella el texto diez años en un bucket con retencion
  // COMPLIANCE, y retirar decide que se le ofrece a quien se registra. Un documento legal no se borra.
  { code: "documentos_legales", ambito: "configuracion", acciones: ["leer", "redactar", "publicar"], name: "Documentos legales", description: "Términos de uso y tratamiento de datos: borrador, publicación y retirada." }
];

export const SENSITIVE_RESOURCES = RESOURCE_CATALOG
  .filter((resource) => resource.sensible)
  .map((resource) => resource.code);

export const PROPIO_RESOURCES = RESOURCE_CATALOG
  .filter((resource) => resource.ambito === "propio")
  .map((resource) => resource.code);

export const CONFIG_RESOURCES = RESOURCE_CATALOG
  .filter((resource) => resource.ambito === "configuracion")
  .map((resource) => resource.code);

export const permissionCode = (resourceCode, actionCode) => `${resourceCode}.${actionCode}`;

const ACCIONES_POR_CODIGO = new Map(ACTION_CATALOG.map((action) => [action.code, action]));

// Los permisos que salen del catalogo: cada recurso por SUS acciones. Lo comparten el bootstrap y la
// sincronizacion del arranque, para que un permiso sea identico llegue por donde llegue.
export const PERMISSION_CATALOG = RESOURCE_CATALOG.flatMap((resource) =>
  resource.acciones.map((actionCode) => ({
    code: permissionCode(resource.code, actionCode),
    resourceCode: resource.code,
    actionCode,
    description: `${ACCIONES_POR_CODIGO.get(actionCode).name} ${resource.name}`.trim()
  }))
);

const todasLasAcciones = (filtro = () => true) => Object.fromEntries(
  RESOURCE_CATALOG.filter(filtro).map((resource) => [resource.code, [...resource.acciones]])
);

// EL ADMINISTRADOR SOLO ADMINISTRA (F33.P2.T7, ampliacion de D-25 del 2026-12-01): ningun permiso
// de lo propio. Quien administra y ademas trabaja tiene tambien el rol Usuario, que es el UNICO que da
// lo propio; una cuenta con solo Administrador entra a /admin y no tiene espacio de trabajo. Hasta ese
// dia el Administrador tenia el catalogo entero (68 concesiones; ahora 53).
//
// Es una regla, no solo una matriz: `sincronizarCatalogoRbac` RETIRA del rol cualquier permiso de un
// ambito vedado que encuentre en la base (una instalacion anterior, o una concesion hecha a mano), y
// `RbacService.hasPermission` no extiende `isAdmin` a lo propio.
export const AMBITOS_VEDADOS = Object.freeze({
  [ADMIN_ROLE_CODE]: Object.freeze(["propio"])
});

export const recursosVedadosA = (roleCode) => {
  const vedados = AMBITOS_VEDADOS[roleCode] ?? [];
  return RESOURCE_CATALOG
    .filter((resource) => vedados.includes(resource.ambito))
    .map((resource) => resource.code);
};

// LO QUE `isAdmin` CONCEDE, Y NADA MAS (F33.P4.T4): los permisos que EXISTEN en el catalogo y no son de
// un ambito vedado al administrador. Hasta el 2026-12-01 `isAdmin` valia por CUALQUIER `recurso.accion`
// que no fuera de lo propio, tambien por las que el catalogo no declara: el admin veia «Agregar»,
// «Editar» y «Eliminar» sobre `document_version_uploads`, cuyo recurso (`ejecucion`) solo declara leer
// y editar. Contra D-25: cada recurso con solo sus acciones.
export const permisosDelAdministrador = () => {
  const vedados = recursosVedadosA(ADMIN_ROLE_CODE);
  return PERMISSION_CATALOG
    .filter((permiso) => !vedados.includes(permiso.resourceCode))
    .map((permiso) => permiso.code);
};

// Las concesiones de D-25, por CODIGO de rol.
export const ROLE_PERMISSION_MATRIX = {
  [ADMIN_ROLE_CODE]: todasLasAcciones((resource) => resource.ambito === "configuracion"),
  [BASE_ROLE_CODE]: todasLasAcciones((resource) => resource.ambito === "propio"),
  [PROCESOS_ROLE_CODE]: {
    procesos: CRUD,
    plantillas: CRUD,
    lanzamientos: ["leer", "crear"],
    estructura: ["leer"],
    puestos: ["leer"],
    calendario: ["leer"]
  }
};

// LO DE OTRA PERSONA (F33.P2.T4). Cada permiso de lo PROPIO, cuando la ruta apunta a OTRA persona,
// se cambia por el permiso de CONFIGURACION que lo cubre. Es la UNICA tabla que lo dice: la usa
// `puedeSobrePersona` (middlewares/rbac.js), y una accion propia que no este aqui NO SE ABRE A NADIE
// sobre lo ajeno. Hasta el 2026-12-01 el escape era una lista de ROLES «elevados» (una de lectura y
// otra de escritura): el administrador pasaba por su rol, no por un permiso que se pudiera conceder o
// quitar.
//   · tareas, entregables, paneles, envios, documentos y firmas de otro -> `ejecucion` (lo de todos).
//   · la cuenta y el expediente de otro -> `personas`.
// El escaneo del documento de identidad de otro es `datos_sensibles` (decision 3 de F33.P1.T6): lo
// declara su ruta, porque `mi_cuenta` cubre tambien la foto, que no es una categoria especial.
// Hoy solo el Administrador tiene estos recursos (decision 9 de F33.P1.T6), y desde F33.P2.T7 SOLO
// por aqui: su rol ya no tiene lo propio, asi que sobre su propia cuenta entra como sobre cualquiera.
//
// VER NO ES ACTUAR (F33.P2.T6, ampliacion de D-25 del 2026-12-01): sobre el TRABAJO de otra persona
// solo se abren LECTURAS. `mis_tareas.crear` y `mis_tareas.editar` (subir, observar, resolver,
// anexar, reiniciar, crear tareas) no tienen equivalente ajeno a proposito: los escribe su dueño y
// nadie en su nombre. Hasta ese dia los dos daban `ejecucion.editar`. El relevo de un entregable
// atascado no pasa por aqui: es del jefe de unidad, por `/tarea/supervised-stuck` (decision 8).
// La cuenta y el expediente SI conservan sus escrituras: administrar personas no es actuar en su
// trabajo.
export const PERMISO_SOBRE_OTRO = Object.freeze({
  "mi_cuenta.leer": "personas.leer",
  "mi_cuenta.editar": "personas.editar",
  "mi_dossier.leer": "personas.leer",
  "mi_dossier.crear": "personas.crear",
  "mi_dossier.editar": "personas.editar",
  "mi_dossier.borrar": "personas.borrar",
  "mis_tareas.leer": "ejecucion.leer",
  "mis_documentos.leer": "ejecucion.leer",
  "firmas.leer": "ejecucion.leer"
});

// El recurso que protege cada tabla del editor de /admin. Agrupacion de F33.P1.T6.
export const TABLE_RESOURCE_MAP = {
  // procesos (7)
  processes: "procesos",
  lineas: "procesos",
  process_definition_period_types: "procesos",
  ediciones_de_proceso: "procesos",
  process_vigencias: "procesos",
  process_relations: "procesos",
  process_equivalencias: "procesos",
  // generadores (1): solo el administrador (F25.P9.T12)
  generadores_de_documento: "generadores",
  // plantillas (4)
  ediciones_de_formato: "plantillas",
  vinculos: "plantillas",
  pasos_declarados: "plantillas",
  participantes_declarados: "plantillas",
  // lanzamientos (1)
  process_runs: "lanzamientos",
  // ejecucion (8): lo de todos
  tasks: "ejecucion",
  task_items: "ejecucion",
  task_item_tenures: "ejecucion",
  recorridos: "ejecucion",
  turnos: "ejecucion",
  document_versions: "ejecucion",
  document_version_uploads: "ejecucion",
  document_signatures: "ejecucion",
  // estructura (11)
  units: "estructura",
  unit_types: "estructura",
  unit_relations: "estructura",
  relation_unit_types: "estructura",
  unit_vigencias: "estructura",
  position_vigencias: "estructura",
  unit_equivalencias: "estructura",
  position_equivalencias: "estructura",
  tipos_de_acto: "estructura",
  actos: "estructura",
  acto_documentos: "estructura",
  // correcciones (1)
  correcciones_de_estructura: "correcciones",
  // puestos (3)
  cargos: "puestos",
  unit_positions: "puestos",
  position_assignments: "puestos",
  // personas (6). Los certificados de firma de otras personas son datos de la persona.
  persons: "personas",
  emails: "personas",
  telefonos: "personas",
  telefono_canales: "personas",
  direcciones: "personas",
  person_certificates: "personas",
  // datos_sensibles (2). `documentos_identidad` ENTERA: la visa trae la condicion migratoria y el
  // editor no separa filas por tipo.
  documentos_identidad: "datos_sensibles",
  persona_autoidentificacion: "datos_sensibles",
  // bitacora (1): la escribe el sistema, nunca /admin (hook en tableHooks).
  accesos_sensibles: "bitacora",
  // empleo (8)
  vacancies: "empleo",
  vacancy_visibility: "empleo",
  aplications: "empleo",
  offers: "empleo",
  contracts: "empleo",
  contract_origins: "empleo",
  contract_origin_recruitment: "empleo",
  contract_origin_renewal: "empleo",
  // seguridad (8)
  roles: "seguridad",
  resources: "seguridad",
  actions: "seguridad",
  permissions: "seguridad",
  role_permissions: "seguridad",
  role_assignments: "seguridad",
  role_assignment_relation_types: "seguridad",
  cargo_role_map: "seguridad",
  // calendario (2)
  term_types: "calendario",
  terms: "calendario",
  // catalogos (15)
  autoidentificaciones_etnicas: "catalogos",
  canales_mensajeria: "catalogos",
  cantones: "catalogos",
  categorias_visa: "catalogos",
  clases_parroquia: "catalogos",
  estados_civiles: "catalogos",
  generos: "catalogos",
  instituciones: "catalogos",
  nomenclatura_territorial: "catalogos",
  paises: "catalogos",
  parentescos: "catalogos",
  parroquias: "catalogos",
  provincias: "catalogos",
  tipos_discapacidad: "catalogos",
  signature_statuses: "catalogos"
};
