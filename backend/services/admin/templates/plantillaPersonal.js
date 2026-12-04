// LA PLANTILLA PERSONAL: la que nace de un archivo que alguien sube al encargar un trabajo
// (frente 25, D-40 — F25.P3.T10).
//
// Es de UNA persona y de UN proceso, y un entregable llega a ella directamente, sin vínculo. Nace
// en el mismo acto en que se usa, así que no tiene borrador ni publicación aparte: su edición
// `1.0.0` entra ya `published`. Subir otro archivo crea OTRA plantilla; ésta no se versiona.
//
// ── Por qué no pasa por `saveTemplateArtifactDraft` ─────────────────────────────────────────
// Ese guardado es el de quien configura procesos: exige una configuración a la que enlazarse, un
// recorrido autorado y deja un borrador. Nada de eso existe aquí. Lo que SÍ se comparte es lo que
// no puede divergir: qué tipos de archivo valen (`artifacts.js`), cómo se nombra el objeto dentro
// del paquete (`formatosDePlantilla.js`) y la subida al almacén (`kernel/storage.js`).
//
// ── El almacén va fuera de la transacción ───────────────────────────────────────────────────
// Son tres pasos con dueño distinto, y quien los ordena es quien encarga (`GeneralTaskService`):
//
//   1. `subirPlantillaPersonal`      sube el archivo. No toca la base.
//   2. `registrarPlantillaPersonal`  escribe catálogo y edición DENTRO de la transacción del
//                                    encargo: si el encargo falla, el `ROLLBACK` se las lleva.
//   3. `descartarPlantillaSubida`    borra lo subido si esa transacción no llegó a confirmarse.
//
// Entre el 1 y el 2 lo subido no es de nadie: ninguna fila lo nombra, así que nadie lo puede usar.
//
// ── Por qué vive en `services/admin/templates/` ─────────────────────────────────────────────
// `ediciones` la escribe este sitio (`templateArtifact.js`, `templateLifecycle.js`) hasta que el
// dominio `plantillas` se mueva tras su puerta (F7.5). Un segundo escritor en otra carpeta es lo
// que la comprobación C del mapa de tablas no admite.

import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { hashDirectory, removeAlmacenPrefix, uploadDirectoryToAlmacen } from "../kernel/storage.js";
import { slugify } from "../kernel/primitives.js";
import { ALMACEN_TEMPLATES_BUCKET } from "../kernel/constants.js";
import { formatoDeAdjuntoDePlantilla, parseAvailableFormats } from "./artifacts.js";
import { TEMPLATE_DRAFT_STAGING_ROOT, materializarFormatosDeBorrador } from "./formatosDePlantilla.js";
import { leerPlantillasPersonalesDe } from "../../../dominios/plantillas/index.js";
import { badRequest, conflict, notFound } from "../../../errors/HttpError.js";

// Las plantillas de una persona cuelgan de su id, no de su documento: un documento de identidad
// puede cambiar y con él se perdería la dirección de sus archivos.
const TEMPLATE_USERS_PREFIX = (
  process.env.ALMACEN_TEMPLATES_USERS_PREFIX
  || process.env.ALMACEN_TEMPLATES_DRAFT_PREFIX
  || "Users"
).replace(/^\/+|\/+$/g, "");

const VERSION_INICIAL = "1.0.0";
const LARGO_NOMBRE = 180;

/**
 * Cómo se llama la plantilla: como su archivo, sin la extensión. Es lo que la persona reconoce
 * cuando vuelve a elegirla —el título del encargo dice qué se pidió esa vez, no qué papel es—.
 */
export const nombreDePlantillaPersonal = (originalname) => {
  const base = path.parse(String(originalname || "").trim()).name.replace(/\s+/g, " ").trim();
  return (base || "Plantilla").slice(0, LARGO_NOMBRE);
};

/**
 * El código de catálogo, que es único y que la persona no escribe: dueño + nombre + un sufijo al
 * azar. El sufijo es lo que garantiza la unicidad; lo demás es para que se lea en `/admin`.
 */
export const codigoDePlantillaPersonal = ({ ownerPersonId, displayName, sufijo = randomUUID().slice(0, 8) }) => {
  const cuerpo = (slugify(displayName) || "plantilla").slice(0, 120);
  return `personal_${Number(ownerPersonId)}_${cuerpo}_${sufijo}`;
};

/**
 * PASO 1 · Sube el archivo al almacén y devuelve lo que hace falta para registrarlo. No toca la
 * base: si lo que viene después falla, hay que llamar a `descartarPlantillaSubida`.
 */
export const subirPlantillaPersonal = async ({ file, ownerPersonId }) => {
  const formato = formatoDeAdjuntoDePlantilla(file?.originalname);
  if (!formato || !file?.buffer) {
    throw new Error("El archivo de la plantilla no es válido.");
  }
  const displayName = nombreDePlantillaPersonal(file.originalname);
  const code = codigoDePlantillaPersonal({ ownerPersonId, displayName });
  const bucket = ALMACEN_TEMPLATES_BUCKET;
  const baseObjectPrefix = `${TEMPLATE_USERS_PREFIX}/${Number(ownerPersonId)}/AdHoc/${code}/${VERSION_INICIAL}/`;
  const draftDir = path.join(TEMPLATE_DRAFT_STAGING_ROOT, "personal", code);

  fs.rmSync(draftDir, { recursive: true, force: true });
  fs.mkdirSync(path.join(draftDir, "template"), { recursive: true });
  try {
    const { availableFormats } = await materializarFormatosDeBorrador({
      draftDir,
      bucket,
      baseObjectPrefix,
      uploadedFiles: { [formato]: file }
    });
    const contentHash = hashDirectory(draftDir);
    try {
      await uploadDirectoryToAlmacen(bucket, baseObjectPrefix, draftDir);
    } catch (error) {
      // Una subida a medias también deja objetos: se retiran antes de relanzar.
      await removeAlmacenPrefix(bucket, baseObjectPrefix).catch(() => {});
      throw error;
    }
    return {
      bucket,
      code,
      displayName,
      storageVersion: VERSION_INICIAL,
      baseObjectPrefix,
      availableFormats,
      contentHash
    };
  } finally {
    fs.rmSync(draftDir, { recursive: true, force: true });
  }
};

/**
 * PASO 3 · Retira del almacén lo que subió el paso 1. A mejor esfuerzo y sin lanzar: quien llama
 * está relanzando el error que de verdad importa.
 */
export const descartarPlantillaSubida = async (subida) => {
  if (!subida?.baseObjectPrefix) return;
  try {
    await removeAlmacenPrefix(subida.bucket, subida.baseObjectPrefix);
  } catch {
    // Deliberado: se pierde el fallo al compensar, no el original.
  }
};

/**
 * PASO 2 · Catálogo y edición, en la conexión (y la transacción) de quien llama. Devuelve el id de
 * la edición, que es lo que guarda el entregable.
 */
export const registrarPlantillaPersonal = async (connection, { subida, ownerPersonId, ownerProcessId }) => {
  const [catalogo] = await connection.query(
    `INSERT INTO catalogo_documental
       (code, display_name, template_scope, owner_person_id, owner_process_id)
     VALUES (?, ?, 'ad_hoc', ?, ?)`,
    [subida.code, subida.displayName, ownerPersonId, ownerProcessId]
  );
  const [edicion] = await connection.query(
    `INSERT INTO ediciones (
       catalogo_documental_id, storage_version, lifecycle_state,
       base_object_prefix, available_formats, content_hash, is_active
     ) VALUES (?, ?, 'published', ?, ?, ?, 1)`,
    [
      catalogo.insertId,
      subida.storageVersion,
      subida.baseObjectPrefix,
      JSON.stringify(subida.availableFormats),
      subida.contentHash
    ]
  );
  return Number(edicion.insertId);
};

// Lo que una persona puede volver a usar: lo suyo, de ese proceso, publicado y vigente. Las dos
// lecturas de abajo comparten esta condición para que «la veo» y «la puedo usar» no se separen.
const filaAPlantilla = (fila) => ({
  edicion_id: Number(fila.edicion_id),
  nombre: fila.nombre,
  formatos: Object.keys(parseAvailableFormats(fila.available_formats)),
  creada_en: fila.creada_en
});

/** Las plantillas personales de una persona en un proceso, la más reciente primero. */
export const listarPlantillasPersonales = async (connection, { ownerPersonId, processId }) => {
  const [filas] = await connection.query(
    `SELECT ed.id AS edicion_id, cd.display_name AS nombre, ed.available_formats, cd.created_at AS creada_en
     FROM catalogo_documental cd
     INNER JOIN ediciones ed ON ed.catalogo_documental_id = cd.id
     WHERE cd.template_scope = 'ad_hoc'
       AND cd.owner_person_id = ?
       AND cd.owner_process_id = ?
       AND ed.lifecycle_state = 'published'
       AND ed.is_active = 1
     ORDER BY cd.created_at DESC, ed.id DESC`,
    [ownerPersonId, processId]
  );
  return (filas || []).map(filaAPlantilla);
};

/**
 * La edición, si quien encarga la puede usar en ese proceso; `null` si no. La base ya impone que
 * la plantilla sea personal y del proceso de la tarea (`trg_task_items_plantilla_personal`); lo que
 * añade esta lectura es el DUEÑO, que la base no mira, y un rechazo con mensaje propio.
 */
export const buscarPlantillaPersonalUsable = async (connection, { edicionId, ownerPersonId, processId }) => {
  const [filas] = await connection.query(
    `SELECT ed.id AS edicion_id, cd.display_name AS nombre, ed.available_formats, cd.created_at AS creada_en
     FROM catalogo_documental cd
     INNER JOIN ediciones ed ON ed.catalogo_documental_id = cd.id
     WHERE ed.id = ?
       AND cd.template_scope = 'ad_hoc'
       AND cd.owner_person_id = ?
       AND cd.owner_process_id = ?
       AND ed.lifecycle_state = 'published'
       AND ed.is_active = 1
     LIMIT 1`,
    [edicionId, ownerPersonId, processId]
  );
  return filas?.[0] ? filaAPlantilla(filas[0]) : null;
};

// ── «MIS PLANTILLAS»: lo que su dueño hace con ellas después (F25.P3.T17) ────────────────────
//
// RETIRAR ES EL ESTADO QUE EL MODELO YA TENÍA: la edición pasa a `lifecycle_state = 'retired'`.
// No hay columna nueva. Las dos lecturas de arriba ya exigen `published`, así que una retirada
// deja de ofrecerse y de poder usarse en un encargo nuevo sin tocar ninguna de las dos. Y los
// entregables que ya la usan no se enteran: llegan a la edición por `task_items.edicion_id` y
// ninguna lectura de la descarga, del recorrido o de la firma mira el estado de la edición.
//
// Ningún disparador lo impide. `trg_plantilla_personal_en_uso` sólo vigila que no cambie de
// proceso ni deje de ser personal; `trg_edicion_en_uso_sigue_publicada` mira las configuraciones
// activas que la VINCULAN, y una plantilla personal no tiene vínculo ni puede tenerlo.
//
// Todo se identifica por la EDICIÓN, que es lo que la persona ya recibe en la lista del encargo:
// una plantilla personal tiene una sola (no se versiona). Y toda condición lleva al dueño: la de
// otra persona no existe para quien pregunta, así que la respuesta es 404 y no 403.

const ESTADO_RETIRADA = "retirada";
const ESTADO_VIGENTE = "vigente";
const NO_ES_TUYA = "La plantilla no existe o no es tuya.";

const estadoDe = (fila) => (
  fila.lifecycle_state === "published" && Number(fila.is_active) === 1 ? ESTADO_VIGENTE : ESTADO_RETIRADA
);

// Dónde está el archivo es cosa de la descarga, no de lo que se le devuelve a la pantalla.
const sinAlmacen = ({ available_formats: _formatos, ...plantilla }) => plantilla;

/** El nombre visible, recortado y con el tope de `display_name`; lanza 400 si queda vacío. */
export const nombreParaRenombrar = (nombre) => {
  const limpio = String(nombre ?? "").replace(/\s+/g, " ").trim();
  if (!limpio) throw badRequest("El nombre de la plantilla no puede quedar vacío.");
  if (limpio.length > LARGO_NOMBRE) {
    throw badRequest(`El nombre de la plantilla admite hasta ${LARGO_NOMBRE} caracteres.`);
  }
  return limpio;
};

/** Todas las plantillas personales de una persona, vigentes y retiradas, con su proceso y su uso. */
export const listarMisPlantillas = async (connection, { ownerPersonId }) => {
  const filas = await leerPlantillasPersonalesDe(connection, { ownerPersonId });
  return filas.map((fila) => ({
    ...filaAPlantilla(fila),
    estado: estadoDe(fila),
    proceso_id: Number(fila.proceso_id),
    proceso: fila.proceso,
    entregables: Number(fila.entregables) || 0
  }));
};

/** La plantilla personal de esa edición si es de esa persona, en el estado que esté; `null` si no. */
export const buscarMiPlantilla = async (connection, { edicionId, ownerPersonId }) => {
  const [filas] = await connection.query(
    `SELECT ed.id AS edicion_id, cd.display_name AS nombre, ed.available_formats,
            cd.created_at AS creada_en, ed.lifecycle_state, ed.is_active
     FROM catalogo_documental cd
     INNER JOIN ediciones ed ON ed.catalogo_documental_id = cd.id
     WHERE ed.id = ?
       AND cd.template_scope = 'ad_hoc'
       AND cd.owner_person_id = ?
     LIMIT 1`,
    [edicionId, ownerPersonId]
  );
  const fila = filas?.[0];
  if (!fila) return null;
  return { ...filaAPlantilla(fila), estado: estadoDe(fila), available_formats: parseAvailableFormats(fila.available_formats) };
};

/**
 * Cambia el nombre visible. El código de catálogo y la dirección en el almacén no se mueven: el
 * nombre es sólo lo que se lee. Vale también para una retirada, y el nombre nuevo es el que ven
 * los entregables que ya la usan, porque lo leen del catálogo.
 */
export const renombrarMiPlantilla = async (connection, { edicionId, ownerPersonId, nombre }) => {
  const limpio = nombreParaRenombrar(nombre);
  const [resultado] = await connection.query(
    `UPDATE catalogo_documental cd
        SET display_name = ?
       FROM ediciones ed
      WHERE ed.catalogo_documental_id = cd.id
        AND ed.id = ?
        AND cd.template_scope = 'ad_hoc'
        AND cd.owner_person_id = ?`,
    [limpio, edicionId, ownerPersonId]
  );
  if (!resultado?.affectedRows) throw notFound(NO_ES_TUYA);
  return sinAlmacen(await buscarMiPlantilla(connection, { edicionId, ownerPersonId }));
};

/**
 * Retira la plantilla: deja de ofrecerse y de poder usarse en un encargo nuevo. No borra nada —ni
 * filas ni el archivo del almacén—, tenga o no entregables: los que la usan la conservan.
 */
export const retirarMiPlantilla = async (connection, { edicionId, ownerPersonId }) => {
  const [resultado] = await connection.query(
    `UPDATE ediciones ed
        SET lifecycle_state = 'retired'
       FROM catalogo_documental cd
      WHERE cd.id = ed.catalogo_documental_id
        AND ed.id = ?
        AND cd.template_scope = 'ad_hoc'
        AND cd.owner_person_id = ?
        AND ed.lifecycle_state = 'published'`,
    [edicionId, ownerPersonId]
  );
  const plantilla = await buscarMiPlantilla(connection, { edicionId, ownerPersonId });
  if (!plantilla) throw notFound(NO_ES_TUYA);
  if (!resultado?.affectedRows) throw conflict("La plantilla ya estaba retirada.");
  return sinAlmacen(plantilla);
};
