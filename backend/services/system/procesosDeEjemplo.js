// LOS PROCESOS DE LOS DATOS DE EJEMPLO (F25.P10.T11, rehechos en F36.P2.T2). Sin ellos el bootstrap
// con datos de ejemplo dejaba un solo proceso, el «Proceso por defecto», y no se veía nada de D-47
// ni de D-54: ningún proceso periódico, ninguna emisión múltiple de recorrido fijo, ninguna única.
//
// Siembra CUATRO, uno por caso, y los deja vigentes. Los permanentes, además, lanzados; los
// periódicos se lanzan a mano en el semestre de ejemplo, que también se siembra:
//
//   «Requerimiento docente»       PERIÓDICO (Semestre) · emisión `multiple` · recorrido `fijo`.
//                                 Lo recibe la coordinación de cada carrera, que envía uno por cada
//                                 docente que quiere contratar; al enviar no elige plantilla ni
//                                 recorrido. Entrega la coordinación, revisa la dirección de la
//                                 unidad de arriba (la jefatura un nivel arriba) y firman las dos.
//   «Informe de gestión docente»  PERIÓDICO (Semestre) · emisión `unica` · recorrido `fijo`.
//                                 Uno por docente y semestre, creado al lanzar. Entrega el docente,
//                                 revisa la coordinación de su carrera y firman los dos.
//   «Memorando»                   PERMANENTE · emisión `multiple` · recorrido `libre`, con su propia
//                                 plantilla institucional: lo permanente es un proceso propio, no
//                                 el Proceso por defecto (D-49).
//   «Oficio»                      PERMANENTE · emisión `multiple` · recorrido `libre`. Igual que el
//                                 memorando en forma, con su plantilla institucional.
//
// Los dos periódicos llevan una línea por carrera de ejemplo (Tecnologías de la Información y
// Sistemas de Información); los dos permanentes, una sola línea para todas las unidades.
//
// Por SQL y dentro de la transacción del bootstrap, igual que `ensureDefaultProcess`, y por la misma
// razón: no hay sesión ni API todavía. Las reglas que la base impone (la exclusividad de D-47, que
// la emisión única sólo quepa en lo periódico, las fechas de una versión, que sólo se active con
// ediciones publicadas) corren igual.
//
// Idempotente: cada pieza se busca por su código antes de crearse.
//
// LAS FECHAS DEL SEMESTRE SON FIJAS a propósito: los goldens no enmascaran las de un periodo, y unas
// relativas a hoy los harían cambiar cada día.
import { launchDefinitionInTerm } from "../admin/generation/launch.js";
import { reemplazarReceta } from "../../dominios/plantillas/index.js";

const fetchOne = async (connection, sql, params = []) => {
  const [rows] = await connection.query(sql, params);
  return rows?.[0] ?? null;
};

const SEMESTRE = { nombre: "Semestre 2026-2 (ejemplo)", desde: "2026-09-01", hasta: "2027-02-28" };

const ensureProceso = async (connection, { slug, nombre }) => {
  const existente = await fetchOne(connection, "SELECT id FROM processes WHERE slug = ? LIMIT 1", [slug]);
  if (existente) return Number(existente.id);
  const [r] = await connection.query("INSERT INTO processes (name, slug) VALUES (?, ?)", [nombre, slug]);
  await connection.query(
    "INSERT INTO process_vigencias (process_id, vigente_desde, inicio_origen) VALUES (?, CURRENT_DATE, 'carga_inicial')",
    [r.insertId]
  );
  return Number(r.insertId);
};

const ensureLinea = async (connection, { processId, nombre, cargoId, scope, unitId }) => {
  const existente = await fetchOne(connection, "SELECT id FROM lineas WHERE process_id = ? AND nombre = ? LIMIT 1", [processId, nombre]);
  if (existente) return Number(existente.id);
  const [r] = await connection.query(
    `INSERT INTO lineas (process_id, nombre, cargo_id, unit_scope_type, unit_id, effective_from)
     VALUES (?, ?, ?, ?, ?, CURRENT_DATE)`,
    [processId, nombre, cargoId, scope, unitId]
  );
  return Number(r.insertId);
};

const ensureVersion = async (connection, { lineaId, descripcion }) => {
  const existente = await fetchOne(
    connection,
    "SELECT id, status FROM process_definition_versions WHERE linea_id = ? AND definition_version = '1.0.0' LIMIT 1",
    [lineaId]
  );
  if (existente) return { id: Number(existente.id), status: existente.status };
  const [r] = await connection.query(
    `INSERT INTO process_definition_versions (linea_id, definition_version, description, status)
     VALUES (?, '1.0.0', ?, 'draft')`,
    [lineaId, descripcion]
  );
  return { id: Number(r.insertId), status: "draft" };
};

// Una plantilla INSTITUCIONAL publicada, sin archivos: lo que se pide va en el recorrido y en las
// instrucciones. La siembra no sube nada al almacén. Su recorrido, si lo lleva, se escribe sólo al
// crearla (`nueva`): una edición publicada no cambia de receta.
const ensurePlantilla = async (connection, { code, nombre, descripcion }) => {
  let formato = await fetchOne(connection, "SELECT id FROM catalogo_documental WHERE code = ? LIMIT 1", [code]);
  if (!formato) {
    const [r] = await connection.query(
      `INSERT INTO catalogo_documental (code, display_name, description, template_scope, owner_person_id)
       VALUES (?, ?, ?, 'official', NULL)`,
      [code, nombre, descripcion]
    );
    formato = { id: r.insertId };
  }
  const edicion = await fetchOne(connection, "SELECT id FROM ediciones WHERE catalogo_documental_id = ? LIMIT 1", [formato.id]);
  if (edicion) return { edicionId: Number(edicion.id), nueva: false };
  const [r] = await connection.query(
    `INSERT INTO ediciones (catalogo_documental_id, storage_version, lifecycle_state, base_object_prefix, available_formats, generador_id)
     VALUES (?, '1.0.0', 'published', ?, '{}', NULL)`,
    [formato.id, `System/${code}/1.0.0/`]
  );
  return { edicionId: Number(r.insertId), nueva: true };
};

const ensureVinculo = async (connection, { definitionId, edicionId, emision, recorrido }) => {
  const existente = await fetchOne(
    connection,
    "SELECT id FROM vinculos WHERE process_definition_id = ? AND edicion_id = ? LIMIT 1",
    [definitionId, edicionId]
  );
  if (existente) return;
  await connection.query(
    `INSERT INTO vinculos (process_definition_id, edicion_id, sort_order, emision, recorrido)
     VALUES (?, ?, 1, ?, ?)`,
    [definitionId, edicionId, emision, recorrido]
  );
};

const ensureTipoDePeriodo = async (connection, { definitionId, termTypeId }) => {
  const existente = await fetchOne(
    connection,
    "SELECT id FROM process_definition_period_types WHERE process_definition_id = ? AND term_type_id = ? LIMIT 1",
    [definitionId, termTypeId]
  );
  if (existente) return;
  await connection.query(
    "INSERT INTO process_definition_period_types (process_definition_id, term_type_id, is_active) VALUES (?, ?, 1)",
    [definitionId, termTypeId]
  );
};

const ensureSemestre = async (connection, termTypeId) => {
  const existente = await fetchOne(connection, "SELECT id FROM terms WHERE name = ? LIMIT 1", [SEMESTRE.nombre]);
  if (existente) return Number(existente.id);
  const [r] = await connection.query(
    "INSERT INTO terms (name, term_type_id, start_date, end_date, is_active) VALUES (?, ?, ?, ?, 1)",
    [SEMESTRE.nombre, termTypeId, SEMESTRE.desde, SEMESTRE.hasta]
  );
  return Number(r.insertId);
};

const activar = async (connection, version) => {
  if (version.status !== "active") {
    await connection.query("UPDATE process_definition_versions SET status = 'active' WHERE id = ?", [version.id]);
  }
};

const lanzarEn = async (connection, { version, termId }) => {
  const term = await fetchOne(connection, "SELECT id, term_type_id, start_date, end_date FROM terms WHERE id = ? LIMIT 1", [termId]);
  return launchDefinitionInTerm(connection, {
    definition: { id: version.id, status: "active" },
    term,
    runMode: "manual",
    reason: "Datos de ejemplo del bootstrap",
  });
};

const idPorCodigo = async (connection, tabla, code) => {
  const fila = await fetchOne(connection, `SELECT id FROM ${tabla} WHERE code = ? LIMIT 1`, [code]);
  if (!fila) throw new Error(`Datos de ejemplo: falta ${tabla} «${code}».`);
  return Number(fila.id);
};

// Las carreras de ejemplo que reciben los procesos periódicos: slug de la unidad y cómo se nombra.
const CARRERAS = [
  { slug: "E055", nombre: "Tecnologías de la Información" },
  { slug: "E140", nombre: "Sistemas de Información" },
];

const participante = (orden, datos) => ({ orden, personaId: null, cargoId: null, slot: null, ...datos });

/**
 * Un proceso PERIÓDICO de recorrido fijo: su plantilla con la receta de entrega y de firma, y una
 * línea por carrera, cada una con su versión, su vínculo y el tipo Semestre. Devuelve las versiones.
 */
const sembrarPeriodico = async (connection, { proceso, plantilla, receta, lineas, emision, descripcion, semestre }) => {
  const processId = await ensureProceso(connection, proceso);
  const edicion = await ensurePlantilla(connection, plantilla);
  if (edicion.nueva) {
    await reemplazarReceta(connection, { origen: "edicion", origenId: edicion.edicionId, accion: "entrega", pasos: receta.entrega });
    await reemplazarReceta(connection, { origen: "edicion", origenId: edicion.edicionId, accion: "firma", pasos: receta.firma });
  }
  const versiones = [];
  for (const linea of lineas) {
    const lineaId = await ensureLinea(connection, { processId, ...linea });
    const version = await ensureVersion(connection, { lineaId, descripcion });
    await ensureVinculo(connection, { definitionId: version.id, edicionId: edicion.edicionId, emision, recorrido: "fijo" });
    await ensureTipoDePeriodo(connection, { definitionId: version.id, termTypeId: semestre });
    versiones.push(version);
  }
  return { processId, versiones };
};

/**
 * Un proceso PERMANENTE de emisión múltiple y recorrido libre (el memorando, el oficio): una sola
 * línea para todas las unidades y cualquier cargo, con su plantilla institucional sin receta —el
 * recorrido lo traza quien envía, cada vez—.
 */
const sembrarPermanente = async (connection, { slug, nombre, descripcion, plantilla, permanente }) => {
  const processId = await ensureProceso(connection, { slug, nombre });
  const lineaId = await ensureLinea(connection, { processId, nombre, cargoId: null, scope: "all_units", unitId: null });
  const version = await ensureVersion(connection, { lineaId, descripcion });
  const edicion = await ensurePlantilla(connection, plantilla);
  await ensureVinculo(connection, { definitionId: version.id, edicionId: edicion.edicionId, emision: "multiple", recorrido: "libre" });
  await ensureTipoDePeriodo(connection, { definitionId: version.id, termTypeId: permanente });
  return { processId, versiones: [version] };
};

// Pone en vigor las versiones de un proceso y, si se da un periodo, lo lanza en él.
const ponerEnVigor = async (connection, { versiones }, termId = null) => {
  let tareas = 0;
  for (const version of versiones) {
    await activar(connection, version);
    if (termId) {
      const lanzado = await lanzarEn(connection, { version, termId });
      tareas += lanzado.tasks_created ?? 0;
    }
  }
  return tareas;
};

/**
 * Siembra los cuatro procesos de ejemplo. Necesita lo que deja `seedGenericCatalog` con
 * datos de ejemplo (cargos, las dos carreras, sus puestos ocupados, la relación orgánica) y el
 * periodo Permanente de `ensureDefaultProcess`.
 */
export const sembrarProcesosDeEjemplo = async (connection) => {
  const docente = await idPorCodigo(connection, "cargos", "DOCENTE");
  const coordinador = await idPorCodigo(connection, "cargos", "COORDINADOR");
  const semestre = await idPorCodigo(connection, "term_types", "SEM");
  const permanente = await idPorCodigo(connection, "term_types", "PERM");
  const organica = await idPorCodigo(connection, "relation_unit_types", "org");
  const periodoPermanente = await fetchOne(connection, "SELECT id FROM terms WHERE term_type_id = ? ORDER BY id LIMIT 1", [permanente]);
  if (!periodoPermanente) {
    throw new Error("Datos de ejemplo: falta el periodo Permanente.");
  }
  const carreras = [];
  for (const carrera of CARRERAS) {
    const unidad = await fetchOne(connection, "SELECT id FROM units WHERE slug = ? LIMIT 1", [carrera.slug]);
    if (!unidad) throw new Error(`Datos de ejemplo: falta la carrera «${carrera.nombre}» (${carrera.slug}).`);
    carreras.push({ ...carrera, unitId: Number(unidad.id) });
  }
  const lineasDe = (prefijo, cargoId) => carreras.map((carrera) => ({
    nombre: `${prefijo} de ${carrera.nombre}`, cargoId, scope: "unit_exact", unitId: carrera.unitId,
  }));

  // 1. PERIÓDICO, emisión múltiple y recorrido fijo: el requerimiento docente. La dirección es la
  //    jefatura de la unidad que está un nivel arriba de la carrera, por la relación orgánica.
  const direccion = { resolverType: "ancestor_unit_head", relationTypeId: organica, niveles: 1 };
  const requerimiento = await sembrarPeriodico(connection, {
    proceso: { slug: "requerimiento-docente", nombre: "Requerimiento docente" },
    plantilla: {
      code: "requerimiento-docente", nombre: "Requerimiento docente",
      descripcion: "Requerimiento de contratación de un docente para el semestre: uno por cada docente.",
    },
    receta: {
      entrega: [
        { orden: 1, code: "elaborar", nombre: "Elaborar el requerimiento", participantes: [participante(1, { resolverType: "task_assignee" })] },
        { orden: 2, code: "revisar", nombre: "Revisión de la dirección", participantes: [participante(1, direccion)] },
      ],
      firma: [
        { orden: 1, code: "firma_coordinacion", nombre: "Firma de la coordinación", participantes: [participante(1, { resolverType: "task_assignee", slot: "coordinacion" })] },
        { orden: 2, code: "firma_direccion", nombre: "Firma de la dirección", participantes: [participante(1, { ...direccion, slot: "direccion" })] },
      ],
    },
    lineas: lineasDe("Coordinación", coordinador),
    emision: "multiple",
    descripcion: "Un requerimiento por cada docente que la carrera quiere contratar en el semestre.",
    semestre,
  });

  // 2. PERIÓDICO, emisión única y recorrido fijo: el informe de gestión de cada docente.
  const coordinacion = { resolverType: "cargo_in_scope", cargoId: coordinador, unitScopeType: "context_exact" };
  const informe = await sembrarPeriodico(connection, {
    proceso: { slug: "informe-gestion-docente", nombre: "Informe de gestión docente" },
    plantilla: {
      code: "informe-gestion-docente", nombre: "Informe de gestión docente",
      descripcion: "Informe semestral de gestión que elabora cada docente.",
    },
    receta: {
      entrega: [
        { orden: 1, code: "elaborar", nombre: "Elaborar el informe", participantes: [participante(1, { resolverType: "task_assignee" })] },
        { orden: 2, code: "revisar", nombre: "Revisión de la coordinación", participantes: [participante(1, coordinacion)] },
      ],
      firma: [
        { orden: 1, code: "firma_docente", nombre: "Firma del docente", participantes: [participante(1, { resolverType: "task_assignee", slot: "docente" })] },
        { orden: 2, code: "firma_coordinacion", nombre: "Firma de la coordinación", participantes: [participante(1, { ...coordinacion, slot: "coordinacion" })] },
      ],
    },
    lineas: lineasDe("Docentes", docente),
    emision: "unica",
    descripcion: "Informe semestral de gestión: uno por docente, que revisa y firma la coordinación de su carrera.",
    semestre,
  });
  // El semestre en el que lanzarlos. No se lanzan aquí: ver abajo.
  const termSemestre = await ensureSemestre(connection, semestre);

  // 3 y 4. LO PERMANENTE: el memorando y el oficio, de emisión múltiple y recorrido libre.
  const memorando = await sembrarPermanente(connection, {
    slug: "memorando", nombre: "Memorando", permanente,
    descripcion: "Comunicación interna: quien lo escribe decide a quién va y quién firma.",
    plantilla: { code: "memorando", nombre: "Memorando", descripcion: "Memorando interno de la institución." },
  });
  const oficio = await sembrarPermanente(connection, {
    slug: "oficio", nombre: "Oficio", permanente,
    descripcion: "Comunicación formal hacia fuera de la unidad: quien lo escribe decide a quién va y quién firma.",
    plantilla: { code: "oficio", nombre: "Oficio", descripcion: "Oficio de la institución." },
  });

  // LOS PERMANENTES SE LANZAN AQUÍ, en el periodo Permanente: lo permanente no espera a nadie. LOS
  // PERIÓDICOS QUEDAN VIGENTES Y SIN LANZAR: lanzar un proceso en un semestre es un acto de quien
  // gestiona (crea las obligaciones de ese periodo), y el semestre de ejemplo queda listo para eso.
  const resumen = {};
  for (const [clave, sembrado, termId] of [
    ["requerimiento_docente", requerimiento, null],
    ["informe_gestion_docente", informe, null],
    ["memorando", memorando, Number(periodoPermanente.id)],
    ["oficio", oficio, Number(periodoPermanente.id)],
  ]) {
    resumen[clave] = {
      process_id: sembrado.processId,
      definition_ids: sembrado.versiones.map((version) => version.id),
      tasks_created: await ponerEnVigor(connection, sembrado, termId),
    };
  }
  return { ...resumen, semestre: { term_id: termSemestre } };
};
