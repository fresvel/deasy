// LAS BANDEJAS DE UNA PERSONA (/home/bandejas, D-55, F36.P3.T4): la parte del menú que dice qué
// tarjetas tiene en «Bandejas», qué carga cada una, cuánto de lo recibido espera por ella y qué
// puede crear.
//
// Hay una bandeja «Encargo» —la del proceso que aloja los encargos libres, marcada con `encargo`
// para que el cliente no tenga que reconocerla por nombre ni por slug— y una por cada proceso
// permanente al que la persona tiene acceso: porque una línea suya la alcanza (lo dice el menú) o
// porque ya participa en algo de él.
//
// A QUÉ BANDEJA VA CADA ENTREGABLE NO SE DECIDE AQUÍ: lo decide `destinoDelEntregable`, la misma
// función que marca cada entregable del panel. Aquí sólo se agrupa.
import { getActiveGeneralDefinition, getProcessOfDefinition } from "../tasks/GeneralTaskService.js";
import { claveDeAlcance, dondeLaLineaAlcanza, procesosDelMenu as procesosDe } from "./alcanceDeLaPersona.js";
import {
  BANDEJA_DE_ENCARGOS,
  LADOS,
  claveDeBandejaDeProceso,
  destinoDelEntregable,
} from "./relacionDelEntregable.js";
import {
  getEmisionesPosiblesEnPermanentes,
  getUserAccessibleTasksForDefinition,
} from "./UserWorkspaceRepository.js";

/**
 * El proceso que aloja los encargos libres, por el mismo camino por el que se crean: la
 * configuración activa del proceso general. Sin ella no hay dónde encargar y no hay bandeja.
 */
export const getProcesoDeEncargosId = async (pool) => {
  const definitionId = await getActiveGeneralDefinition(pool);
  if (!definitionId) return null;
  const processId = await getProcessOfDefinition(pool, definitionId);
  return processId ? Number(processId) : null;
};

const nueva = ({ clave, encargo, nombre = null, processId = null }) => ({
  clave,
  encargo,
  nombre,
  process_id: processId,
  definiciones: [],
  recibidos_pendientes: 0,
  crear: [],
});

const anotarDefinicion = (bandeja, definitionId, nombre) => {
  const id = Number(definitionId);
  if (id && !bandeja.definiciones.some((d) => d.edicion_de_proceso_id === id)) {
    bandeja.definiciones.push({ edicion_de_proceso_id: id, nombre: nombre || "" });
  }
};

/**
 * Pura: agrupa lo que ya se leyó.
 *
 * @param {object} datos
 * @param {Array}  datos.entregables       filas de `getEntregablesParaBandejas`
 * @param {Array}  datos.procesosDelMenu   los procesos que el menú reparte a la persona, con `permanente`
 * @param {Array}  datos.emisiones         filas de `getEmisionesPosiblesEnPermanentes`
 * @param {number|null} datos.procesoDeEncargosId
 * @param {number} datos.personId
 */
export const armarBandejas = ({ entregables = [], procesosDelMenu = [], emisiones = [], procesoDeEncargosId = null, personId }) => {
  const porClave = new Map();
  const bandejaDeProceso = (processId, nombre) => {
    const clave = claveDeBandejaDeProceso(processId);
    if (!porClave.has(clave)) porClave.set(clave, nueva({ clave, encargo: false, nombre, processId: Number(processId) }));
    return porClave.get(clave);
  };
  const esElDeEncargos = (processId) => procesoDeEncargosId !== null && Number(processId) === Number(procesoDeEncargosId);

  // «Encargo» existe siempre que haya dónde encargar, tenga o no algo dentro.
  const deEncargos = nueva({ clave: BANDEJA_DE_ENCARGOS, encargo: true });

  // Lo que el menú reparte: los permanentes que alcanzan a un puesto de la persona.
  const permanentes = procesosDelMenu.filter((proceso) => proceso.permanente);
  const alcanzados = dondeLaLineaAlcanza(permanentes);
  permanentes.forEach((proceso) => {
    if (esElDeEncargos(proceso.id)) return;
    anotarDefinicion(bandejaDeProceso(proceso.id, proceso.name), proceso.edicion_de_proceso_id, proceso.name);
  });

  // Lo que ya tiene entre manos.
  entregables.forEach((fila) => {
    const destino = destinoDelEntregable(fila, personId);
    if (!destino.bandeja) return;
    const bandeja = destino.bandeja === BANDEJA_DE_ENCARGOS ? deEncargos : bandejaDeProceso(fila.process_id, fila.process_name);
    anotarDefinicion(bandeja, fila.edicion_de_proceso_id, fila.process_name);
    if (destino.lado === LADOS.RECIBIDO && fila.espera_por_mi) bandeja.recibidos_pendientes += 1;
  });

  // Lo que puede emitir: sólo donde el menú dice que la línea alcanza a su puesto en esa unidad.
  emisiones.forEach((fila) => {
    if (esElDeEncargos(fila.process_id)) return;
    if (!alcanzados.has(claveDeAlcance(fila.edicion_de_proceso_id, fila.unit_id))) return;
    const bandeja = porClave.get(claveDeBandejaDeProceso(fila.process_id));
    if (!bandeja) return;
    bandeja.crear.push({
      source_task_id: Number(fila.source_task_id),
      unit_id: Number(fila.unit_id),
      unit_label: fila.unit_label || null,
      vinculo_id: Number(fila.vinculo_id),
      recorrido: fila.recorrido,
      nombre: fila.nombre || bandeja.nombre,
    });
  });

  const deProcesos = Array.from(porClave.values()).sort((a, b) => String(a.nombre).localeCompare(String(b.nombre)));
  return procesoDeEncargosId === null ? deProcesos : [deEncargos, ...deProcesos];
};

/**
 * LAS CONFIGURACIONES QUE CARGA EL TABLERO POR SUS ENTREGABLES (`con_entregables`, F36.P3.T3, D-60):
 * las que tienen al menos un entregable de la persona que puede ir al tablero, sea del ciclo que sea
 * (F42.P2.T1). Puede ir todo lo que no envió ella —lo de una tarea suya, lo que recibió— y, de lo que
 * envió, lo que ahora espera por ella. Una configuración en la que sólo tiene lo que envió y espera a
 * otros no entra: eso se sigue en el «Enviados» de su menú. Qué tarjeta entra y en qué columna lo
 * decide el cliente (`lugarEnElTablero`), que sabe de quién es el turno. Pura; que el panel de cada
 * una abra lo comprueba quien llama.
 */
export const configuracionesDelTablero = ({ entregables = [], personId }) => {
  const porDefinicion = new Map();
  entregables.forEach((fila) => {
    const destino = destinoDelEntregable(fila, personId);
    if (destino.lado === LADOS.ENVIADO && !fila.espera_por_mi) return;
    const id = Number(fila.edicion_de_proceso_id);
    if (!porDefinicion.has(id)) {
      porDefinicion.set(id, {
        edicion_de_proceso_id: fila.edicion_de_proceso_id,
        process_id: fila.process_id,
        name: fila.process_name,
        slug: fila.process_slug,
      });
    }
  });
  return Array.from(porDefinicion.values());
};
/**
 * «ENTREGAS PENDIENTES» DE INICIO (D-57, F36.P9.T2): los entregables DEL TABLERO de «Mis procesos»
 * en los que le toca entregar a la persona, que es adonde lleva el aviso. Lo de las bandejas tiene su
 * aviso («Recibidos en bandejas») y lo que espera su firma, el suyo. Hasta D-57 la cifra salía del
 * centro documental, que contaba turnos de todos los procesos; el centro es ahora el archivo de lo
 * cerrado. Pura: cuenta lo que ya se leyó.
 */
export const entregasPendientesDelTablero = ({ entregables = [], personId }) =>
  entregables.filter((fila) =>
    Boolean(fila.te_toca_entregar) && !destinoDelEntregable(fila, personId).bandeja
  ).length;

/**
 * Las bandejas de la persona, ya armadas. `units` es la proyección del menú (unidad › cargo ›
 * proceso): de ahí salen los permanentes que una línea reparte a sus puestos. Los entregables y el
 * proceso de los encargos los lee el menú una vez y los comparte con `con_entregables`.
 */
export const buildBandejas = async (pool, personId, { units = [], entregables = [], procesoDeEncargosId = null } = {}) => {
  const procesosDelMenu = procesosDe(units);
  const emisiones = procesosDelMenu.some((proceso) => proceso.permanente)
    ? await getEmisionesPosiblesEnPermanentes(pool, personId)
    : [];
  const bandejas = armarBandejas({ entregables, procesosDelMenu, emisiones, procesoDeEncargosId, personId });

  // Cada bandeja carga el panel de sus configuraciones, y el panel exige ver una tarea o que la
  // línea alcance a un puesto. Lo segundo ya lo dijo el menú; lo primero se pregunta con la función
  // del panel, como hace `con_entregables`, para no anunciar un panel que responde 404.
  const delMenu = new Set(procesosDelMenu.map((proceso) => Number(proceso.edicion_de_proceso_id)));
  await Promise.all(bandejas.map(async (bandeja) => {
    const abren = await Promise.all(bandeja.definiciones.map(async ({ edicion_de_proceso_id: definitionId }) =>
      delMenu.has(definitionId)
      || (await getUserAccessibleTasksForDefinition(pool, personId, definitionId)).length > 0));
    bandeja.definiciones = bandeja.definiciones.filter((_, indice) => abren[indice]);
  }));
  return bandejas;
};
