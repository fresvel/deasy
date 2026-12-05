// POR QUÉ ESTE ENTREGABLE ES DE ESTA PERSONA — la primera división de «Mis procesos».
//
// Reparte por la relación de la persona con el entregable, y la relación sale del MODO del vínculo y
// de quién lo creó (D-48, F25.P10.T7):
//
//   obligacion        `single` o `replicated`: lo que el proceso pide por el cargo, una vez o n veces
//                     en el periodo. Da igual quién creó la fila: una réplica la crea a mano quien
//                     entrega, y sigue siendo la misma obligación repetida.
//   encargo_enviado   `routed` creado a mano (`user_added`) por esta persona: la extensión de una
//                     tarea que envió a otra
//   encargo_recibido  `routed` creado a mano por otra persona
//
// Un `routed` que creó el proceso (`process_defined`) es una obligación: el gestor lo configuró así
// (caso raro, D-48). Una plantilla personal llega sin vínculo y la vista la da como `routed`.
//
// ⚠️ HASTA F25.P10.T7 SE MIRABA SÓLO `origin_kind`, y `GeneralTaskService` graba como `user_added`
// tanto la réplica como el envío: un replicated salía en «Encargos enviados» (medido en F25.P10.T1).
// Lo permanente (memorandos, sesiones) no se decide aquí: no va al tablero (F25.P10.T8).
//
// ⚠️ NO SE MIRA `assigned_person_id`. En un encargo esa columna es la del DUEÑO, que es quien lo crea
// (medido el 2026-12-04 en la pila D: los cuatro encargos de prueba tenían assigned = created_by), y
// quien lo recibe va en el recorrido de entrega. La primera versión lo usaba para decidir «recibido»
// y los dos encargos que la persona había enviado salieron como recibidos.
export const RELACIONES = Object.freeze({
  OBLIGACION: "obligacion",
  ENCARGO_RECIBIDO: "encargo_recibido",
  ENCARGO_ENVIADO: "encargo_enviado",
});

const mismoId = (a, b) => a !== null && a !== undefined && b !== null && b !== undefined && String(a) === String(b);

export const relacionDelEntregable = (item, personId) => {
  const esEncargo = item?.item_mode === "routed" && item?.origin_kind === "user_added";
  if (!esEncargo) return RELACIONES.OBLIGACION;
  return mismoId(item.created_by_person_id, personId) ? RELACIONES.ENCARGO_ENVIADO : RELACIONES.ENCARGO_RECIBIDO;
};
