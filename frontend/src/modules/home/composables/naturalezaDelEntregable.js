/* LA CONDUCTA DE SU NATURALEZA, EN EL DETALLE (D-48, D-54, D-55; F36.P5.T8) — funciones puras, sin Vue.
 *
 * Un entregable es una de tres cosas, y el detalle enseña lo que cada una hace distinto:
 *
 *   multiple     una de varias entregas de la misma obligación (emisión múltiple, en el tablero):
 *                «n de m» y sus hermanas —las otras entregas de la misma tarea y vínculo que la
 *                persona ve—, cada una con su estado y su detalle a un clic.
 *   encargo      de dónde sale (libre o de una tarea, con la tarjeta de origen si está cargada),
 *                quién lo encargó y a quién.
 *   permanente   lo de un proceso permanente (memorando, oficio): quién lo envió y a quién —sin
 *                quien lo envía (F36.P10.T4)—, y su recorrido en una línea, quién elabora → quién firma.
 *
 * Una emisión única no lleva nada: es la tarjeta de siempre.
 *
 * NO SE DECIDE AQUÍ QUÉ ES CADA COSA. Lo marca el servidor (`relacionDelEntregable.js`,
 * `destinoDelEntregable`): `encargo_origen` sólo lo tiene un encargo; `bandeja` sin él, lo de un
 * proceso permanente; y la serie de una obligación de emisión múltiple (`serie_posicion`,
 * `serie_total`), que el servidor sólo manda con emisión múltiple y recorrido fijo (F36.P10.T1).
 *
 * Las hermanas salen de lo que el panel ya trajo, que está filtrado por participación: son las que la
 * persona puede ver. «n de m» lo cuenta el servidor sobre toda la serie, así que puede haber más
 * entregas que hermanas listadas. */

import { origenDelEncargo } from './bandejas.js';
import { ENCARGO_LIBRE, esEncargoLibre } from './encargoLibre.js';
import { COLUMNAS } from './tableroMisProcesos.js';

export const NATURALEZAS = Object.freeze({ MULTIPLE: 'multiple', ENCARGO: 'encargo', PERMANENTE: 'permanente' });

export const naturalezaDe = (item = {}) => {
  if (item?.encargo_origen) return NATURALEZAS.ENCARGO;
  if (item?.bandeja) return NATURALEZAS.PERMANENTE;
  if (Number(item?.serie_total) > 0) return NATURALEZAS.MULTIPLE;
  return null;
};

const mismoId = (a, b) => a !== null && a !== undefined && b !== null && b !== undefined && String(a) === String(b);
const unicos = (lista) => [...new Set(lista.filter(Boolean))];

const quienEs = (personaId, nombre, yo) => (mismoId(personaId, yo) ? 'Tú' : (nombre || 'Sin dato'));

// Quién elabora: los pasos de entrega, en orden. Es a quien se le envía. `sin` quita a una persona
// (la que envía, en el «Para» de un envío: F36.P10.T4).
const quienesElaboran = (item, yo, { sin = null } = {}) => {
  const pasos = item?.workflow?.pasos_entrega?.length
    ? item.workflow.pasos_entrega
    : (item?.workflow?.recorrido_entrega?.pasos || []);
  return unicos([...pasos]
    .filter((paso) => !mismoId(paso?.assigned_person_id, sin))
    .sort((a, b) => Number(a?.step_order || 0) - Number(b?.step_order || 0))
    .map((paso) => (mismoId(paso?.assigned_person_id, yo) ? 'Tú' : (paso?.display_label || paso?.assigned_person_name || ''))));
};

// Quién firma: los pasos de firma, en orden; «firma» y el firmante declarado o, si se resuelve al
// abrir el turno, el nombre del paso («Firma de la coordinación»).
const firmantesDe = (item) => [...(item?.workflow?.pasos_firma || [])]
  .sort((a, b) => Number(a?.step_order || 0) - Number(b?.step_order || 0));
const quienesFirman = (item) => unicos(firmantesDe(item)
  .map((paso) => (paso?.firmantes ? `firma ${paso.firmantes}` : (paso?.name || ''))));

/* «De · Para». En un ENVÍO (memorando, oficio) quien envía no está en su propio «Para» (F36.P10.T4):
   el recorrido sembrado empieza por él —elabora el paso 1— y el bloque decía «Para: Tú, Docente…».
   Si sin él no queda nadie que elabore, «Para» son los firmantes. En un encargo no se quita: ahí
   quien encarga suele ser un paso posterior (revisa lo que le entregan). */
const deYPara = (item, yo, { sinQuienEnvia = false } = {}) => {
  const para = quienesElaboran(item, yo, { sin: sinQuienEnvia ? item?.created_by_person_id : null });
  const firmantes = unicos(firmantesDe(item).map((paso) => paso?.firmantes || paso?.name || ''));
  let destino = 'Sin dato';
  if (para.length) destino = para.join(', ');
  else if (sinQuienEnvia && firmantes.length) destino = firmantes.join(', ');
  else if (item?.recorrido_por_trazar) destino = 'recorrido por trazar';
  return `De: ${quienEs(item?.created_by_person_id, item?.created_by_person_name, yo)} · Para: ${destino}`;
};

const lineaDelRecorrido = (item, yo) => {
  const elaboran = quienesElaboran(item, yo);
  const firman = quienesFirman(item);
  const elabora = `Elabora ${elaboran.length ? elaboran.join(', ') : 'quien lo reciba'}`;
  return firman.length ? [elabora, ...firman].join(' → ') : `${elabora} · sin firma`;
};

const columnaDeEstado = (estado) => COLUMNAS.find((columna) => columna.clave === estado) || null;

const nombreDeLaEntrega = (item, yo) => {
  const nombre = item?.template_artifact_name || `Entregable #${item?.id}`;
  return mismoId(item?.assigned_person_id, yo) || !item?.assigned_person_name ? nombre : `${nombre} · ${item.assigned_person_name}`;
};

const serieDe = (item) => `${Number(item?.serie_posicion)} de ${Number(item?.serie_total)}`;

/**
 * @param {object} item                 el entregable del panel (crudo, con `workflow`)
 * @param {object} opciones
 * @param {number|string} opciones.yo   la persona que mira
 * @param {Array<{key, item, task}>} opciones.entregables  los cargados (para hermanas y origen)
 * @param {(item) => string} opciones.estadoDe              getDeliverableCardState
 * @returns {null | { clave, titulo, filas: Array<{ clave, ilustracion, nombre, detalle, abrir, etiqueta }> }}
 */
export const naturalezaDelEntregable = (item, { yo = null, entregables = [], estadoDe = () => '' } = {}) => {
  const clave = naturalezaDe(item);
  if (!clave) return null;

  if (clave === NATURALEZAS.ENCARGO) {
    const origen = entregables.find((entregable) => mismoId(entregable.item?.id, item.source_task_item_id)) || null;
    return {
      clave,
      titulo: 'Encargo',
      filas: [{
        clave: 'origen',
        ilustracion: 'encargo',
        nombre: esEncargoLibre(item) ? ENCARGO_LIBRE : origenDelEncargo({ item }),
        detalle: deYPara(item, yo),
        abrir: origen,
        etiqueta: 'Abrir la tarjeta de la que sale',
      }],
    };
  }

  if (clave === NATURALEZAS.PERMANENTE) {
    return {
      clave,
      titulo: 'Envío y recorrido',
      filas: [{
        clave: 'envio',
        ilustracion: 'procesos',
        nombre: deYPara(item, yo, { sinQuienEnvia: true }),
        detalle: lineaDelRecorrido(item, yo),
        abrir: null,
        etiqueta: '',
      }],
    };
  }

  const hermanas = entregables
    .filter((entregable) => !mismoId(entregable.item?.id, item.id)
      && mismoId(entregable.item?.task_id, item.task_id)
      && mismoId(entregable.item?.vinculo_id, item.vinculo_id))
    .sort((a, b) => Number(a.item?.serie_posicion || 0) - Number(b.item?.serie_posicion || 0));
  return {
    clave,
    titulo: 'Una de varias entregas',
    filas: [
      {
        clave: 'serie',
        ilustracion: 'una-de-varias',
        nombre: `Entrega ${serieDe(item)} de la misma obligación`,
        detalle: hermanas.length
          ? `Las otras de «${item.process_name || 'esta obligación'}» que ves van debajo.`
          : `No ves otra entrega de «${item.process_name || 'esta obligación'}».`,
        abrir: null,
        etiqueta: '',
      },
      ...hermanas.map((hermana) => {
        const columna = columnaDeEstado(estadoDe(hermana.item));
        const nombre = nombreDeLaEntrega(hermana.item, yo);
        return {
          clave: `hermana-${hermana.item.id}`,
          ilustracion: columna?.ilustracion || 'una-de-varias',
          nombre,
          detalle: [serieDe(hermana.item), columna?.titulo].filter(Boolean).join(' · '),
          abrir: hermana,
          etiqueta: `Abrir «${nombre}»`,
        };
      }),
    ],
  };
};
