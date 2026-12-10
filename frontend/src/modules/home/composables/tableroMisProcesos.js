/* EL TABLERO DE «MIS PROCESOS» (2026-12-04) — funciones puras, sin Vue.
 *
 * La pantalla ya no navega por unidad › cargo › proceso. Un cargo es simbólico y se combina: la misma
 * persona puede ser coordinadora de dos carreras y docente en las dos, y con pestañas tenía que abrir
 * seis para saber qué le tocaba. Ahora todo va en un tablero:
 *
 *   - el tablero tiene lo VIVO QUE ESPERA POR LA PERSONA, sea del ciclo que sea (D-60, F42.P2.T1): la
 *     obligación del periodo, la emisión de un permanente que le toca y el encargo que recibió. Qué
 *     entra y en qué columna lo decide `lugarEnElTablero`, más abajo. Lo que la persona mandó a
 *     otros no entra: lo encargado desde una obligación se sigue en su modal y lo enviado desde un
 *     menú, en su «Enviados»;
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

/* EL LUGAR DE UN ENTREGABLE EN EL TABLERO (D-60, F42.P2.T1). La columna sale del estado de la
   tarjeta (`columnaDe`); aquí se decide si entra y, en «En espera», por qué:

     · Por iniciar, Por entregar y En firma: lo que le toca a la persona AHORA. Entra siempre.
     · En espera, con su motivo:
         tuyo     el entregable es suyo (lo tiene a su cargo, o es un encargo que recibió) y ahora le
                  toca a otra persona;
         entrega  le llegará después: tiene un turno de entrega en un paso que aún no llega;
         firma    lo mismo, en un paso de firma.
       Lo que no es suyo y donde ya no le queda nada no entra: hizo su parte y lo sigue quien lo pidió.
     · Terminado: lo cerrado en los últimos `DIAS_EN_TERMINADO` días que era suyo o en lo que
       participó. Lo anterior está sólo en el centro documental (D-57).

   Lo que la persona ENVIÓ —un memorando suyo, un encargo que hizo— sólo entra cuando le toca
   hacer algo, también si revisa en un paso posterior: mientras espera a otros se sigue en el «Enviados» de su menú. El servidor lo marca
   con `lado: 'enviado'` (relacionDelEntregable.js). Devuelve `null` si no entra. */
export const DIAS_EN_TERMINADO = 14;
const MS_POR_DIA = 24 * 60 * 60 * 1000;

export const MOTIVOS_DE_ESPERA = Object.freeze({
  tuyo: 'Es tuyo: ahora le toca a otra persona',
  entrega: 'Te llega después, en un paso de entrega',
  firma: 'Te llega después, en un paso de firma',
});

const mismaPersona = (a, b) => a !== null && a !== undefined && b !== null && b !== undefined && String(a) === String(b);

export const lugarEnElTablero = (item = {}, columna = 'idle', { yo = null, ahora = Date.now() } = {}) => {
  const loEnvio = Boolean(item.bandeja) && item.lado === 'enviado';
  // Suyo es lo que debe: lo que tiene a su cargo (`assigned_person_id`) y el encargo que recibió. En
  // un encargo el responsable es quien lo pide; quien lo recibe figura en su recorrido.
  const recibioElEncargo = item.bandeja === 'encargo' && item.lado === 'recibido';
  const esSuyo = !loEnvio && (recibioElEncargo || mismaPersona(item.assigned_person_id, yo));
  const participacion = item.participation || {};
  if (columna === 'done') {
    if (loEnvio || !(esSuyo || participacion.has_past_fill || participacion.has_past_signature)) return null;
    const cerradoEl = Date.parse(item.document?.cerrado_el || item.cerrado_el || '');
    if (Number.isNaN(cerradoEl) || ahora - cerradoEl > DIAS_EN_TERMINADO * MS_POR_DIA) return null;
    return { columna, motivo: '' };
  }
  if (columna !== 'idle') return { columna, motivo: '' };
  // Lo enviado no espera aquí aunque vuelva a la persona en un paso posterior: se sigue en el
  // modal de la obligación de la que cuelga o en el «Enviados» de su menú, y entra cuando le toca.
  if (loEnvio) return null;
  let motivo = '';
  if (esSuyo) motivo = 'tuyo';
  else if (participacion.has_future_fill) motivo = 'entrega';
  else if (participacion.has_future_signature) motivo = 'firma';
  return motivo ? { columna, motivo: MOTIVOS_DE_ESPERA[motivo] } : null;
};

/* Los entregables que van al tablero, cada uno con su `columna` y su `motivo`. */
export const entregablesAlTablero = (entregables = [], { estadoDe, yo = null, ahora = Date.now() } = {}) =>
  entregables.flatMap((entregable) => {
    const lugar = lugarEnElTablero(entregable.item, columnaDe(entregable.item, estadoDe), { yo, ahora });
    return lugar ? [{ ...entregable, ...lugar }] : [];
  });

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
      __edicionDeProcesoId: definitionId,
      __processName: processName,
      items: (task.items || []).map((item) => ({
        ...item,
        edicion_de_proceso_id: item.edicion_de_proceso_id || definitionId,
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
      columna: entregable.columna || columnaDe(entregable.item, estadoDe),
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

/* LOS PROCESOS CUYO PANEL CARGA EL TABLERO (F36.P3.T3, D-48, D-60): los periódicos que el menú
   reparte a los puestos de la persona más los que ya tienen entregables suyos que pueden ir al
   tablero (`con_entregables`), uno por configuración. De lo que reparte el menú, un permanente no se
   carga: sin entregables suyos no tiene nada que enseñar, y lo que la persona puede crear en él está
   en su menú. Los de `con_entregables` se cargan todos, también los permanentes: qué configuraciones
   son lo dice el servidor (`configuracionesDelTablero`). */
export const procesosDelTablero = (delMenu = [], conEntregables = []) => {
  const porDefinicion = new Map();
  [...delMenu.filter((proceso) => !proceso?.permanente), ...conEntregables].forEach((proceso) => {
    const clave = String(proceso?.edicion_de_proceso_id || proceso?.id || '');
    if (clave && !porDefinicion.has(clave)) porDefinicion.set(clave, proceso);
  });
  return Array.from(porDefinicion.values());
};
