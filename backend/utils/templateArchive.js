import path from "node:path";
import os from "node:os";
import fs from "fs-extra";
import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { pipeline } from "node:stream/promises";
import { almacenClient, getAlmacenObjectStream } from "../services/storage/almacen_service.js";

export const TEMPLATES_BUCKET = process.env.ALMACEN_TEMPLATES_BUCKET || "deasy-templates";

// Normaliza un segmento para usarlo en nombres de archivo/objeto (sin acentos ni separadores).
export const sanitizeStorageSegment = (value, fallback = "na") => {
  const normalized = String(value ?? "")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return normalized || fallback;
};

// Lista recursiva de nombres de objeto bajo un prefijo en el almacén.
export const listAlmacenObjects = (bucket, prefix, recursive = true) =>
  new Promise((resolve, reject) => {
    const entries = [];
    const stream = almacenClient.listObjectsV2(bucket, String(prefix || "").replace(/^\/+/, ""), recursive);
    stream.on("data", (item) => {
      if (item?.name) {
        entries.push(item.name);
      }
    });
    stream.on("error", reject);
    stream.on("end", () => resolve(entries));
  });

// Construye la lista de recursos descargables desde el JSON available_formats. Cada formato apunta a un
// prefijo (entry_object_key) cuyos objetos se incluyen con su ruta relativa.
export const collectFormatResources = async (availableFormats, { bucket = TEMPLATES_BUCKET } = {}) => {
  const resources = [];
  // available_formats es plano: { <format>: { entry_object_key } }.
  for (const [format, formatEntry] of Object.entries(availableFormats || {})) {
    if (!formatEntry || typeof formatEntry !== "object" || Array.isArray(formatEntry)) {
      continue;
    }
    const normalizedFormat = String(format || "").trim().toLowerCase();
    if (!normalizedFormat) {
      continue;
    }
    const entryPrefix = String(formatEntry?.entry_object_key || "").trim().replace(/^\/+/, "");
    if (!entryPrefix) {
      continue;
    }
    const objectNames = await listAlmacenObjects(bucket, entryPrefix, true);
    for (const objectName of objectNames) {
      const cleanObjectName = String(objectName || "").trim();
      if (!cleanObjectName || cleanObjectName.endsWith("/")) {
        continue;
      }
      const relativeName = cleanObjectName.startsWith(entryPrefix)
        ? cleanObjectName.slice(entryPrefix.length).replace(/^\/+/, "")
        : path.basename(cleanObjectName);
      if (!relativeName || path.basename(relativeName).startsWith(".")) {
        continue;
      }
      resources.push({
        format: normalizedFormat,
        objectName: cleanObjectName,
        archiveName: relativeName.replaceAll("\\", "/")
      });
    }
  }
  return resources;
};

export const writeAlmacenObjectToFile = async (bucket, objectName, destinationPath) => {
  const stream = await getAlmacenObjectStream(bucket, objectName);
  await fs.ensureDir(path.dirname(destinationPath));
  await pipeline(stream, fs.createWriteStream(destinationPath));
};

// Ruta ABSOLUTA a proposito (S4036): con `npm run start` -el CMD de la imagen de produccion- npm
// antepone `node_modules/.bin` al PATH, y ese directorio pertenece al mismo uid que corre el
// backend, asi que el PATH del proceso NO son solo directorios no escribibles. En la imagen del
// backend (node:25, base Debian) el paquete `zip` instala el binario en /usr/bin.
const ZIP_BINARY = "/usr/bin/zip";

// EL ZIP DICE QUE SUS NOMBRES ESTÁN EN UTF-8. `zip` (Info-ZIP 3.0) escribe los bytes UTF-8 del nombre
// pero NO enciende el bit 11 de las banderas, que es el que lo declara —medido en la imagen, con y
// sin `-UN=UTF8` y con y sin `LC_ALL=C.UTF-8`—. Sin ese bit un extractor puede leer el nombre en la
// página de códigos del sistema, y «Guía de verificación.docx» sale «Gu├¡a de verificaci├│n.docx».
// Aquí se enciende en las dos cabeceras de cada entrada (la local y la del directorio central)
// cuyo nombre no es ASCII. No toca nada más: ni el contenido ni las longitudes.
const FIRMA_FIN_DE_DIRECTORIO = 0x06054b50;
const FIRMA_DE_DIRECTORIO = 0x02014b50;
const FIRMA_LOCAL = 0x04034b50;
const BIT_UTF8 = 0x0800;

export const marcarNombresUtf8 = (zip) => {
  let fin = zip.length - 22;
  while (fin >= 0 && zip.readUInt32LE(fin) !== FIRMA_FIN_DE_DIRECTORIO) fin -= 1;
  if (fin < 0) return 0;
  const entradas = zip.readUInt16LE(fin + 10);
  let cursor = zip.readUInt32LE(fin + 16);
  let marcadas = 0;
  for (let n = 0; n < entradas; n += 1) {
    if (cursor + 46 > zip.length || zip.readUInt32LE(cursor) !== FIRMA_DE_DIRECTORIO) break;
    const largoNombre = zip.readUInt16LE(cursor + 28);
    const nombre = zip.subarray(cursor + 46, cursor + 46 + largoNombre);
    const local = zip.readUInt32LE(cursor + 42);
    if (nombre.some((byte) => byte > 0x7f) && zip.readUInt32LE(local) === FIRMA_LOCAL) {
      zip.writeUInt16LE(zip.readUInt16LE(cursor + 8) | BIT_UTF8, cursor + 8);
      zip.writeUInt16LE(zip.readUInt16LE(local + 6) | BIT_UTF8, local + 6);
      marcadas += 1;
    }
    cursor += 46 + largoNombre + zip.readUInt16LE(cursor + 30) + zip.readUInt16LE(cursor + 32);
  }
  return marcadas;
};

const marcarNombresUtf8DelFichero = async (zipPath) => {
  const zip = await fs.readFile(zipPath);
  if (marcarNombresUtf8(zip)) await fs.writeFile(zipPath, zip);
};

export const createZipArchive = async (cwd, outputPath) =>
  new Promise((resolve, reject) => {
    const zipProcess = spawn(ZIP_BINARY, ["-rq", outputPath, "."], { cwd, stdio: ["ignore", "ignore", "pipe"] });
    let stderr = "";
    zipProcess.stderr.on("data", (chunk) => {
      stderr += String(chunk || "");
    });
    zipProcess.on("error", reject);
    zipProcess.on("close", (code) => {
      if (code === 0) {
        marcarNombresUtf8DelFichero(outputPath).then(() => resolve(true), reject);
        return;
      }
      reject(new Error(stderr.trim() || "No se pudo generar el ZIP."));
    });
  });

// Materializa los recursos a un tmpdir, arma el ZIP y lo envía con res.download (limpia los temporales).
// EL NOMBRE QUE VE QUIEN DESCARGA no es un segmento de almacén: conserva tildes, eñes y espacios, y
// sólo pierde lo que un sistema de ficheros no admite. «Guía de práctica» bajaba como
// `Gu_a_de_pr_ctica.zip` porque se nombraba con el saneador del almacén (F25.P9.T15). El temporal
// del servidor sí sigue saneado. `res.download` emite `filename*=UTF-8''…`, que es lo que lee
// `nombreDeContentDisposition` en el frontend.
export const nombreDeDescarga = (value, fallback = "archivos") => {
  const limpio = String(value ?? "")
    .normalize("NFC")
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^\.+|\.+$/g, "")
    .slice(0, 120);
  return limpio || fallback;
};

export const sendResourcesAsZip = async (res, { bucket = TEMPLATES_BUCKET, resources, fileBaseName = "archivos" }) => {
  const safeBase = sanitizeStorageSegment(fileBaseName, "archivos");
  const workspace = await fs.mkdtemp(path.join(os.tmpdir(), "template-archive-"));
  const zipPath = path.join(os.tmpdir(), `${safeBase}-${randomUUID()}.zip`);
  const downloadFileName = `${nombreDeDescarga(fileBaseName)}.zip`;
  try {
    for (const resource of resources) {
      const destinationPath = path.join(workspace, resource.archiveName);
      await writeAlmacenObjectToFile(bucket, resource.objectName, destinationPath);
    }
    await createZipArchive(workspace, zipPath);
    res.setHeader("Content-Type", "application/zip");
    return res.download(zipPath, downloadFileName, async () => {
      await fs.remove(zipPath).catch(() => {});
      await fs.remove(workspace).catch(() => {});
    });
  } catch (error) {
    await fs.remove(zipPath).catch(() => {});
    await fs.remove(workspace).catch(() => {});
    throw error;
  }
};
