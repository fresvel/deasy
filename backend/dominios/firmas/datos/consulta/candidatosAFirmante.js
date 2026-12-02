// A QUIÉN SE LE PUEDE PEDIR UNA FIRMA (F33.P2.T5, decisión 5 de D-25): el buscador MÍNIMO de
// personas. Vive en `consulta/` porque ninguna tabla es de `firmas`: `persons` y `emails` son de
// `identidad`, `position_assignments`, `unit_positions` y `cargos` también, y `units` de `organizacion`.
//
// POR QUÉ NO ES `GET /users`. Aquella ruta es el directorio de personas (`personas.leer`): devuelve la
// fila entera de `persons` más el documento de identidad. El Usuario pide firmas y Procesos elige a la
// persona concreta de una plantilla ad hoc, y ninguno de los dos lee fichas (D-25: «elegir a alguien no
// es leer su ficha»). Aquí sale SÓLO lo que hace falta para elegir: id, nombre, correo principal y lo
// que ocupa hoy (cargo y unidad). Ni documento, ni teléfono, ni dirección, ni estado de la cuenta.
//
// Tampoco se BUSCA por documento: si se pudiera, el buscador respondería «¿existe esta cédula?», que
// es justo el dato que no entrega.
//
// ⚠️ El `WHERE` lo compone esta función con nombres de columna fijos y `?`: ningún valor se interpola.
// Los `GROUP_CONCAT` los traduce el adaptador a `string_agg` (`config/postgres.js`).
import { getPostgresPool } from "../../../../config/postgres.js";

// Ver el porqué en `datos/lotes.js`: al primer uso, nunca al importar.
const pool = () => {
  const p = getPostgresPool();
  if (!p) throw new Error("La conexión a PostgreSQL no está disponible.");
  return p;
};

// `%` y `_` del texto tecleado son letras, no comodines: se escapan con la barra, que es el ESCAPE por
// defecto de `LIKE` en PostgreSQL.
const comoPatron = (texto) => `%${String(texto).replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

export const buscarCandidatosAFirmante = async ({ termino = "", unitTypeId = null, unitId = null, cargoId = null, ids = [], limite }) => {
  const condiciones = ["p.is_active = 1"];
  const params = [];

  if (ids.length) {
    condiciones.push(`p.id IN (${ids.map(() => "?").join(", ")})`);
    params.push(...ids);
  }
  if (termino) {
    const patron = comoPatron(termino);
    condiciones.push(
      `(p.first_name ILIKE ? OR p.last_name ILIKE ? OR (p.first_name || ' ' || p.last_name) ILIKE ?
        OR EXISTS (SELECT 1 FROM emails be WHERE be.person_id = p.id AND be.is_active = 1 AND be.direccion ILIKE ?))`
    );
    params.push(patron, patron, patron, patron);
  }
  if (unitTypeId) {
    condiciones.push("ut.id = ?");
    params.push(unitTypeId);
  }
  if (unitId) {
    condiciones.push("u.id = ?");
    params.push(unitId);
  }
  if (cargoId) {
    condiciones.push("c.id = ?");
    params.push(cargoId);
  }

  const [filas] = await pool().query(
    `SELECT
       p.id,
       p.first_name,
       p.last_name,
       em.direccion AS email,
       GROUP_CONCAT(DISTINCT c.name ORDER BY c.name SEPARATOR ' | ') AS cargo_name,
       GROUP_CONCAT(DISTINCT COALESCE(u.label, u.name) ORDER BY COALESCE(u.label, u.name) SEPARATOR ' | ') AS unit_name
     FROM persons p
     LEFT JOIN emails em
       ON em.person_id = p.id AND em.principal = 1 AND em.is_active = 1
     LEFT JOIN position_assignments pa
       ON pa.person_id = p.id
      AND pa.is_current = 1
     LEFT JOIN unit_positions up
       ON up.id = pa.position_id
      AND puesto_rige(up.id)
     LEFT JOIN units u
       ON u.id = up.unit_id
      AND unidad_rige(u.id)
     LEFT JOIN unit_types ut
       ON ut.id = u.unit_type_id
     LEFT JOIN cargos c
       ON c.id = up.cargo_id
      AND c.is_active = 1
     WHERE ${condiciones.join(" AND ")}
     GROUP BY p.id, p.first_name, p.last_name, em.direccion
     ORDER BY p.last_name ASC, p.first_name ASC, p.id ASC
     LIMIT ?`,
    [...params, limite]
  );
  return filas ?? [];
};
