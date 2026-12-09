// TemplateLifecycleService — ciclo de vida de plantillas documentales y entregables. Extraido de
// SqlAdminService.js (God #1) por Extract Class, cut #8.
//
// QUE ES ESTE CLUSTER. Es el punto de INTEGRACION del dominio de plantillas: guardar un borrador
// (con sus ficheros en el almacén, su schema, su meta y sus flujos autorados), el update guiado
// (crear borradores de plantilla + configuracion, y publicarlos juntos), el fork de un entregable
// para otra configuracion, el sync de semillas y el diff de activacion.
//
// POR QUE TIENE TANTAS DEPENDENCIAS INYECTADAS (17). No es acoplamiento accidental: orquestar el
// ciclo de vida exige tocar versionado (cut #4), sincronizacion de flujos (cut #5), scope y cargos
// resolubles (cut #6) y el ciclo de vida del artifact (cut #3). La lista explicita es INFORMACION:
// si un refactor futuro reduce ese acoplamiento, la lista encoge y se ve.
//
// ESTADO DE `saveTemplateArtifactDraft` (actualizado 2026-08-09, fase C CERRADA). El cut #8 la movio
// LITERAL y quedo en 542 lineas con complejidad 164. Hoy es ~150 lineas: validacion, preparacion del
// paquete y una secuencia de pasos que persisten. La logica esta en
// _validateAuthoredWorkflows, _materializeDraftFormats, _linkDraftToProcessDefinition,
// _persistDraftEdit y _persistDraftCreation.
//
// COMO SE RESOLVIO LA COMPENSACION. Historia en tres actos, porque explica por que hoy es tan corta.
// Al principio habia cuatro variables (createdId, uploadedToAlmacen, insertedDeliverableId,
// insertedLinkId) compartidas entre el `try` y el `catch`, y el `catch` tenia que acordarse de
// mirarlas en el orden correcto. Despues cada paso registraba su propio deshacer en una pila y el
// `catch` solo desapilaba. Y desde el sub-paso 3 del §0.8 hay UNA TRANSACCION de verdad alrededor de
// todo lo que toca la base —artifact/deliverable, vinculo y flujo autorado—, asi que el `ROLLBACK`
// sustituye a los tres deshacer de base y **solo queda uno**: el prefijo del almacén, que se sube ANTES
// y que ninguna transaccion de PostgreSQL puede deshacer.
//
// Efecto lateral bueno de la transaccion, y no era el objetivo: la pila NO apilaba en EDICION, asi
// que una edicion que fallaba al vincular dejaba aplicado el `UPDATE` de `ediciones`. Ahora
// tambien se deshace. Ver docs/planes/referencia/patrones-diseno.md §3.1.

import { avisoDeArrastre } from "./templateArtifact.js";
import fs from "node:fs";
import path from "node:path";
import {
  hasVisibleFiles,
  hashDirectory,
  listAlmacenObjects,
  copyAlmacenObjectBinary,
  removeAlmacenPrefix,
  uploadDirectoryToAlmacen,
} from "../kernel/storage.js";
import { normalizarEmision, normalizarRecorrido } from "../kernel/versioning.js";
import { esRechazoDeUnDisparador } from "../../../errors/sqlErrors.js";
import { conflict } from "../../../errors/HttpError.js";
import { slugify, humanizeSlug, normalizeNumericId } from "../kernel/primitives.js";
import {
  authoredWorkflowHasSteps,
  buildWorkflowsDocument,
  collectAuthoredWorkflowIssues,
  normalizeFillSteps,
  normalizeSignatureSteps,
  parseWorkflowPayload,
  workflowHasSteps
} from "./workflows.js";
import { replaceAuthoredFlowForArtifact, copyAuthoredFlowToArtifact } from "./flowRows.js";
import {
  exigirRecorridoCoherenteAlCrear,
  exigirRecorridoCoherenteAlPublicar,
  laEdicionSoloTieneRecorridoLibre
} from "./reglaDelRecorrido.js";
import { parseAvailableFormats } from "./artifacts.js";
import { filaDelResumen } from "./diffDeActivacion.js";
import {
  TEMPLATE_DRAFT_STAGING_ROOT,
  buildArtifactFormatDir,
  esClaveDeFichero,
  materializarFormatosDeBorrador
} from "./formatosDePlantilla.js";

// Se re-exporta porque es parte de lo que este módulo ofrecía antes de sacar los formatos.
export { esClaveDeFichero };
import { ALMACEN_TEMPLATES_BUCKET } from "../kernel/constants.js";

const ALMACEN_TEMPLATES_PREFIX = (process.env.ALMACEN_TEMPLATES_PREFIX || "System").replace(/^\/+|\/+$/g, "");
// Formatos de documento de referencia (al menos uno es obligatorio al crear una plantilla).
const REFERENCE_DOC_FORMATS = ["pdf", "docx", "xlsx", "pptx"];

// LA ESTRUCTURA DEL PAQUETE: la carpeta `template/` y una salida por formato declarado. Hasta el
// 2026-12-03 se exigia ademas un `schema.json` de campos; se fue con la pestaña «Campos»
// (F25.P7.T16), que era quien lo escribia y lo releia.
const validatePackagedArtifactDraft = (draftDir, availableFormats) => {
  const templateDir = path.join(draftDir, "template");
  if (!fs.existsSync(templateDir)) {
    throw new Error("El artifact no cumple la estructura base requerida (template/).");
  }
  for (const format of Object.keys(availableFormats || {})) {
    const dirPath = buildArtifactFormatDir(draftDir, format);
    if (!hasVisibleFiles(dirPath)) {
      throw new Error(`La salida ${format} no cumple la estructura esperada en template/${format}/.`);
    }
  }
};

export default class TemplateLifecycleService {
  constructor(pool, {
    getByKeys,
    cloneProcessDefinitionChildren,
    getNextProcessDefinitionVersion,
    alcanceDePublicar = async () => [],
    arrastrarLineas = async () => [],
    retireActiveDefinitionsInLinea,
    createTemplateArtifactVersion,
    getNextStorageVersionForTemplateCode,
    retirePriorPublishedSiblings,
    getCargoCodeMap,
    getUnitTypeNameMap,
    getProcessTargetScope,
    getResolvableCargoIdsByUnit,
    listResolvableCargos,
    getWorkflowReferenceIdSets,
    ensureDefinitionHasActivePeriodTypesForActivation,
    ensureDefinitionHasArtifactsForActivation
  } = {}) {
    this.pool = pool;
    this._getByKeys = getByKeys;
    this._cloneProcessDefinitionChildren = cloneProcessDefinitionChildren;
    this._getNextProcessDefinitionVersion = getNextProcessDefinitionVersion;
    this._alcanceDePublicar = alcanceDePublicar;
    this._arrastrarLineas = arrastrarLineas;
    this._retireActiveDefinitionsInLinea = retireActiveDefinitionsInLinea;
    this._createTemplateArtifactVersion = createTemplateArtifactVersion;
    this._getNextStorageVersionForTemplateCode = getNextStorageVersionForTemplateCode;
    this._retirePriorPublishedSiblings = retirePriorPublishedSiblings;
    this._getCargoCodeMap = getCargoCodeMap;
    this._getUnitTypeNameMap = getUnitTypeNameMap;
    this._getProcessTargetScope = getProcessTargetScope;
    this._getResolvableCargoIdsByUnit = getResolvableCargoIdsByUnit;
    this._listResolvableCargos = listResolvableCargos;
    this._getWorkflowReferenceIdSets = getWorkflowReferenceIdSets;
    this._ensureDefinitionHasActivePeriodTypesForActivation = ensureDefinitionHasActivePeriodTypesForActivation;
    this._ensureDefinitionHasArtifactsForActivation = ensureDefinitionHasArtifactsForActivation;
  }

  ensurePool() {
    if (!this.pool) {
      throw new Error("Conexion PostgreSQL no disponible");
    }
  }

  // Al activar una configuración: exige la regla del recorrido a TODAS sus plantillas y publica las
  // que están en BORRADOR (las creadas nacen draft y se publican de forma controlada al activar la
  // config: "activa la config + publica la plantilla"). Para cada borrador: retira la publicada
  // previa del mismo template_code y la marca published.
  //
  // LA REGLA CORRE TAMBIÉN SOBRE LAS YA PUBLICADAS (F36.P8.T10). Hasta el 2026-12-08 la consulta
  // filtraba por `lifecycle_state = 'draft'` y la regla iba dentro del bucle, así que sólo se
  // juzgaba lo que esta activación publicaba. Pero el recorrido es del VÍNCULO y se cambia en el
  // borrador de versión sin tocar la edición: sobre una edición publicada con pasos, pasar el vínculo
  // a «Libre» y activar respondía 200 y dejaba vigente un vínculo libre con pasos de reserva (y al
  // revés: fijo sin paso de entrega). Activar es el único momento en que ese vínculo empieza a valer,
  // y es donde se comprueba.
  async publishDraftTemplatesForDefinition(definitionId, connection = this.pool) {
    const normalizedDefinitionId = Number(definitionId);
    if (!normalizedDefinitionId) return 0;
    const [rows] = await connection.query(
      `SELECT ta.*, d.display_name AS deliverable_name
         FROM vinculos pdt
         INNER JOIN ediciones ta ON ta.id = pdt.edicion_id
         LEFT JOIN catalogo_documental d ON d.id = ta.catalogo_documental_id
        WHERE pdt.process_definition_id = ?
        ORDER BY pdt.id`,
      [normalizedDefinitionId]
    );
    let published = 0;
    for (const artifact of rows) {
      // La regla del recorrido (D-54), la misma que al publicar por id: `reglaDelRecorrido.js`.
      await exigirRecorridoCoherenteAlPublicar(connection, artifact.id, {
        accion: "activar",
        nombre: artifact.deliverable_name || artifact.display_name || artifact.template_code || `#${artifact.id}`,
        versionQueSeActiva: normalizedDefinitionId,
      });
      if (String(artifact.lifecycle_state) !== "draft") continue;
      await this._retirePriorPublishedSiblings(connection, artifact.id);
      await connection.query(
        "UPDATE ediciones SET lifecycle_state = 'published' WHERE id = ?",
        [artifact.id]
      );
      published += 1;
    }
    return published;
  }

  // Valida que la configuracion corra en el tipo de periodo del term indicado: debe existir un
  // vinculo activo en process_definition_period_types. Reemplaza la antigua validacion por
  // trigger_mode (automatic/manual_only/manual_custom_term, ya deprecada).

  // Borrador de TRABAJO de una configuración (modelo config-céntrico): una config tiene a lo más UN borrador en
  // curso por (proceso, variación). Si la config dada es borrador, ese es el de trabajo. Si es activa, reutiliza
  // un borrador existente de la serie o, si no hay, clona la activa a un nuevo borrador (bump minor) con sus
  // reglas/periodos/plantillas. Devuelve { id, definition_version, created }.
  async getOrCreateConfigWorkingDraft(definitionId, connection = this.pool) {
    const defId = Number(definitionId);
    const [defRows] = await connection.query(
      // el proceso sale de la LINEA (frente 25, P22); el nombre del campo se conserva
      // SIN `pdv.name` (frente 25, P23): se leia SOLO para copiarla al INSERT de abajo, y la
      // columna ya no existe — el nombre lo deriva la linea, que la nueva version comparte.
      `SELECT pdv.id, lin.process_id, pdv.linea_id, pdv.definition_version,
              pdv.description, pdv.status
         FROM process_definition_versions pdv
         INNER JOIN lineas lin ON lin.id = pdv.linea_id
        WHERE pdv.id = ? LIMIT 1`,
      [defId]
    );
    const definition = defRows?.[0];
    if (!definition) throw new Error("La configuración no existe.");
    if (String(definition.status) === "draft") {
      return { id: defId, definition_version: definition.definition_version, created: false };
    }
    if (String(definition.status) !== "active") {
      throw new Error("Solo se puede preparar un borrador desde una configuración activa o borrador.");
    }
    // ¿Existe ya un borrador de la misma LINEA?
    const [existingDraft] = await connection.query(
      `SELECT id, definition_version FROM process_definition_versions
        WHERE linea_id = ? AND status = 'draft'
        ORDER BY id DESC LIMIT 1`,
      [definition.linea_id]
    );
    if (existingDraft?.[0]?.id) {
      return { id: Number(existingDraft[0].id), definition_version: existingDraft[0].definition_version, created: false };
    }
    // Clonar la activa → nuevo borrador (bump minor) con sus hijos.
    const nextVersion = await this._getNextProcessDefinitionVersion(
      definition.linea_id, "minor", connection
    );
    const [insertResult] = await connection.query(
      // SIN `process_id` (frente 25, P22): lo dice la linea, y `linea_id` ya viaja aqui.
      `INSERT INTO process_definition_versions
         (linea_id, definition_version, description, status, effective_from)
       VALUES (?, ?, ?, 'draft', CURDATE())`,
      // La nota dice que cambio en ESTA version: nace vacia, no copiada de la anterior.
      [definition.linea_id, nextVersion, null]
    );
    const newId = Number(insertResult.insertId);
    await this._cloneProcessDefinitionChildren({
      sourceDefinitionId: defId,
      targetDefinitionId: newId,
      targetProcessId: definition.process_id,
      connection
    });
    return { id: newId, definition_version: nextVersion, created: true };
  }

  // `assertDeliverableBelongsToConfigLine` VIVIO AQUI hasta el 2026-10-04 (frente 23, F1.3). Era "la
  // pared": comparaba `catalogo_documental.owner_process_id` / `owner_variation_key` con el proceso y la
  // variacion de la configuracion, y rechazaba con 422 el vinculo que cruzara de linea.
  //
  // Se retira porque sus dos columnas se retiraron, y ellas se retiraron porque el guardia era su
  // UNICO lector: la columna duplicaba lo que ya dice el vinculo, la duplicacion obligaba al guardia
  // que comprobara que coinciden, y el guardia no leia nada mas. Ademas comprobaba el proceso pero
  // NO la variacion, siendo el invariante que decia proteger sobre `(proceso, variacion)`.
  //
  // Y LA REGLA LA SOSTIENE AHORA LA BASE, con `trg_vinculo_formato_un_proceso` (final de
  // `postgres_schema.sql`): al vincular una edicion, todas las definiciones ya vinculadas a
  // cualquier edicion de ese mismo entregable tienen que compartir linea con la destino. Es un
  // disparador y no un indice unico porque la regla mira `(process_id, series_id)`, que no cabe en
  // un indice de `vinculos` — y porque el unico sobre `edicion_id` a
  // secas rompia el clon de configuraciones (medido).
  //
  // Esto afecta a `repointConfigTemplateLink`, justo debajo: su UPDATE pasa por el disparador. Si
  // re-apunta el vinculo a una edicion de otra linea, muere ahi.

  // Re-apunta el enlace de una configuración (su plantilla de cierto template_code) a una versión concreta.
  async repointConfigTemplateLink(definitionId, templateCode, targetArtifactId, connection = this.pool) {
    const [result] = await connection.query(
      // `UPDATE ... SET ... FROM`: la forma `UPDATE ... INNER JOIN ... SET` es de MySQL y
      // PostgreSQL la rechaza al ejecutarla. La tabla que se actualiza NO se repite en el FROM;
      // su condicion de union pasa al WHERE. Se evalua contra los valores VIEJOS, asi que buscar
      // por `ta.id = pdt.edicion_id` y reasignar esa misma columna es correcto.
      `UPDATE vinculos pdt
          SET edicion_id = ?
         FROM ediciones ta
         JOIN catalogo_documental d ON d.id = ta.catalogo_documental_id
        WHERE ta.id = pdt.edicion_id
          AND pdt.process_definition_id = ?
          AND d.code = ?`,
      [Number(targetArtifactId), Number(definitionId), String(templateCode)]
    );
    // Aquí se re-sincronizaba el flujo del artifact al re-apuntar el vínculo. Retirado con el
    // sub-paso 8 del §0.8: el flujo cuelga del ENTREGABLE, así que re-apuntar el vínculo a otra
    // versión ya trae el flujo de esa versión sin proyectar nada.
    return result?.affectedRows || 0;
  }

  // Acción config-céntrica: "usar esta versión del entregable en esta configuración".
  //  - Config BORRADOR: re-apunta su enlace directo a la versión elegida.
  //  - Config ACTIVA: prepara (o reutiliza) el borrador de trabajo y re-apunta ahí; se aplica al activar el borrador.

  // Acción config-céntrica: "usar esta versión del entregable en esta configuración".
  //  - Config BORRADOR: re-apunta su enlace directo a la versión elegida.
  //  - Config ACTIVA: prepara (o reutiliza) el borrador de trabajo y re-apunta ahí; se aplica al activar el borrador.
  async useTemplateVersionInConfig({ definitionId, templateArtifactId } = {}) {
    this.ensurePool();
    const defId = Number(definitionId);
    const targetId = Number(templateArtifactId);
    if (!defId || !targetId) {
      throw new Error("Faltan datos: configuración y versión de plantilla.");
    }
    const target = await this._getByKeys("ediciones", { id: targetId });
    if (!target) throw new Error("La versión de plantilla no existe.");

    const [defRows] = await this.pool.query(
      "SELECT id, status FROM process_definition_versions WHERE id = ? LIMIT 1",
      [defId]
    );
    const status = String(defRows?.[0]?.status || "");
    if (!status) throw new Error("La configuración no existe.");
    if (status === "retired") throw new Error("Una configuración retirada es de solo lectura.");

    if (status === "draft") {
      const changed = await this.repointConfigTemplateLink(defId, target.template_code, targetId);
      if (!changed) throw new Error("Esta configuración no tiene un entregable de ese código para re-apuntar.");
      return {
        mode: "draft",
        config_definition_id: defId,
        target_artifact_id: targetId,
        __notice: `La configuración (borrador) ahora usa la versión v${target.storage_version}.`
      };
    }

    // Activa: preparar/usar el borrador de trabajo.
    const connection = await this.pool.getConnection();
    try {
      await connection.beginTransaction();
      const draft = await this.getOrCreateConfigWorkingDraft(defId, connection);
      const changed = await this.repointConfigTemplateLink(draft.id, target.template_code, targetId, connection);
      if (!changed) {
        throw new Error("El borrador de la configuración no tiene un entregable de ese código para re-apuntar.");
      }
      await connection.commit();
      return {
        mode: "active",
        config_definition_id: draft.id,
        config_definition_version: draft.definition_version,
        draft_created: draft.created,
        target_artifact_id: targetId,
        __notice: `Se preparó en el borrador v${draft.definition_version} de la configuración: usará v${target.storage_version}. Actívalo para aplicarlo.`
      };
    } catch (error) {
      await connection.rollback().catch(() => {});
      throw error;
    } finally {
      connection.release();
    }
  }

  // Diff de activación: compara una configuración (borrador) contra la ACTIVA de su misma línea.
  // Devuelve qué entregables cambian (de versión, de emisión o de recorrido), se agregan o se quitan,
  // y el conteo de tipos de periodo. Para mostrar y confirmar antes de activar.
  async getConfigActivationDiff(definitionId) {
    this.ensurePool();
    const defId = Number(definitionId);
    const [defRows] = await this.pool.query(
      // el proceso sale de la LINEA (frente 25, P22); el nombre del campo se conserva
      `SELECT pdv.id, lin.process_id, pdv.linea_id, pdv.status, pdv.definition_version
         FROM process_definition_versions pdv
         INNER JOIN lineas lin ON lin.id = pdv.linea_id
        WHERE pdv.id = ? LIMIT 1`,
      [defId]
    );
    const draft = defRows?.[0];
    if (!draft) throw new Error("La configuración no existe.");
    const [activeRows] = await this.pool.query(
      `SELECT id, definition_version FROM process_definition_versions
        WHERE linea_id = ? AND status = 'active' AND id <> ?
        ORDER BY id DESC LIMIT 1`,
      [draft.linea_id, defId]
    );
    const active = activeRows?.[0] || null;

    const loadTemplates = async (id) => {
      const [rows] = await this.pool.query(
        // emision y recorrido son del VINCULO (D-54): cuentan en la comparacion (F36.P6.T6)
        `SELECT d.code AS template_code, d.display_name, ta.storage_version, ta.lifecycle_state,
                pdt.emision, pdt.recorrido
           FROM vinculos pdt
           INNER JOIN ediciones ta ON ta.id = pdt.edicion_id
           INNER JOIN catalogo_documental d ON d.id = ta.catalogo_documental_id
          WHERE pdt.process_definition_id = ?`,
        [id]
      );
      const map = new Map();
      for (const r of rows) map.set(r.template_code, r);
      return map;
    };
    const newT = await loadTemplates(defId);
    const oldT = active ? await loadTemplates(active.id) : new Map();
    const codes = new Set([...newT.keys(), ...oldT.keys()]);
    const templates = [];
    // Qué se compara, y por qué los ejes del vínculo cuentan: `diffDeActivacion.js`.
    for (const code of codes) templates.push(filaDelResumen(code, oldT.get(code), newT.get(code)));
    templates.sort((a, b) => String(a.template_code).localeCompare(String(b.template_code)));

    const countRows = async (table, id) => {
      const [r] = await this.pool.query(`SELECT COUNT(*) AS n FROM ${table} WHERE process_definition_id = ?`, [id]);
      return Number(r?.[0]?.n || 0);
    };
    const periodTypes = { from: active ? await countRows("process_definition_period_types", active.id) : 0, to: await countRows("process_definition_period_types", defId) };

    // D-28: activar publica las ediciones en borrador de esta version, y eso arrastra a las OTRAS
    // lineas que tienen vigente otra edicion de esos formatos. Se dice antes de activar.
    const [borradores] = await this.pool.query(
      `SELECT ed.id
         FROM vinculos v
         INNER JOIN ediciones ed ON ed.id = v.edicion_id
        WHERE v.process_definition_id = ? AND ed.lifecycle_state = 'draft'`,
      [defId]
    );
    const arrastre = await this._alcanceDePublicar({
      edicionIds: (borradores || []).map((r) => r.id),
      exceptoLineaId: draft.linea_id
    });

    return {
      has_active: Boolean(active),
      from_version: active?.definition_version || null,
      to_version: draft.definition_version,
      config_status: draft.status,
      arrastre,
      templates,
      period_types: periodTypes
    };
  }

  // FORK: copia el contenido de una versión a un ENTREGABLE NUEVO propio de la línea (proceso, variación) de la
  // config destino, lo publica (v1.0.0) y re-apunta el enlace de esa config. Resuelve el conflicto cross-línea
  // (un linaje deja de tomar prestado el entregable de otro). Reusable también por la UI ("Crear a partir de este"
  // / arreglo del hueco cuando la pared bloquea use-in-config).

  // FORK: copia el contenido de una versión a un ENTREGABLE NUEVO propio de la línea (proceso, variación) de la
  // config destino, lo publica (v1.0.0) y re-apunta el enlace de esa config. Resuelve el conflicto cross-línea
  // (un linaje deja de tomar prestado el entregable de otro). Reusable también por la UI ("Crear a partir de este"
  // / arreglo del hueco cuando la pared bloquea use-in-config).
  async forkDeliverableForConfig({ sourceArtifactId, definitionId, newCode = null, newDisplayName = null } = {}) {
    this.ensurePool();
    const srcId = Number(sourceArtifactId);
    const defId = Number(definitionId);
    const [srcRows] = await this.pool.query(
      `SELECT ta.*, d.code AS template_code, d.display_name, d.description, d.template_scope
         FROM ediciones ta LEFT JOIN catalogo_documental d ON d.id = ta.catalogo_documental_id
        WHERE ta.id = ? LIMIT 1`,
      [srcId]
    );
    const src = srcRows?.[0];
    if (!src) throw new Error("La versión de origen no existe.");
    // La copia nace para colgar de una configuracion, o sea institucional: sin dueño ni proceso
    // propio (D-40). Una plantilla personal no puede estar detras de un vinculo
    // (`trg_vinculo_solo_formato_oficial`), y pasarla a institucional es otra decision; se dice
    // aqui, antes de copiar nada al almacen, en vez de dejar que lo rechace la base a medias.
    if (String(src.template_scope || "official") !== "official") {
      throw new Error("Una plantilla personal no se puede llevar a una configuración.");
    }
    // EL PROCESO SALE DE LA LINEA (frente 25, P22): la configuracion llevaba su copia.
    const [defRows] = await this.pool.query(
      `SELECT lin.process_id
         FROM process_definition_versions pdv
         INNER JOIN lineas lin ON lin.id = pdv.linea_id
        WHERE pdv.id = ? LIMIT 1`,
      [defId]
    );
    const def = defRows?.[0];
    if (!def) throw new Error("La configuración destino no existe.");
    const [procRows] = await this.pool.query("SELECT slug FROM processes WHERE id = ? LIMIT 1", [def.process_id]);
    const procSlug = String(procRows?.[0]?.slug || `p${def.process_id}`);

    // Código nuevo único para el fork.
    let code = newCode || `${src.template_code}__${procSlug}`;
    for (let i = 1; ; i += 1) {
      const candidate = i === 1 ? code : `${code}-${i}`;
      const [exists] = await this.pool.query("SELECT id FROM catalogo_documental WHERE code = ? LIMIT 1", [candidate]);
      if (!exists.length) { code = candidate; break; }
    }

    // Crear el deliverable propio de la línea destino. Ya no lleva «de qué línea es» escrito dentro
    // (frente 23, F1.2 — 2026-10-04): lo dice el vínculo que esta misma operación re-apunta.
    const [delivIns] = await this.pool.query(
      `INSERT INTO catalogo_documental
         (code, display_name, description, template_scope)
       VALUES (?, ?, ?, 'official')`,
      // El nombre del origen salvo que se dé otro: la siembra de desarrollo forkea «Documento libre» para
      // su informe y la tarjeta decía «Documento libre» (F25.P12.T7).
      [code, newDisplayName || src.display_name, src.description]
    );
    const newDeliverableId = Number(delivIns.insertId);

    // Copiar contenido el almacén a un prefijo propio (System/<code>/1.0.0/).
    const bucket = ALMACEN_TEMPLATES_BUCKET;
    const oldPrefix = String(src.base_object_prefix || "").replace(/\/?$/, "/");
    const oldCode = String(src.template_code);
    const oldVersion = String(src.storage_version || "");
    const suffix = `${oldCode}/${oldVersion}/`;
    const root = oldPrefix.endsWith(suffix) ? oldPrefix.slice(0, oldPrefix.length - suffix.length) : oldPrefix.replace(/[^/]+\/[^/]+\/$/, "");
    const newPrefix = `${root}${code}/1.0.0/`;
    const objectNames = await listAlmacenObjects(bucket, oldPrefix, true);
    for (const objectName of objectNames) {
      if (!objectName.startsWith(oldPrefix)) continue;
      const relative = objectName.slice(oldPrefix.length);
      if (!relative) continue;
      await copyAlmacenObjectBinary(bucket, objectName, `${newPrefix}${relative}`);
    }
    const remappedFormats = parseAvailableFormats(src.available_formats);
    for (const entry of Object.values(remappedFormats || {})) {
      if (entry?.entry_object_key && String(entry.entry_object_key).startsWith(oldPrefix)) {
        entry.entry_object_key = `${newPrefix}${String(entry.entry_object_key).slice(oldPrefix.length)}`;
      }
    }

    // Insertar la versión publicada del fork Y COPIAR SU FLUJO, en una transacción (sub-paso 6 del
    // §0.8). El fork copia el almacén en binario igual que el versionado, y le pasaba lo mismo: el flujo
    // ya no viaja dentro del paquete, así que el entregable bifurcado nacía sin ninguna fila y —al
    // nacer ya `published`— con el gate de publicación esquivado por la puerta de atrás.
    //
    // El orden —copiar ANTES de re-apuntar el vínculo— importaba mientras `copyAuthoredFlowToArtifact`
    // podía leer el flujo del VÍNCULO del origen: el `UPDATE` de abajo mueve justo ese vínculo, así
    // que al revés la búsqueda no habría encontrado nada. Desde el sub-paso 8 el flujo solo cuelga
    // del artifact y el orden ya no decide el resultado; se conserva porque copiar antes de mover
    // sigue siendo lo que se lee mejor.
    const connection = await this.pool.getConnection();
    let newArtifactId;
    try {
      await connection.beginTransaction();
      const [taIns] = await connection.query(
        `INSERT INTO ediciones
           (storage_version, lifecycle_state, base_object_prefix, available_formats, generador_id,
            content_hash, catalogo_documental_id)
         VALUES ('1.0.0', 'published', ?, ?, ?, ?, ?)`,
        [
          newPrefix, JSON.stringify(remappedFormats || {}),
          // El generador se hereda del origen: el fork cambia de LINEA, no de productor.
          src.generador_id ?? null, src.content_hash, newDeliverableId
        ]
      );
      newArtifactId = Number(taIns.insertId);
      await copyAuthoredFlowToArtifact(connection, {
        sourceArtifactId: srcId,
        targetArtifactId: newArtifactId,
      });
      // AQUI SE COPIABAN LOS CAMPOS a la bifurcacion (`copySchemaFieldsToArtifact`). Se va con
      // `template_artifact_fields` (frente 23, F4.1): la copia binaria del almacén ya trae el
      // `schema.json`, que es lo que el editor lee.
      await connection.commit();
    } catch (error) {
      await connection.rollback().catch(() => {});
      throw error;
    } finally {
      connection.release();
    }

    // Re-apuntar el enlace de la config destino (del original al fork).
    await this.pool.query(
      "UPDATE vinculos SET edicion_id = ? WHERE process_definition_id = ? AND edicion_id = ?",
      [newArtifactId, defId, srcId]
    );

    return { catalogo_documental_id: newDeliverableId, artifact_id: newArtifactId, code, base_object_prefix: newPrefix };
  }

  // === FASE 2: actualización guiada de la plantilla de una configuración ACTIVA ===
  // Paso 1 (start): clona la plantilla (bump → borrador) y clona la config activa → borrador re-apuntando el
  // enlace a la nueva versión de plantilla. Devuelve ambos borradores para editar y luego publicar+activar.

  // === FASE 2: actualización guiada de la plantilla de una configuración ACTIVA ===
  // Paso 1 (start): clona la plantilla (bump → borrador) y clona la config activa → borrador re-apuntando el
  // enlace a la nueva versión de plantilla. Devuelve ambos borradores para editar y luego publicar+activar.
  async startTemplateUpdateForActiveConfig({ definitionId, templateArtifactId, bumpLevel = "minor" } = {}) {
    this.ensurePool();
    const defId = Number(definitionId);
    const tplId = Number(templateArtifactId);
    if (!defId || !tplId) {
      throw new Error("Faltan datos: se requieren la configuración y la plantilla.");
    }

    const [defRows] = await this.pool.query(
      // el proceso sale de la LINEA (frente 25, P22); el nombre del campo se conserva
      // SIN `pdv.name` (frente 25, P23): se leia SOLO para copiarla al INSERT de abajo, y la
      // columna ya no existe — el nombre lo deriva la linea, que la nueva version comparte.
      `SELECT pdv.id, lin.process_id, pdv.linea_id, pdv.definition_version,
              pdv.description, pdv.status
         FROM process_definition_versions pdv
         INNER JOIN lineas lin ON lin.id = pdv.linea_id
        WHERE pdv.id = ? LIMIT 1`,
      [defId]
    );
    const definition = defRows?.[0];
    if (!definition) {
      throw new Error("La configuración no existe.");
    }
    if (String(definition.status) !== "active") {
      throw new Error("La actualización guiada aplica solo a configuraciones activas.");
    }

    const [linkRows] = await this.pool.query(
      "SELECT id FROM vinculos WHERE process_definition_id = ? AND edicion_id = ? LIMIT 1",
      [defId, tplId]
    );
    if (!linkRows.length) {
      throw new Error("La plantilla seleccionada no pertenece a esta configuración.");
    }

    const template = await this._getByKeys("ediciones", { id: tplId });
    if (!template) {
      throw new Error("La plantilla no existe.");
    }
    if (String(template.lifecycle_state || "published") !== "published") {
      throw new Error("Solo se puede actualizar desde una versión publicada de la plantilla.");
    }

    // 1) Clonar la plantilla → nueva versión en borrador (el almacén + DB). Fuera de la transacción de la config
    //    porque copia objetos en el almacén (efecto colateral no transaccional).
    const tplVersion = await this._createTemplateArtifactVersion(tplId, bumpLevel);
    const newTemplateId = Number(tplVersion.id);

    // 2) Clonar la config activa → borrador, re-apuntando el enlace de plantilla a la nueva versión.
    const connection = await this.pool.getConnection();
    try {
      await connection.beginTransaction();
      const nextConfigVersion = await this._getNextProcessDefinitionVersion(
        definition.linea_id,
        bumpLevel,
        connection
      );
      const [insertResult] = await connection.query(
        // SIN `process_id` (frente 25, P22): lo dice la linea.
        `INSERT INTO process_definition_versions
           (linea_id, definition_version, description, status, effective_from)
         VALUES (?, ?, ?, 'draft', CURDATE())`,
        [
          definition.linea_id,
          nextConfigVersion,
          definition.description
        ]
      );
      const newConfigId = Number(insertResult.insertId);
      await this._cloneProcessDefinitionChildren({
        sourceDefinitionId: defId,
        targetDefinitionId: newConfigId,
        targetProcessId: definition.process_id,
        templateRemap: { [tplId]: newTemplateId },
        connection
      });
      await connection.commit();
      return {
        template_draft_id: newTemplateId,
        template_storage_version: tplVersion.storage_version,
        config_draft_id: newConfigId,
        config_definition_version: nextConfigVersion,
        source_definition_id: defId,
        source_template_artifact_id: tplId,
        __notice: `Borradores creados: plantilla v${tplVersion.storage_version} y configuración v${nextConfigVersion}. Edita el contenido y publica para activar.`
      };
    } catch (error) {
      await connection.rollback().catch(() => {});
      // La plantilla borrador ya creada queda huérfana (inofensiva); se puede retirar/eliminar luego.
      throw error;
    } finally {
      connection.release();
    }
  }

  // Paso 2 (finish): publica la plantilla borrador y activa la config borrador, ATÓMICO. Retira la plantilla
  // publicada previa del mismo código y la config activa previa de la serie.

  // Paso 2 (finish): publica la plantilla borrador y activa la config borrador, ATÓMICO. Retira la plantilla
  // publicada previa del mismo código y la config activa previa de la serie.
  async finishTemplateUpdate({ templateArtifactId, configDefinitionId } = {}) {
    this.ensurePool();
    const tplId = Number(templateArtifactId);
    const cfgId = Number(configDefinitionId);
    if (!tplId || !cfgId) {
      throw new Error("Faltan datos: se requieren la plantilla y la configuración borrador.");
    }

    const template = await this._getByKeys("ediciones", { id: tplId });
    if (!template) {
      throw new Error("La plantilla borrador no existe.");
    }
    if (String(template.lifecycle_state || "") !== "draft") {
      throw new Error("La plantilla ya no está en borrador.");
    }

    const [defRows] = await this.pool.query(
      // el proceso sale de la LINEA (frente 25, P22)
      `SELECT pdv.id, lin.process_id, pdv.linea_id, pdv.definition_version, pdv.status
         FROM process_definition_versions pdv
         INNER JOIN lineas lin ON lin.id = pdv.linea_id
        WHERE pdv.id = ? LIMIT 1`,
      [cfgId]
    );
    const definition = defRows?.[0];
    if (!definition) {
      throw new Error("La configuración borrador no existe.");
    }
    if (String(definition.status) !== "draft") {
      throw new Error("La configuración ya no está en borrador.");
    }

    const [linkRows] = await this.pool.query(
      "SELECT id FROM vinculos WHERE process_definition_id = ? AND edicion_id = ? LIMIT 1",
      [cfgId, tplId]
    );
    if (!linkRows.length) {
      throw new Error("La configuración borrador no está vinculada a esta plantilla.");
    }

    // Readiness de publicación de la plantilla — la regla del recorrido (D-54, `reglaDelRecorrido.js`),
    // sobre la BASE y antes de abrir la transacción, igual que cuando la cuenta venía del almacén
    // (sub-paso 4 del §0.8).
    await exigirRecorridoCoherenteAlPublicar(this.pool, tplId);

    const connection = await this.pool.getConnection();
    try {
      await connection.beginTransaction();
      // Readiness de activación que NO depende del estado de la plantilla. Eran DOS: la de las
      // reglas se fue con `process_target_rules` (frente 25, P26), que contaba filas y no
      // destinatarios.
      await this._ensureDefinitionHasActivePeriodTypesForActivation(cfgId, connection);

      // Publicar plantilla PRIMERO para que pase el check de plantillas publicadas.
      // Una sola publicada por ENTREGABLE: retira las demás publicadas del mismo deliverable.
      await this._retirePriorPublishedSiblings(connection, tplId);
      await connection.query(
        "UPDATE ediciones SET lifecycle_state = 'published' WHERE id = ?",
        [tplId]
      );

      // 1.12 — y AHORA el resto de borradores de la config, igual que hace el camino del CRUD
      // (`tableHooks.js:605`). Activar una configuración PUBLICA sus plantillas en borrador: esa es la
      // semántica del modelo ("activa la config + publica la plantilla"), no un detalle del CRUD. Sin
      // esto, un entregable añadido al borrador de configuración durante la actualización guiada se
      // colaba dentro de una config ACTIVA todavía en `draft`.
      //
      // Va DESPUÉS del UPDATE de arriba y no lo pisa: la consulta filtra por `lifecycle_state = 'draft'`
      // y `tplId` ya está publicada.
      //
      // Lee el almacén dentro de la transacción abierta (readiness del meta.yaml). Es lo mismo que ya hace
      // el camino del CRUD desde `beforeUpdateTx`, y es el precio de que publicar y activar sean
      // atómicos: si un borrador no está listo, esto lanza y NO queda nada a medias.
      await this.publishDraftTemplatesForDefinition(cfgId, connection);

      // Ahora sí, el check de artefactos activos de la config pasa (la nueva plantilla ya está activa).
      await this._ensureDefinitionHasArtifactsForActivation(cfgId, connection);

      // Activar config: retira la activa previa de la LINEA + activa esta.
      const retiredCount = await this._retireActiveDefinitionsInLinea({
        lineaId: definition.linea_id,
        excludeId: cfgId,
        connection
      });
      await connection.query(
        "UPDATE process_definition_versions SET status = 'active' WHERE id = ?",
        [cfgId]
      );
      // D-28: las demas lineas que usaban la edicion anterior pasan a su version siguiente.
      const arrastradas = await this._arrastrarLineas(connection);
      await connection.commit();
      return {
        edicion_id: tplId,
        template_lifecycle_state: "published",
        config_definition_id: cfgId,
        config_status: "active",
        retired_previous_config: retiredCount,
        lineas_arrastradas: arrastradas,
        __notice: `Plantilla v${template.storage_version} publicada y configuración v${definition.definition_version} activada.${avisoDeArrastre(arrastradas)}`
      };
    } catch (error) {
      await connection.rollback().catch(() => {});
      throw error;
    } finally {
      connection.release();
    }
  }

  // Borrador de TRABAJO de una configuración (modelo config-céntrico): una config tiene a lo más UN borrador en
  // curso por (proceso, variación). Si la config dada es borrador, ese es el de trabajo. Si es activa, reutiliza
  // un borrador existente de la serie o, si no hay, clona la activa a un nuevo borrador (bump minor) con sus
  // reglas/periodos/plantillas. Devuelve { id, definition_version, created }.

  async createTemplateArtifactDraft(data = {}, files = {}, actor = {}) {
    return this.saveTemplateArtifactDraft(null, data, files, actor);
  }

  async updateTemplateArtifactDraft(artifactId, data = {}, files = {}, actor = {}) {
    return this.saveTemplateArtifactDraft(artifactId, data, files, actor);
  }

  // AQUI SE RESOLVIA EL DUEÑO DEL BORRADOR (`_resolveDraftOwner`), para la rama `ad_hoc` de este
  // guardado. Se retiro el 2026-12-04 (F25.P3.T10): una plantilla personal no nace en este editor
  // sino al encargar un trabajo (`plantillaPersonal.js`), con quien encarga como dueño, y este
  // camino solo crea plantillas institucionales, que no son de nadie (D-40).

  // Valida el contrato del flujo AUTORADO, antes de subir el meta.yaml, en vez de degradar en
  // silencio durante la normalizacion del sync. Devuelve los avisos NO bloqueantes (p. ej. un cargo
  // que hoy no tiene titular en la ubicacion); lanza 422 si hay errores de verdad.
  async _validateAuthoredWorkflows({
    fillWorkflow = null,
    signatureWorkflow = null,
    templateScope = "official",
    processDefinitionId = null,
    existingArtifactId = null
  } = {}) {
    // Proceso vinculado: en creación llega en el form; en edición se busca el vínculo existente.
    let linkedDefinitionId = normalizeNumericId(processDefinitionId);
    if (!linkedDefinitionId && existingArtifactId) {
      const [linkRows] = await this.pool.query(
        "SELECT process_definition_id FROM vinculos WHERE edicion_id = ? LIMIT 1",
        [Number(existingArtifactId)]
      );
      linkedDefinitionId = normalizeNumericId(linkRows?.[0]?.process_definition_id);
    }
    const [cargoCodeMap, referenceIds, processScope] = await Promise.all([
      this._getCargoCodeMap(),
      this._getWorkflowReferenceIdSets(),
      // SIN PROCESO NO HAY NADA QUE JUZGAR (D-29). Una plantilla que ya existe y se abre sin
      // configuración puede declarar «en la misma unidad del entregable»: sus cargos salen de las
      // líneas que la usen. Antes se pedía el alcance de «ningún proceso», que responde «sin
      // reglas», y el guardado daba 422 «el proceso vinculado no tiene reglas objetivo» sin que
      // hubiera proceso vinculado. Con `null` el validador no opina; con proceso, sigue opinando.
      linkedDefinitionId ? this._getProcessTargetScope(linkedDefinitionId) : null
    ]);
    // Cargos resolubles por ubicación, para rechazar pasos por cargo que no tendrían titular: ctx (alcance,
    // para "misma unidad") + byUnit (cada unidad fija usada en pasos "unidad específica").
    const fillStepList = Array.isArray(fillWorkflow?.steps) ? fillWorkflow.steps : [];
    const unitExactUnitIds = [];
    let needsCtxCargos = false;
    // Considera tanto pasos de entrega (un resolutor) como firmantes de cada paso de firma (lista). Así los
    // avisos "cargo sin puesto" se evalúan con el set de cargos resolubles correcto y no salen falsos.
    const cargoScopeSources = [...fillStepList];
    for (const step of (Array.isArray(signatureWorkflow?.steps) ? signatureWorkflow.steps : [])) {
      const signers = Array.isArray(step?.signers) && step.signers.length ? step.signers : [step];
      cargoScopeSources.push(...signers);
    }
    for (const step of cargoScopeSources) {
      const resolverType = String(step?.resolver_type || step?.resolver?.resolver_type || "task_assignee");
      if (resolverType !== "cargo_in_scope") continue;
      const stepScope = String(step?.unit_scope_type || step?.resolver?.unit_scope_type || "context_exact");
      if (stepScope === "unit_exact") {
        const uid = normalizeNumericId(step?.unit_id ?? step?.resolver?.unit_id);
        if (uid) unitExactUnitIds.push(uid);
      } else if (stepScope === "context_exact") {
        needsCtxCargos = true;
      }
    }
    const [ctxCargos, resolvableByUnit] = await Promise.all([
      needsCtxCargos && linkedDefinitionId ? this._listResolvableCargos(linkedDefinitionId) : Promise.resolve(null),
      unitExactUnitIds.length ? this._getResolvableCargoIdsByUnit(this.pool, unitExactUnitIds) : Promise.resolve(new Map())
    ]);
    const resolvableCargoIds = {
      ctx: ctxCargos ? new Set(ctxCargos.map((c) => c.id)) : null,
      byUnit: resolvableByUnit
    };
    const { errors: workflowErrors, warnings: workflowWarnings } = collectAuthoredWorkflowIssues({
      fillWorkflow,
      signatureWorkflow,
      cargoCodeMap,
      referenceIds,
      processScope,
      resolvableCargoIds,
      templateScope
    });
    if (workflowErrors.length) {
      const error = new Error(`El flujo definido tiene errores:\n- ${workflowErrors.join("\n- ")}`);
      error.statusCode = 422;
      throw error;
    }
    return workflowWarnings;
  }

  // Deja en `draftDir` TODOS los formatos que va a tener el borrador y devuelve el mapa
  // `available_formats` que se persiste. Tres fuentes, en este orden:
  //
  //   1. los formatos que ya tenia la edicion,
  //   2. los ficheros que suba el usuario, que ganan sobre lo anterior.
  //
  // Ya no hay una tercera: la semilla del generador dejo de copiarse aqui (D-41).
  //
  // El trabajo lo hace `materializarFormatosDeBorrador` (`formatosDePlantilla.js`), que comparte
  // con la plantilla personal del encargo.
  async _materializeDraftFormats(opciones = {}) {
    return materializarFormatosDeBorrador(opciones);
  }

  // Materializa el vinculo de la plantilla con su configuracion de proceso destino.
  //
  // Devuelve el id del vinculo SOLO si lo inserto esta llamada, y null si no habia destino o si el
  // vinculo ya existia. Eso era, hasta el sub-paso 3 del §0.8, lo que permitia compensarlo a mano
  // sin borrar un vinculo ajeno; ahora corre dentro de la transaccion de `saveTemplateArtifactDraft`
  // y lo deshace el `ROLLBACK`. Se sigue devolviendo porque distingue "creado" de "reusado", que es
  // informacion de la operacion, no andamiaje.
  //
  // El requisito de vinculo obligatorio al crear ya se valido en el fail-fast de mas arriba; en
  // edicion el vinculo previo se conserva. Aqui solo se materializa si llega un destino.
  async _linkDraftToProcessDefinition({
    connection = this.pool,
    processDefinitionId = null,
    templateArtifactId = null,
    emision = "unica",
    recorrido = "fijo"
  } = {}) {
    const definitionId = processDefinitionId ? Number(processDefinitionId) : null;
    if (!definitionId || !templateArtifactId) {
      return null;
    }

    const def = await this._getByKeys("process_definition_versions", { id: definitionId });
    if (!def) {
      throw new Error("El proceso destino seleccionado no existe.");
    }
    // UNA VERSION QUE NO ES BORRADOR ES UNA FOTO (frente 25, F25.P4.T8). Aqui solo se comprobaba que
    // existiera, y el vinculo entraba en una version vigente o retirada: la vigente quedaba con una
    // edicion en borrador que el lanzamiento emitia. Ahora la base lo rechaza
    // (`trg_vinculo_solo_en_borrador`), y este camino hace lo mismo que «usar esta edicion»: si la
    // version esta vigente, la plantilla entra en su borrador de trabajo, que se prepara si no existe.
    if (String(def.status) === "retired") {
      throw new Error("Esa versión está retirada y ya no admite plantillas. Elige la versión vigente o su borrador.");
    }
    return this._vincularEnBorrador({
      connection,
      definitionId: String(def.status) === "active"
        ? (await this.getOrCreateConfigWorkingDraft(definitionId, connection)).id
        : definitionId,
      templateArtifactId,
      emision,
      recorrido
    });
  }

  // LO QUE LA BASE RECHAZA AL ENLAZAR SALE COMO 409 Y CON SU FRASE (F36.P1.T1). Los disparadores de
  // `vinculos` --el de la emision unica en un proceso permanente, el de la version que ya no es
  // borrador, el del formato que pertenece a otro proceso-- lanzan `restrict_violation` con la frase
  // ya escrita para una persona. Sin esto subian como un error cualquiera y el controller, que no les
  // encontraba codigo, respondia 400; por el CRUD generico la misma regla ya salia 409
  // (`translateConstraintError`). La frase no cambia: es la del esquema.
  async _vincularEnBorrador(args) {
    try {
      return await this._escribirVinculo(args);
    } catch (error) {
      if (esRechazoDeUnDisparador(error)) throw conflict(error.message);
      throw error;
    }
  }

  async _escribirVinculo({ connection, definitionId, templateArtifactId, emision, recorrido }) {
    const [existingLink] = await connection.query(
      `SELECT id FROM vinculos
       WHERE process_definition_id = ? AND edicion_id = ? LIMIT 1`,
      [definitionId, templateArtifactId]
    );

    if (!existingLink?.length) {
      const [linkInsert] = await connection.query(
        `INSERT INTO vinculos
          (process_definition_id, edicion_id, sort_order, emision, recorrido)
         VALUES (?, ?, 1, ?, ?)`,
        [definitionId, templateArtifactId, emision, recorrido]
      );
      return linkInsert?.insertId ?? null;
    }

    if (emision !== "unica" || recorrido !== "fijo") {
      // El link ya existía (p. ej. reintento): respeta lo solicitado si no es el valor por defecto.
      await connection.query(
        `UPDATE vinculos SET emision = ?, recorrido = ?
         WHERE process_definition_id = ? AND edicion_id = ?`,
        [emision, recorrido, definitionId, templateArtifactId]
      );
    }
    return null;
  }

  // Persistencia de una EDICIÓN. Los objetos del almacén ya existían antes de esta llamada y se
  // conservan pase lo que pase; los dos UPDATE los deshace el `ROLLBACK` de la transacción que abre
  // `saveTemplateArtifactDraft`. Devuelve el id, que no cambia.
  async _persistDraftEdit({ connection = this.pool, existingArtifact, almacenamiento, identidad }) {
    const artifactId = Number(existingArtifact.id);

    await connection.query(
      `UPDATE ediciones
       SET base_object_prefix = ?,
           available_formats = ?,
           generador_id = ?,
           content_hash = ?
       WHERE id = ?`,
      [
        almacenamiento.baseObjectPrefix,
        JSON.stringify(almacenamiento.availableFormats),
        almacenamiento.generadorId,
        almacenamiento.contentHash,
        artifactId
      ]
    );

    if (existingArtifact?.catalogo_documental_id) {
      await connection.query(
        `UPDATE catalogo_documental
         SET display_name = ?, description = ?, template_scope = ?, owner_person_id = ?
         WHERE id = ?`,
        [
          identidad.displayName,
          identidad.description,
          identidad.templateScope,
          identidad.ownerPersonId,
          existingArtifact.catalogo_documental_id
        ]
      );
    }

    return artifactId;
  }

  // Persistencia de una CREACIÓN. Modelo entregable/ediciones: el `deliverable` se crea (o se REUSA)
  // PRIMERO y luego se inserta la edición con su `catalogo_documental_id`. Devuelve el id del
  // `template_artifact` nuevo.
  //
  // AQUÍ SE LEÍA LA LÍNEA DE LA CONFIGURACIÓN DESTINO —`process_id` y `variation_key`— para copiarla
  // al entregable como su dueño. Se retiró el 2026-10-04 (frente 23, F1.2) con las dos columnas:
  // `processDefinitionId` sigue en la firma porque lo usan los llamadores para otras cosas, pero
  // esta función ya no necesita consultar nada sobre él.
  //
  // No compensa nada: corre dentro de la transacción de `saveTemplateArtifactDraft`, así que un
  // fallo posterior lo deshace el `ROLLBACK`. Y el `deliverable` REUSADO (ya existía con el mismo
  // `code`, de una edición anterior) no se toca, porque tampoco se inserta.
  async _persistDraftCreation({ connection = this.pool, processDefinitionId, almacenamiento, identidad }) {
    const [delivExisting] = await connection.query(
      "SELECT id FROM catalogo_documental WHERE code = ? LIMIT 1",
      [identidad.templateCode]
    );
    let deliverableId = delivExisting?.[0]?.id;
    if (!deliverableId) {
      const [delivIns] = await connection.query(
        `INSERT INTO catalogo_documental
           (code, display_name, description, template_scope, owner_person_id)
         VALUES (?, ?, ?, ?, ?)`,
        [
          identidad.templateCode,
          identidad.displayName,
          identidad.description,
          identidad.templateScope,
          identidad.ownerPersonId
        ]
      );
      deliverableId = delivIns.insertId;
    }

    const [result] = await connection.query(
      `INSERT INTO ediciones (
        storage_version,
        lifecycle_state,
        base_object_prefix,
        available_formats,
        generador_id,
        content_hash,
        catalogo_documental_id
      ) VALUES (?, 'draft', ?, ?, ?, ?, ?)`,
      [
        almacenamiento.storageVersion,
        almacenamiento.baseObjectPrefix,
        JSON.stringify(almacenamiento.availableFormats),
        almacenamiento.generadorId,
        almacenamiento.contentHash,
        deliverableId
      ]
    );
    return result.insertId;
  }

  // TODO lo que un borrador escribe en la base, en UNA transacción: la edición (`ediciones`
  // + `catalogo_documental`), el vínculo a la configuración destino y el flujo autorado.
  //
  // La abre el sub-paso 3 del §0.8 y no es un adorno. Antes había compensación manual con pila de
  // deshacer, y el flujo nuevo NO se podía escribir así: cuelga del artifact por FK, así que un
  // fallo posterior dejaba o un artifact sin su flujo o un flujo apuntando a un artifact que la
  // compensación acababa de borrar. Con `ROLLBACK` los tres efectos son uno solo.
  //
  // Efecto lateral bueno, y no era el objetivo: la pila de deshacer NO apilaba en EDICIÓN, así que
  // una edición que fallaba al vincular dejaba aplicado el `UPDATE` de `ediciones`. Ahora
  // también se deshace.
  //
  // Lo que queda FUERA a propósito: la subida al almacén (ocurre antes y ninguna transacción de
  // PostgreSQL la revierte; la compensa quien llama) y el sync de flujos (necesita ver el vínculo ya
  // COMMITEADO, porque va por el pool y atrapa sus propios errores).
  async _persistDraftToDatabase({
    isEdit,
    existingArtifact,
    almacenamiento,
    identidad,
    processDefinitionId,
    emision,
    recorrido,
    workflowsDocument
  }) {
    const connection = await this.pool.getConnection();
    try {
      await connection.beginTransaction();

      const artifactId = isEdit
        ? await this._persistDraftEdit({ connection, existingArtifact, almacenamiento, identidad })
        : await this._persistDraftCreation({ connection, processDefinitionId, almacenamiento, identidad });

      // Vínculo a proceso destino. Obligatorio para quien no es diseñador (sin `plantillas.crear`): su
      // plantilla debe colgar de un proceso ya definido o de 'default'. Opcional para diseñadores.
      // El requisito al crear ya se validó en el fail-fast; en edición el vínculo previo se conserva.
      await this._linkDraftToProcessDefinition({
        connection,
        processDefinitionId,
        templateArtifactId: artifactId,
        emision,
        recorrido
      });

      // LA RECETA EN LA BASE: SIEMPRE, Y ENTERA (F36.P8.T11). Guardar un borrador declara su receta
      // completa: el lado que no trae pasos queda sin pasos.
      //
      // Hasta el 2026-12-08 «¿hay receta que escribir?» se contestaba DOS veces y no decían lo mismo.
      // Aquí se preguntaba por el documento entero —que sólo existía si ALGÚN lado traía pasos— y
      // dentro de `_persistAuthoredFlow`, lado por lado. Resultado medido: quitar todos los pasos de
      // un lado se guardaba mientras el otro conservara alguno, y quitar los últimos de los dos no
      // escribía nada: los pasos seguían en la base y el editor los volvía a enseñar. Con recorrido
      // libre —que no admite ninguno— no había forma de retirarlos sin volver antes a «Fijo».
      //
      // CON RECORRIDO LIBRE LA EDICIÓN SE GUARDA SIN PASOS, traiga lo que traiga la petición: los
      // traza quien envía, y la regla del recorrido no la dejaría publicar con ellos. Lo decide la
      // misma regla (`reglaDelRecorrido.js`), sobre los vínculos que esta transacción ya escribió.
      // Aquí sólo llegan borradores: una edición publicada se rechazó al validar la entrada.
      let pasosRetirados = false;
      if (artifactId) {
        const sinPasos = await laEdicionSoloTieneRecorridoLibre(connection, artifactId);
        pasosRetirados = sinPasos && Boolean(workflowsDocument);
        await this._persistAuthoredFlow({
          connection,
          artifactId,
          workflowsDocument: sinPasos ? null : workflowsDocument
        });
      }

      // AQUI IBA LA SEGUNDA COPIA DE LOS CAMPOS, la de `template_artifact_fields`. Se va con la
      // tabla (frente 23, F4.1). Ya no hay escritura doble que reconciliar: los campos tienen UN
      // solo destino, el `schema.json` del paquete que escribe `_writeDraftPackage`.

      await connection.commit();
      return { artifactId, pasosRetirados };
    } catch (error) {
      await connection.rollback().catch(() => {});
      throw error;
    } finally {
      connection.release();
    }
  }

  // LA ÚNICA COPIA DEL FLUJO AUTORADO (sub-paso 8 del §0.8): las filas colgadas de
  // `edicion_id`. Ya no hay `meta.yaml` con el que divergir ni sync que las duplique en
  // cada vínculo.
  //
  // Las DOS decisiones de "¿hay flujo que escribir?" las toma `authoredWorkflowHasSteps`, que es
  // literalmente el predicado del sync menos su término `sync_mode` —la clave del `meta.yaml` que
  // autorizaba la proyección y que ya no existe—. Ver su comentario en `workflows.js`: cambiarlo por
  // una condición escrita a mano aquí es justo lo que dejaría de escribir el flujo sin decir nada.
  async _persistAuthoredFlow({ connection, artifactId, workflowsDocument }) {
    const fill = workflowsDocument?.workflows?.fill || {};
    const signatures = workflowsDocument?.workflows?.signatures || {};
    const [cargoCodeMap, unitTypeNameMap] = await Promise.all([
      this._getCargoCodeMap(connection),
      this._getUnitTypeNameMap(connection)
    ]);
    return replaceAuthoredFlowForArtifact(connection, {
      artifactId,
      fillSteps: authoredWorkflowHasSteps(fill)
        ? normalizeFillSteps(fill, { cargoCodeMap })
        : [],
      // `normalizeSignatureSteps` DESCARTA en silencio los firmantes `cargo_in_scope` sin cargo
      // resoluble y los pasos que se quedan sin ninguno (`workflows.js:9-11`). Se conserva tal cual:
      // convertirlo en error de autoría sería mejor, pero es otro cambio y §0.8 «Riesgos» le reserva
      // commit y golden propios. Al escribir con el mismo normalizador que el sync, las dos copias
      // descartan exactamente lo mismo.
      signatureSteps: authoredWorkflowHasSteps(signatures)
        ? normalizeSignatureSteps(signatures, { cargoCodeMap, unitTypeNameMap })
        : []
    });
  }

  // Normaliza la entrada y aplica TODAS las guardas de admision, en bloque y antes de tocar disco o
  // el almacén. Es fail-fast a proposito: cuando esto devuelve, el borrador es admisible y el resto de
  // `saveTemplateArtifactDraft` ya no vuelve a validar entrada.
  //
  // EL ORDEN DE LAS GUARDAS ES CONTRATO, no estilo: esta caracterizado en zzz_artifact_draft y hay
  // mensajes que el frontend distingue. No lo reordenes.
  async _resolveDraftRequest(artifactId, data, files) {
    const isEdit = artifactId !== null && artifactId !== undefined && artifactId !== "";
    const displayName = String(data.display_name || "").trim();

    if (!displayName) {
      throw new Error("Ingresa el nombre del artifact borrador.");
    }
    // Este guardado solo crea y edita plantillas INSTITUCIONALES. Una personal nace al encargar un
    // trabajo, ya publicada y con su dueño y su proceso (D-40, F25.P3.T10): aqui no tiene borrador
    // que editar —una edicion publicada la rechaza la guarda de mas abajo— ni configuracion a la
    // que enlazarse.
    if (String(data.template_scope || "").trim() === "ad_hoc") {
      throw new Error("Una plantilla personal no se crea ni se edita aquí: nace al encargar un trabajo.");
    }

    const uploadedFiles = {
      pdf: files?.pdf_file?.[0] || null,
      docx: files?.docx_file?.[0] || null,
      xlsx: files?.xlsx_file?.[0] || null,
      pptx: files?.pptx_file?.[0] || null
    };

    let existingArtifact = null;
    if (isEdit) {
      existingArtifact = await this._getByKeys("ediciones", { id: Number(artifactId) });
      if (!existingArtifact) {
        throw new Error("El artifact seleccionado no existe.");
      }
      // Solo se edita el contenido mientras la versión está en BORRADOR (independiente del scope). Una versión
      // publicada es inmutable: para cambiarla, crea una nueva versión (que nace en borrador) y edítala.
      if (String(existingArtifact.lifecycle_state || "published") !== "draft") {
        throw new Error("Esta plantilla está publicada (inmutable). Crea una nueva versión para editarla.");
      }
    }

    // Fail-fast (antes de subir nada al almacén): TODA plantilla debe pertenecer a un proceso. Aplica a todos
    // los roles (admin/gestor de procesos incluidos), no solo al ejecutor.
    if (!isEdit && !(data.process_definition_id ? Number(data.process_definition_id) : null)) {
      throw new Error("Debes seleccionar el proceso (o 'default') al que pertenece esta plantilla.");
    }

    // Los dos ejes del vínculo a proceso (D-54): cuántas veces se entrega y quién traza el recorrido.
    // Se fijan AL CREAR el vínculo; por defecto `unica` y `fijo`. Un recorrido `libre` no se traza en
    // la plantilla: lo define quien envía.
    const requestedEmision = normalizarEmision(data.emision);
    const requestedRecorrido = normalizarRecorrido(data.recorrido);
    const existingAvailableFormats = parseAvailableFormats(existingArtifact?.available_formats);
    // QUIEN PRODUCE EL DOCUMENTO NO SE DECIDE AQUI (D-41, frente 25 — 2026-12-03). Una plantilla que
    // sube quien configura procesos nace SIN generador: la persona trabaja el documento y sube el
    // resultado. El generador es un servicio y lo asigna el administrador a la edicion, por otro
    // camino. Por eso este guardado ignora cualquier generador que venga en el cuerpo: al crear queda
    // vacio y al editar se conserva el que la edicion ya tuviera.
    //
    // Hasta ese dia se forzaba el generador por defecto —la semilla LaTeX— y se copiaba su paquete
    // dentro de cada plantilla, en la creacion y en cada edicion del borrador. Medido: nadie leia esa
    // copia (la descarga del usuario excluye el contrato y no hay compilador en el servidor), y crear
    // una plantilla fallaba si el paquete no estaba en el almacen.
    const generadorId = isEdit && existingArtifact?.generador_id
      ? Number(existingArtifact.generador_id)
      : null;

    if (!isEdit) {
      // Al crear, siempre se exige al menos un documento de referencia (word/excel/pdf/pptx).
      if (!REFERENCE_DOC_FORMATS.some((format) => uploadedFiles[format])) {
        throw new Error("Debes adjuntar al menos un documento de referencia (PDF, Word, Excel o PowerPoint).");
      }
      // La regla del recorrido (D-54, `reglaDelRecorrido.js`), fail-fast antes del upload: con
      // recorrido fijo, al menos un paso de entrega; con recorrido libre, ningún paso.
      exigirRecorridoCoherenteAlCrear({
        recorrido: requestedRecorrido,
        tienePasosDeEntrega: workflowHasSteps(parseWorkflowPayload(data.fill_workflow)),
        tienePasosDeFirma: workflowHasSteps(parseWorkflowPayload(data.signature_workflow)),
      });
    } else if (
      !Object.values(uploadedFiles).some(Boolean)
      && !Object.keys(existingAvailableFormats).length
    ) {
      throw new Error("Sube al menos un archivo para actualizar el borrador.");
    }

    return {
      isEdit,
      existingArtifact,
      displayName,
      description: String(data.description || "").trim() || null,
      generadorId,
      uploadedFiles,
      requestedEmision,
      requestedRecorrido,
      existingAvailableFormats
    };
  }

  // Valida el paquete que ya esta en `draftDir` y calcula su hash. Todo en disco: NO toca base de
  // datos ni el almacén, asi que si lanza no hay nada que compensar. Hasta el 2026-12-03 escribia
  // ademas dos ficheros junto al contenido: el `schema.json` de campos y un `manifest.json` de
  // archivos protegidos, que nadie leia. Se fueron con la pestaña «Campos» y el editor de codigo.
  async _writeDraftPackage({ draftDir, data, availableFormats, identidad, existingArtifactId }) {
    const { templateScope } = identidad;

    // Flujos definidos desde el editor web (fill/signatures). Si no llegan, se usa el contrato vacío.
    const fillWorkflow = parseWorkflowPayload(data.fill_workflow);
    const signatureWorkflow = parseWorkflowPayload(data.signature_workflow);
    const hasCustomWorkflows = workflowHasSteps(fillWorkflow) || workflowHasSteps(signatureWorkflow);
    // Avisos no bloqueantes de autoría (p. ej. cargo sin puesto hoy en la ubicación): se acumulan para
    // informarlos en la respuesta, sin abortar el guardado. La validación del contrato de flujo se hace
    // AQUÍ, en autoría, y no solo al vincular: falla rápido y claro antes de escribir nada, en vez de
    // degradar silenciosamente en la normalización.
    const authoringWarnings = hasCustomWorkflows
      ? await this._validateAuthoredWorkflows({
          fillWorkflow,
          signatureWorkflow,
          templateScope,
          processDefinitionId: data.process_definition_id,
          existingArtifactId
        })
      : [];

    // EL `meta.yaml` YA NO SE ESCRIBE (sub-paso 8 del §0.8, decisión 2 del plan). El documento del
    // flujo se sigue construyendo —es lo que el escritor directo normaliza e inserta, ya dentro de la
    // transacción— pero no se serializa a ningún sitio.
    //
    // El commit anterior le quitó la sección `workflows:`, que era la única que no era copia literal
    // de una columna de `ediciones` / `catalogo_documental`. Lo que quedaba —nombre, versión,
    // código, scope, descripción y el código de la semilla— es exactamente eso: seis copias. Conservarlo generado
    // obligaría además a rechazarlo explícitamente al re-subir un ZIP, o la grieta vuelve.
    const workflowsDocument = hasCustomWorkflows
      ? buildWorkflowsDocument({ fillWorkflow, signatureWorkflow })
      : null;

    validatePackagedArtifactDraft(draftDir, availableFormats);

    const contentHash = hashDirectory(draftDir);

    return { contentHash, hasCustomWorkflows, authoringWarnings, workflowsDocument };
  }

  // El primer código que no usa ningún formato: `base`, `base-2`, `base-3`…
  async _codigoLibre(base) {
    for (let i = 1; ; i += 1) {
      const candidato = i === 1 ? base : `${base}-${i}`;
      const [filas] = await this.pool.query("SELECT 1 FROM catalogo_documental WHERE code = ? LIMIT 1", [candidato]);
      if (!filas.length) return candidato;
    }
  }

  async saveTemplateArtifactDraft(artifactId, data = {}, files = {}, actor = {}) {
    this.ensurePool();

    const {
      isEdit,
      existingArtifact,
      displayName,
      description,
      generadorId,
      uploadedFiles,
      requestedEmision,
      requestedRecorrido,
      existingAvailableFormats
    } = await this._resolveDraftRequest(artifactId, data, files);

    // Siempre institucional y sin dueño: la entrada ya rechazo lo personal.
    const templateScope = "official";
    const ownerPersonId = null;
    const baseSlug = slugify(displayName) || "artifact";
    // EL CÓDIGO NACE SIN `draft_` (F25.P9.T19, respuesta del dueño del 2026-12-04). Era
    // `draft_<nombre>` y se quedaba así para siempre, también en el prefijo del almacén
    // (`System/draft_…/1.0.0/`) de la edición ya publicada: el código es la identidad del formato y
    // no se renombra. Y tenía un segundo defecto: dos plantillas creadas con el mismo nombre daban el
    // mismo código, y la segunda entraba en silencio como versión nueva del formato de la primera.
    // Ahora una plantilla NUEVA busca un código libre (`-2`, `-3`…), como la bifurcación de línea.
    const templateCode = existingArtifact?.template_code
      ? String(existingArtifact.template_code)
      : await this._codigoLibre(baseSlug.slice(0, 170));
    const storageVersion = existingArtifact?.storage_version || await this._getNextStorageVersionForTemplateCode(templateCode);
    const bucket = ALMACEN_TEMPLATES_BUCKET;
    const defaultBaseObjectPrefix = `${ALMACEN_TEMPLATES_PREFIX}/${templateCode}/${storageVersion}/`;
    const baseObjectPrefix = String(existingArtifact?.base_object_prefix || defaultBaseObjectPrefix);
    const draftDir = path.join(
      TEMPLATE_DRAFT_STAGING_ROOT,
      templateScope,
      templateCode,
      storageVersion
    );

    fs.rmSync(draftDir, { recursive: true, force: true });
    fs.mkdirSync(draftDir, { recursive: true });
    fs.mkdirSync(path.join(draftDir, "template"), { recursive: true });
    const { availableFormats } = await this._materializeDraftFormats({
      draftDir,
      bucket,
      baseObjectPrefix,
      uploadedFiles,
      existingAvailableFormats
    });

    if (!Object.keys(availableFormats).length) {
      throw new Error("No se detectaron formatos disponibles para el borrador.");
    }

    const { contentHash, hasCustomWorkflows, authoringWarnings, workflowsDocument } = await this._writeDraftPackage({
      draftDir,
      data,
      availableFormats,
      identidad: { templateScope },
      existingArtifactId: isEdit ? existingArtifact?.id : null
    });

    let createdId = isEdit ? Number(existingArtifact.id) : null;

    // La ÚNICA compensación que queda. Todo lo que toca la base va en una transacción (más abajo) y
    // lo deshace el `ROLLBACK`; la subida al almacén ocurre ANTES y ninguna transacción de PostgreSQL
    // puede revertirla, así que se deshace a mano. Solo en CREACIÓN: en edición los objetos
    // pertenecen a un artifact que se conserva y borrar su prefijo sería destruir la versión previa.
    let prefijoSubidoAAlmacen = null;

    try {
      await uploadDirectoryToAlmacen(bucket, baseObjectPrefix, draftDir);
      if (!isEdit) prefijoSubidoAAlmacen = baseObjectPrefix;

      // El corte en dos objetos NO es cosmético: es el modelo. El ALMACENAMIENTO vive en
      // `ediciones` (una fila por edición) y la IDENTIDAD en `catalogo_documental` (una por
      // entregable, compartida por sus ediciones). Cada método toca la tabla que le toca.
      const almacenamiento = {
        storageVersion, baseObjectPrefix, availableFormats, generadorId, contentHash
      };
      const identidad = {
        templateCode, displayName, description, templateScope, ownerPersonId
      };

      // Todo lo que va a la base, en UNA transacción (ver `_persistDraftToDatabase`).
      const persistido = await this._persistDraftToDatabase({
        isEdit,
        existingArtifact,
        almacenamiento,
        identidad,
        processDefinitionId: data.process_definition_id,
        emision: requestedEmision,
        recorrido: requestedRecorrido,
        workflowsDocument
      });
      createdId = persistido.artifactId;

      // Aquí se proyectaba el flujo del `meta.yaml` a cada vínculo, con su aviso y su bandera
      // `workflow_sync_failed`. Retirado con el sub-paso 8 del §0.8: el flujo se escribe ahora en la
      // MISMA transacción que la edición y el vínculo (`_persistDraftToDatabase`), así que «se
      // guardó pero no se pudo sincronizar» dejó de ser un estado posible — o se guarda todo o no se
      // guarda nada, y el error sube en vez de convertirse en un aviso.

      // Avisos no bloqueantes de autoría (cargos sin puesto hoy en la ubicación).
      // Y el de los pasos que llegaron y no se guardaron, para que no desaparezcan en silencio.
      const combinedWarning = [
        ...authoringWarnings,
        persistido.pasosRetirados
          ? "Con recorrido libre la plantilla no declara pasos de entrega ni de firma: los que traía se retiraron."
          : ""
      ].filter(Boolean).join(" ");

      return {
        id: createdId,
        generador_id: generadorId,
        owner_person_id: ownerPersonId,
        template_code: templateCode,
        display_name: displayName,
        description,
        storage_version: storageVersion,
        template_scope: templateScope,
        base_object_prefix: baseObjectPrefix,
        available_formats: availableFormats,
        content_hash: contentHash,
        __warning: combinedWarning || undefined,
        __notice: isEdit
          ? "La plantilla de documento fue actualizada y cargada correctamente en el almacén."
          : "La plantilla de documento fue cargada correctamente en el almacén y registrada en el sistema."
      };
    } catch (error) {
      // Lo de la base ya lo deshizo el `ROLLBACK`. Aquí solo queda el prefijo del almacén, que se subió
      // antes de abrir la transacción. Best-effort a propósito: si borrarlo falla, el error que se
      // relanza tiene que seguir siendo el ORIGINAL, no el de la limpieza.
      if (prefijoSubidoAAlmacen) {
        try {
          await removeAlmacenPrefix(bucket, prefijoSubidoAAlmacen);
        } catch {
          // Deliberado: se pierde el fallo al compensar, no el original.
        }
      }
      throw error;
    } finally {
      fs.rmSync(draftDir, { recursive: true, force: true });
    }
  }
}
