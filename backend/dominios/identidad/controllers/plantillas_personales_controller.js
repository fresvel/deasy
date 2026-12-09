// «MIS PLANTILLAS»: lo que una persona hace con las plantillas que creó al encargar (F25.P3.T17).
//
// Sólo transporte: quién llama, qué edición, y la traducción a HTTP. Las reglas —qué es retirar,
// qué nombre vale, de quién es cada una— están en `services/admin/templates/plantillaPersonal.js`.
//
// SÓLO SU DUEÑO. La ruta ya exige `mis_tareas.leer` o `mis_tareas.editar` sobre la persona de la
// URL, y `mis_tareas.leer` se abre a quien tiene `ejecucion.leer`; aquí se cierra otra vez, como
// en la lista del encargo: lo que se lista es lo que se puede volver a usar, y sólo el dueño puede.
// Además toda consulta lleva al dueño, así que pedir la edición de otra persona da 404.
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { getPostgresPool } from "../../../config/postgres.js";
import { getAlmacenObjectStream } from "../../../services/storage/almacen_service.js";
import {
  buscarMiPlantilla,
  listarMisPlantillas,
  renombrarMiPlantilla,
  retirarMiPlantilla,
  restaurarMiPlantilla
} from "../../../services/admin/templates/plantillaPersonal.js";
import { getProcesoDeEncargosId } from "../../../services/users/bandejasDeLaPersona.js";
import { ALMACEN_TEMPLATES_BUCKET, collectDeliverableTemplateResources } from "./user_controler.storage.js";

const entero = (valor) => {
  const numero = Number(valor);
  return Number.isInteger(numero) && numero > 0 ? numero : null;
};

// El nombre con el que baja el archivo: el de la plantilla, con sus tildes (la cabecera las lleva
// en `filename*`), sin lo que un sistema de ficheros no admite.
const nombreDeArchivo = (nombre) => String(nombre || "").replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").trim() || "plantilla";

/** El dueño y la conexión, o la respuesta de error ya enviada y `null`. */
const contexto = (req, res) => {
  const quien = entero(req.user?.uid);
  const deQuien = entero(req.params?.id);
  if (!quien || !deQuien || quien !== deQuien) {
    res.status(403).json({ message: "No autorizado para ver estas plantillas." });
    return null;
  }
  const pool = getPostgresPool();
  if (!pool) {
    res.status(500).json({ message: "Conexión PostgreSQL no disponible" });
    return null;
  }
  return { pool, ownerPersonId: quien };
};

const edicionDeLaRuta = (req, res) => {
  const edicionId = entero(req.params?.edicionId);
  if (!edicionId) res.status(400).json({ message: "Se requiere la plantilla." });
  return edicionId;
};

const responderError = (res, error, mensaje) => {
  if (!error?.statusCode) console.error(`${mensaje}`, error);
  return res.status(error?.statusCode ?? 500).json({ message: error?.statusCode ? error.message : mensaje });
};

/** Todas las propias, vigentes y retiradas, con su proceso y cuántos entregables las usan. */
export const listarTodasMisPlantillas = async (req, res) => {
  const ctx = contexto(req, res);
  if (!ctx) return undefined;
  try {
    // El proceso que aloja los encargos libres, resuelto como en el panel y el menú (F36.P10.T2).
    const procesoDeEncargosId = await getProcesoDeEncargosId(ctx.pool);
    const plantillas = await listarMisPlantillas(ctx.pool, { ownerPersonId: ctx.ownerPersonId, procesoDeEncargosId });
    return res.json({ plantillas });
  } catch (error) {
    return responderError(res, error, "No se pudieron cargar tus plantillas.");
  }
};

export const renombrarPlantillaPersonal = async (req, res) => {
  const ctx = contexto(req, res);
  if (!ctx) return undefined;
  const edicionId = edicionDeLaRuta(req, res);
  if (!edicionId) return undefined;
  try {
    const plantilla = await renombrarMiPlantilla(ctx.pool, {
      edicionId,
      ownerPersonId: ctx.ownerPersonId,
      nombre: req.body?.nombre
    });
    return res.json({ plantilla });
  } catch (error) {
    return responderError(res, error, "No se pudo renombrar la plantilla.");
  }
};

export const retirarPlantillaPersonal = async (req, res) => {
  const ctx = contexto(req, res);
  if (!ctx) return undefined;
  const edicionId = edicionDeLaRuta(req, res);
  if (!edicionId) return undefined;
  try {
    // Sin uso se borra (`{ borrada: true }`); con uso queda retirada (`{ borrada: false, plantilla }`). D-45.
    const resultado = await retirarMiPlantilla(ctx.pool, { edicionId, ownerPersonId: ctx.ownerPersonId });
    return res.json(resultado);
  } catch (error) {
    return responderError(res, error, "No se pudo retirar la plantilla.");
  }
};

export const restaurarPlantillaPersonal = async (req, res) => {
  const ctx = contexto(req, res);
  if (!ctx) return undefined;
  const edicionId = edicionDeLaRuta(req, res);
  if (!edicionId) return undefined;
  try {
    const plantilla = await restaurarMiPlantilla(ctx.pool, { edicionId, ownerPersonId: ctx.ownerPersonId });
    return res.json({ plantilla });
  } catch (error) {
    return responderError(res, error, "No se pudo restaurar la plantilla.");
  }
};

/**
 * El archivo de la plantilla, tal cual se subió y con su nombre de hoy. Una plantilla personal
 * nace de UN archivo, así que no se empaqueta: la descarga del entregable sí da un zip porque una
 * institucional puede traer varios formatos.
 */
export const descargarPlantillaPersonal = async (req, res) => {
  const ctx = contexto(req, res);
  if (!ctx) return undefined;
  const edicionId = edicionDeLaRuta(req, res);
  if (!edicionId) return undefined;
  try {
    const plantilla = await buscarMiPlantilla(ctx.pool, { edicionId, ownerPersonId: ctx.ownerPersonId });
    if (!plantilla) return res.status(404).json({ message: "La plantilla no existe o no es tuya." });
    const [recurso] = await collectDeliverableTemplateResources(plantilla.archivos_en_almacen);
    if (!recurso) return res.status(404).json({ message: "La plantilla no tiene un archivo en el almacén." });
    const stream = await getAlmacenObjectStream(ALMACEN_TEMPLATES_BUCKET, recurso.objectName);
    res.attachment(`${nombreDeArchivo(plantilla.nombre)}${path.extname(recurso.objectName)}`);
    await pipeline(stream, res);
    return undefined;
  } catch (error) {
    if (res.headersSent) {
      res.destroy(error);
      return undefined;
    }
    return responderError(res, error, "No se pudo descargar la plantilla.");
  }
};
