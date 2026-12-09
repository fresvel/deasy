/* LAS OBLIGACIONES DE EMISIÓN MÚLTIPLE DEL TABLERO (D-48, F36.P2.T3) — funciones puras, sin Vue.
 *
 * Una obligación de emisión múltiple y recorrido fijo es una emisión única que se entrega n veces
 * (el coordinador que envía un requerimiento por docente). Al lanzarse no crea ningún entregable,
 * así que el tablero —que pinta entregables— no tendría nada que enseñar: la obligación llega por el
 * menú (`emisiones_multiples`, backend/services/users/emisionesMultiplesDeLaPersona.js), tenga cero
 * o n entregas, y aquí sólo se le da forma de fila.
 *
 * AQUÍ NO SE DECIDE QUIÉN PUEDE EMITIR NI QUÉ: lo dice el servidor. Cada entrega ya hecha sigue
 * siendo su tarjeta de siempre, con la marca y el «n de m». */

const ILUSTRACION = 'una-de-varias';

/* 'AAAA-MM-DD' → 'DD/MM/AAAA', sin pasar por `Date`: una fecha sin hora no tiene zona. */
export const fechaCorta = (iso = '') => {
  const partes = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
  return partes ? `${partes[3]}/${partes[2]}/${partes[1]}` : '';
};

/* El plazo de la obligación: su periodo y hasta cuándo. */
export const plazoDe = (emision = {}) => {
  const hasta = fechaCorta(emision.end_date);
  return [emision.term_name || '', hasta ? `hasta el ${hasta}` : 'sin fecha de fin'].filter(Boolean).join(' · ');
};

const cuentaDe = (entregas) => {
  if (!entregas) return 'Sin entregas';
  return entregas === 1 ? '1 entrega' : `${entregas} entregas`;
};

/**
 * Las filas que pinta `ObligacionesMultiples.vue`. `contexto` es con lo que se abre el formulario
 * (`useGeneralTask`): la tarea de la obligación y su vínculo, de recorrido `fijo`, así que no pide
 * plantilla, destinatario ni recorrido.
 */
export const filasDeObligaciones = (emisiones = []) =>
  (Array.isArray(emisiones) ? emisiones : []).map((emision) => {
    const entregas = Number(emision.entregas || 0);
    return {
      clave: `${emision.source_task_id}-${emision.vinculo_id}`,
      ilustracion: ILUSTRACION,
      nombre: String(emision.nombre || emision.process_name || ''),
      detalle: [emision.process_name, emision.unit_label, plazoDe(emision)].filter(Boolean).join(' · '),
      cuenta: cuentaDe(entregas),
      sinEntregas: entregas === 0,
      contexto: {
        sourceTaskId: emision.source_task_id,
        unitId: emision.unit_id,
        recorrido: 'fijo',
        processDefinitionTemplateId: emision.vinculo_id,
        templateName: String(emision.nombre || ''),
      },
    };
  });

/* Las que aún no tienen ninguna entrega: el aviso de la portada de Inicio. */
export const obligacionesSinEntregas = (emisiones = []) =>
  (Array.isArray(emisiones) ? emisiones : []).filter((emision) => Number(emision.entregas || 0) === 0).length;
