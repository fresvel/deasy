// LOS FILTROS DEL MULTIFIRMADOR: tipo de unidad, cargo y unidad (F32.P1.T2).
//
// Es lectura de catálogos y nada más; la única regla es la de la entrada: las unidades se piden
// SIEMPRE por un tipo, como hacía la pantalla, y un tipo que no es un entero positivo es un 400, no
// una consulta con `NaN`.
import { badRequest } from "../../../errors/HttpError.js";
import {
  listarCargos,
  listarTiposDeUnidad,
  listarUnidadesDelTipo
} from "../datos/consulta/filtrosDeFirmantes.js";

export const catalogosDelFiltro = async () => {
  const [unitTypes, cargos] = await Promise.all([listarTiposDeUnidad(), listarCargos()]);
  return { unitTypes, cargos };
};

export const leerTipoDeUnidad = (valor) => {
  const id = Number(valor);
  if (!Number.isInteger(id) || id <= 0) {
    throw badRequest("unit_type_id debe ser un entero positivo.");
  }
  return id;
};

export const unidadesDelFiltro = async (unitTypeId) => listarUnidadesDelTipo(leerTipoDeUnidad(unitTypeId));
