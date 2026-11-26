import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import SqlAdminService from "../../services/admin/SqlAdminService.js";
import SqlAdminConBitacora from "../../services/admin/SqlAdminConBitacora.js";
import CorreccionesDeEstructura from "../../services/estructura/CorreccionesDeEstructura.js";
import { tablasLegibles } from "../../services/admin/tablasLegibles.js";
import { parseAvailableFormats } from "../../services/admin/templates/artifacts.js";
import { getPostgresPool } from "../../config/postgres.js";
import {
  findGeneradorDeDocumentoById,
  findTemplateArtifactById,
} from "../../services/admin/templates/artifactLookup.js";
import {
  TEMPLATES_BUCKET,
  collectFormatResources,
  collectPrefixResources,
  sendResourcesAsZip
} from "../../utils/templateArchive.js";

// Las dos se resuelven al PRIMER USO y no al cargar el modulo: `SqlAdminService` entra por la puerta
// de `dominios/organizacion`, y construirla aqui arriba la pedia antes de que esa puerta acabara de
// inicializarse. Es el fallo de ESM que mordio cuatro veces el 2026-10-07.
let _service = null;
const service = () => (_service ??= new SqlAdminService());

// Las cuatro operaciones del editor generico pasan por aqui para que la bitacora de accesos
// sensibles vea cada lectura y cada escritura. Ver SqlAdminConBitacora.
// Envuelve a `service()`, asi que resolver el editor resuelve tambien el servicio — una sola vez.
let _editor = null;
const editor = () => (_editor ??= new SqlAdminConBitacora(service()));
let _correcciones = null;
const correcciones = () => (_correcciones ??= new CorreccionesDeEstructura(service()));

// Quien accede, con que recurso -- lo deja `requireSqlAdminPermission`-- y desde donde.
const contextoDeAcceso = (req) => ({
  actorId: Number(req.auth?.userId),
  recurso: req.recursoRbac ?? null,
  ip: req.ip ?? null
});

export const getSqlMeta = (req, res) => {
  try {
    const tables = tablasLegibles(service().getMeta(), req.auth?.access);
    res.json({ tables });
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};

export const getOperationStats = async (_req, res) => {
  try {
    const stats = await service().getOperationStats();
    res.json(stats);
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};

export const syncTemplateSeeds = async (_req, res) => {
  try {
    const result = await service().syncTemplateSeedsFromSource();
    res.json(result);
  } catch (error) {
    res.status(error.statusCode || 400).json({ message: error.message });
  }
};

export const getTemplateSeedPreview = async (req, res) => {
  try {
    const result = await service().getTemplateSeedPreview(req.params.id);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `inline; filename=\"${result.fileName}\"`);
    result.stream.on("error", (error) => {
      if (!res.headersSent) {
        res.status(404).json({ message: error.message });
        return;
      }
      res.end();
    });
    result.stream.pipe(res);
  } catch (error) {
    res.status(404).json({ message: error.message });
  }
};

const buildArtifactDraftActor = (req) => {
  const roleNames = req.access?.roleNames || [];
  const isDesigner = roleNames.includes("AdminSistema") || roleNames.includes("GestorProcesos");
  return {
    personId: Number(req.user?.uid || req.auth?.userId || 0) || null,
    roleNames,
    // Diseñador (admin/gestor de procesos): puede crear plantillas sin vincular.
    // Ejecutor (gestor de ejecución): debe vincular a un proceso existente o 'default'.
    requireProcessLink: !isDesigner,
  };
};

// Descarga un ZIP con todos los archivos de los formatos de un paquete de plantilla (incluye latex/jinja2:
// el admin gestiona el contrato, a diferencia del flujo de entregables que los excluye).
export const downloadTemplateArtifactArchive = async (req, res) => {
  const id = Number(req.params?.id);
  if (!id || Number.isNaN(id)) {
    return res.status(400).json({ message: "Identificador de plantilla invalido." });
  }
  const pool = getPostgresPool();
  if (!pool) {
    return res.status(500).json({ message: "Conexion PostgreSQL no disponible" });
  }
  try {
    const artifact = await findTemplateArtifactById(pool, id);
    if (!artifact) {
      return res.status(404).json({ message: "No se encontro el paquete de plantilla." });
    }
    const availableFormats = parseAvailableFormats(artifact.available_formats);
    const resources = await collectFormatResources(availableFormats, { bucket: TEMPLATES_BUCKET });
    if (!resources.length) {
      return res.status(404).json({ message: "El paquete no tiene archivos publicados en el almacén para descargar." });
    }
    return await sendResourcesAsZip(res, {
      bucket: TEMPLATES_BUCKET,
      resources,
      fileBaseName: artifact.template_code || artifact.display_name || `plantilla-${id}`
    });
  } catch (error) {
    console.error("Error al descargar el ZIP del paquete de plantilla:", error);
    if (!res.headersSent) {
      return res.status(error.statusCode || 500).json({ message: error.message || "No se pudo generar el ZIP del paquete." });
    }
    return res.end();
  }
};

// Descarga un ZIP con todos los archivos de un seed (bajo su source_path en el almacén).
export const downloadTemplateSeedArchive = async (req, res) => {
  const id = Number(req.params?.id);
  if (!id || Number.isNaN(id)) {
    return res.status(400).json({ message: "Identificador de seed invalido." });
  }
  const pool = getPostgresPool();
  if (!pool) {
    return res.status(500).json({ message: "Conexion PostgreSQL no disponible" });
  }
  try {
    const seed = await findGeneradorDeDocumentoById(pool, id);
    if (!seed) {
      return res.status(404).json({ message: "No se encontro el seed." });
    }
    if (!seed.source_path) {
      return res.status(404).json({ message: "El seed no tiene ruta fuente registrada." });
    }
    const resources = await collectPrefixResources(seed.source_path, { bucket: TEMPLATES_BUCKET });
    if (!resources.length) {
      return res.status(404).json({ message: "El seed no tiene archivos publicados en el almacén para descargar." });
    }
    return await sendResourcesAsZip(res, {
      bucket: TEMPLATES_BUCKET,
      resources,
      fileBaseName: (seed.code || seed.nombre || `generador-${id}`).replaceAll("/", "-")
    });
  } catch (error) {
    console.error("Error al descargar el ZIP del seed:", error);
    if (!res.headersSent) {
      return res.status(error.statusCode || 500).json({ message: error.message || "No se pudo generar el ZIP del seed." });
    }
    return res.end();
  }
};

// Descarga el ZIP del código fuente editable (subárbol process/jinja2/src) de una plantilla. Solo admin.
export const downloadTemplateArtifactSource = async (req, res) => {
  const id = Number(req.params?.id);
  if (!id || Number.isNaN(id)) {
    return res.status(400).json({ message: "Identificador de plantilla invalido." });
  }
  const pool = getPostgresPool();
  if (!pool) {
    return res.status(500).json({ message: "Conexion PostgreSQL no disponible" });
  }
  try {
    const artifact = await findTemplateArtifactById(pool, id);
    if (!artifact) {
      return res.status(404).json({ message: "No se encontro el paquete de plantilla." });
    }
    const formats = parseAvailableFormats(artifact.available_formats);
    const jinjaEntry = formats?.jinja2?.entry_object_key;
    if (!jinjaEntry) {
      return res.status(404).json({ message: "La plantilla no tiene un contrato jinja2 editable." });
    }
    const resources = await collectPrefixResources(jinjaEntry, { bucket: TEMPLATES_BUCKET });
    if (!resources.length) {
      return res.status(404).json({ message: "El contrato no tiene archivos publicados en el almacén." });
    }
    return await sendResourcesAsZip(res, {
      bucket: TEMPLATES_BUCKET,
      resources,
      fileBaseName: `${artifact.template_code || `plantilla-${id}`}-source`
    });
  } catch (error) {
    console.error("Error al descargar el source de la plantilla:", error);
    if (!res.headersSent) {
      return res.status(error.statusCode || 500).json({ message: error.message || "No se pudo generar el ZIP del source." });
    }
    return res.end();
  }
};

// Re-sube el código editado (ZIP) y, si cumple el contrato (hash de protegidos + saneo), crea nueva versión.
export const applyTemplateArtifactSource = async (req, res) => {
  const id = Number(req.params?.id);
  if (!id || Number.isNaN(id)) {
    return res.status(400).json({ message: "Identificador de plantilla invalido." });
  }
  const file = req.files?.source?.[0] || req.file || null;
  if (!file?.buffer) {
    return res.status(400).json({ message: "Debes adjuntar el ZIP del código editado (campo 'source')." });
  }
  const tmpPath = path.join(os.tmpdir(), `tpl-source-${randomUUID()}.zip`);
  try {
    fs.writeFileSync(tmpPath, file.buffer);
    const result = await service().applyTemplateArtifactSource(id, tmpPath, buildArtifactDraftActor(req));
    return res.json(result);
  } catch (error) {
    console.error("Error al aplicar el source de la plantilla:", error);
    return res.status(error.statusCode || 400).json({ message: error.message });
  } finally {
    fs.rmSync(tmpPath, { force: true });
  }
};

export const createTemplateArtifactDraft = async (req, res) => {
  try {
    const created = await service().createTemplateArtifactDraft(req.body ?? {}, req.files ?? {}, buildArtifactDraftActor(req));
    res.json(created);
  } catch (error) {
    res.status(error.statusCode || 400).json({ message: error.message });
  }
};

export const updateTemplateArtifactDraft = async (req, res) => {
  try {
    const updated = await service().updateTemplateArtifactDraft(req.params.id, req.body ?? {}, req.files ?? {}, buildArtifactDraftActor(req));
    res.json(updated);
  } catch (error) {
    res.status(error.statusCode || 400).json({ message: error.message });
  }
};

export const getTemplateArtifactSchema = async (req, res) => {
  try {
    const result = await service().getTemplateArtifactSchema(req.params.id);
    res.json(result);
  } catch (error) {
    res.status(error.statusCode || 400).json({ message: error.message });
  }
};

export const setTemplateArtifactActive = async (req, res) => {
  try {
    const result = await service().setTemplateArtifactActive(req.params.id, req.body?.is_active);
    res.json(result);
  } catch (error) {
    res.status(error.statusCode || 400).json({ message: error.message });
  }
};

export const createTemplateArtifactVersion = async (req, res) => {
  try {
    const result = await service().createTemplateArtifactVersion(req.params.id, req.body?.bump_level);
    res.json(result);
  } catch (error) {
    res.status(error.statusCode || 400).json({ message: error.message });
  }
};

export const publishTemplateArtifact = async (req, res) => {
  try {
    const result = await service().publishTemplateArtifact(req.params.id);
    res.json(result);
  } catch (error) {
    res.status(error.statusCode || 400).json({ message: error.message });
  }
};

export const retireTemplateArtifact = async (req, res) => {
  try {
    const result = await service().retireTemplateArtifact(req.params.id);
    res.json(result);
  } catch (error) {
    res.status(error.statusCode || 400).json({ message: error.message });
  }
};

export const getTemplateVersions = async (req, res) => {
  try {
    const result = await service().getTemplateVersions(req.query?.code);
    res.json(result);
  } catch (error) {
    res.status(error.statusCode || 400).json({ message: error.message });
  }
};

export const getConfigActivationDiff = async (req, res) => {
  try {
    const result = await service().getConfigActivationDiff(req.params.id);
    res.json(result);
  } catch (error) {
    res.status(error.statusCode || 400).json({ message: error.message });
  }
};

export const useTemplateVersionInConfig = async (req, res) => {
  try {
    const result = await service().useTemplateVersionInConfig({
      definitionId: req.body?.definition_id,
      templateArtifactId: req.body?.edicion_id
    });
    res.json(result);
  } catch (error) {
    res.status(error.statusCode || 400).json({ message: error.message });
  }
};

export const startGuidedTemplateUpdate = async (req, res) => {
  try {
    const result = await service().startTemplateUpdateForActiveConfig({
      definitionId: req.body?.definition_id,
      templateArtifactId: req.body?.edicion_id,
      bumpLevel: req.body?.bump_level
    });
    res.json(result);
  } catch (error) {
    res.status(error.statusCode || 400).json({ message: error.message });
  }
};

export const finishGuidedTemplateUpdate = async (req, res) => {
  try {
    const result = await service().finishTemplateUpdate({
      templateArtifactId: req.body?.edicion_id,
      configDefinitionId: req.body?.config_definition_id
    });
    res.json(result);
  } catch (error) {
    res.status(error.statusCode || 400).json({ message: error.message });
  }
};

// Ámbito resoluble (unidades cubiertas por las reglas objetivo) de una definición de proceso.
// Lo consume el editor de plantillas para habilitar/acotar los ámbitos del flujo de entrega.
export const getProcessTargetScope = async (req, res) => {
  try {
    const result = await service().getProcessTargetScope(req.params.id);
    res.json(result);
  } catch (error) {
    res.status(error.statusCode || 400).json({ message: error.message });
  }
};

// Cargos resolubles (con titular vigente) para una ubicación: en la unidad indicada (`unit_id`) o, sin ella,
// en el alcance del proceso. Lo consume el editor de plantillas para poblar el select de cargo de cada paso.
export const listResolvableCargos = async (req, res) => {
  try {
    const result = await service().listResolvableCargos(req.params.id, {
      unitId: req.query.unit_id || null,
      unitTypeId: req.query.unit_type_id || null
    });
    res.json({ cargos: result });
  } catch (error) {
    res.status(error.statusCode || 400).json({ message: error.message });
  }
};

// F-B backfill: reconcilia los task_items abiertos al ocupante vigente de su puesto (huérfanos creados con el
// puesto vacante). Idempotente; opcional `position_id` para acotar. Solo AdminSistema.
export const reconcileTaskItemAssignments = async (req, res) => {
  try {
    const result = await service().reconcileOpenTaskItemAssignments({
      positionId: req.body?.position_id || req.query?.position_id || null,
      performedByPersonId: req.user?.uid ?? null
    });
    res.json(result);
  } catch (error) {
    res.status(error.statusCode || 400).json({ message: error.message });
  }
};

// El historial de relevos de un entregable (defecto 1.10). Hasta el 2026-08-14 la bitácora era de
// solo escritura: cero SELECT en todo el repo. Éste es su primer lector.
export const listTaskItemHandovers = async (req, res) => {
  try {
    res.json(await service().listTaskItemHandovers(req.params.id));
  } catch (error) {
    res.status(error.statusCode || 400).json({ message: error.message });
  }
};

// F-C handover: traspasa el MISMO entregable a otra persona (no duplica) + asiento de auditoría.
export const handoverTaskItem = async (req, res) => {
  try {
    const result = await service().handoverTaskItem(req.params.id, {
      toPersonId: req.body?.to_person_id ?? null,
      reason: req.body?.reason ?? null,
      triggerKind: req.body?.trigger_kind ?? "manual",
      performedByPersonId: req.user?.uid ?? null
    });
    res.json(result);
  } catch (error) {
    res.status(error.statusCode || 400).json({ message: error.message });
  }
};

// F-C lista de atascados: task_items abiertos por persona/puesto/unidad, o huérfanos (sin persona).
export const listStuckTaskItems = async (req, res) => {
  try {
    const result = await service().listStuckTaskItems({
      personId: req.query.person_id || null,
      positionId: req.query.position_id || null,
      unitId: req.query.unit_id || null
    });
    res.json({ items: result });
  } catch (error) {
    res.status(error.statusCode || 400).json({ message: error.message });
  }
};


// Cargo/tipo de unidad que la serie del proceso fija. Lo consume el panel de reglas para precargar y
// bloquear el cargo (la serie ya decide el cargo; la regla solo añade alcance y entrega).
export const getProcessDefinitionLineaScope = async (req, res) => {
  try {
    const result = await service().getProcessDefinitionLineaScope(req.params.id);
    res.json(result || {});
  } catch (error) {
    res.status(error.statusCode || 400).json({ message: error.message });
  }
};

export const getUnitGraph = async (req, res) => {
  try {
    const result = await service().getUnitGraph(req.query?.relation_type || "org");
    res.json(result);
  } catch (error) {
    res.status(error.statusCode || 400).json({ message: error.message });
  }
};

export const createUnitWithParent = async (req, res) => {
  try {
    const result = await service().createUnitWithParent(req.body || {});
    res.status(201).json(result);
  } catch (error) {
    res.status(error.statusCode || 400).json({ message: error.message });
  }
};

export const getUnitDetail = async (req, res) => {
  try {
    const result = await service().getUnitDetail(req.params.id);
    res.json(result);
  } catch (error) {
    res.status(error.statusCode || 400).json({ message: error.message });
  }
};

export const getProcessGraph = async (req, res) => {
  try {
    const result = await service().getProcessGraph();
    res.json(result);
  } catch (error) {
    res.status(error.statusCode || 400).json({ message: error.message });
  }
};

export const getProcessDetail = async (req, res) => {
  try {
    const result = await service().getProcessDetail(req.params.id);
    res.json(result);
  } catch (error) {
    res.status(error.statusCode || 400).json({ message: error.message });
  }
};

export const createProcessWithParent = async (req, res) => {
  try {
    const result = await service().createProcessWithParent(req.body || {});
    res.status(201).json(result);
  } catch (error) {
    res.status(error.statusCode || 400).json({ message: error.message });
  }
};

export const setProcessParent = async (req, res) => {
  try {
    const result = await service().setProcessParent(req.params.id, req.body?.parent_id ?? null, req.body || {});
    res.json(result);
  } catch (error) {
    res.status(error.statusCode || 400).json({ message: error.message });
  }
};

// Qué se cerraría al suprimir un nodo de la estructura: lo que la pantalla advierte antes de hacerlo.
export const getEfectosDeSuprimir = async (req, res) => {
  try {
    res.json(await service().efectosDeSuprimir(req.params.clase, req.params.id));
  } catch (error) {
    res.status(error.statusCode || 400).json({ message: error.message });
  }
};

// Los puestos entre los que elegir el sucesor de uno que se suprime (frente 27, D-05).
export const getPuestosCandidatosASuceder = async (_req, res) => {
  try {
    res.json({ puestos: await service().listarPuestosCandidatosASuceder() });
  } catch (error) {
    res.status(error.statusCode || 400).json({ message: error.message });
  }
};

// Los puestos entre los que elegir el origen de un asiento por derecho propio (frente 28, D-08).
export const getPuestosDeOrigen = async (_req, res) => {
  try {
    res.json({ puestos: await service().listarPuestosDeOrigen() });
  } catch (error) {
    res.status(error.statusCode || 400).json({ message: error.message });
  }
};

// Suprime de una vez los puestos que rigen en una unidad, con una misma fecha.
export const suprimirPuestosDeUnidad = async (req, res) => {
  try {
    res.json(await service().suprimirPuestosDeUnidad(req.params.id, req.body || {}));
  } catch (error) {
    res.status(error.statusCode || 400).json({ message: error.message });
  }
};

// Corrige, con motivo, algo de la estructura que ya rigió (frente 27, D-05). El permiso —propio, y
// distinto del de editar la estructura— lo exige la ruta.
export const corregirEstructura = async (req, res) => {
  try {
    const result = await correcciones().corregir(req.body || {}, contextoDeAcceso(req));
    res.json(result);
  } catch (error) {
    res.status(error.statusCode || 400).json({ message: error.message });
  }
};

// Mueve una unidad de padre (frente 27, D-04): el gemelo de `setProcessParent` para el organigrama.
export const setUnitParent = async (req, res) => {
  try {
    const result = await service().setUnitParent(req.params.id, req.body || {});
    res.json(result);
  } catch (error) {
    res.status(error.statusCode || 400).json({ message: error.message });
  }
};

export const getUnitProcesses = async (req, res) => {
  try {
    const result = await service().getUnitProcesses(req.params.id);
    res.json(result);
  } catch (error) {
    res.status(error.statusCode || 400).json({ message: error.message });
  }
};

export const getUnitAttachableProcesses = async (req, res) => {
  try {
    const result = await service().getUnitAttachableProcesses(req.params.id);
    res.json(result);
  } catch (error) {
    res.status(error.statusCode || 400).json({ message: error.message });
  }
};

export const addUnitPosition = async (req, res) => {
  try {
    const result = await service().addUnitPosition(req.params.id, req.body || {});
    res.status(201).json(result);
  } catch (error) {
    res.status(error.statusCode || 400).json({ message: error.message });
  }
};

export const updateUnitPosition = async (req, res) => {
  try {
    const result = await service().updateUnitPosition(req.params.positionId, req.body || {});
    res.json(result);
  } catch (error) {
    res.status(error.statusCode || 400).json({ message: error.message });
  }
};

export const removeUnitPosition = async (req, res) => {
  try {
    const result = await service().removeUnitPosition(req.params.positionId);
    res.json(result);
  } catch (error) {
    res.status(error.statusCode || 400).json({ message: error.message });
  }
};

export const assignUnitPosition = async (req, res) => {
  try {
    const result = await service().assignUnitPosition(req.params.positionId, req.body?.person_id);
    res.json(result);
  } catch (error) {
    res.status(error.statusCode || 400).json({ message: error.message });
  }
};

export const unassignUnitPosition = async (req, res) => {
  try {
    const result = await service().unassignUnitPosition(req.params.positionId);
    res.json(result);
  } catch (error) {
    res.status(error.statusCode || 400).json({ message: error.message });
  }
};

export const listSqlRows = async (req, res) => {
  try {
    const { table } = req.params;
    const filters = Object.fromEntries(
      Object.entries(req.query)
        .filter(([key, value]) => key.startsWith("filter_") && value !== undefined && value !== "")
        .map(([key, value]) => [key.replace("filter_", ""), value])
    );
    const rows = await editor().list(table, {
      q: req.query.q,
      limit: req.query.limit,
      offset: req.query.offset,
      orderBy: req.query.orderBy,
      order: req.query.order,
      filters
    }, contextoDeAcceso(req));
    res.json(rows);
  } catch (error) {
    res.status(error.statusCode || 400).json({ message: error.message });
  }
};

export const createSqlRow = async (req, res) => {
  try {
    const { table } = req.params;
    const created = await editor().create(table, req.body ?? {}, contextoDeAcceso(req));
    res.json(created);
  } catch (error) {
    res.status(error.statusCode || 400).json({ message: error.message });
  }
};

export const updateSqlRow = async (req, res) => {
  try {
    const { table } = req.params;
    const keys = req.body?.keys ?? req.body ?? {};
    const data = req.body?.data ?? req.body ?? {};
    const updated = await editor().update(table, keys, data, contextoDeAcceso(req));
    res.json(updated);
  } catch (error) {
    res.status(error.statusCode || 400).json({ message: error.message });
  }
};

export const deleteSqlRow = async (req, res) => {
  try {
    const { table } = req.params;
    const keys = req.body?.keys ?? req.body ?? {};
    const deleted = await editor().remove(table, keys, contextoDeAcceso(req));
    res.json({ deleted });
  } catch (error) {
    res.status(error.statusCode || 400).json({ message: error.message });
  }
};
