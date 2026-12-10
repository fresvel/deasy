// Configuración del harness de characterization tests.
//
// Todo se parametriza por entorno para poder apuntar el harness al stack
// dockerizado (dev / qa-local / worktree) sin tocar código.
//
//   BASE_URL   URL completa hasta el prefijo de la API, sin barra final.
//              Por defecto asume el backend directo en dev (puerto 3030).
//              Detrás del proxy Nginx sería, p.ej. http://localhost:8088/api
//   API_PREFIX Prefijo montado por el backend. Confirmado en config/apiPaths.js.
//
// Credenciales de los usuarios sembrados en dev (ver CLAUDE.md):
//   admin  -> admin@domain.com  (cedula 1234567897)
//   gestor -> gestor@domain.com (cedula 0927654327)
//   password para todos: Demo1234!

const stripTrailingSlash = (value) => value.replace(/\/+$/, "");

export const API_PREFIX = process.env.API_PREFIX ?? "/deasy/v1";

// BASE_URL debe incluir ya el prefijo si se apunta al proxy; si se apunta al
// backend directo dejamos que el harness lo componga con API_PREFIX.
const RAW_BASE = process.env.BASE_URL ?? "http://localhost:3030";
const BASE = stripTrailingSlash(RAW_BASE);

// Si BASE_URL ya termina en el prefijo, no lo dupliques.
export const API_BASE = BASE.endsWith(API_PREFIX) ? BASE : `${BASE}${API_PREFIX}`;

export const READINESS_TIMEOUT_MS = Number(process.env.READINESS_TIMEOUT_MS ?? 120_000);
export const REQUEST_TIMEOUT_MS = Number(process.env.REQUEST_TIMEOUT_MS ?? 20_000);

// Modo de snapshot: "compare" (falla si difiere) o "update" (reescribe golden).
// El golden-master se captura una vez contra el sistema ACTUAL (MariaDB/Mongo)
// y luego debe reproducirse idéntico tras migrar/refactorizar.
export const SNAPSHOT_MODE = process.env.SNAPSHOT_MODE === "update" ? "update" : "compare";

// Usuarios de prueba. Los crea el BOOTSTRAP con datos de ejemplo (ver setup/bootstrap_system.mjs),
// que es la fuente de verdad del sistema. Ojo: la contraseña del gestor NO es Demo1234!.
//
// ⚠️ SON DOS DATOS Y NO UNO. Hasta el 2026-08-29 habia un solo campo, `identifier`, que valia para
// las dos cosas porque eran el mismo valor: se entraba con la cedula y se sembraba con la cedula.
// Con el login pasado a correo dejaron de coincidir, y el campo unico se rompio de la peor forma —
// el bootstrap intentaba crear al administrador con un correo en el campo de la cedula.
//
// Se llaman `email` y `cedula` a proposito, y `identifier` NO se conserva: un nombre ambiguo que
// sobrevive a la separacion es un sitio donde volver a confundirlas.
export const USERS = {
  admin: {
    label: "admin",
    email: process.env.TEST_ADMIN_EMAIL ?? "admin@domain.com",
    cedula: process.env.TEST_ADMIN_ID ?? "1234567897",
    password: process.env.TEST_ADMIN_PASSWORD ?? "Demo1234!",
  },
  gestor: {
    label: "gestor",
    email: process.env.TEST_GESTOR_EMAIL ?? "gestor@domain.com",
    cedula: process.env.TEST_GESTOR_ID ?? "0927654327",
    password: process.env.TEST_GESTOR_PASSWORD ?? "Demo1234!",
  },
  // Usuario de baja privilegia — objetivo del test de 403.
  usuario: {
    label: "usuario",
    email: process.env.TEST_USUARIO_EMAIL ?? "usuario@domain.com",
    cedula: process.env.TEST_USUARIO_ID ?? "1122334459",
    password: process.env.TEST_USUARIO_PASSWORD ?? "Demo1234!",
  },
};

// Identificadores de la fixture, en un único sitio. Antes estaban repartidos
// entre setup/seed_execution.mjs y literales dentro de los flows.
//
// Valores deterministas de un bootstrap con datos de ejemplo:
//   persons 1/2/3 = admin/gestor/usuario · process 1 = "Proceso por defecto"
//   unit_position 25 = Docente en la unidad 8 ("Tecnologías de la Información")
//
// Desde F33.P2.T3 (2026-12-01) el cargo NO da rol: `cargo_role_map` está vacío y el
// "usuario" tiene sólo el rol base `usuario`. Ese rol ya trae `mis_documentos.leer`,
// así que el test de ownership del document-center ajeno llega a la comprobación de
// propiedad sin depender de ningún rol de ejecutor. El cargo DOCENTE sigue fijado
// porque lo usa la generación de tareas (las reglas del proceso por defecto).
export const FIXTURE = {
  adminPersonId: Number(process.env.FIXTURE_ADMIN_PERSON_ID ?? 1),
  gestorPersonId: Number(process.env.FIXTURE_GESTOR_PERSON_ID ?? 2),
  usuarioPersonId: Number(process.env.FIXTURE_USUARIO_PERSON_ID ?? 3),
  unitPositionId: Number(process.env.FIXTURE_UNIT_POSITION_ID ?? 25),
  // DEBE ser la unidad de `unitPositionId`. Que ambos se desincronizaran es lo que
  // rompía el setup; `setup/bootstrap_system.mjs` lo verifica y falla si divergen.
  unitId: Number(process.env.FIXTURE_UNIT_ID ?? 8),
  // El tipo de esa unidad (Carrera). Lo usa el ambito «en un tipo de unidad» del recorrido.
  unitTypeId: Number(process.env.FIXTURE_UNIT_TYPE_ID ?? 7),
  // El cargo esperado de `unitPositionId` (ver arriba). También se verifica.
  unitPositionCargoCode: process.env.FIXTURE_UNIT_POSITION_CARGO ?? "DOCENTE",
  processId: Number(process.env.FIXTURE_PROCESS_ID ?? 1),
  definitionId: Number(process.env.FIXTURE_DEFINITION_ID ?? 1),
  // El encargo de la fixture (`setup/seed_execution.mjs`). Es el 2 desde D-59 (2026-12-10): al
  // encargar sin entregable de origen se crea antes la PUERTA del puesto del usuario, que es el 1.
  taskItemId: Number(process.env.FIXTURE_TASK_ITEM_ID ?? 2),
  // EL PROCESO PERIÓDICO DE PRUEBAS (F36.P1.T1), que siembra `setup/proceso_periodico.mjs`. El
  // «Proceso por defecto» de arriba es PERMANENTE y no admite vínculos de emisión única: una prueba
  // que necesite uno —una plantilla nueva con su recorrido, una línea armada por SQL con su tarea—
  // lo cuelga de éste, que es de Semestre y está lanzado en `semesterTermId`.
  periodicProcessId: Number(process.env.FIXTURE_PERIODIC_PROCESS_ID ?? 8801),
  periodicLineaId: Number(process.env.FIXTURE_PERIODIC_LINEA_ID ?? 8801),
  periodicDefinitionId: Number(process.env.FIXTURE_PERIODIC_DEFINITION_ID ?? 8801),
  // El semestre que dejan los datos de ejemplo del bootstrap (`procesosDeEjemplo.js`), que es el
  // único periodo: hasta D-58 el 1 era el centinela Permanente y éste el 2. `setup/proceso_periodico.mjs`
  // comprueba que sea un Semestre.
  semesterTermId: Number(process.env.FIXTURE_SEMESTER_TERM_ID ?? 1),
};
