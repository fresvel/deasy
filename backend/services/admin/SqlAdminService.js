// FACHADA de SqlAdminService: el CRUD genérico de tablas admin + los delegadores a los
// colaboradores que los cuts #1-#9 extrajeron (God Object #1, de 5924 L a las actuales).
//
// El directorio está empaquetado por dependencia, no por capricho: `kernel/` no importa a
// nadie y todos importan de él; nada apunta "hacia arriba". Dónde vive cada cosa:
//
//   kernel/      primitives, versioning, constants, storage — puros, sin estado ni pool
//   crud/        tableHooks (los injertos por tabla) y validation (el registro del cut #10)
//   templates/   plantillas, entregables y flujos autorados (incluye templateLifecycle)
//   processes/   series, versionado y grafo de configuraciones de proceso
//   org/         unidades, puestos y resolución de cargos
//   generation/  generación de tareas/entregables en runtime (fachada TaskGenerationService.js)
//
// La superficie pública del directorio son las DOS fachadas de este nivel: este fichero y
// `TaskGenerationService.js`. Todo lo demás es interno.
//
// Ver docs/planes/referencia/calidad-y-medicion.md
import { getPostgresPool } from "../../config/postgres.js";
import { SQL_TABLE_MAP } from "../../config/sqlTables.js";
import { OrgStructureService } from "../../dominios/organizacion/index.js";
import { validateTableRules } from "./crud/validation.js";
import { etiquetaCicloVida } from "../../utils/etiquetaCicloVida.js";
import TemplateArtifactService from "./templates/templateArtifact.js";
import ProcessDefinitionVersionService from "./processes/processDefinitionVersion.js";
import TaskAssignmentService from "./org/taskAssignment.js";
import TemplateLifecycleService from "./templates/templateLifecycle.js";
import ProcessGraphService from "./processes/processGraph.js";
import {
  getTableHooks,
  runInTransaction,
  insertPayload,
  envolverEnTransaccion,
} from "./crud/tableHooks.js";
import { translateConstraintError } from "../../errors/sqlErrors.js";
import { conflict } from "../../errors/HttpError.js";

const DEFAULT_LIMIT = 50;

// Opciones de autoría de pasos de llenado SEGÚN el tipo de plantilla (propiedad):
// - 'institucional' (de proceso): responsable | cargo en {misma unidad, unidad específica, TIPO de unidad}.
//   El tipo de unidad permite disparar la revisión a un cargo en muchas unidades (p. ej. todas las carreras).
//   SIN persona concreta (frágil ante rotación en algo durable que corre en muchas unidades).
// - 'personal' (de usuario, extensión puntual): responsable | cargo en {misma unidad, unidad específica} |
//   persona concreta. SIN tipo de unidad (no hay distribución masiva en una extensión puntual).
// Autoría web de ENTREGA: 'manual' no está implementado en el resolvedor de llenado (se comporta como 'todas')
// → se excluye para no engañar. El enum/runtime mantiene 'manual' por compatibilidad de seeds.

const normalizeValue = (field, value) => {
  if (value === undefined) {
    return undefined;
  }

  if (value === null) {
    return null;
  }

  if (field?.type === "boolean") {
    return value ? 1 : 0;
  }

  // Columnas JSON: vacío → null; string → validar JSON; objeto → serializar.
  if (field?.json) {
    if (value === "") {
      return null;
    }
    if (typeof value === "string") {
      try {
        JSON.parse(value);
      } catch {
        throw new Error(`El campo ${field.label || field.name} debe ser un JSON válido.`);
      }
      return value;
    }
    return JSON.stringify(value);
  }

  return value;
};

const getConfig = (tableName) => {
  // `Object.hasOwn`: con `SQL_TABLE_MAP[nombre]` a secas, «constructor» devolvia la funcion del
  // prototipo, no lanzaba, y la peticion moria mas adelante con un TypeError.
  const config = Object.hasOwn(SQL_TABLE_MAP, tableName) ? SQL_TABLE_MAP[tableName] : null;
  if (!config) {
    throw new Error(`Tabla no soportada: ${tableName}`);
  }
  return config;
};

const pickPayload = (fields, data, { includeReadOnly = false } = {}) => {
  const payload = {};
  for (const field of fields) {
    if (field.virtual) {
      continue;
    }
    if (!includeReadOnly && field.readOnly) {
      continue;
    }
    if (Object.hasOwn(data, field.name)) {
      payload[field.name] = normalizeValue(field, data[field.name]);
    }
  }
  return payload;
};

const buildWhere = (keys, values) => {
  const clauses = [];
  const params = [];
  for (const key of keys) {
    if (!Object.hasOwn(values, key)) {
      throw new Error(`Falta la llave primaria: ${key}`);
    }
    clauses.push(`${key} = ?`);
    params.push(values[key]);
  }
  return { where: clauses.join(" AND "), params };
};

const isValidDate = (value) => {
  if (!value) {
    return false;
  }
  const date = new Date(value);
  return !Number.isNaN(date.getTime());
};

const validateFieldTypes = (config, payload) => {
  for (const field of config.fields) {
    if (!Object.hasOwn(payload, field.name)) {
      continue;
    }
    const value = payload[field.name];
    if (value === null || value === undefined || value === "") {
      continue;
    }
    if (field.type === "number" && Number.isNaN(Number(value))) {
      throw new Error(`El campo ${field.label || field.name} debe ser numérico.`);
    }
    if (field.type === "boolean" && ![0, 1, "0", "1", true, false].includes(value)) {
      throw new Error(`El campo ${field.label || field.name} debe ser booleano.`);
    }
    if ((field.type === "date" || field.type === "datetime") && !isValidDate(value)) {
      throw new Error(`El campo ${field.label || field.name} debe tener una fecha válida.`);
    }
    if (field.type === "select" && field.options?.length) {
      if (!field.options.includes(value)) {
        throw new Error(`El campo ${field.label || field.name} no acepta el valor recibido.`);
      }
    }
  }
};

const sanitizePersonRow = (tableName, row) => {
  if (tableName !== "persons" || !row || typeof row !== "object") {
    return row;
  }
  const safeRow = { ...row };
  delete safeRow.password_hash;
  return safeRow;
};

export default class SqlAdminService {
  constructor(pool = getPostgresPool()) {
    this.pool = pool;
    this.taskAssignment = new TaskAssignmentService(this.pool);
    this.templateLifecycle = new TemplateLifecycleService(this.pool, { getByKeys: (...a) => this.getByKeys(...a), cloneProcessDefinitionChildren: (...a) => this.cloneProcessDefinitionChildren(...a), getNextProcessDefinitionVersion: (...a) => this.getNextProcessDefinitionVersion(...a), alcanceDePublicar: (...a) => this.alcanceDePublicar(...a), arrastrarLineas: (...a) => this.arrastrarLineasALaEdicionPublicada(...a), retireActiveDefinitionsInLinea: (...a) => this.retireActiveDefinitionsInLinea(...a), createTemplateArtifactVersion: (...a) => this.createTemplateArtifactVersion(...a), getNextVersionForTemplateCode: (...a) => this.getNextVersionForTemplateCode(...a), retirePriorPublishedSiblings: (...a) => this.retirePriorPublishedSiblings(...a), getCargoCodeMap: (...a) => this.getCargoCodeMap(...a), getUnitTypeNameMap: (...a) => this.getUnitTypeNameMap(...a), getProcessTargetScope: (...a) => this.getProcessTargetScope(...a), getResolvableCargoIdsByUnit: (...a) => this.getResolvableCargoIdsByUnit(...a), listResolvableCargos: (...a) => this.listResolvableCargos(...a), getWorkflowReferenceIdSets: (...a) => this.getWorkflowReferenceIdSets(...a), ensureDefinitionHasActivePeriodTypesForActivation: (...a) => this.ensureDefinitionHasActivePeriodTypesForActivation(...a), ensureDefinitionHasArtifactsForActivation: (...a) => this.ensureDefinitionHasArtifactsForActivation(...a) });
    this.processGraph = new ProcessGraphService(this.pool, { getByKeys: (...a) => this.getByKeys(...a) });
    this.processDefinitionVersion = new ProcessDefinitionVersionService(this.pool, { getByKeys: (tableName, keys) => this.getByKeys(tableName, keys) });
    this.templateArtifact = new TemplateArtifactService(this.pool, { getByKeys: (tableName, keys) => this.getByKeys(tableName, keys), arrastrarLineas: (connection) => this.arrastrarLineasALaEdicionPublicada(connection) });
  }

  // ⚠️ PEREZOSO A PROPOSITO, y es la segunda vez que este patron muerde (2026-10-07).
  //
  // `OrgStructureService` llega por la puerta de su dominio —`dominios/organizacion/index.js`—, y ese
  // barril reexportaba tambien `createProgram` (retirado el 2026-12-01 con `/admin/program`), o sea
  // arrastraba `program_controler.js`, que hacia `new SqlAdminService()` AL CARGAR EL MODULO. Si el constructor instanciara aqui el subservicio, lo
  // leeria mientras el barril se inicializa:
  //
  //     ReferenceError: Cannot access 'OrgStructureService' before initialization
  //
  // El ciclo ya existia; el barril lo vuelve fatal. El defecto de fondo no es el barril: es que CINCO
  // controllers instancian este servicio al cargar su modulo, y su constructor construia SEIS
  // subservicios de golpe. Se resuelve al primer uso, que es cuando de verdad hace falta.
  get orgStructure() {
    this._orgStructure ??= new OrgStructureService(this.pool, {
      getByKeys: (tableName, keys) => this.getByKeys(tableName, keys),
    });
    return this._orgStructure;
  }

  ensurePool() {
    if (!this.pool) {
      throw new Error("La conexión con PostgreSQL no está disponible.");
    }
  }
  // --- Delegadores a ProcessDefinitionVersionService (Extract Class, cut #4) ----------------------
  // Series/versionado/clonado viven en SqlAdminService.processDefinitionVersion.js. Delegadores con la
  // misma firma: ni el controller ni los grafts de create()/update() se tocan.
  ensureProcessDefinitionVersionAvailable(...args) { return this.processDefinitionVersion.ensureProcessDefinitionVersionAvailable(...args); }
  resolveLinea(...args) { return this.processDefinitionVersion.resolveLinea(...args); }
  ensureDefaultProcessSingleLinea(...args) { return this.processDefinitionVersion.ensureDefaultProcessSingleLinea(...args); }
  retireActiveDefinitionsInLinea(...args) { return this.processDefinitionVersion.retireActiveDefinitionsInLinea(...args); }
  alcanceDePublicar(...args) { return this.processDefinitionVersion.alcanceDePublicar(...args); }
  arrastrarLineasALaEdicionPublicada(...args) { return this.processDefinitionVersion.arrastrarLineasALaEdicionPublicada(...args); }
  getProcessDefinitionVersion(...args) { return this.processDefinitionVersion.getProcessDefinitionVersion(...args); }
  ensureDraftDefinitionContext(...args) { return this.processDefinitionVersion.ensureDraftDefinitionContext(...args); }

  // LOS PASOS DE UN RECORRIDO SE EDITAN MIENTRAS SU EDICION ES BORRADOR, y no mientras una definicion
  // de proceso lo sea. Es la puerta que sustituye a `ensureDraftDefinitionContext` para los pasos
  // (frente 24, fase 2): la cabecera colgaba del vinculo y de ahi salia UNA definicion a la que
  // preguntar; anclada en la edicion esa pregunta no tiene una sola respuesta --una edicion puede
  // estar enlazada a varias configuraciones-- y la que si la tiene es la edicion.
  //
  // Es la MISMA puerta que usa `templateLifecycle` para publicar, asi que un recorrido no se puede
  // tocar despues de publicado por los dos caminos, no por uno.
  async ensureDraftEdicionContext(edicionId, { entityLabel = "esto" } = {}) {
    this.ensurePool();
    const id = Number(edicionId);
    if (!id) {
      throw new Error(`No se puede editar ${entityLabel}: falta la edición a la que pertenecen.`);
    }
    const [filas] = await this.pool.query(
      `SELECT lifecycle_state FROM ediciones_de_formato WHERE id = ? LIMIT 1`,
      [id]
    );
    const estado = filas?.[0]?.lifecycle_state;
    if (!estado) {
      throw new Error(`No se puede editar ${entityLabel}: la edición asociada no existe.`);
    }
    if (String(estado) !== "draft") {
      throw conflict(
        `No se puede editar ${entityLabel}: la edición está en «${etiquetaCicloVida(estado)}». ` +
        "Crea una versión nueva para cambiar su recorrido."
      );
    }
  }
  cloneProcessDefinitionChildren(...args) { return this.processDefinitionVersion.cloneProcessDefinitionChildren(...args); }
  getNextProcessDefinitionVersion(...args) { return this.processDefinitionVersion.getNextProcessDefinitionVersion(...args); }

  // Conteos agregados (solo lectura) para los resúmenes de Operación. Cada dominio se calcula de forma
  // independiente; si una consulta falla devuelve null y el frontend omite esa tarjeta.
  async getOperationStats() {
    this.ensurePool();
    const groupByStatus = async (sql) => {
      try {
        const [rows] = await this.pool.query(sql);
        return Object.fromEntries(rows.map((row) => [String(row.status), Number(row.c) || 0]));
      } catch {
        return null;
      }
    };
    const scalar = async (sql) => {
      try {
        const [[row]] = await this.pool.query(sql);
        return Number(row?.c) || 0;
      } catch {
        return null;
      }
    };
    const [tasks, overdue, documents, deliveries, signatures] = await Promise.all([
      groupByStatus("SELECT status, COUNT(*) AS c FROM tasks GROUP BY status"),
      scalar("SELECT COUNT(*) AS c FROM tasks WHERE status NOT IN ('completada','cancelada') AND end_date IS NOT NULL AND end_date < CURDATE()"),
      groupByStatus("SELECT document_status AS status, COUNT(*) AS c FROM task_items GROUP BY document_status"),
      groupByStatus("SELECT estado AS status, COUNT(*) AS c FROM turnos WHERE accion = 'entrega' GROUP BY estado"),
      groupByStatus("SELECT estado AS status, COUNT(*) AS c FROM recorridos WHERE accion = 'firma' GROUP BY estado")
    ]);
    return {
      tasks: tasks === null ? null : { byStatus: tasks, overdue: overdue ?? 0 },
      documents: documents === null ? null : { byStatus: documents },
      deliveries: deliveries === null ? null : { byStatus: deliveries },
      signatures: signatures === null ? null : { byStatus: signatures }
    };
  }

  getMeta() {
    return Object.values(SQL_TABLE_MAP);
  }

  async ensureContractablePosition(positionId) {
    this.ensurePool();
    const [rows] = await this.pool.query(
      "SELECT position_type FROM unit_positions WHERE id = ? LIMIT 1",
      [positionId]
    );
    if (!rows?.length) {
      throw new Error("El puesto seleccionado no existe.");
    }
    if (!["real", "promocion"].includes(rows[0].position_type)) {
      throw new Error("Solo se permiten vacantes para ocupaciones reales o de promocion.");
    }
  }

  async list(tableName, { q, limit, offset, orderBy, order, filters = {}, conPlantillasPersonales = true } = {}) {
    this.ensurePool();
    const config = getConfig(tableName);
    const physicalFields = config.fields.filter((field) => !field.virtual).map((field) => field.name);
    const availableFields = config.fields.map((field) => field.name);
    const orderableFields = [...physicalFields];

    const params = [];
    const conditions = [];
    let joinClause = "";
    let selectClause = `SELECT ${physicalFields.join(", ")}`;
    let groupByClause = "";
    let columnPrefix = "";
    const normalizedFilters = { ...filters };
    // ediciones_de_formato: estos campos viven en `formatos` (alias d). Se rutean ahí en select/búsqueda/filtro/orden.
    const TA_DELIV_COLS = {
      template_code: "d.code",
      display_name: "d.display_name",
      description: "d.description",
      propiedad: "d.propiedad",
      owner_person_id: "d.owner_person_id",
      owner_process_id: "d.owner_process_id"
    };
    // `template_seed_id` estaba en esa lista y ya no: desde el frente 23 (F3.2) quien produce el PDF
    // es `ediciones_de_formato.generador_id`, columna FISICA de esta tabla. La fachada que lo traia por
    // JOIN desde `formatos` deja de hacer falta — era justo la pista de que el dato estaba en la
    // tabla equivocada.
    // Columnas de la FACHADA que no son columnas de la TABLA: su expresion SQL, para que buscar y
    // filtrar por ellas sigan funcionando. Se rellena abajo, en el bloque de la tabla que la define.
    const derivedColumns = {};
    const qualifyField = (field) => {
      if (derivedColumns[field]) return derivedColumns[field];
      if (tableName === "ediciones_de_formato" && TA_DELIV_COLS[field]) return TA_DELIV_COLS[field];
      return columnPrefix ? `${columnPrefix}${field}` : field;
    };

    if (tableName === "persons" && availableFields.includes("datos_faltantes")) {
      // Qué le falta a la cuenta para servir. CONCAT_WS descarta los NULL, asi que una cuenta
      // completa devuelve cadena vacia y la lista no pinta nada.
      columnPrefix = "persons.";
      const selectFields = physicalFields.map((field) => `${columnPrefix}${field}`);
      selectFields.push(`CONCAT_WS(' · ',
        CASE WHEN NOT EXISTS (
          SELECT 1 FROM documentos_identidad di WHERE di.person_id = persons.id AND di.is_active = 1
        ) THEN 'Sin documento' END,
        CASE WHEN NOT EXISTS (
          SELECT 1 FROM emails em WHERE em.person_id = persons.id AND em.is_active = 1
        ) THEN 'Sin correo' END
      ) AS datos_faltantes`);
      selectClause = `SELECT ${selectFields.join(", ")}`;
    }

    // EL ESTADO DE VIGENCIA DE UNA UNIDAD, DERIVADO (frente 27, D-03): sustituye a su columna
    // `is_active`. Sale del periodo que cuenta hoy (`unit_vigencia_actual`); sin ninguno, borrador.
    // Va por `derivedColumns` para que se pueda filtrar por el: «solo las vigentes».
    if (tableName === "units" && availableFields.includes("estado")) {
      columnPrefix = "units.";
      const selectFields = physicalFields.map((field) => `${columnPrefix}${field}`);
      derivedColumns.estado = "COALESCE((SELECT uva.estado FROM unit_vigencia_actual uva WHERE uva.unit_id = units.id), 'borrador')";
      selectFields.push(`${derivedColumns.estado} AS estado`);
      selectClause = `SELECT ${selectFields.join(", ")}`;
    }

    // Lo mismo para un PUESTO: su estado sale de `position_vigencia_actual`.
    if (tableName === "unit_positions" && availableFields.includes("estado")) {
      columnPrefix = "unit_positions.";
      const selectFields = physicalFields.map((field) => `${columnPrefix}${field}`);
      derivedColumns.estado = "COALESCE((SELECT pva.estado FROM position_vigencia_actual pva WHERE pva.position_id = unit_positions.id), 'borrador')";
      selectFields.push(`${derivedColumns.estado} AS estado`);
      selectClause = `SELECT ${selectFields.join(", ")}`;
    }

    if (tableName === "processes") {
      // EL PROCESO DE UNA CONFIGURACION SALE DE SU LINEA (frente 25, P22): las columnas sin
      // cualificar de aqui dentro eran de `ediciones_de_proceso`, que llevaba una copia.
      joinClause = `LEFT JOIN (
        SELECT process_id, version, status
        FROM (
          SELECT
            lin.process_id,
            pdv.version,
            pdv.status,
            ROW_NUMBER() OVER (
              PARTITION BY lin.process_id
              ORDER BY pdv.effective_from DESC, pdv.id DESC
            ) AS rn
          FROM ediciones_de_proceso pdv
          INNER JOIN lineas lin ON lin.id = pdv.linea_id
          WHERE pdv.status IN ('draft', 'active')
        ) ranked_pd
        WHERE rn = 1
      ) pd_main ON pd_main.process_id = processes.id`;
      columnPrefix = "processes.";
      const selectFields = physicalFields.map((field) => `${columnPrefix}${field}`);
      // Las dos van por `derivedColumns` desde P23: el ORDER BY llevaba un caso especial para
      // `active_version` --el unico campo derivado que se podia ordenar-- y con el mapa
      // deja de hacer falta, porque quien sabe traducir el nombre es el mapa y no un `if`.
      if (availableFields.includes("active_version")) {
        derivedColumns.active_version = "pd_main.version";
        selectFields.push("pd_main.version AS active_version");
        orderableFields.push("active_version");
      }
      if (availableFields.includes("active_definition_status")) {
        derivedColumns.active_definition_status = "pd_main.status";
        selectFields.push("pd_main.status AS active_definition_status");
      }
      // EL ESTADO DE VIGENCIA, DERIVADO (frente 27, D-03): sustituye a la columna `is_active`. No se
      // guarda porque depende del dia en que se pregunta; sale del periodo que cuenta hoy
      // (`process_vigencia_actual`), y un proceso sin ninguno es un borrador.
      if (availableFields.includes("estado")) {
        derivedColumns.estado = "COALESCE((SELECT pva.estado FROM process_vigencia_actual pva WHERE pva.process_id = processes.id), 'borrador')";
        selectFields.push(`${derivedColumns.estado} AS estado`);
      }
      selectClause = `SELECT ${selectFields.join(", ")}`;
    }

    // EL PROCESO DE UNA CONFIGURACION, DERIVADO DE SU LINEA (frente 25, P22 — 2026-10-14).
    //
    // La columna `process_id` se retiro de la tabla: era una copia. Pero la PANTALLA sigue
    // necesitando saber de que proceso es una configuracion --la columna «Proceso» del panel de
    // reglas se quedo en blanco al quitarla, visto en el navegador-- y ese dato existe: lo dice su
    // linea. Asi que se expone DERIVADO, con el mismo nombre que tenia.
    //
    // Que sea derivado es justo lo que cambia: antes era un dato escrito que podia contradecir a la
    // linea; ahora es la linea, leida. No hay dos verdades que sincronizar.
    if (tableName === "ediciones_de_proceso") {
      columnPrefix = "ediciones_de_proceso.";
      joinClause = "INNER JOIN lineas lin_pdv ON lin_pdv.id = ediciones_de_proceso.linea_id";
      const selectFields = physicalFields.map((field) => `${columnPrefix}${field}`);
      selectFields.push("lin_pdv.process_id AS process_id");
      selectFields.push("lin_pdv.nombre AS linea_nombre");
      // Y EL NOMBRE DE ESE PROCESO (F36.P6.T11). Tres sitios de la pantalla lo pedian como
      // "process_name" y la fila nunca lo trajo: el paso «Activar» del asistente decia «Proceso: 3»
      // y los otros dos caian a un «Proceso 3» de respaldo. Derivado, como el id: es el del proceso
      // de su linea, leido, no una copia. Va como subconsulta para no tocar el FROM ni el filtro.
      selectFields.push("(SELECT p_pdv.name FROM processes p_pdv WHERE p_pdv.id = lin_pdv.process_id) AS process_name");
      // SI EL PROCESO ES PERMANENTE, DICHO POR LA BASE (F36.P8.T7). La pantalla que elige la emision
      // de un vinculo tiene que saberlo para no ofrecer una combinacion que el disparador
      // trg_combinacion_del_vinculo va a rechazar (D-59), y no puede deducirlo de los tipos de
      // periodo de ESTA version: lo permanente es del proceso y se mira en todas sus lineas. Asi que
      // se pregunta con la misma funcion que usa el disparador, no con una copia de su regla.
      selectFields.push("proceso_es_permanente(lin_pdv.process_id) AS proceso_es_permanente");
      // EL NOMBRE, TAMBIEN DERIVADO, Y CON LA IDENTIDAD ENTERA (frente 25, P23 — 2026-10-14).
      //
      // `name` era una columna copia de `lineas.nombre`, y ni siquiera identificaba: dos
      // configuraciones de la misma linea se llamaban igual. Ahora lleva las dos piezas de su
      // identidad, (linea, version), y la regla del formato vive en una sola funcion del esquema.
      //
      // Va por `derivedColumns` y no suelto en el SELECT para que el buscador de la pestaña siga
      // encontrando por nombre: `searchFields` lo nombra, y `qualifyField` es quien lo traduce.
      derivedColumns.name = "nombre_configuracion(lin_pdv.nombre, ediciones_de_proceso.version)";
      selectFields.push(`${derivedColumns.name} AS name`);
      // ORDENABLE, y no es un extra: el selector de configuraciones del modal de borradores pide
      // `orderBy=name`. Sin esto, `safeOrderBy` no lo reconoceria y caeria a `id` EN SILENCIO.
      orderableFields.push("name");
      selectClause = `SELECT ${selectFields.join(", ")}`;

      // El filtro por proceso tambien pasa por la linea.
      const processFilter = normalizedFilters.process_id;
      delete normalizedFilters.process_id;
      if (processFilter !== undefined && processFilter !== null && processFilter !== "") {
        conditions.push("lin_pdv.process_id = ?");
        params.push(processFilter);
      }
    }

    // AQUI VIVIA EL CASO ESPECIAL DE `process_target_rules`, con su JOIN a la configuracion para
    // poder filtrar por el estado del borrador. Se fue con la tabla (frente 25, P26).

    if (tableName === "ediciones_de_formato") {
      columnPrefix = "ediciones_de_formato.";
      joinClause = "LEFT JOIN formatos d ON d.id = ediciones_de_formato.formato_id";
      const selectFields = physicalFields.map((field) =>
        TA_DELIV_COLS[field] ? `${TA_DELIV_COLS[field]} AS ${field}` : `ediciones_de_formato.${field}`
      );
      selectClause = `SELECT ${selectFields.join(", ")}`;
      // LAS PERSONALES, SOLO A QUIEN VE LO DE OTROS (F25.P9.T35). El controlador lo decide por
      // permiso (`veLoDeOtros`); quien llama sin decirlo —el propio servicio, los tests— las ve.
      if (!conPlantillasPersonales) {
        conditions.push(`d.propiedad = 'institucional'`);
      }
      // Filtro "por proceso al que pertenece": plantillas vinculadas a ese proceso vía vinculos.
      const processFilter = normalizedFilters.process_id;
      delete normalizedFilters.process_id;
      if (processFilter !== undefined && processFilter !== null && processFilter !== "") {
        conditions.push(`EXISTS (
          SELECT 1 FROM vinculos pdt
            INNER JOIN ediciones_de_proceso pdv ON pdv.id = pdt.edicion_de_proceso_id
            INNER JOIN lineas lin ON lin.id = pdv.linea_id
           WHERE pdt.edicion_id = ediciones_de_formato.id AND lin.process_id = ?
        )`);
        params.push(processFilter);
      }
    }

    // ILIKE, no LIKE: en PostgreSQL `LIKE` distingue mayúsculas y en MySQL la colación por
    // defecto no lo hacía, así que la migración se llevó por delante toda búsqueda escrita en
    // minúsculas sin que nadie lo notara — «Ecu» encontraba Ecuador y «ecu» no encontraba nada.
    if (q && config.searchFields?.length) {
      const like = `%${q}%`;
      const searchClauses = config.searchFields.map((field) => `${qualifyField(field)} ILIKE ?`);
      conditions.push(`(${searchClauses.join(" OR ")})`);
      params.push(...config.searchFields.map(() => like));
    }

    for (const [field, value] of Object.entries(normalizedFilters)) {
      // Tambien se filtra por una columna DERIVADA: quien sabe traducirla a SQL es `derivedColumns`,
      // igual que para buscar y ordenar. Sin esto, «solo los vigentes» no tendria como pedirse.
      if (!physicalFields.includes(field) && !derivedColumns[field]) {
        continue;
      }
      if (value === undefined || value === null || value === "") {
        continue;
      }
      const fieldMeta = config.fields.find((meta) => meta.name === field);
      const columnName = qualifyField(field);
      if (["text", "email", "textarea"].includes(fieldMeta?.type)) {
        conditions.push(`${columnName} ILIKE ?`);
        params.push(`%${value}%`);
      } else {
        conditions.push(`${columnName} = ?`);
        params.push(value);
      }
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
    const safeOrderBy = orderableFields.includes(orderBy) ? orderBy : config.primaryKeys[0];
    const orderColumn = derivedColumns[safeOrderBy]
      ? derivedColumns[safeOrderBy]
      : tableName === "ediciones_de_formato"
        ? qualifyField(safeOrderBy)
        : joinClause
          ? `${tableName}.${safeOrderBy}`
          : safeOrderBy;
    const safeOrder = order?.toLowerCase() === "asc" ? "ASC" : "DESC";
    const safeLimit = Number.isFinite(Number(limit)) ? Math.max(1, Number(limit)) : DEFAULT_LIMIT;
    const safeOffset = Number.isFinite(Number(offset)) ? Math.max(0, Number(offset)) : 0;

    const [rows] = await this.pool.query(
      `${selectClause} FROM ${tableName} ${joinClause} ${whereClause} ${groupByClause}
       ORDER BY ${orderColumn} ${safeOrder} LIMIT ? OFFSET ?`,
      [...params, safeLimit, safeOffset]
    );

    return tableName === "persons" ? rows.map((row) => sanitizePersonRow(tableName, row)) : rows;
  }

  async getByKeys(tableName, keys) {
    this.ensurePool();
    // ediciones_de_formato: la identidad/atributos del entregable viven en `formatos` (modelo "libro/ediciones").
    // Se resuelven vía JOIN y se exponen con los MISMOS nombres (template_code/display_name/scope/seed/owner_person)
    // para no romper a los ~muchos llamadores. Funciona antes y después del drop de columnas (lee de `d`).
    if (tableName === "ediciones_de_formato" && keys?.id !== undefined) {
      const [rows] = await this.pool.query(
        `SELECT ta.id, ta.version, ta.lifecycle_state, ta.base_object_prefix,
                ta.archivos, ta.generador_id, ta.content_hash,
                ta.parent_version_id, ta.formato_id, ta.created_at,
                d.code AS template_code, d.display_name, d.description, d.propiedad,
                d.owner_person_id, d.owner_process_id
           FROM ediciones_de_formato ta
           LEFT JOIN formatos d ON d.id = ta.formato_id
          WHERE ta.id = ? LIMIT 1`,
        [Number(keys.id)]
      );
      return rows?.[0] ?? null;
    }
    const config = getConfig(tableName);
    const { where, params } = buildWhere(config.primaryKeys, keys);
    const fields = config.fields.filter((field) => !field.virtual).map((field) => field.name);
    const [rows] = await this.pool.query(
      `SELECT ${fields.join(", ")} FROM ${tableName} WHERE ${where} LIMIT 1`,
      params
    );
    return rows?.[0] ?? null;
  }

  async getTaskTemplate(templateId) {
    this.ensurePool();
    const [rows] = await this.pool.query(
      `SELECT id, edicion_de_proceso_id, edicion_id, sort_order
       FROM vinculos
       WHERE id = ?
       LIMIT 1`,
      [templateId]
    );
    return rows?.[0] ?? null;
  }
  // --- Delegadores a TemplateArtifactService (Extract Class, cut #3) -----------------------------
  // El ciclo de vida de artifacts vive en SqlAdminService.templateArtifact.js. Delegadores con la
  // misma firma: ni el controller ni saveTemplateArtifactDraft (que se queda) se tocan.
  getTemplateArtifact(...args) { return this.templateArtifact.getTemplateArtifact(...args); }
  getTemplateVersions(...args) { return this.templateArtifact.getTemplateVersions(...args); }
  getTemplateArtifactSchema(...args) { return this.templateArtifact.getTemplateArtifactSchema(...args); }
  retirePriorPublishedSiblings(...args) { return this.templateArtifact.retirePriorPublishedSiblings(...args); }
  publishTemplateArtifact(...args) { return this.templateArtifact.publishTemplateArtifact(...args); }
  retireTemplateArtifact(...args) { return this.templateArtifact.retireTemplateArtifact(...args); }
  asignarGenerador(...args) { return this.templateArtifact.asignarGenerador(...args); }
  createTemplateArtifactVersion(...args) { return this.templateArtifact.createTemplateArtifactVersion(...args); }
  getNextVersionForTemplateCode(...args) { return this.templateArtifact.getNextVersionForTemplateCode(...args); }

  async getTaskItem(taskItemId, connection = this.pool) {
    this.ensurePool();
    const [rows] = await connection.query(
      // `edicion_id` sale de la vista `plantilla_del_entregable`: por el vinculo, o directa si la
      // plantilla es personal (D-40, 2026-12-04). Sus dos lectores —el hook de `document_versions`
      // y `ensureDocumentForTaskItem`— preguntan «con que version de plantilla se trabaja», y esa
      // pregunta se contesta en un solo sitio.
      `SELECT ti.id, ti.task_id, ti.vinculo_id,
              pdt.edicion_id,
              ti.start_date, ti.end_date, ti.user_started_at
       FROM task_items ti
       LEFT JOIN plantilla_del_entregable pdt ON pdt.task_item_id = ti.id
       WHERE ti.id = ?
       LIMIT 1`,
      [taskItemId]
    );
    return rows?.[0] ?? null;
  }

  async getProcessRun(processRunId, connection = this.pool) {
    this.ensurePool();
    const [rows] = await connection.query(
      `SELECT id, edicion_de_proceso_id, term_id, run_mode, created_by_user_id
       FROM process_runs
       WHERE id = ?
       LIMIT 1`,
      [processRunId]
    );
    return rows?.[0] ?? null;
  }

  // EL PASO DECLARADO, con su ORIGEN. Sustituye a `getFillFlowTemplate`, que resolvia la cabecera de
  // un paso de entrega para llegar a su edicion: hoy el paso lleva su origen y no hay cabecera. Lo
  // usa la puerta de `participantes_declarados`, que es el unico salto que queda.
  async getPasoDeclarado(pasoId, connection = this.pool) {
    this.ensurePool();
    const [rows] = await connection.query(
      `SELECT id, accion, edicion_id, task_item_id
       FROM pasos_declarados
       WHERE id = ?
       LIMIT 1`,
      [pasoId]
    );
    return rows?.[0] ?? null;
  }

  async getTermWithType(termId, connection = this.pool) {
    this.ensurePool();
    const [rows] = await connection.query(
      `SELECT
         t.id,
         t.term_type_id,
         tt.code AS term_type_code
       FROM terms t
       INNER JOIN term_types tt
         ON tt.id = t.term_type_id
       WHERE t.id = ?
       LIMIT 1`,
      [termId]
    );
    return rows?.[0] ?? null;
  }

  // AQUI VIVIA `ensureDefinitionHasActiveRulesForActivation`, que exigia >= 1 fila en
  // `process_target_rules` para activar. Contaba FILAS, NO DESTINATARIOS: con la politica por
  // defecto lo unico que garantizaba era que alguien habia pulsado «Agregar regla». Se fue con la
  // tabla (frente 25, P26); el afinado vive en la linea, que toda configuracion tiene por una clave
  // ajena NOT NULL. Lo que SI valdria la pena exigir --que la obligacion resuelva a alguien-- no
  // existia antes y no se inventa aqui: es una decision de comportamiento, no un reemplazo.

  async ensureDefinitionHasActivePeriodTypesForActivation(definitionId, connection = this.pool) {
    const normalizedDefinitionId = Number(definitionId);
    if (!normalizedDefinitionId) {
      return;
    }

    // Sólo a lo periódico (D-58): un proceso permanente no tiene tipos de periodo. Es la misma regla
    // que `trg_pdv_before_update_fn` en la base; aquí se dice antes y con el nombre de la pantalla.
    const [rows] = await connection.query(
      `SELECT proceso_es_permanente(lin.process_id) AS permanente,
              (SELECT COUNT(*)
                 FROM periodos_de_edicion pde
                WHERE pde.edicion_de_proceso_id = pdv.id
                  AND pde.is_active = 1) AS total
       FROM ediciones_de_proceso pdv
       INNER JOIN lineas lin ON lin.id = pdv.linea_id
       WHERE pdv.id = ?`,
      [normalizedDefinitionId]
    );

    const total = Number(rows?.[0]?.total || 0);
    if (!rows?.[0]?.permanente && total < 1) {
      throw new Error(
        "No se puede activar una configuración si no tiene al menos un tipo de periodo activo en Periodos del proceso."
      );
    }
  }

  // ÚNICO punto por el que pasan los DOS caminos de activación (el CRUD genérico via
  // `tableHooks.beforeUpdateTx` y el update guiado via `finishTemplateUpdate`), así que aquí vive la
  // invariante: una configuración ACTIVA no puede llevar dentro un entregable SIN PUBLICAR.
  //
  // Los dos llamadores publican los borradores ANTES de llegar aquí, así que el tercer guard no
  // debería dispararse nunca por los caminos de hoy — y ESO es el punto: es la invariante escrita en
  // el sitio por el que hay que pasar, no un atajo del camino que la cumple. Sin ella, un tercer
  // camino de activación (o uno de los dos que se olvide de publicar primero) reintroduce el 1.12 en
  // silencio, y `launch.js` no comprueba `lifecycle_state` en ningún sitio: lanzaría documentos
  // contra una plantilla que nunca pasó el gate de publicación.
  //
  // EL ORDEN DE LOS TRES GUARDS ES CONTRATO (los mensajes están caracterizados): el de borradores va
  // el ÚLTIMO para no mover los dos que ya existían.
  async ensureDefinitionHasArtifactsForActivation(definitionId, connection = this.pool) {
    const normalizedDefinitionId = Number(definitionId);
    if (!normalizedDefinitionId) {
      return;
    }

    const [rows] = await connection.query(
      `SELECT
         COUNT(*) AS total,
         SUM(CASE WHEN ta.lifecycle_state = 'published' THEN 1 ELSE 0 END) AS published_total,
         SUM(CASE WHEN ta.lifecycle_state = 'draft' THEN 1 ELSE 0 END) AS draft_total,
         STRING_AGG(
           CASE WHEN ta.lifecycle_state = 'draft' THEN COALESCE(d.display_name, d.code) END,
           ', ' ORDER BY ta.id
         ) AS draft_names
       FROM vinculos pdt
       INNER JOIN ediciones_de_formato ta ON ta.id = pdt.edicion_id
       LEFT JOIN formatos d ON d.id = ta.formato_id
       WHERE pdt.edicion_de_proceso_id = ?`,
      [normalizedDefinitionId]
    );

    const total = Number(rows?.[0]?.total || 0);
    const publishedTotal = Number(rows?.[0]?.published_total || 0);
    const draftTotal = Number(rows?.[0]?.draft_total || 0);
    if (total < 1) {
      throw new Error(
        "No se puede activar una configuración si no tiene al menos un paquete (plantilla) vinculado."
      );
    }
    // Contaba `ediciones_de_formato.is_active`, que no decía nada propio y mentía: rechazaba una edición
    // publicada sin re-guardar (F25.P9.T25). Lo que la regla quería decir es «publicada» (T40).
    if (publishedTotal < 1 && draftTotal < 1) {
      throw new Error(
        "No se puede activar: la configuración debe tener al menos una plantilla vinculada y publicada."
      );
    }
    if (draftTotal > 0) {
      const nombres = String(rows?.[0]?.draft_names || "").trim();
      throw new Error(
        `No se puede activar: la configuración tiene ${draftTotal} entregable(s) sin publicar${nombres ? ` (${nombres})` : ""}. Publicalos o desvinculalos antes de activar.`
      );
    }
  }

  async ensureDefinitionRunsInTermPeriodType(definitionId, termId, connection = this.pool) {
    const normalizedDefinitionId = Number(definitionId);
    const normalizedTermId = Number(termId);

    if (!normalizedDefinitionId || !normalizedTermId) {
      throw new Error("La tarea requiere una configuración y un periodo válidos.");
    }

    const term = await this.getTermWithType(normalizedTermId, connection);
    if (!term) {
      throw new Error("El periodo seleccionado no existe.");
    }

    const [rows] = await connection.query(
      `SELECT id
       FROM periodos_de_edicion
       WHERE edicion_de_proceso_id = ?
         AND term_type_id = ?
         AND is_active = 1
       LIMIT 1`,
      [normalizedDefinitionId, Number(term.term_type_id)]
    );
    if (!rows?.length) {
      throw new Error("La configuración no corre en el tipo de periodo seleccionado (revisa Periodos del proceso).");
    }
  }
  // --- Delegadores a OrgStructureService (Extract Class, cut #2) ---------------------------------
  // La logica de unidades/puestos/grafo vive ahora en SqlAdminService.orgStructure.js. Estos
  // delegadores conservan la firma para no tocar el controller ni los grafts de create()/update().
  assertUnitHeadAllowed(...args) { return this.orgStructure.assertUnitHeadAllowed(...args); }
  comprobarJefatura(...args) { return this.orgStructure.comprobarJefatura(...args); }
  getUnitGraph(...args) { return this.orgStructure.getUnitGraph(...args); }
  getUnitDetail(...args) { return this.orgStructure.getUnitDetail(...args); }
  getUnitProcesses(...args) { return this.orgStructure.getUnitProcesses(...args); }
  getUnitAttachableProcesses(...args) { return this.orgStructure.getUnitAttachableProcesses(...args); }
  addUnitPosition(...args) { return this.orgStructure.addUnitPosition(...args); }
  updateUnitPosition(...args) { return this.orgStructure.updateUnitPosition(...args); }
  removeUnitPosition(...args) { return this.orgStructure.removeUnitPosition(...args); }
  assignUnitPosition(...args) { return this.orgStructure.assignUnitPosition(...args); }
  unassignUnitPosition(...args) { return this.orgStructure.unassignUnitPosition(...args); }
  createUnitWithParent(...args) { return this.orgStructure.createUnitWithParent(...args); }
  setUnitParent(...args) { return this.orgStructure.setUnitParent(...args); }
  efectosDeSuprimir(...args) { return this.orgStructure.efectosDeSuprimir(...args); }
  suprimirPuestosDeUnidad(...args) { return this.orgStructure.suprimirPuestosDeUnidad(...args); }
  listarPuestosDeOrigen(...args) { return this.orgStructure.listarPuestosDeOrigen(...args); }
  listarPuestosCandidatosASuceder(...args) { return this.orgStructure.listarPuestosCandidatosASuceder(...args); }

  // LOS SELLOS DE UNA TABLA para quien hace la peticion: las columnas que el catalogo marca con
  // `sello: "actor"` reciben a esa persona. Es DECLARATIVO a proposito: una tabla que quiera guardar
  // quien registro la fila añade la marca a su campo, no un caso en el editor.
  sellosDe(tableName, { actorId } = {}) {
    const actor = Number(actorId);
    if (!actor) return null;
    const columnas = getConfig(tableName).fields.filter((field) => field.sello === "actor");
    return columnas.length ? Object.fromEntries(columnas.map((field) => [field.name, actor])) : null;
  }

  // `transaccion` ({ antes, despues }): trabajo de quien llama que tiene que confirmarse con la
  // escritura, o deshacerse con ella. Si llega, la escritura va en transaccion aunque la tabla no la
  // pida. Hoy lo usa solo la bitacora de accesos sensibles (SqlAdminConBitacora).
  //
  // `sellos` ({ columna: valor }): lo que el SISTEMA escribe en la fila y nadie teclea --quien la
  // registro--. Entran DESPUES de filtrar lo que mando el usuario, asi que un campo de solo lectura
  // no se puede falsear desde el cuerpo de la peticion: solo llega por aqui. Ver `sellosDe`.
  async create(tableName, data, { transaccion = null, sellos = null } = {}) {
    this.ensurePool();
    const config = getConfig(tableName);
    const payload = { ...pickPayload(config.fields, data), ...(sellos ?? {}) };
    const hooks = getTableHooks(tableName);
    const ctx = {
      service: this,
      pool: this.pool,
      connection: null,
      tableName,
      config,
      data,
      payload,
      state: {},
      notice: ""
    };

    if (hooks.beforeCreate) {
      await hooks.beforeCreate(ctx);
      // Un hook puede resolver el create sin llegar al INSERT (vinculo idempotente de
      // vinculos): devuelve la fila que ya existia.
      if (ctx.shortCircuit !== undefined) {
        return sanitizePersonRow(tableName, ctx.shortCircuit);
      }
    }

    const required = config.fields.filter((field) => field.required && !field.readOnly && !field.virtual);
    const missing = required.filter((field) => payload[field.name] === undefined || payload[field.name] === "");

    if (missing.length) {
      throw new Error(`Datos incompletos: ${missing.map((field) => field.label || field.name).join(", ")}`);
    }

    validateFieldTypes(config, payload);
    validateTableRules(tableName, payload);

    if (hooks.afterValidateCreate) {
      await hooks.afterValidateCreate(ctx);
    }

    const columns = Object.keys(payload);
    if (!columns.length) {
      throw new Error("No hay datos para insertar.");
    }

    const values = columns.map((key) => payload[key]);
    const placeholders = columns.map(() => "?").join(", ");
    let result;
    try {
      if (hooks.beforeInsertTx || hooks.afterInsertTx || transaccion) {
        result = await runInTransaction(
          this.pool,
          ctx,
          envolverEnTransaccion({ before: hooks.beforeInsertTx, after: hooks.afterInsertTx }, transaccion),
          (connection) => insertPayload(connection, ctx)
        );
      } else {
        const [insertResult] = await this.pool.query(
          `INSERT INTO ${tableName} (${columns.join(", ")}) VALUES (${placeholders})`,
          values
        );
        result = insertResult;
      }
    } catch (error) {
      const mapped = hooks.mapCreateError ? hooks.mapCreateError(error, ctx) : null;
      if (mapped) {
        throw mapped;
      }
      // Red genérica: sin esto, una violación de restricción en cualquiera de las ~44 tablas del
      // admin se le enseña al usuario con el texto interno de PostgreSQL.
      const constraintError = translateConstraintError(error, tableName);
      if (constraintError) {
        throw constraintError;
      }
      throw error;
    }
    const created = { id: result.insertId, ...payload };
    const notice = ctx.notice;
    if (notice) {
      return {
        ...sanitizePersonRow(tableName, created),
        __notice: notice
      };
    }
    return sanitizePersonRow(tableName, created);
  }

  async update(tableName, keys, data, { transaccion = null } = {}) {
    this.ensurePool();
    const config = getConfig(tableName);

    const keyPayload = pickPayload(config.fields, keys, { includeReadOnly: true });
    const { where, params } = buildWhere(config.primaryKeys, keyPayload);
    const updates = pickPayload(config.fields, data);
    const existing = await this.getByKeys(tableName, keyPayload);
    if (!existing) {
      throw new Error("Registro no encontrado.");
    }

    const hooks = getTableHooks(tableName);
    const ctx = {
      service: this,
      pool: this.pool,
      connection: null,
      tableName,
      config,
      data,
      keys,
      keyPayload,
      updates,
      existing,
      where,
      params,
      state: {},
      notice: ""
    };

    if (hooks.beforeUpdate) {
      await hooks.beforeUpdate(ctx);
    }

    const allowPrimaryKeyUpdate = config.allowPrimaryKeyUpdate === true;
    const columns = Object.keys(updates).filter((column) =>
      allowPrimaryKeyUpdate ? true : !config.primaryKeys.includes(column)
    );
    if (!columns.length) {
      throw new Error("No hay cambios para actualizar.");
    }

    const setClause = columns.map((column) => `${column} = ?`).join(", ");
    const values = columns.map((column) => updates[column]);

    const candidate = { ...existing, ...updates };
    validateFieldTypes(config, candidate);
    validateTableRules(tableName, candidate);

    const runUpdate = (executor) => executor.query(
      `UPDATE ${tableName} SET ${setClause} WHERE ${where}`,
      [...values, ...params]
    );
    const needsUpdateTx = hooks.needsUpdateTransaction
      ? hooks.needsUpdateTransaction(ctx)
      : Boolean(hooks.beforeUpdateTx || hooks.afterUpdateTx);

    try {
      if (needsUpdateTx || transaccion) {
        // Si la transaccion la trae SOLO `transaccion`, la tabla no la pedia: sus hooks *Tx siguen sin
        // correr y su `afterUpdate` corre despues del commit, igual que en el camino llano.
        await runInTransaction(
          this.pool,
          ctx,
          envolverEnTransaccion(
            needsUpdateTx ? { before: hooks.beforeUpdateTx, after: hooks.afterUpdateTx } : {},
            transaccion
          ),
          runUpdate
        );
        if (!needsUpdateTx && hooks.afterUpdate) {
          await hooks.afterUpdate(ctx);
        }
      } else {
        await runUpdate(this.pool);
        if (hooks.afterUpdate) {
          await hooks.afterUpdate(ctx);
        }
      }
    } catch (error) {
      const mapped = hooks.mapUpdateError ? hooks.mapUpdateError(error, ctx) : null;
      if (mapped) {
        throw mapped;
      }
      const constraintError = translateConstraintError(error, tableName);
      if (constraintError) {
        throw constraintError;
      }
      throw error;
    }
    const updatedRow = sanitizePersonRow(tableName, { ...keyPayload, ...updates });
    const notice = ctx.notice;
    if (notice) {
      return {
        ...updatedRow,
        __notice: notice
      };
    }
    return updatedRow;
  }
  // --- Delegadores a ProcessGraphService (Extract Class, cut #9) ---------------------------------
  // Jerarquia y grafo de procesos en SqlAdminService.processGraph.js. Gemelo de OrgStructureService.
  createProcessWithParent(...args) { return this.processGraph.createProcessWithParent(...args); }
  getProcessDetail(...args) { return this.processGraph.getProcessDetail(...args); }
  getProcessGraph(...args) { return this.processGraph.getProcessGraph(...args); }
  getLineaDetail(...args) { return this.processGraph.getLineaDetail(...args); }
  retirarLinea(...args) { return this.processGraph.retirarLinea(...args); }
  setProcessParent(...args) { return this.processGraph.setProcessParent(...args); }

  // --- Delegadores a TemplateLifecycleService (Extract Class, cut #8) ----------------------------
  // El ciclo de vida de plantillas/entregables vive en SqlAdminService.templateLifecycle.js.
  // Delegadores con la misma firma: ni el controller ni el hook de activacion de
  // ediciones_de_proceso (que llama publishDraftTemplatesForDefinition via ctx.service) se tocan.
  createTemplateArtifactDraft(...args) { return this.templateLifecycle.createTemplateArtifactDraft(...args); }
  finishTemplateUpdate(...args) { return this.templateLifecycle.finishTemplateUpdate(...args); }
  forkDeliverableForConfig(...args) { return this.templateLifecycle.forkDeliverableForConfig(...args); }
  getConfigActivationDiff(...args) { return this.templateLifecycle.getConfigActivationDiff(...args); }
  getOrCreateConfigWorkingDraft(...args) { return this.templateLifecycle.getOrCreateConfigWorkingDraft(...args); }
  publishDraftTemplatesForDefinition(...args) { return this.templateLifecycle.publishDraftTemplatesForDefinition(...args); }
  repointConfigTemplateLink(...args) { return this.templateLifecycle.repointConfigTemplateLink(...args); }
  saveTemplateArtifactDraft(...args) { return this.templateLifecycle.saveTemplateArtifactDraft(...args); }
  startTemplateUpdateForActiveConfig(...args) { return this.templateLifecycle.startTemplateUpdateForActiveConfig(...args); }
  updateTemplateArtifactDraft(...args) { return this.templateLifecycle.updateTemplateArtifactDraft(...args); }
  useTemplateVersionInConfig(...args) { return this.templateLifecycle.useTemplateVersionInConfig(...args); }

  // --- Delegadores a TaskAssignmentService (Extract Class, cut #6) -------------------------------
  // Asignacion/handover/scope viven en SqlAdminService.taskAssignment.js. Delegadores con la misma
  // firma: ni el controller ni saveTemplateArtifactDraft se tocan.
  getCargoCodeMap(...args) { return this.taskAssignment.getCargoCodeMap(...args); }
  getWorkflowReferenceIdSets(...args) { return this.taskAssignment.getWorkflowReferenceIdSets(...args); }
  getUnitTypeNameMap(...args) { return this.taskAssignment.getUnitTypeNameMap(...args); }
  getProcessTargetScope(...args) { return this.taskAssignment.getProcessTargetScope(...args); }
  listResolvableCargos(...args) { return this.taskAssignment.listResolvableCargos(...args); }
  listCargosConPuesto(...args) { return this.taskAssignment.listCargosConPuesto(...args); }
  getResolvableCargoIdsByUnit(...args) { return this.taskAssignment.getResolvableCargoIdsByUnit(...args); }
  handoverTaskItem(...args) { return this.taskAssignment.handoverTaskItem(...args); }
  // Este delegador faltaba desde la extraccion del cluster, y su endpoint estaba muerto:
  // `service.<x> is not a function` -> 400. Ninguna prueba lo tocaba. Es el mismo agujero que el
  // guard del relevo manual, en el escalon de arriba: al partir una clase God, lo que no tiene
  // contrato HTTP no se entera de que se quedo fuera.
  listSupervisorStuckTaskItems(...args) { return this.taskAssignment.listSupervisorStuckTaskItems(...args); }
  assertSupervisesTaskItem(...args) { return this.taskAssignment.assertSupervisesTaskItem(...args); }

  async remove(tableName, keys, { transaccion = null } = {}) {
    this.ensurePool();
    const config = getConfig(tableName);
    const keyPayload = pickPayload(config.fields, keys, { includeReadOnly: true });
    const { where, params } = buildWhere(config.primaryKeys, keyPayload);

    const hooks = getTableHooks(tableName);
    const ctx = {
      service: this,
      pool: this.pool,
      connection: null,
      tableName,
      config,
      keys,
      keyPayload,
      where,
      params,
      state: {},
      notice: ""
    };

    if (hooks.beforeRemove) {
      await hooks.beforeRemove(ctx);
    }

    const runDelete = (executor) => executor.query(`DELETE FROM ${tableName} WHERE ${where}`, params);

    try {
      if (hooks.beforeRemoveTx || hooks.afterRemoveTx || transaccion) {
        await runInTransaction(
          this.pool,
          ctx,
          envolverEnTransaccion({ before: hooks.beforeRemoveTx, after: hooks.afterRemoveTx }, transaccion),
          runDelete
        );
      } else {
        await runDelete(this.pool);
      }
    } catch (error) {
      // Al BORRAR, la violación típica es de clave foránea (algo depende de esta fila). Sin esto el
      // usuario ve el texto interno de PostgreSQL con nombres de tabla y de constraint.
      throw translateConstraintError(error, tableName, { deleting: true }) || error;
    }
    // DESPUÉS DE BORRAR, Y CON EL BORRADO YA CONFIRMADO: lo que no puede ir dentro de la transacción
    // porque la base no lo sabría deshacer —borrar un fichero del almacén—. Un gancho de aquí no
    // puede fallar el borrado, que ya ocurrió: se ocupa él de sus errores.
    if (hooks.afterRemove) {
      try {
        await hooks.afterRemove(ctx);
      } catch (error) {
        // La fila ya no existe: contestar un error aquí sería decir que no se borró.
        console.warn(`El borrado de ${tableName} se hizo, pero falló lo que venía después:`, error?.message);
      }
    }
    return keyPayload;
  }
}
