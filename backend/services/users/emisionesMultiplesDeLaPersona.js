// LAS OBLIGACIONES DE EMISIÓN MÚLTIPLE DE UNA PERSONA EN EL TABLERO (D-48, F36.P2.T3): la parte del
// menú que dice qué obligaciones de «Mis procesos» admiten una entrega más, tengan cero o n.
//
// Una obligación de emisión múltiple y recorrido fijo es una emisión única que se entrega n veces:
// el lanzamiento crea la tarea y NINGÚN entregable, así que el panel —que pinta entregables— no
// tiene nada que enseñar hasta la primera entrega. Por eso viaja aquí, con su nombre, su proceso,
// su periodo y su plazo, y con cuántas entregas lleva.
//
// Es la hermana periódica de `crear` en una bandeja (`bandejasDeLaPersona.js`), con el mismo
// criterio de quién puede: sólo donde el menú dice que la línea alcanza a un puesto de la persona en
// la unidad de la tarea. Lo permanente no entra: tiene su bandeja (D-55).
import { getEmisionesMultiplesPeriodicas } from "./UserWorkspaceRepository.js";

const fecha = (valor) => {
  if (!valor) return null;
  if (valor instanceof Date) return valor.toISOString().slice(0, 10);
  return String(valor).slice(0, 10);
};

/**
 * Pura: filtra y da forma a lo que ya se leyó.
 *
 * @param {object} datos
 * @param {Array} datos.procesosDelMenu  los procesos que el menú reparte a la persona
 * @param {Array} datos.emisiones        filas de `getEmisionesMultiplesPeriodicas`
 */
export const armarEmisionesMultiples = ({ procesosDelMenu = [], emisiones = [] }) => {
  const alcanzados = new Set(
    procesosDelMenu
      .filter((proceso) => !proceso.permanente && proceso.access_source === "process")
      .map((proceso) => `${Number(proceso.process_definition_id)}:${Number(proceso.unit_id)}`)
  );
  return emisiones
    .filter((fila) => alcanzados.has(`${Number(fila.process_definition_id)}:${Number(fila.unit_id)}`))
    .map((fila) => ({
      source_task_id: Number(fila.source_task_id),
      vinculo_id: Number(fila.vinculo_id),
      nombre: fila.nombre || fila.process_name || "",
      process_id: Number(fila.process_id),
      process_name: fila.process_name || "",
      process_definition_id: Number(fila.process_definition_id),
      unit_id: Number(fila.unit_id),
      unit_label: fila.unit_label || null,
      term_name: fila.term_name || null,
      start_date: fecha(fila.start_date),
      end_date: fecha(fila.end_date),
      entregas: Number(fila.entregas || 0),
    }));
};

/** `units` es la proyección del menú (unidad › cargo › proceso), como en `buildBandejas`. */
export const buildEmisionesMultiples = async (pool, personId, { units = [] } = {}) => {
  const procesosDelMenu = units.flatMap((unit) => (unit.cargos || []).flatMap((cargo) => cargo.processes || []));
  const hayPeriodicos = procesosDelMenu.some((proceso) => !proceso.permanente && proceso.access_source === "process");
  const emisiones = hayPeriodicos ? await getEmisionesMultiplesPeriodicas(pool, personId) : [];
  return armarEmisionesMultiples({ procesosDelMenu, emisiones });
};
