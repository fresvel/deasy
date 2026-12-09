// EL NOMBRE DE UN FICHERO SUBIDO, EN UTF-8.
//
// Quien parte el formulario (multer, con busboy debajo) entrega `originalname` leído como latin1:
// los bytes UTF-8 que manda el navegador salen de uno en uno, y «Guía de verificación.docx» llega
// como «GuÃ­a de verificaciÃ³n.docx». Hay que recomponerlo antes de usar el nombre para nada.
//
// Esta línea estaba copiada en dos controllers —el adjunto de un acto y la plantilla de un
// encargo— y FALTABA en el tercero que guarda el nombre: el borrador de una plantilla. Allí el
// nombre estropeado pasaba además por un slug ASCII, y el archivo de dentro del zip salía
// «gua-a-de-verificacia-n.docx» (F36.P6.T10). Ahora es un solo sitio: quien use el nombre de una
// subida lo pasa por aquí, no escribe otra vez la conversión.
//
// Dos guardas, porque la conversión a ciegas estropea lo que ya venía bien:
//   - si hay un carácter por encima de U+00FF, el nombre ya está descodificado (un cliente que
//     manda `filename*=UTF-8''…`): no se toca;
//   - si al recomponer sale U+FFFD, los bytes no eran UTF-8 (un cliente que de verdad manda
//     latin1): se deja como llegó.

const FUERA_DE_LATIN1 = /[^\u0000-ÿ]/;

export const nombreEnUtf8 = (nombre) => {
  const crudo = String(nombre ?? "");
  if (FUERA_DE_LATIN1.test(crudo)) return crudo;
  const recompuesto = Buffer.from(crudo, "latin1").toString("utf8");
  return recompuesto.includes("�") ? crudo : recompuesto;
};

/** El fichero de multer con su `originalname` legible. Sin fichero devuelve lo que recibió. */
export const conNombreEnUtf8 = (archivo) =>
  (archivo ? { ...archivo, originalname: nombreEnUtf8(archivo.originalname) } : archivo);

/** Lo mismo para `req.files` de `upload.fields(...)`: un mapa de campo → lista de ficheros. */
export const conNombresEnUtf8 = (archivos) =>
  Object.fromEntries(Object.entries(archivos || {}).map(([campo, lista]) => [
    campo,
    Array.isArray(lista) ? lista.map(conNombreEnUtf8) : lista
  ]));
