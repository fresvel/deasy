/**
 * Bajar un fichero que ya esta en memoria (un Blob) por el navegador, o abrirlo en otra pestana.
 *
 * Estaba escrito a mano en doce sitios (crear el objectURL, el <a download>, el clic, liberar) y en
 * cuatro mas la apertura en pestana, cada uno con su propio plazo para liberar la URL. Ahora es una
 * sola receta: quien tiene el blob decide el nombre y llama aqui.
 */

/** Cuanto vive la URL de un blob abierto en otra pestana: la pestana nueva la lee al cargar. */
export const RETENCION_PESTANA_MS = 60000;

/**
 * Cuanto vive la URL de un blob descargado. El clic arranca la descarga de forma asincrona en
 * algunos navegadores; liberar en el mismo tick puede cortarla, asi que se espera un segundo.
 */
export const RETENCION_DESCARGA_MS = 1000;

/** Guarda el blob con ese nombre: el dialogo o la carpeta de descargas del navegador. */
export const guardarBlob = (blob, nombre) => {
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement("a");
  enlace.href = url;
  enlace.download = nombre;
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(url), RETENCION_DESCARGA_MS);
};

/** Abre el blob en una pestana nueva, sin que esa pestana pueda tocar a esta (noopener). */
export const abrirBlobEnPestana = (blob) => {
  const url = URL.createObjectURL(blob);
  window.open(url, "_blank", "noopener,noreferrer");
  setTimeout(() => URL.revokeObjectURL(url), RETENCION_PESTANA_MS);
};

/**
 * El nombre que el servidor pone en `Content-Disposition`. Manda la forma `filename*` (UTF-8, la
 * unica que lleva tildes sin perderlas); si no esta, la `filename` plana, con o sin comillas.
 * Recibe el TEXTO de la cabecera: axios la da en `headers["content-disposition"]` y fetch en
 * `headers.get("Content-Disposition")`, y cada llamador sabe cual tiene.
 */
export const nombreDeContentDisposition = (cabecera, porDefecto) => {
  const texto = String(cabecera || "");
  const codificado = texto.match(/filename\*=UTF-8''([^;]+)/i)?.[1];
  if (codificado) {
    return decodeURIComponent(codificado).replace(/^["']|["']$/g, "");
  }
  const plano = texto.match(/filename="?([^";]+)"?/i)?.[1];
  return plano ? plano.trim() : porDefecto;
};
