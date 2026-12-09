// Las dos fechas del encargo (F36.P3.T9). Son suyas, no de un periodo (D-52): el inicio, que por
// defecto es hoy, y el vencimiento, que es opcional. Sin vencimiento el encargo queda sin fecha de
// fin. La misma regla la repite el servidor (`fechasDelEncargo` de GeneralTaskService.js).

export const hoyISO = (ahora = new Date()) => {
  const dos = (n) => String(n).padStart(2, '0');
  return `${ahora.getFullYear()}-${dos(ahora.getMonth() + 1)}-${dos(ahora.getDate())}`;
};

// Devuelve el mensaje de error de las fechas, o '' si valen. Las fechas llegan como las da un
// <input type="date">: 'AAAA-MM-DD' o vacío, así que se comparan como texto.
export const errorDeFechas = ({ startDate = '', endDate = '' } = {}, hoy = hoyISO()) => {
  if (!endDate) return '';
  return endDate < (startDate || hoy)
    ? 'La fecha de vencimiento no puede ser anterior a la de inicio.'
    : '';
};
