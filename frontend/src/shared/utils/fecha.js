/**
 * Las fechas que se ensenan, en es-EC y en la zona del navegador.
 *
 * Habia once formateadores a mano (`toLocaleString`/`toLocaleDateString` con su objeto de opciones)
 * repartidos por las vistas, y no todos daban el mismo texto: unos con hora y otros sin ella, unos con
 * el dia en dos cifras, el chat sin ano. Cada forma distinta es aqui un formato con nombre; ninguna
 * se ha unificado con otra, porque eso cambiaria lo que el usuario lee. Lo que si cambia de una
 * pantalla a otra —el texto cuando no hay fecha y cuando la fecha no se entiende— lo dice quien llama.
 *
 * Quedan fuera, a proposito:
 * - `estadoLegal.fechaLegible` (admin/legales): `AAAA-MM-DD HH:MM UTC`, fijo y en UTC para poder
 *   ordenar versiones publicadas sin depender de la zona. Es otro contrato.
 * - `AdminPresentationService.formatDateOnly/formatDateTimeHour`: las celdas de la tabla de admin
 *   recortan la cadena ISO que llega de la base; no traducen a es-EC.
 */

const IDIOMA = "es-EC";

/** Cada formato, con el texto que da para el 14-mar-2026 a las 22:05 (America/Guayaquil). */
export const FORMATOS_FECHA = Object.freeze({
  /** «14 mar 2026» */
  diaMesAnio: { year: "numeric", month: "short", day: "numeric" },
  /** «14 mar 2026» con el dia siempre en dos cifras: «04 mar 2026» */
  diaMesAnioDosCifras: { day: "2-digit", month: "short", year: "numeric" },
  /** «14 mar 2026, 10:05 p. m.» */
  diaMesAnioHora: { year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" },
  /** «14 mar 2026, 10:05 p. m.» con el estilo «medio» de Intl (el dia sin cero delante). */
  estiloMedio: { dateStyle: "medium", timeStyle: "short" },
  /** «14-mar, 10:05 p. m.»: el chat, donde el ano sobra. */
  diaMesHora: { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" },
  /** «14/03/2026» */
  numerica: { year: "numeric", month: "2-digit", day: "2-digit" },
  /** «14/3/2026, 10:05:00 p. m.»: lo que da el navegador sin opciones (con segundos). */
  completa: undefined,
});

/**
 * Formatea `valor` (fecha ISO, marca de tiempo o Date) con el formato `formato` de FORMATOS_FECHA.
 *
 * - `vacio`: lo que se ensena si no hay valor. Por defecto «—».
 * - `invalido`: lo que se ensena si el valor no es una fecha. Por defecto, el valor tal cual llego.
 */
export const formatearFecha = (valor, formato, { vacio = "—", invalido } = {}) => {
  if (!(formato in FORMATOS_FECHA)) {
    throw new Error(`Formato de fecha desconocido: ${formato}`);
  }
  if (!valor) return vacio;
  const fecha = valor instanceof Date ? valor : new Date(valor);
  if (Number.isNaN(fecha.getTime())) return invalido ?? String(valor);
  return fecha.toLocaleString(IDIOMA, FORMATOS_FECHA[formato]);
};

/**
 * Un DIA de calendario, sin hora: «14 mar 2026». Se queda con los diez primeros caracteres y los lee
 * a medianoche LOCAL, para que `2026-03-15T03:00:00Z` siga siendo el 15 aunque en Ecuador aun sea el
 * 14. Si no es una fecha, devuelve esos diez caracteres.
 */
export const formatearDiaDeCalendario = (valor) => {
  if (!valor) return "—";
  const dia = String(valor).slice(0, 10);
  const fecha = new Date(`${dia}T00:00:00`);
  if (Number.isNaN(fecha.getTime())) return dia;
  return fecha.toLocaleString(IDIOMA, FORMATOS_FECHA.diaMesAnio);
};

/**
 * ¿Es uno de los extremos del periodo «Permanente»? Ese periodo ancla lo que no tiene ciclo —las
 * tareas sueltas, los memorandos— y va de 1900-01-01 a 9999-12-31: no son fechas, son «siempre», y
 * una tarjeta no debe enseñar «31 dic 9999» como plazo (F25.P9.T27).
 */
export const esFechaCentinela = (valor) => {
  const dia = String(valor || "").slice(0, 10);
  return dia === "1900-01-01" || dia === "9999-12-31";
};

/**
 * La cadena ISO recortada al minuto, sin traducir ni cambiar de zona: «2026-03-15 03:05». Es lo
 * que ensenan las observaciones de un entregable, tal como las guarda la base.
 */
export const isoHastaElMinuto = (valor) => String(valor || "").slice(0, 16).replace("T", " ");
