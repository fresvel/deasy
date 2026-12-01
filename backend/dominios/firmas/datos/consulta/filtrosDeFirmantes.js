// LOS CATÁLOGOS CON LOS QUE SE ELIGE A UN FIRMANTE, y viven en `consulta/` porque ninguno es de
// `firmas`: `unit_types` y `units` son de `organizacion`, `cargos` de `identidad`. Sólo se leen.
//
// POR QUÉ EXISTEN (F32.P1.T2). El multifirmador los leía por `/admin/sql/:tabla`, que devuelve la
// fila entera y es la API de administración. Al cerrar esa API al usuario (F32.P1.T3) el filtro se
// habría quedado vacío. Aquí van SÓLO las columnas que el desplegable pinta: el id y el nombre (más
// la etiqueta corta de la unidad, que `FirmarPdf` prefiere al nombre cuando existe).
//
// Sin filtrar por `is_active` a propósito: la lista que servía el admin tampoco lo hacía, y quitar
// un tipo o un cargo inactivo dejaría sin forma de encontrar a quien todavía lo tiene asignado.
import { getPostgresPool } from "../../../../config/postgres.js";

// Ver el porqué en `datos/lotes.js`: al primer uso, nunca al importar.
const pool = () => {
  const p = getPostgresPool();
  if (!p) throw new Error("La conexión a PostgreSQL no está disponible.");
  return p;
};

export const listarTiposDeUnidad = async () => {
  const [rows] = await pool().query(
    `SELECT ut.id, ut.name
     FROM unit_types ut
     ORDER BY ut.name ASC, ut.id ASC`
  );
  return rows || [];
};

export const listarCargos = async () => {
  const [rows] = await pool().query(
    `SELECT c.id, c.name
     FROM cargos c
     ORDER BY c.name ASC, c.id ASC`
  );
  return rows || [];
};

export const listarUnidadesDelTipo = async (unitTypeId) => {
  const [rows] = await pool().query(
    `SELECT u.id, u.name, u.label
     FROM units u
     WHERE u.unit_type_id = ?
     ORDER BY u.name ASC, u.id ASC`,
    [Number(unitTypeId)]
  );
  return rows || [];
};
