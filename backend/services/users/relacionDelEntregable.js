// POR QUÉ ESTE ENTREGABLE ES DE ESTA PERSONA — la primera división de «Mis procesos».
//
// Reparte por la relación de la persona con el entregable, y la relación sale del RECORRIDO del
// vínculo y de quién lo creó (D-48, D-54). La emisión —cuántas veces se entrega— no decide esto:
//
//   obligacion        recorrido `fijo`: lo que el proceso pide por el cargo, una vez o n veces en el
//                     periodo. Da igual quién creó la fila: una entrega múltiple la crea a mano
//                     quien entrega, y sigue siendo la misma obligación repetida.
//   encargo_enviado   recorrido `libre` creado a mano (`user_added`) por esta persona: la extensión
//                     de una tarea que envió a otra
//   encargo_recibido  recorrido `libre` creado a mano por otra persona
//
// Un recorrido `libre` que creó el lanzamiento (`process_defined`) es una obligación: el gestor lo
// configuró así (D-54). Una plantilla personal llega sin vínculo y la vista la da como `libre`.
//
// ⚠️ HASTA F36.P2.T1 SE MIRABA SÓLO `origin_kind`, y `GeneralTaskService` graba como `user_added`
// tanto la réplica como el envío: una réplica de recorrido fijo salía en «Encargos enviados» (medido
// en F25.P10.T1).
// Lo permanente (memorandos, sesiones) no se decide aquí: no va al tablero (F36.P3.T3).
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
  const esEncargo = item?.recorrido === "libre" && item?.origin_kind === "user_added";
  if (!esEncargo) return RELACIONES.OBLIGACION;
  return mismoId(item.created_by_person_id, personId) ? RELACIONES.ENCARGO_ENVIADO : RELACIONES.ENCARGO_RECIBIDO;
};
