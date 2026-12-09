// QUIÉN PUEDE DEVOLVER Y RECHAZAR UNA ENTREGA (D-56, F36.P5.T11).
//
// Devolver reabre el paso N−1, así que sólo tiene sentido con N ≥ 2: devolver en el paso 1 era una
// vuelta sobre sí mismo, y rechazar allí dejaba anular un encargo a quien lo recibe. La regla es:
// tienes el turno VIGENTE de un paso de entrega de orden mayor que 1, y ese turno sigue abierto
// (pendiente o en curso).
//
// La regla vive AQUÍ y en ningún otro sitio. La leen dos:
//   · el panel del usuario (`user_controler.panel.js`), que la manda en `actions.can_return` y
//     `actions.can_reject` con cada entregable; la pantalla lee esas dos claves y no deduce nada;
//   · `assertFillActionAllowed` (`FillRequestWorkflowService.js`), que responde 403 a devolver o
//     rechazar cuando no se cumple, aunque se pida por API.
//
// Hasta esta tarea la regla estaba escrita DOS veces en pantalla, y por la clase de resolutor del
// paso (`RESOLUTORES_DE_REVISION`), no por su orden: en un encargo todo el que entrega es
// `specific_person`, también el del paso 1, así que a él le salían los dos botones. Y el servidor no
// la tenía: `can_reject = order > 1` existió y se retiró en octubre sin sustituirla.
//
// ⚠️ EL TURNO MANUAL SIN PERSONA conserva lo que hacía: lo opera cualquiera que lo vea (es el
// «auto-reclamo» del guard de propiedad). Qué debe pasar con él está pendiente del dueño (D-56,
// Consecuencias); esta regla sólo le añade la condición del orden.
import { ESTADO_RECORRIDO } from "./DocumentWorkflowCatalog.js";

const ESTADOS_ABIERTOS = new Set([ESTADO_RECORRIDO.PENDIENTE, ESTADO_RECORRIDO.EN_PROGRESO]);

// El primer paso entrega; los siguientes revisan lo entregado.
export const esPasoDeRevision = (stepOrder) => Number(stepOrder) > 1;

/**
 * ¿Puede esta persona devolver o rechazar este turno de entrega?
 *
 * @param {object} turno  el turno, con las claves que emiten el panel y `getFillRequestContext`:
 *                        `step_order`, `estado`, `assigned_person_id`, `is_manual`.
 * @param {number} userId quien pregunta.
 * @param {number|null} pasoActual el paso en que está el recorrido; si se da, el turno tiene que
 *                        ser de ese paso (el vigente). Los turnos de pasos posteriores existen
 *                        desde que se abre el recorrido.
 */
export const puedeDevolverORechazar = ({ turno, userId, pasoActual = null }) => {
  if (!turno) return false;
  const orden = Number(turno.step_order || 0);
  if (!esPasoDeRevision(orden)) return false;
  if (Number(pasoActual) > 0 && orden !== Number(pasoActual)) return false;
  if (!ESTADOS_ABIERTOS.has(String(turno.estado || "").trim().toLowerCase())) return false;
  const asignado = Number(turno.assigned_person_id || 0);
  if (asignado > 0) return asignado === Number(userId);
  return Boolean(turno.is_manual);
};

// Para el panel: el recorrido entero (`{ paso_actual, pasos }`) y la persona. Basta con que uno de
// los turnos del paso vigente sea suyo.
export const puedeDevolverORechazarEnElRecorrido = ({ recorrido, userId }) => {
  const pasoActual = Number(recorrido?.paso_actual || 0);
  if (!pasoActual) return false;
  return (recorrido?.pasos || []).some((paso) => !paso?.responded_at
    && puedeDevolverORechazar({ turno: paso, userId, pasoActual }));
};
