/* EL TABLERO DE «MIS PROCESOS» (2026-12-04) — funciones puras, sin Vue.
 *
 * La pantalla ya no navega por unidad › cargo › proceso. Un cargo es simbólico y se combina: la misma
 * persona puede ser coordinadora de dos carreras y docente en las dos, y con pestañas tenía que abrir
 * seis para saber qué le tocaba. Ahora todo va en un tablero:
 *
 *   - el tablero es de lo PERIÓDICO (D-55, F36.P3.T3): lo que tiene periodo y termina. Lo de un proceso
 *     permanente y todo encargo van a «Bandejas» (bandejas.js). Qué es de cada sitio lo marca el
 *     servidor en cada entregable (`item.bandeja`, backend/services/users/relacionDelEntregable.js),
 *     y aquí sólo se aparta lo marcado. Las tres pestañas de relación que hubo arriba (Obligaciones,
 *     Encargos recibidos, Encargos enviados) se fueron con los encargos: lo que queda es obligación;
 *   - las COLUMNAS son lo que toca hacer, y salen de `getDeliverableCardState`, la misma cascada que
 *     colorea la tarjeta: una sola decisión de negocio, no una segunda copia;
 *   - unidad y cargo son FILTROS independientes y, si se pide, CARRILES; nunca un nivel dentro de otro.
 *
 * No hay arrastrar y soltar: el estado lo cambian las acciones de la tarjeta, que tienen reglas en el
 * servidor. Mover una tarjeta de columna haría creer que cambia algo. */

export const COLUMNAS = Object.freeze([
  { clave: 'start', titulo: 'Por iniciar', ilustracion: 'columna-start' },
  { clave: 'upload', titulo: 'Por entregar', ilustracion: 'columna-upload' },
  { clave: 'sign', titulo: 'En firma', ilustracion: 'columna-sign' },
  { clave: 'idle', titulo: 'En espera', ilustracion: 'columna-idle' },
  { clave: 'done', titulo: 'Terminado', ilustracion: 'columna-done' },
]);

export const CARRILES = Object.freeze([
  { clave: 'unidad', titulo: 'Por unidad' },
  { clave: 'cargo', titulo: 'Por cargo' },
  { clave: 'ninguno', titulo: 'Sin carriles' },
]);

const CLAVES_DE_COLUMNA = new Set(COLUMNAS.map((c) => c.clave));
const SIN_UNIDAD = 'Sin unidad';
const SIN_CARGO = 'Sin cargo';

/* LO QUE ES DEL TABLERO: lo que el servidor NO mandó a ninguna bandeja. Un panel periódico puede traer
   también el encargo que salió de una de sus tareas; ése es de la bandeja «Encargo». */
export const entregablesDelTableroPeriodico = (entregables = []) =>
  entregables.filter((entregable) => !entregable.item?.bandeja);

/* De dónde viene un entregable: la unidad y el cargo del puesto responsable. Si el entregable no
   tiene puesto (un encargo a una persona), cae a la unidad de origen que ya traía el panel. */
export const origenDe = (item = {}) => {
  const unidadId = item.responsible_unit_id ?? item.origin_unit_id ?? item.scope_unit_id ?? null;
  const unidad = item.responsible_unit_label || item.origin_unit_label || item.unit_label || SIN_UNIDAD;
  const cargo = item.responsible_cargo_name || SIN_CARGO;
  return { unidadId: unidadId === null ? '' : String(unidadId), unidad, cargo };
};

/* LAS TAREAS DE TODOS LOS PANELES, CADA ENTREGABLE CON LO QUE ES SUYO.
 *
 * El tablero carga un panel por configuración y los enseña juntos. Un entregable no trae escrito de
 * qué configuración ni de qué proceso es —eso lo sabe su panel—, y lo que no se le escribe aquí lo
 * rellena después el respaldo de `getDeliverableSubject`, que es «el primer panel cargado». Con dos
 * procesos en pantalla, el primero no es el del entregable.
 *
 * Ya pasó dos veces, y por eso los tres datos se escriben en el mismo sitio:
 *   - la CONFIGURACIÓN (2026-12-04): cinco acciones mandaban la del primer panel y el servidor
 *     respondía 404 «No se encontró el entregable solicitado»;
 *   - el PROCESO y la UNIDAD del hilo (F36.P1.T2): el chat de la tarjeta pedía el hilo del primer
 *     proceso, y a quien no tenía entregables en él le llegaba 403 «No tienes acceso operativo a este
 *     proceso» al abrir el chat de un entregable propio. (Y a quien sí los tenía, el hilo de otro
 *     proceso.) El hilo es de un proceso en una unidad, y la unidad es la de la TAREA.
 *
 *   - el NOMBRE DEL PROCESO y el ACCESO (F36.P6.T9): el detalle de una tarjeta de «Verificación P6T4»
 *     decía «Proceso: Informe de gestión docente», el del primer panel, y la pastilla «Acceso» de
 *     todas las tarjetas salía del primero. El nombre es el que el servidor manda en el entregable
 *     (`process_name`, el de la tarjeta); el de su panel sólo lo cubre si no viniera.
 *
 * A la tercera se quitó el respaldo entero: ya no existe «el panel seleccionado» (`useProcessPanels`
 * no lo expone) ni `getDeliverableSubject` admite respaldos. Si un entregable necesita otro dato de
 * su panel, se escribe aquí; lo que no esté escrito sale vacío, no de otro panel. */
export const tareasDeLosPaneles = (paneles = []) =>
  paneles.flatMap(({ definitionId, process, panel }) => {
    const definicion = panel?.definition || {};
    const processName = definicion.name || definicion.process_name || process?.name || '';
    const processId = Number(definicion.chat_context?.process_id || definicion.process_id || 0) || null;
    const nombreDelProceso = definicion.process_name || process?.process_name || '';
    const acceso = definicion.access_source || process?.access_source || '';
    return (panel?.tasks || []).map((task) => ({
      ...task,
      __processDefinitionId: definitionId,
      __processName: processName,
      items: (task.items || []).map((item) => ({
        ...item,
        process_definition_id: item.process_definition_id || definitionId,
        process_id: item.process_id || processId,
        scope_unit_id: item.scope_unit_id || task.scope_unit_id || null,
        process_label: item.process_label || item.process_name || nombreDelProceso,
        access_source: item.access_source || acceso,
      })),
    }));
  });

const ordenarPorNombre = (a, b) => a.nombre.localeCompare(b.nombre, 'es');

/* Las opciones de los filtros salen de lo que hay en el tablero, no del organigrama: un
   filtro que ofrece una unidad sin entregables sólo lleva a un tablero vacío. */
const opcionesDe = (entregables, clave) => {
  const vistas = new Map();
  entregables.forEach(({ origen }) => {
    const valor = clave === 'unidad' ? origen.unidad : origen.cargo;
    vistas.set(valor, (vistas.get(valor) || 0) + 1);
  });
  return Array.from(vistas, ([nombre, total]) => ({ valor: nombre, nombre, total })).sort(ordenarPorNombre);
};

/* LA COLUMNA DE UN ENTREGABLE: lo que toca hacer, que sale de `getDeliverableCardState`. */
export const columnaDe = (item, estadoDe) => {
  const estado = estadoDe(item);
  return CLAVES_DE_COLUMNA.has(estado) ? estado : 'idle';
};

/* COLUMNAS Y CARRILES de una lista de entregables ya anotados con su `columna`. Es lo que pinta
   `TableroDeEntregables`, y lo comparten el tablero de «Mis procesos» y las bandejas (bandejas.js):
   dos pantallas, una sola forma de repartir. `nombreDelCarril` dice en qué fila va cada uno; si
   devuelve vacío, no hay carriles. */
export const repartirEnColumnas = (anotados = [], nombreDelCarril = () => '') => {
  const porColumna = Object.fromEntries(COLUMNAS.map((c) => [c.clave, 0]));
  anotados.forEach((e) => { porColumna[e.columna] += 1; });

  const carrilesMap = new Map();
  anotados.forEach((e) => {
    const nombre = nombreDelCarril(e);
    if (!carrilesMap.has(nombre)) carrilesMap.set(nombre, []);
    carrilesMap.get(nombre).push(e);
  });
  const carriles = Array.from(carrilesMap, ([nombre, items]) => ({
    clave: nombre || 'todo',
    nombre,
    total: items.length,
    columnas: COLUMNAS.map((c) => ({ ...c, items: items.filter((e) => e.columna === c.clave) })),
  })).sort(ordenarPorNombre);

  return { porColumna, total: anotados.length, carriles };
};

/**
 * @param {Array<{key, item, task}>} entregables  los del panel, ya aplanados
 * @param {object} opciones
 * @param {(item) => string} opciones.estadoDe     getDeliverableCardState
 * @param {string[]} opciones.unidades            filtro; vacío = todas
 * @param {string[]} opciones.cargos              filtro; vacío = todos
 * @param {string} opciones.carriles              'unidad' | 'cargo' | 'ninguno'
 */
export const armarTablero = (entregables = [], {
  estadoDe,
  unidades = [],
  cargos = [],
  carriles = 'unidad',
} = {}) => {
  const anotados = entregables.map((entregable) => {
    return {
      ...entregable,
      columna: columnaDe(entregable.item, estadoDe),
      origen: origenDe(entregable.item),
    };
  });

  const opcionesUnidad = opcionesDe(anotados, 'unidad');
  const opcionesCargo = opcionesDe(anotados, 'cargo');

  const visibles = anotados.filter((e) =>
    (!unidades.length || unidades.includes(e.origen.unidad))
    && (!cargos.length || cargos.includes(e.origen.cargo))
  );

  const nombreDelCarril = (e) => {
    if (carriles === 'unidad') return e.origen.unidad;
    if (carriles === 'cargo') return e.origen.cargo;
    return '';
  };

  return {
    opcionesUnidad,
    opcionesCargo,
    ...repartirEnColumnas(visibles, nombreDelCarril),
  };
};

/* LOS PROCESOS CUYO PANEL CARGA EL TABLERO (F36.P3.T3, D-48): los que el menú reparte a los puestos de
   la persona más los que ya tienen entregables suyos (`con_entregables`), uno por configuración. Lo
   de un proceso permanente —memorandos, sesiones, el encargo libre— no va aquí: tiene su página. Qué
   es permanente lo dice el servidor (`permanente`, del tipo de periodo del proceso); aquí no se
   deduce de nada. `con_entregables` ya llega sin ellos. */
export const procesosDelTablero = (delMenu = [], conEntregables = []) => {
  const porDefinicion = new Map();
  [...delMenu, ...conEntregables].forEach((proceso) => {
    const clave = String(proceso?.process_definition_id || proceso?.id || '');
    if (clave && !proceso.permanente && !porDefinicion.has(clave)) porDefinicion.set(clave, proceso);
  });
  return Array.from(porDefinicion.values());
};
