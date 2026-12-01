import { formatearFecha } from "@/shared/utils/fecha.js";

/**
 * Formato de fecha del dossier: dd/mm/aaaa en es-EC. Estaba copiado byte a byte en cada seccion.
 * Cadena vacia si no hay fecha, para que la celda decida su propio texto ("Actualidad", "—"...).
 * Se queda con nombre propio porque es la convencion de las cuatro secciones del dossier; el
 * formato en si es `numerica` de shared/utils/fecha.js.
 */
export const formatDossierDate = (date) => formatearFecha(date, "numerica", { vacio: "" });
