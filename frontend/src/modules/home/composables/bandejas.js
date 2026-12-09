/* «BANDEJAS» (/home/bandejas, D-55) — funciones puras, sin Vue.
 *
 * La página reúne lo que una persona inicia cuando quiere: una tarjeta «Encargo» y una por cada
 * proceso permanente. Cada tarjeta abre su bandeja, con lo recibido y lo enviado.
 *
 * AQUÍ NO SE DECIDE NADA DEL REPARTO. Qué bandejas tiene la persona, cuál es la de los encargos, qué
 * procesos carga cada una y cuánto de lo recibido espera por ella lo dice el menú del servidor
 * (`bandejas`, backend/services/users/UserMenuService.js). El cliente no conoce el nombre ni el slug
 * de ningún proceso: la bandeja de los encargos llega marcada con `encargo`. */

import { columnaDe, repartirEnColumnas } from './tableroMisProcesos.js';

/* La imagen de cada tarjeta: la de los encargos y la de un proceso (claves de `ilustraciones/index.js`). */
const ILUSTRACION_DE_ENCARGO = 'encargo';
const ILUSTRACION_DE_PROCESO = 'procesos';

const TITULO_DE_ENCARGO = 'Encargo';

export const tituloDeLaBandeja = (bandeja = {}) => (bandeja.encargo ? TITULO_DE_ENCARGO : String(bandeja.nombre || ''));

/* Las tarjetas de menú de la página. La cifra de la esquina es lo recibido que espera por la persona:
   pide atención, así que va como `badge` (ámbar), y sin nada pendiente no sale. */
export const tarjetasDeBandejas = (bandejas = []) =>
  (Array.isArray(bandejas) ? bandejas : []).map((bandeja) => {
    const esperan = Number(bandeja.recibidos_pendientes || 0);
    const titulo = tituloDeLaBandeja(bandeja);
    const queEs = bandeja.encargo
      ? 'Lo que encargas a otra persona y lo que te encargan.'
      : `Lo que envías y lo que recibes de «${titulo}».`;
    const aviso = esperan === 1 ? ' 1 recibido espera por ti.' : (esperan > 1 ? ` ${esperan} recibidos esperan por ti.` : '');
    return {
      clave: String(bandeja.clave),
      titulo,
      descripcion: `${queEs}${aviso}`,
      ilustracion: bandeja.encargo ? ILUSTRACION_DE_ENCARGO : ILUSTRACION_DE_PROCESO,
      badge: esperan > 0 ? String(esperan) : '',
    };
  });

export const bandejaDeClave = (bandejas = [], clave = '') =>
  (Array.isArray(bandejas) ? bandejas : []).find((bandeja) => String(bandeja.clave) === String(clave)) || null;

/* Los procesos cuyo panel carga una bandeja, en la forma que espera `useProcessPanels`. */
export const procesosDeLaBandeja = (bandeja) =>
  (bandeja?.definiciones || []).map((definicion) => ({
    process_definition_id: Number(definicion.process_definition_id),
    name: definicion.nombre || '',
  }));

/* Lo recibido que espera por la persona, sumado: el aviso de la portada de Inicio. */
export const recibidosQueEsperan = (bandejas = []) =>
  (Array.isArray(bandejas) ? bandejas : []).reduce((total, bandeja) => total + Number(bandeja.recibidos_pendientes || 0), 0);

/* CREAR DESDE UNA BANDEJA. La de los encargos abre «Encargar» sin tarea de origen: el encargo libre.
   Cada acción lleva el contexto con el que se abre el formulario (`useGeneralTask`); de qué cuelga
   lo dice `sourceTaskId`, no un modo.
   La de un proceso permanente ofrece lo que el servidor dice que la persona puede emitir ahí
   (`crear`): cada opción es un vínculo de emisión múltiple en la tarea de una de sus unidades. Con
   varias unidades el rótulo dice desde cuál. */
export const accionesDeCrear = (bandeja) => {
  if (!bandeja) return [];
  if (bandeja.encargo) return [{ clave: 'encargo', rotulo: 'Encargar', contexto: {} }];
  const opciones = Array.isArray(bandeja.crear) ? bandeja.crear : [];
  const variasUnidades = new Set(opciones.map((opcion) => String(opcion.unit_id))).size > 1;
  return opciones.map((opcion) => ({
    clave: `${opcion.source_task_id}-${opcion.vinculo_id}`,
    rotulo: `Nuevo: ${opcion.nombre}${variasUnidades && opcion.unit_label ? ` · ${opcion.unit_label}` : ''}`,
    contexto: {
      sourceTaskId: opcion.source_task_id,
      unitId: opcion.unit_id,
      recorrido: opcion.recorrido,
      processDefinitionTemplateId: opcion.vinculo_id,
      templateName: opcion.nombre,
    },
  }));
};

/* ── LA BANDEJA DE UNA TARJETA (F36.P3.T5) ────────────────────────────────────────────────────────
 *
 * Cada entregable del panel llega marcado por el servidor (`relacionDelEntregable.js`,
 * `destinoDelEntregable`): `bandeja` (a cuál va, o null si es del tablero), `lado` (`enviado` si lo
 * creó la persona, `recibido` si lo creó otra), `encargo_origen` (`libre` o `tarea`) y
 * `espera_por_mi`. Aquí sólo se filtra y se reparte con eso. */

export const LADOS = Object.freeze([
  { clave: 'recibido', titulo: 'Recibidos', descripcion: 'Lo que otra persona te envió. La cifra es lo que ahora espera por ti.' },
  { clave: 'enviado', titulo: 'Enviados', descripcion: 'Lo que tú enviaste, y cómo va. La cifra es lo que sigue en curso.' },
]);

const LADO_POR_DEFECTO = 'recibido';
const esLado = (clave) => LADOS.some((lado) => lado.clave === clave);

export const entregablesDeLaBandeja = (entregables = [], clave = '') => (clave
  ? entregables.filter((entregable) => String(entregable.item?.bandeja || '') === String(clave))
  : []);

/* De dónde sale un encargo, que es el carril de la bandeja «Encargo»: libre, o de una tarea de otro
   proceso, con su nombre. La bandeja de un proceso permanente no tiene carriles: todo es de él. */
const ORIGEN_LIBRE = 'Encargos libres';
export const origenDelEncargo = (entregable = {}) => {
  if (entregable.item?.encargo_origen !== 'tarea') return ORIGEN_LIBRE;
  // El nombre del PROCESO, que es el que lleva la tarjeta; el del panel es el de la configuración
  // («línea · versión») y sólo queda de respaldo.
  const proceso = entregable.item?.process_name || entregable.processName;
  return proceso ? `De una tarea de «${proceso}»` : 'De una tarea';
};

/**
 * @param {Array<{key, item, task, processName}>} entregables  los de la bandeja
 * @param {object} opciones
 * @param {(item) => string} opciones.estadoDe   getDeliverableCardState
 * @param {string} opciones.lado                 'recibido' | 'enviado'
 * @param {boolean} opciones.porOrigen           carriles por origen (la bandeja «Encargo»)
 */
export const armarBandeja = (entregables = [], { estadoDe, lado = LADO_POR_DEFECTO, porOrigen = false } = {}) => {
  const anotados = entregables.map((entregable) => ({
    ...entregable,
    lado: esLado(entregable.item?.lado) ? entregable.item.lado : LADO_POR_DEFECTO,
    columna: columnaDe(entregable.item, estadoDe),
  }));
  const deLado = (clave) => anotados.filter((e) => e.lado === clave);
  return {
    // Lo recibido cuenta lo que espera por la persona (la cifra de la tarjeta); lo enviado, lo que
    // sigue en curso: de lo enviado casi nada espera por quien lo envió.
    cifras: {
      recibido: deLado('recibido').filter((e) => e.item.espera_por_mi).length,
      enviado: deLado('enviado').filter((e) => e.columna !== 'done').length,
    },
    totales: { recibido: deLado('recibido').length, enviado: deLado('enviado').length },
    ...repartirEnColumnas(deLado(lado), porOrigen ? origenDelEncargo : () => ''),
  };
};

/* El lado con el que se abre: el pedido por la URL si existe; si no, «Recibidos» cuando hay algo
   recibido o nada enviado, y «Enviados» cuando sólo hay enviados. */
export const ladoInicial = (pedido, totales = {}) => {
  if (esLado(pedido)) return pedido;
  return !totales.recibido && totales.enviado ? 'enviado' : LADO_POR_DEFECTO;
};
