// LA PUERTA PARA ENCARGAR DE UN PUESTO (D-59, F40.P6.T2).
//
// El Proceso por defecto es la puerta: un vínculo sin plantilla, de emisión única y recorrido libre.
// Cada puesto tiene su entregable de puerta, anclado a él como cualquier entregable, así que sigue al
// puesto en el relevo. De él cuelgan los encargos que no salen de una tarea propia.
//
// NO SE SIEMBRA AL INSTALAR: se crea la primera vez que se pide, lanzando el Proceso por defecto
// sólo para ese puesto. Así alcanza también a los puestos creados después del bootstrap —que ningún
// lanzamiento habría cubierto— y la instalación no nace con un entregable por puesto sin usar. Lanzar
// es idempotente: si el puesto ya tiene su puerta, no se crea otra (`uq_task_items_defined_target`).
import { launchDefinitionInTerm, periodoDelLanzamiento } from "./launch.js";

const SLUG_DE_LA_PUERTA = "default";

export const asegurarPuertaDelPuesto = async (connection, positionId) => {
  const [versiones] = await connection.query(
    `SELECT pdv.id, v.id AS vinculo_id
       FROM ediciones_de_proceso pdv
       JOIN lineas lin ON lin.id = pdv.linea_id
       JOIN processes p ON p.id = lin.process_id
       JOIN vinculos v ON v.edicion_de_proceso_id = pdv.id AND v.edicion_id IS NULL
      WHERE p.slug = ? AND pdv.status = 'active'
      ORDER BY pdv.id DESC
      LIMIT 1`,
    [SLUG_DE_LA_PUERTA]
  );
  const version = versiones?.[0];
  if (!version) return null;

  const buscar = async () => {
    const [filas] = await connection.query(
      `SELECT id FROM task_items WHERE vinculo_id = ? AND responsible_position_id = ? LIMIT 1`,
      [version.vinculo_id, positionId]
    );
    return filas?.[0] ? Number(filas[0].id) : null;
  };

  const existente = await buscar();
  if (existente) return existente;

  const term = await periodoDelLanzamiento(connection, { edicionDeProcesoId: Number(version.id), termId: null });
  await launchDefinitionInTerm(connection, {
    definition: { id: Number(version.id), status: "active" },
    term,
    runMode: "manual",
    reason: "La puerta para encargar de un puesto",
    soloPuestos: [Number(positionId)],
  });
  return buscar();
};
