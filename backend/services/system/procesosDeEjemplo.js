// LOS PROCESOS DE LOS DATOS DE EJEMPLO (F25.P10.T11). Sin ellos no se ve nada de D-47 ni de D-48:
// el bootstrap con datos de ejemplo dejaba un solo proceso, el «Proceso por defecto», y ningún
// vínculo de emisión múltiple con recorrido fijo ni ningún proceso periódico (medido en F25.P10.T1).
//
// Siembra DOS, uno de cada naturaleza, y los deja lanzados:
//
//   «Actas de reunión de área»  PERIÓDICO (Semestre). Para los docentes de la Carrera de TI, con un
//                               vínculo de emisión `multiple` y recorrido `fijo`: la misma obligación, tantas veces como
//                               reuniones haya en el semestre (D-48). La entrega pasa por la
//                               coordinación de su carrera; firma quien redacta.
//   «Memorando»                 PERMANENTE. Cualquier cargo, en todas las unidades, con un vínculo
//                               de emisión `multiple` y recorrido `libre`, y su propia plantilla institucional: lo permanente es un
//                               proceso propio, no el Proceso por defecto (D-49).
//
// Por SQL y dentro de la transacción del bootstrap, igual que `ensureDefaultProcess`, y por la misma
// razón: no hay sesión ni API todavía. Las reglas que la base impone (la exclusividad de D-47, las
// fechas de una versión, que sólo se active con ediciones publicadas) corren igual.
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
// instrucciones. La siembra no sube nada al almacén.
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

const activarYLanzar = async (connection, { version, termId }) => {
  if (version.status !== "active") {
    await connection.query("UPDATE process_definition_versions SET status = 'active' WHERE id = ?", [version.id]);
  }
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

/**
 * Siembra y lanza los dos procesos de ejemplo. Necesita lo que deja `seedGenericCatalog` con datos de
 * ejemplo (cargos, la Carrera de TI, sus puestos ocupados) y el periodo Permanente de
 * `ensureDefaultProcess`.
 */
export const sembrarProcesosDeEjemplo = async (connection) => {
  const docente = await idPorCodigo(connection, "cargos", "DOCENTE");
  const coordinador = await idPorCodigo(connection, "cargos", "COORDINADOR");
  const semestre = await idPorCodigo(connection, "term_types", "SEM");
  const permanente = await idPorCodigo(connection, "term_types", "PERM");
  const carreraTi = await fetchOne(connection, "SELECT id FROM units WHERE slug = 'E055' LIMIT 1");
  const periodoPermanente = await fetchOne(connection, "SELECT id FROM terms WHERE term_type_id = ? ORDER BY id LIMIT 1", [permanente]);
  if (!carreraTi || !periodoPermanente) {
    throw new Error("Datos de ejemplo: falta la Carrera de TI (E055) o el periodo Permanente.");
  }

  // 1. LO PERIÓDICO: emisión múltiple, recorrido fijo.
  const actas = await ensureProceso(connection, { slug: "actas-de-area", nombre: "Actas de reunión de área" });
  const lineaActas = await ensureLinea(connection, {
    processId: actas, nombre: "Docentes de Tecnologías de la Información",
    cargoId: docente, scope: "unit_exact", unitId: Number(carreraTi.id),
  });
  const versionActas = await ensureVersion(connection, { lineaId: lineaActas, descripcion: "Un acta por cada reunión de área del semestre." });
  const acta = await ensurePlantilla(connection, {
    code: "acta-de-reunion", nombre: "Acta de reunión",
    descripcion: "Acta de una reunión de área: asistentes, puntos tratados y acuerdos.",
  });
  if (acta.nueva) {
    await reemplazarReceta(connection, {
      origen: "edicion", origenId: acta.edicionId, accion: "entrega",
      pasos: [
        { orden: 1, code: "redactar", nombre: "Redactar el acta", participantes: [
          { orden: 1, resolverType: "task_assignee", personaId: null, cargoId: null, slot: null },
        ] },
        { orden: 2, code: "revisar", nombre: "Revisión de la coordinación", participantes: [
          { orden: 1, resolverType: "cargo_in_scope", personaId: null, cargoId: coordinador, unitScopeType: "context_exact", slot: null },
        ] },
      ],
    });
    await reemplazarReceta(connection, {
      origen: "edicion", origenId: acta.edicionId, accion: "firma",
      pasos: [
        { orden: 1, code: "firma", nombre: "Firma de quien redacta", participantes: [
          { orden: 1, resolverType: "task_assignee", personaId: null, cargoId: null, slot: "redacta" },
        ] },
      ],
    });
  }
  await ensureVinculo(connection, { definitionId: versionActas.id, edicionId: acta.edicionId, emision: "multiple", recorrido: "fijo" });
  await ensureTipoDePeriodo(connection, { definitionId: versionActas.id, termTypeId: semestre });
  const termSemestre = await ensureSemestre(connection, semestre);

  // 2. LO PERMANENTE: el memorando, de emisión múltiple y recorrido libre, con su plantilla.
  const memorando = await ensureProceso(connection, { slug: "memorando", nombre: "Memorando" });
  const lineaMemorando = await ensureLinea(connection, {
    processId: memorando, nombre: "Memorando", cargoId: null, scope: "all_units", unitId: null,
  });
  const versionMemorando = await ensureVersion(connection, { lineaId: lineaMemorando, descripcion: "Comunicación interna: quien lo escribe decide a quién va y quién firma." });
  const plantillaMemorando = await ensurePlantilla(connection, {
    code: "memorando", nombre: "Memorando",
    descripcion: "Memorando interno de la institución.",
  });
  await ensureVinculo(connection, { definitionId: versionMemorando.id, edicionId: plantillaMemorando.edicionId, emision: "multiple", recorrido: "libre" });
  await ensureTipoDePeriodo(connection, { definitionId: versionMemorando.id, termTypeId: permanente });

  const lanzadoActas = await activarYLanzar(connection, { version: versionActas, termId: termSemestre });
  const lanzadoMemorando = await activarYLanzar(connection, { version: versionMemorando, termId: Number(periodoPermanente.id) });
  return {
    actas: { process_id: actas, definition_id: versionActas.id, tasks_created: lanzadoActas.tasks_created ?? 0 },
    memorando: { process_id: memorando, definition_id: versionMemorando.id, tasks_created: lanzadoMemorando.tasks_created ?? 0 },
  };
};
