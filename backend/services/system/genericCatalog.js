// Catálogos GENÉRICOS reutilizables, curados a partir de la semilla histórica de BD.
// Solo datos institucionalmente neutros (tipos de unidad, relación, cargos y periodos), NO datos
// PUCESE-específicos (unidades reales, personas, procesos). Se ofrecen como bloques opcionales en el
// wizard de bootstrap y se siembran de forma idempotente.
import bcrypt from "bcrypt";
import { BASE_ROLE_CODE } from "../../config/rbacCatalog.js";
import { TelefonoService } from "../../dominios/identidad/index.js";

// Genera N puestos de Docente (slots 1..N) para una unidad, todos del mismo tipo (real|simbolico).
const docenteSlots = (unitSlug, positionType, count) =>
  Array.from({ length: count }, (_, i) => ({
    unit_slug: unitSlug,
    cargo_code: "DOCENTE",
    title: "Docente",
    position_type: positionType,
    is_unit_head: false,
    slot_no: i + 1
  }));

// Las cedulas de la semilla son ECUATORIANAS VALIDAS, con su digito verificador correcto.
//
// Antes eran secuencias inventadas (`9000000001`...) y ninguna cuadraba. Desde que
// `DocumentoIdentidadService` comprueba el verificador —el 2026-08-27, al abrir el modelo a
// pasaportes— una cedula falsa NO SE PUEDE INSERTAR, ni aqui ni por la API. Y esta bien que sea
// asi: si dev no ejercita la misma regla que produccion, la regla no esta probada.
//
// La provincia 17 es Pichincha y el tercer digito, menor que 6, marca persona natural.
// EL CORREO DE UN USUARIO DE EJEMPLO SE PUEDE RECORDAR, porque es por donde se entra. Hasta el
// 2026-12-04 era `<cedula>@demo.deasy.local`, que obligaba a buscar la cedula antes de cada prueba.
// Ahora es el cargo y las SIGLAS de su unidad (`coordinador.ti@domain.com`, `director.dde@domain.com`,
// `director.sb@domain.com`), y cuando el cargo tiene varios puestos en la unidad, su numero de
// puesto con dos cifras (`docente.ti01@domain.com` … `docente.ti08@domain.com`). El dominio es el de
// las tres cuentas de referencia.
//
// Las siglas: si el slug de la unidad ya lo es (PREC, DDE, EHIC) se usa tal cual; si es un codigo
// (E055) o un nombre largo (salud-y-bienestar), las iniciales de su nombre sin las palabras vacias:
// «Tecnologías de la Información» -> ti. Un codigo de carrera no lo recuerda nadie.
const DOMINIO_DE_EJEMPLO = "domain.com";
const PALABRAS_VACIAS = new Set(["de", "del", "la", "las", "el", "los", "y", "e", "en"]);
const sinTildes = (texto) => String(texto).normalize("NFD").replace(/[\u0300-\u036f]/g, "");
export const siglasDeUnidad = (unidad) => {
  const slug = String(unidad?.slug ?? "");
  if (/^[A-Za-z]+$/.test(slug)) return slug.toLowerCase();
  return sinTildes(unidad?.name ?? slug)
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((palabra) => palabra && !PALABRAS_VACIAS.has(palabra))
    .map((palabra) => palabra[0])
    .join("");
};
export const correoDeEjemplo = (u) => {
  if (u.email) return String(u.email).toLowerCase();
  const unidad = GENERIC_CATALOG.example_units.find((x) => x.slug === u.unit_slug) ?? { slug: u.unit_slug };
  const delMismoCargo = GENERIC_CATALOG.example_users.filter(
    (x) => x.unit_slug === u.unit_slug && x.cargo_code === u.cargo_code
  ).length;
  const puesto = delMismoCargo > 1 ? String(Number(u.slot_no) || 1).padStart(2, "0") : "";
  return `${u.cargo_code}.${siglasDeUnidad(unidad)}${puesto}@${DOMINIO_DE_EJEMPLO}`.toLowerCase();
};

const cedulaDemo = (secuencia) => {
  const base = "17" + String(secuencia).padStart(7, "0");
  let suma = 0;
  for (let i = 0; i < 9; i += 1) {
    let valor = Number(base[i]);
    if (i % 2 === 0) {
      valor *= 2;
      if (valor > 9) valor -= 9;
    }
    suma += valor;
  }
  return base + String((10 - (suma % 10)) % 10);
};

// Genera N usuarios Docente de ejemplo para una unidad (cédulas correlativas desde baseCedula, uno por slot).
const docenteUsers = (unitSlug, count, baseCedula) =>
  Array.from({ length: count }, (_, i) => ({
    cedula: cedulaDemo(baseCedula + i),
    first_name: "Docente",
    last_name: `${unitSlug}${i > 0 ? ` ${i + 1}` : ""}`,
    unit_slug: unitSlug,
    cargo_code: "DOCENTE",
    slot_no: i + 1
  }));

export const GENERIC_CATALOG = {
  unit_types: ["Prorrectorado", "Coordinación", "Dirección", "Escuela", "Jefatura", "Carrera", "Tecnología", "Sede"],
  relation_unit_types: [
    { code: "org", name: "Orgánica", description: "Relación jerárquica organizacional", inheritance: 1 }
  ],
  cargos: [
    { code: "COORDINADOR", name: "Coordinador" },
    { code: "DOCENTE", name: "Docente" },
    { code: "RESPONSABLE", name: "Responsable" },
    { code: "DIRECTOR", name: "Director" },
    { code: "PRORRECTOR", name: "Prorrector" },
    { code: "ASISTENTE", name: "Asistente" },
    { code: "JEFE", name: "Jefe" }
  ],
  // Mapa cargo (por nombre) -> rol (por CODIGO, resuelto contra el catálogo RBAC base). VACÍO a
  // propósito (F33.P2.T3, decisión de F33.P1.T5): ningún cargo da rol. La tabla `cargo_role_map` y
  // su disparador siguen, para quien quiera que un cargo dé un rol de área; pero el sistema no siembra
  // ninguno. Hasta el 2026-12-01 Docente daba el rol de ejecutor y Coordinador, Director y Jefe daban
  // roles de gestión: con ellos todo docente leía tablas enteras por /admin/sql (F32.P2.T8).
  cargo_role_map: [],
  term_types: [
    { code: "SEM", name: "Semestre", description: "Periodo académico semestral" },
    { code: "TRI", name: "Trimestre", description: "Periodo académico trimestral" },
    { code: "INT", name: "Intensivo", description: "Periodo académico intensivo" },
    { code: "CUS", name: "Custom", description: "Periodo operativo personalizado" }
  ],
  // Estructura de unidades de DEMOSTRACIÓN (árbol orgánico de ejemplo, inspirado en PUCESE). Opt-in:
  // pensada para evaluar el organigrama y los procesos con datos de muestra en una instalación virgen.
  // Cada unidad referencia su tipo por NOMBRE (se crea si falta) y su padre por SLUG; relaciones 'org'.
  // El orden es topológico (padres antes que hijos) para resolver el padre al insertar.
  example_units: [
    { slug: "PREC", name: "Prorrectorado", label: "Prorrectorado", unit_type: "Prorrectorado", parent: null },
    { slug: "DDE", name: "Dirección de Docencia y Estudiantes", label: "Dirección de Docencia y Estudiantes", unit_type: "Dirección", parent: "PREC" },
    { slug: "DIVI", name: "Dirección de Investigación", label: "Dirección de Investigación Vinculación e Innovación", unit_type: "Dirección", parent: "PREC" },
    { slug: "TTHH", name: "Talento Humano", label: "Jefatura de Talento Humano", unit_type: "Jefatura", parent: "PREC" },
    { slug: "CAE", name: "Coordinación de Aprendizaje y Enseñanza", label: "Coordinación de Aprendizaje y Enseñanza", unit_type: "Coordinación", parent: "DDE" },
    { slug: "EHIC", name: "Hábitat Infraestructura y Creatividad", label: "Escuela de Hábitat Infraestructura y Creatividad", unit_type: "Escuela", parent: "CAE" },
    { slug: "E055", name: "Tecnologías de la Información", label: "Carrera de Tecnologías de la Información", unit_type: "Carrera", parent: "EHIC" },
    { slug: "E140", name: "Sistemas de Información", label: "Carrera de Sistemas de Información", unit_type: "Carrera", parent: "EHIC" },
    { slug: "JTIC", name: "Tecnologías de la Información", label: "Tecnologías de la Información", unit_type: "Jefatura", parent: "PREC" },
    { slug: "salud-y-bienestar", name: "Salud y Bienestar", label: "Salud y Bienestar", unit_type: "Escuela", parent: "CAE" },
    { slug: "derecho-educacion-y-sociedad", name: "Derecho Educación y Sociedad", label: "Derecho Educación y Sociedad", unit_type: "Escuela", parent: "CAE" },
    { slug: "formacion-tecnica-y-tecnologica", name: "Formación Técnica y Tecnológica", label: "Formación Técnica y Tecnológica", unit_type: "Escuela", parent: "CAE" },
    { slug: "negocios-y-empresas", name: "Negocios y Empresas", label: "Negocios y Empresas", unit_type: "Escuela", parent: "CAE" }
  ],
  // Puestos de DEMOSTRACIÓN para el árbol de unidades de ejemplo. Cada puesto referencia su unidad por SLUG y
  // su cargo por CÓDIGO (ambos del catálogo de arriba). 'is_unit_head' marca la jefatura (una por unidad).
  // slot_no permite varios puestos del mismo cargo en una unidad (p. ej. dos docentes). Opt-in: requiere las
  // unidades de ejemplo (se siembran juntas).
  example_positions: [
    // Jefaturas (cabeza de unidad) + un Asistente por unidad. Excepción: JTIC no lleva puestos de ejemplo.
    { unit_slug: "PREC", cargo_code: "PRORRECTOR", title: "Prorrector", position_type: "promocion", is_unit_head: true, slot_no: 1 },
    { unit_slug: "PREC", cargo_code: "ASISTENTE", title: "Asistente de Prorrectorado", position_type: "real", is_unit_head: false, slot_no: 1 },
    { unit_slug: "DDE", cargo_code: "DIRECTOR", title: "Director de Docencia y Estudiantes", position_type: "promocion", is_unit_head: true, slot_no: 1 },
    { unit_slug: "DDE", cargo_code: "ASISTENTE", title: "Asistente", position_type: "real", is_unit_head: false, slot_no: 1 },
    { unit_slug: "DIVI", cargo_code: "DIRECTOR", title: "Director de Investigación", position_type: "promocion", is_unit_head: true, slot_no: 1 },
    { unit_slug: "DIVI", cargo_code: "ASISTENTE", title: "Asistente", position_type: "real", is_unit_head: false, slot_no: 1 },
    { unit_slug: "TTHH", cargo_code: "JEFE", title: "Jefe de Talento Humano", position_type: "real", is_unit_head: true, slot_no: 1 },
    { unit_slug: "TTHH", cargo_code: "ASISTENTE", title: "Asistente", position_type: "real", is_unit_head: false, slot_no: 1 },
    { unit_slug: "CAE", cargo_code: "COORDINADOR", title: "Coordinador/a de Aprendizaje y Enseñanza", position_type: "promocion", is_unit_head: true, slot_no: 1 },
    { unit_slug: "CAE", cargo_code: "ASISTENTE", title: "Asistente", position_type: "real", is_unit_head: false, slot_no: 1 },
    // Escuelas (Director como cabeza + Asistente).
    { unit_slug: "EHIC", cargo_code: "DIRECTOR", title: "Director de Escuela", position_type: "promocion", is_unit_head: true, slot_no: 1 },
    { unit_slug: "EHIC", cargo_code: "ASISTENTE", title: "Asistente", position_type: "real", is_unit_head: false, slot_no: 1 },
    { unit_slug: "salud-y-bienestar", cargo_code: "DIRECTOR", title: "Director de Escuela", position_type: "promocion", is_unit_head: true, slot_no: 1 },
    { unit_slug: "salud-y-bienestar", cargo_code: "ASISTENTE", title: "Asistente", position_type: "real", is_unit_head: false, slot_no: 1 },
    { unit_slug: "derecho-educacion-y-sociedad", cargo_code: "DIRECTOR", title: "Director de Escuela", position_type: "promocion", is_unit_head: true, slot_no: 1 },
    { unit_slug: "derecho-educacion-y-sociedad", cargo_code: "ASISTENTE", title: "Asistente", position_type: "real", is_unit_head: false, slot_no: 1 },
    { unit_slug: "formacion-tecnica-y-tecnologica", cargo_code: "DIRECTOR", title: "Director de Escuela", position_type: "promocion", is_unit_head: true, slot_no: 1 },
    { unit_slug: "formacion-tecnica-y-tecnologica", cargo_code: "ASISTENTE", title: "Asistente", position_type: "real", is_unit_head: false, slot_no: 1 },
    { unit_slug: "negocios-y-empresas", cargo_code: "DIRECTOR", title: "Director de Escuela", position_type: "promocion", is_unit_head: true, slot_no: 1 },
    { unit_slug: "negocios-y-empresas", cargo_code: "ASISTENTE", title: "Asistente", position_type: "real", is_unit_head: false, slot_no: 1 },
    // Carreras: Coordinador (cabeza) + Asistente + plantilla docente.
    { unit_slug: "E055", cargo_code: "COORDINADOR", title: "Coordinador de Carrera", position_type: "promocion", is_unit_head: true, slot_no: 1 },
    { unit_slug: "E055", cargo_code: "ASISTENTE", title: "Asistente", position_type: "real", is_unit_head: false, slot_no: 1 },
    { unit_slug: "E140", cargo_code: "COORDINADOR", title: "Coordinador de Carrera", position_type: "promocion", is_unit_head: true, slot_no: 1 },
    { unit_slug: "E140", cargo_code: "ASISTENTE", title: "Asistente", position_type: "real", is_unit_head: false, slot_no: 1 },
    // Tecnologías de la Información: 8 docentes reales; Sistemas de Información: 8 docentes simbólicos.
    ...docenteSlots("E055", "real", 8),
    ...docenteSlots("E140", "simbolico", 8)
  ],
  // Usuarios de DEMOSTRACIÓN: uno por puesto del organigrama de ejemplo (contraseña Demo1234!, se aplica al
  // sembrar). Cada uno ocupa su puesto (por unit_slug + cargo_code + slot_no) y recibe el rol de EJECUCIÓN para
  // recibir tarjetas; el rol propio del cargo lo deriva la ocupación. cédulas 90xxxxxxxx (no colisionan con las
  // cuentas demo); editable como las unidades/puestos. Opt-in: requiere e incluye los puestos de ejemplo.
  example_users: [
    { cedula: cedulaDemo(1), first_name: "Prorrector", last_name: "PREC", unit_slug: "PREC", cargo_code: "PRORRECTOR", slot_no: 1 },
    { cedula: cedulaDemo(2), first_name: "Asistente", last_name: "PREC", unit_slug: "PREC", cargo_code: "ASISTENTE", slot_no: 1 },
    { cedula: cedulaDemo(3), first_name: "Director", last_name: "DDE", unit_slug: "DDE", cargo_code: "DIRECTOR", slot_no: 1 },
    { cedula: cedulaDemo(4), first_name: "Asistente", last_name: "DDE", unit_slug: "DDE", cargo_code: "ASISTENTE", slot_no: 1 },
    { cedula: cedulaDemo(5), first_name: "Director", last_name: "DIVI", unit_slug: "DIVI", cargo_code: "DIRECTOR", slot_no: 1 },
    { cedula: cedulaDemo(6), first_name: "Asistente", last_name: "DIVI", unit_slug: "DIVI", cargo_code: "ASISTENTE", slot_no: 1 },
    { cedula: cedulaDemo(7), first_name: "Jefe", last_name: "TTHH", unit_slug: "TTHH", cargo_code: "JEFE", slot_no: 1 },
    { cedula: cedulaDemo(8), first_name: "Asistente", last_name: "TTHH", unit_slug: "TTHH", cargo_code: "ASISTENTE", slot_no: 1 },
    { cedula: cedulaDemo(9), first_name: "Coordinador", last_name: "CAE", unit_slug: "CAE", cargo_code: "COORDINADOR", slot_no: 1 },
    { cedula: cedulaDemo(10), first_name: "Asistente", last_name: "CAE", unit_slug: "CAE", cargo_code: "ASISTENTE", slot_no: 1 },
    { cedula: cedulaDemo(11), first_name: "Director", last_name: "EHIC", unit_slug: "EHIC", cargo_code: "DIRECTOR", slot_no: 1 },
    { cedula: cedulaDemo(12), first_name: "Asistente", last_name: "EHIC", unit_slug: "EHIC", cargo_code: "ASISTENTE", slot_no: 1 },
    { cedula: cedulaDemo(13), first_name: "Director", last_name: "salud-y-bienestar", unit_slug: "salud-y-bienestar", cargo_code: "DIRECTOR", slot_no: 1 },
    { cedula: cedulaDemo(14), first_name: "Asistente", last_name: "salud-y-bienestar", unit_slug: "salud-y-bienestar", cargo_code: "ASISTENTE", slot_no: 1 },
    { cedula: cedulaDemo(15), first_name: "Director", last_name: "derecho-educacion-y-sociedad", unit_slug: "derecho-educacion-y-sociedad", cargo_code: "DIRECTOR", slot_no: 1 },
    { cedula: cedulaDemo(16), first_name: "Asistente", last_name: "derecho-educacion-y-sociedad", unit_slug: "derecho-educacion-y-sociedad", cargo_code: "ASISTENTE", slot_no: 1 },
    { cedula: cedulaDemo(17), first_name: "Director", last_name: "formacion-tecnica-y-tecnologica", unit_slug: "formacion-tecnica-y-tecnologica", cargo_code: "DIRECTOR", slot_no: 1 },
    { cedula: cedulaDemo(18), first_name: "Asistente", last_name: "formacion-tecnica-y-tecnologica", unit_slug: "formacion-tecnica-y-tecnologica", cargo_code: "ASISTENTE", slot_no: 1 },
    { cedula: cedulaDemo(19), first_name: "Director", last_name: "negocios-y-empresas", unit_slug: "negocios-y-empresas", cargo_code: "DIRECTOR", slot_no: 1 },
    { cedula: cedulaDemo(20), first_name: "Asistente", last_name: "negocios-y-empresas", unit_slug: "negocios-y-empresas", cargo_code: "ASISTENTE", slot_no: 1 },
    { cedula: cedulaDemo(21), first_name: "Coordinador", last_name: "E055", unit_slug: "E055", cargo_code: "COORDINADOR", slot_no: 1 },
    { cedula: cedulaDemo(22), first_name: "Asistente", last_name: "E055", unit_slug: "E055", cargo_code: "ASISTENTE", slot_no: 1 },
    { cedula: cedulaDemo(23), first_name: "Coordinador", last_name: "E140", unit_slug: "E140", cargo_code: "COORDINADOR", slot_no: 1 },
    { cedula: cedulaDemo(24), first_name: "Asistente", last_name: "E140", unit_slug: "E140", cargo_code: "ASISTENTE", slot_no: 1 },
    ...docenteUsers("E055", 8, 25),
    ...docenteUsers("E140", 8, 33)
  ]
};

const selectCatalogEntries = (selection, entries, getId) => {
  if (selection === true) {
    return entries;
  }
  if (!Array.isArray(selection)) {
    return [];
  }

  const selectedIds = new Set(selection.map((value) => String(value || "").trim()).filter(Boolean));
  return entries.filter((entry) => selectedIds.has(getId(entry)));
};

const ORG_RELATION = GENERIC_CATALOG.relation_unit_types.find((relation) => relation.code === "org");

// Siembra idempotente del árbol de unidades de ejemplo. Asegura primero los tipos de unidad usados y el
// tipo de relación orgánica (dependencias), crea las unidades por slug y luego las relaciones padre->hijo.
const seedExampleUnits = async (connection) => {
  // 1. Tipos de unidad requeridos por el árbol (por nombre, idempotente).
  const neededTypes = [...new Set(GENERIC_CATALOG.example_units.map((unit) => unit.unit_type))];
  for (const name of neededTypes) {
    await connection.query(
      "INSERT INTO unit_types (name, is_active) SELECT ?, 1 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM unit_types WHERE name = ?)",
      [name, name]
    );
  }
  const typeIdByName = new Map();
  for (const name of neededTypes) {
    const [rows] = await connection.query("SELECT id FROM unit_types WHERE name = ? LIMIT 1", [name]);
    if (rows?.[0]?.id) typeIdByName.set(name, Number(rows[0].id));
  }

  // 2. Tipo de relación orgánica (dependencia de las relaciones del árbol).
  await connection.query(
    "INSERT IGNORE INTO relation_unit_types (code, name, description, is_inheritance_allowed, is_active) VALUES (?, ?, ?, ?, 1)",
    [ORG_RELATION.code, ORG_RELATION.name, ORG_RELATION.description, ORG_RELATION.inheritance]
  );
  const [relationRows] = await connection.query("SELECT id FROM relation_unit_types WHERE code = ? LIMIT 1", [ORG_RELATION.code]);
  const orgRelationId = relationRows?.[0]?.id ? Number(relationRows[0].id) : null;

  // 3. Unidades (idempotente por slug) -> mapa slug->id.
  const idBySlug = new Map();
  for (const unit of GENERIC_CATALOG.example_units) {
    const typeId = typeIdByName.get(unit.unit_type);
    if (!typeId) continue;
    await connection.query(
      `INSERT INTO units (name, label, slug, unit_type_id)
       SELECT ?, ?, ?, ? FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM units WHERE slug = ?)`,
      [unit.name, unit.label, unit.slug, typeId, unit.slug]
    );
    const [rows] = await connection.query("SELECT id FROM units WHERE slug = ? LIMIT 1", [unit.slug]);
    if (rows?.[0]?.id) {
      idBySlug.set(unit.slug, Number(rows[0].id));
      // Las unidades de ejemplo RIGEN desde la instalacion, como carga inicial (frente 27, D-03):
      // su primera vida, si aun no tienen ninguna. Sin ella serian borradores.
      await connection.query(
        `INSERT INTO unit_vigencias (unit_id, vigente_desde, inicio_origen)
         SELECT ?, CURRENT_DATE, 'carga_inicial' FROM DUAL
          WHERE NOT EXISTS (SELECT 1 FROM unit_vigencias WHERE unit_id = ?)`,
        [Number(rows[0].id), Number(rows[0].id)]
      );
    }
  }

  // 4. Relaciones orgánicas padre->hijo (idempotente; un padre por tipo de relación).
  if (orgRelationId) {
    for (const unit of GENERIC_CATALOG.example_units) {
      if (!unit.parent) continue;
      const parentId = idBySlug.get(unit.parent);
      const childId = idBySlug.get(unit.slug);
      if (!parentId || !childId) continue;
      await connection.query(
        // RIGEN DESDE LA INSTALACION, como las unidades que unen (frente 27, D-04).
        `INSERT INTO unit_relations (relation_type_id, parent_unit_id, child_unit_id, vigente_desde, inicio_origen)
         SELECT ?, ?, ?, CURRENT_DATE, 'carga_inicial' FROM DUAL WHERE NOT EXISTS (
           SELECT 1 FROM unit_relations
           WHERE relation_type_id = ? AND parent_unit_id = ? AND child_unit_id = ?
         )`,
        [orgRelationId, parentId, childId, orgRelationId, parentId, childId]
      );
    }
  }

  return idBySlug.size;
};

// Siembra idempotente de los puestos de ejemplo. Resuelve unidad por slug y cargo por código (deben existir;
// las unidades de ejemplo se siembran antes). slot_no permite repetir cargo en una unidad; head_flag (única por
// unidad) la maneja la BD. Idempotente por (unit_id, cargo_id, slot_no).
const seedExamplePositions = async (connection) => {
  const positions = GENERIC_CATALOG.example_positions || [];
  if (!positions.length) return 0;

  const slugs = [...new Set(positions.map((p) => p.unit_slug))];
  const codes = [...new Set(positions.map((p) => p.cargo_code))];
  const unitIdBySlug = new Map();
  const cargoIdByCode = new Map();
  for (const slug of slugs) {
    const [rows] = await connection.query("SELECT id FROM units WHERE slug = ? LIMIT 1", [slug]);
    if (rows?.[0]?.id) unitIdBySlug.set(slug, Number(rows[0].id));
  }
  for (const code of codes) {
    const [rows] = await connection.query("SELECT id FROM cargos WHERE code = ? LIMIT 1", [code]);
    if (rows?.[0]?.id) cargoIdByCode.set(code, Number(rows[0].id));
  }

  let seededCount = 0;
  for (const pos of positions) {
    const unitId = unitIdBySlug.get(pos.unit_slug);
    const cargoId = cargoIdByCode.get(pos.cargo_code);
    if (!unitId || !cargoId) continue;
    const positionType = ["real", "promocion", "simbolico"].includes(pos.position_type) ? pos.position_type : "real";
    const isHead = pos.is_unit_head ? 1 : 0;
    const slotNo = Number(pos.slot_no) || 1;
    const [result] = await connection.query(
      `INSERT INTO unit_positions (unit_id, cargo_id, slot_no, title, profile, position_type, is_unit_head)
       SELECT ?, ?, ?, ?, NULL, ?, ? FROM DUAL
       WHERE NOT EXISTS (
         SELECT 1 FROM unit_positions WHERE unit_id = ? AND cargo_id = ? AND slot_no = ?
       )`,
      [unitId, cargoId, slotNo, pos.title || null, positionType, isHead, unitId, cargoId, slotNo]
    );
    // Los puestos de ejemplo RIGEN desde la instalacion, como carga inicial (frente 27, D-03): su
    // primera vida, si aun no tienen ninguna. Sin ella serian borradores y nadie recibiria trabajo.
    await connection.query(
      `INSERT INTO position_vigencias (position_id, vigente_desde, inicio_origen)
       SELECT up.id, CURRENT_DATE, 'carga_inicial'
         FROM unit_positions up
        WHERE up.unit_id = ? AND up.cargo_id = ? AND up.slot_no = ?
          AND NOT EXISTS (SELECT 1 FROM position_vigencias pv WHERE pv.position_id = up.id)`,
      [unitId, cargoId, slotNo]
    );
    if (result?.affectedRows) seededCount += 1;
  }
  return seededCount;
};

// Crea los USUARIOS de ejemplo (GENERIC_CATALOG.example_users, contraseña Demo1234!), los ocupa en su puesto
// (position_assignments) y les asigna el rol base `usuario`. Ningún otro: el rol de ejecutor que se repartía a
// mano hasta el 2026-12-01 ya no existe (F33.P2.T3), y el que un cargo pudiera dar lo DERIVA la ocupación
// (disparador sobre position_assignments, con `cargo_role_map`, hoy vacío). Idempotente: omite puestos ya
// ocupados; reutiliza la persona por cédula/email. Requiere unidades+puestos de ejemplo sembrados antes.
const DEMO_USER_PASSWORD = "Demo1234!";

// El telefono de un usuario de ejemplo: un movil que sale de su cedula (9 + sus ocho ultimas cifras),
// asi que es unico y el mismo en cada siembra. El pais es el de la institucion, como en el documento.
export const telefonoDeEjemplo = (cedula) => `9${String(cedula).replace(/\D/g, "").slice(-8).padStart(8, "0")}`;

const guardarTelefonoDeEjemplo = async (connection, personId, cedula) => {
  const [inst] = await connection.query(
    "SELECT pais_id FROM instituciones WHERE is_active = 1 ORDER BY id ASC LIMIT 1"
  );
  const telefonos = new TelefonoService(connection);
  const telefonoId = await telefonos.guardarPrincipal(
    personId,
    { tipo: "personal", numero: telefonoDeEjemplo(cedula), pais_id: inst?.[0]?.pais_id ?? null, canales: ["whatsapp"] },
    connection
  );
  await telefonos.marcarCanalVerificado(telefonoId, "whatsapp", connection);
};
const seedExampleUsers = async (connection, roleIds = new Map()) => {
  const users = GENERIC_CATALOG.example_users || [];
  if (!users.length) return 0;

  const passwordHash = await bcrypt.hash(DEMO_USER_PASSWORD, 10);

  let created = 0;
  for (const u of users) {
    const slot = Number(u.slot_no) || 1;
    const [uRows] = await connection.query("SELECT id FROM units WHERE slug = ? LIMIT 1", [u.unit_slug]);
    const unitId = uRows?.[0]?.id;
    const [cRows] = await connection.query("SELECT id FROM cargos WHERE code = ? LIMIT 1", [u.cargo_code]);
    const cargoId = cRows?.[0]?.id;
    if (!unitId || !cargoId) continue;

    const [pRows] = await connection.query(
      "SELECT id FROM unit_positions WHERE unit_id = ? AND cargo_id = ? AND slot_no = ? LIMIT 1",
      [unitId, cargoId, slot]
    );
    const positionId = pRows?.[0]?.id;
    if (!positionId) continue;

    // Idempotencia: si el puesto ya está ocupado, no se crea/duplica.
    const [occ] = await connection.query(
      "SELECT id FROM position_assignments WHERE position_id = ? AND is_current = 1 LIMIT 1",
      [positionId]
    );
    if (occ.length) continue;

    // Persona (idempotente por cédula/email).
    const cedula = String(u.cedula);
    const email = correoDeEjemplo(u);
    // El correo ya no es columna de `persons`: la busqueda idempotente mira la cedula O la tabla
    // `emails`, y el alta crea las dos filas.
    // Ni el documento ni el correo son columnas de `persons`: la busqueda idempotente mira las dos
    // tablas y el alta crea las tres filas.
    const [exP] = await connection.query(
      `SELECT p.id
         FROM persons p
        WHERE EXISTS (
               -- Acotado al tipo nacional: la unicidad es (tipo, pais, numero) y el numero
               -- solo no es unico. AQUI acotar es exacto porque este seed CREA un documento
               -- nacional, asi que buscarlo entre otros tipos era buscar donde nunca escribio.
               SELECT 1 FROM documentos_identidad d
                WHERE d.person_id = p.id AND d.numero = ? AND d.tipo = 'documento_nacional'
             )
           OR EXISTS (SELECT 1 FROM emails e WHERE e.person_id = p.id AND e.direccion = ?)
        LIMIT 1`,
      [cedula, email.toLowerCase()]
    );
    let personId = exP?.[0]?.id;
    if (!personId) {
      const [insP] = await connection.query(
        `INSERT INTO persons (first_name, last_name, password_hash, token, status, is_active)
         VALUES (?, ?, ?, ?, 'Activo', 1)`,
        [u.first_name, u.last_name, passwordHash, cedula]
      );
      personId = insP.insertId;
      await connection.query(
        `INSERT INTO emails (person_id, tipo, direccion, verificado, verificado_at, principal)
         VALUES (?, 'institucional', ?, 1, CURRENT_TIMESTAMP, 1)`,
        [personId, email.toLowerCase()]
      );
      // El pais sale de la INSTITUCION, no de un 'EC' escrito aqui: el seed de demostracion tiene
      // que seguir al despliegue igual que todo lo demas.
      await connection.query(
        `INSERT INTO documentos_identidad (person_id, tipo, pais_id, numero, verificado, verificado_at, principal)
         SELECT ?, 'documento_nacional', i.pais_id, ?, 1, CURRENT_TIMESTAMP, 1
           FROM instituciones i
          WHERE i.is_active = 1
          ORDER BY i.id ASC
          LIMIT 1`,
        [personId, cedula]
      );
      // Y SU TELEFONO, CON UN CANAL YA VERIFICADO. Sin el la cuenta existia pero no podia entrar:
      // el registro exige correo y telefono verificados, asi que la persona se quedaba en
      // «Confirma tu telefono» sin salida, y de las personas del organigrama no servia ninguna
      // para probar nada entre dos (medido el 2026-12-04: 40 de 40). Es lo mismo que el arranque
      // hace con el administrador: da el numero por bueno.
      await guardarTelefonoDeEjemplo(connection, personId, cedula);
    }

    // Ocupación del puesto.
    await connection.query(
      "INSERT INTO position_assignments (position_id, person_id, start_date, is_current) VALUES (?, ?, CURDATE(), 1)",
      [positionId, personId]
    );

    // Rol base `usuario`: su propio trabajo (expediente, tareas, documentos, firmas, chat).
    const baseRoleId = roleIds.get(BASE_ROLE_CODE);
    if (baseRoleId) {
      await connection.query(
        `INSERT IGNORE INTO role_assignments
           (role_id, unit_id, source, person_id, max_depth, start_date, is_current, assigned_at)
         VALUES (?, ?, 'manual', ?, 0, CURDATE(), 1, NOW())`,
        [baseRoleId, unitId, personId]
      );
    }
    created += 1;
  }
  return created;
};

// Siembra idempotente de los bloques seleccionados. Reutiliza la conexión/transacción del bootstrap y el
// mapa roleIds (código->id) ya producido por seedBaseRbacCatalog para resolver cargo_role_map.
export const seedGenericCatalog = async (connection, preconfig = {}, roleIds = new Map()) => {
  const seeded = {};
  const selectedUnitTypes = selectCatalogEntries(
    preconfig.unit_types,
    GENERIC_CATALOG.unit_types,
    (name) => name
  );
  const selectedCargos = selectCatalogEntries(
    preconfig.cargos,
    GENERIC_CATALOG.cargos,
    (cargo) => cargo.code
  );
  // Dependencia: si se piden los puestos (o los usuarios por puesto) de ejemplo, asegura también SUS cargos
  // (con su mapeo de rol) aunque el bloque "cargos" no los incluya, para que ningún puesto se omita por un
  // cargo faltante.
  if (preconfig.example_positions || preconfig.example_users) {
    const neededCargoCodes = new Set(GENERIC_CATALOG.example_positions.map((p) => p.cargo_code));
    const selectedCodes = new Set(selectedCargos.map((c) => c.code));
    for (const cargo of GENERIC_CATALOG.cargos) {
      if (neededCargoCodes.has(cargo.code) && !selectedCodes.has(cargo.code)) selectedCargos.push(cargo);
    }
  }
  const selectedTermTypes = selectCatalogEntries(
    preconfig.term_types,
    GENERIC_CATALOG.term_types,
    (termType) => termType.code
  );

  if (selectedUnitTypes.length > 0) {
    for (const name of selectedUnitTypes) {
      await connection.query(
        "INSERT INTO unit_types (name, is_active) SELECT ?, 1 FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM unit_types WHERE name = ?)",
        [name, name]
      );
    }
    seeded.unit_types = selectedUnitTypes.length;
  }

  if (preconfig.relation_unit_types) {
    for (const r of GENERIC_CATALOG.relation_unit_types) {
      await connection.query(
        "INSERT IGNORE INTO relation_unit_types (code, name, description, is_inheritance_allowed, is_active) VALUES (?, ?, ?, ?, 1)",
        [r.code, r.name, r.description, r.inheritance]
      );
    }
    seeded.relation_unit_types = GENERIC_CATALOG.relation_unit_types.length;
  }

  if (selectedCargos.length > 0) {
    for (const c of selectedCargos) {
      await connection.query(
        "INSERT IGNORE INTO cargos (code, name, is_active) VALUES (?, ?, 1)",
        [c.code, c.name]
      );
    }
    const selectedCargoNames = new Set(selectedCargos.map((cargo) => cargo.name));
    for (const m of GENERIC_CATALOG.cargo_role_map) {
      if (!selectedCargoNames.has(m.cargo)) continue;
      const roleId = roleIds.get(m.role);
      if (!roleId) continue;
      const [cargoRows] = await connection.query("SELECT id FROM cargos WHERE name = ? LIMIT 1", [m.cargo]);
      const cargoId = cargoRows?.[0]?.id;
      if (!cargoId) continue;
      await connection.query(
        "INSERT IGNORE INTO cargo_role_map (cargo_id, role_id) VALUES (?, ?)",
        [cargoId, roleId]
      );
    }
    seeded.cargos = selectedCargos.length;
  }

  if (selectedTermTypes.length > 0) {
    for (const t of selectedTermTypes) {
      await connection.query(
        "INSERT IGNORE INTO term_types (code, name, description, is_active) VALUES (?, ?, ?, 1)",
        [t.code, t.name, t.description]
      );
    }
    seeded.term_types = selectedTermTypes.length;
  }

  // Las unidades de ejemplo se siembran si se piden directamente o si se piden los puestos/usuarios (dependencia).
  if (preconfig.example_units || preconfig.example_positions || preconfig.example_users) {
    seeded.example_units = await seedExampleUnits(connection);
  }

  // Los puestos se siembran si se piden directamente o si se piden los usuarios de ejemplo (dependencia).
  if (preconfig.example_positions || preconfig.example_users) {
    seeded.example_positions = await seedExamplePositions(connection);
  }

  // Usuarios de ejemplo (uno por puesto): persona + ocupación + roles, para recibir tarjetas de trabajo.
  if (preconfig.example_users) {
    seeded.example_users = await seedExampleUsers(connection, roleIds);
  }

  return seeded;
};
