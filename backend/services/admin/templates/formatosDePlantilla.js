// Los FORMATOS de una plantilla en disco y en el almacén: dónde va cada archivo dentro del paquete
// (`template/<formato>/<nombre>`), qué se apunta en `available_formats` y cómo se distingue una
// clave que es un fichero de una que es un prefijo.
//
// Vivía dentro de `templateLifecycle.js` y se sacó el 2026-12-04 (F25.P3.T10) sin cambiar una
// línea de lo que hace: desde ese día hay DOS caminos que crean una plantilla subiendo un archivo
// —el borrador de quien configura procesos y la plantilla personal de quien encarga un trabajo
// (`plantillaPersonal.js`)— y los dos tienen que nombrar el objeto del almacén igual. Es un módulo
// hoja a propósito: no importa nada del ciclo de vida, así que lo puede cargar el camino de las
// tareas sin arrastrar el resto.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { copyAlmacenObjectToFile, downloadAlmacenPrefixToDirectory } from "../kernel/storage.js";
import { nombreDeDescarga } from "../../../utils/templateArchive.js";

// Staging efimero de los borradores: se arma, se sube al almacén y se borra dentro de la
// misma peticion. Va al temporal del sistema, como el resto de subidas (certificados,
// dossier, fotos), asi no deja estado en el contenedor ni ensucia el repo en dev.
export const TEMPLATE_DRAFT_STAGING_ROOT = path.join(os.tmpdir(), "deasy", "template-drafts");

// Layout aplanado por formato (sin eje "modes" ni "mode" ni "src"): template/<format>/...
export const buildArtifactFormatDir = (baseDir, format) =>
  path.join(baseDir, "template", format);

const setAvailableFormatEntry = (availableFormats, format, baseObjectPrefix) => {
  availableFormats[format] = {
    entry_object_key: `${baseObjectPrefix}template/${format}/`
  };
};

// `entry_object_key` es un PREFIJO —fíjate en la barra final de la línea de arriba: lo escribe así
// SIEMPRE—, pero puede haber filas antiguas donde apunte a un fichero concreto. Por eso todo el que
// lo consume tiene que preguntar de cuál de los dos se trata antes de usarlo.
//
// Esta pregunta vivía duplicada en dos sitios y FALTABA en un tercero, que es el defecto 1.18: la
// rama de subida hacía `path.basename()` a pelo, y el basename de un prefijo terminado en `/` es su
// último segmento — o sea `"pdf"`. Al editar, `referencia.pdf` se guardaba como `template/pdf/pdf`,
// SIN EXTENSIÓN, y como el nombre del fichero entra en `hashDirectory`, el golden `editar_ok` lleva
// congelado ese nombre roto desde entonces.
export const esClaveDeFichero = (objectKey) => /\.[a-z0-9]+$/i.test(String(objectKey || ""));

// CÓMO SE LLAMA EL ARCHIVO DE UNA PLANTILLA DENTRO DE SU PAQUETE: como lo subió la persona.
//
// El nombre del objeto del almacén es el que sale al descargar —el zip se arma listando el prefijo—
// y aquí pasaba por un slug ASCII: «Guía de verificación.docx» quedaba «guia-de-verificacion.docx»
// (y, con el nombre sin recomponer que entregaba el controller, «gua-a-de-verificacia-n.docx»:
// F36.P6.T10). El almacén no pide ASCII —medido: guarda, lista y borra
// `…/template/docx/Guía de verificación (ñ).docx`—, así que el nombre se conserva y sólo pierde lo
// que un sistema de ficheros no admite, con la misma regla que el nombre del zip
// (`nombreDeDescarga`): ni separadores de ruta ni caracteres de control, de modo que el nombre no
// puede salirse de su carpeta. La extensión, que es la que la política de tipos ya comprobó, va en
// minúsculas como siempre.
//
// El tope es de BYTES: el almacén guarda cada objeto como un fichero y un nombre no pasa de 255.
//
// Las plantillas ya subidas no cambian: su objeto conserva el nombre con el que se guardó.
const BYTES_DEL_NOMBRE = 200;
export const nombreDelArchivoDePlantilla = (originalname, format) => {
  // Sólo el último tramo, venga con la barra que venga: un cliente puede mandar una ruta entera.
  const fichero = String(originalname || "").split(/[\\/]/).pop();
  const extension = (path.extname(fichero) || `.${format}`).toLowerCase();
  let base = nombreDeDescarga(path.parse(fichero).name, format);
  while (Buffer.byteLength(base, "utf8") > BYTES_DEL_NOMBRE) base = base.slice(0, -1).trim();
  return `${base || format}${extension}`;
};

// Deja en `draftDir` TODOS los formatos que va a tener el borrador y devuelve el mapa
// `available_formats` que se persiste. Tres fuentes, en este orden:
//
//   1. los formatos que ya tenia la edicion,
//   2. los ficheros que suba el usuario, que ganan sobre lo anterior.
//
// Ya no hay una tercera: la semilla del generador dejo de copiarse aqui (D-41).
//
export const materializarFormatosDeBorrador = async ({
  draftDir,
  bucket,
  baseObjectPrefix,
  uploadedFiles = {},
  existingAvailableFormats = {}
} = {}) => {
  const availableFormats = {};

  // Aqui se conservaban ademas los formatos `jinja2` y `latex` de la edicion y su `data.yaml`.
  // Se fueron con la semilla (F25.P7.T16): una plantilla solo tiene los archivos que se suben.
  const fileFieldMap = {
    pdf: "pdf",
    docx: "docx",
    xlsx: "xlsx",
    pptx: "pptx"
  };

  for (const [format, file] of Object.entries(uploadedFiles)) {
    const targetDir = buildArtifactFormatDir(draftDir, fileFieldMap[format]);
    const existingEntry = existingAvailableFormats?.[fileFieldMap[format]];

    if (file) {
      const fallbackFileName = nombreDelArchivoDePlantilla(file.originalname, format);
      // Conservar el nombre anterior solo tiene sentido si la clave APUNTA A UN FICHERO. Si es un
      // prefijo —el caso normal— hay que quedarse con el nombre del fichero que acaba de subir el
      // usuario, no con el último segmento de la ruta. Defecto 1.18.
      const fileName = esClaveDeFichero(existingEntry?.entry_object_key)
        ? path.basename(String(existingEntry.entry_object_key))
        : fallbackFileName;
      fs.mkdirSync(targetDir, { recursive: true });
      fs.writeFileSync(path.join(targetDir, fileName), file.buffer);
      setAvailableFormatEntry(availableFormats, fileFieldMap[format], baseObjectPrefix);
      continue;
    }

    if (existingEntry?.entry_object_key) {
      const existingObjectKey = String(existingEntry.entry_object_key);
      if (esClaveDeFichero(existingObjectKey)) {
        const fileName = path.basename(existingObjectKey);
        await copyAlmacenObjectToFile(bucket, existingObjectKey, path.join(targetDir, fileName));
      } else {
        await downloadAlmacenPrefixToDirectory(bucket, existingObjectKey, targetDir);
      }
      setAvailableFormatEntry(availableFormats, fileFieldMap[format], baseObjectPrefix);
    }
  }

  return { availableFormats };
};
