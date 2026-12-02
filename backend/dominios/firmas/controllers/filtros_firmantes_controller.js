// TRANSPORTE de los filtros del multifirmador (F32.P1.T2) y del buscador de firmantes (F33.P2.T5): leer la query, llamar al servicio y
// traducir a HTTP. Los errores de negocio traen `statusCode`; los demás salen como 500.
import { catalogosDelFiltro, unidadesDelFiltro } from "../services/filtrosDeFirmantes.js";
import { buscarCandidatos } from "../services/candidatosAFirmante.js";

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

// A quién pedirle una firma (F33.P2.T5): el buscador mínimo, con su criterio en el servicio.
export const getCandidatosAFirmante = async (req, res) => {
  try {
    return res.json(await buscarCandidatos(req.query));
  } catch (error) {
    return responderError(res, error, "No se pudieron buscar firmantes.");
  }
};
