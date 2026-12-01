// TRANSPORTE de los filtros del multifirmador (F32.P1.T2): leer la query, llamar al servicio y
// traducir a HTTP. Los errores de negocio traen `statusCode`; los demás salen como 500.
import { catalogosDelFiltro, unidadesDelFiltro } from "../services/filtrosDeFirmantes.js";

const responderError = (res, error, mensaje) => {
  if (!error?.statusCode) console.error(`[firmas] ${mensaje}:`, error);
  return res.status(error?.statusCode ?? 500).json({ message: error?.statusCode ? error.message : mensaje });
};

export const getFiltrosDeFirmantes = async (req, res) => {
  try {
    return res.json(await catalogosDelFiltro());
  } catch (error) {
    return responderError(res, error, "No se pudieron cargar los filtros de firmantes.");
  }
};

export const getUnidadesDelFiltro = async (req, res) => {
  try {
    return res.json(await unidadesDelFiltro(req.query?.unit_type_id));
  } catch (error) {
    return responderError(res, error, "No se pudieron cargar las unidades del filtro.");
  }
};
