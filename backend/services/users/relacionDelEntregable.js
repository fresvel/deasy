// POR QUÉ ESTE ENTREGABLE ES DE ESTA PERSONA — la primera división de «Mis procesos».
//
// La pantalla no reparte por modo de emisión (single, replicated, routed): eso es configuración de
// la plantilla y a quien trabaja sólo le cambia qué botón ve. Reparte por la relación de la persona
// con el entregable, que el modelo ya distingue con `task_items.origin_kind`:
//
//   obligacion        lo crea el proceso para un puesto (`process_defined`): te toca por tu cargo
//   encargo_enviado   lo creaste tú a mano (`user_added`): lo pediste, y otros lo hacen
//   encargo_recibido  lo creó otra persona a mano y te alcanza a ti
//
// La base ya llama «encargo» a `user_added` (ck_task_items_plantilla_personal_solo_en_encargo).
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
  if (item?.origin_kind !== "user_added") return RELACIONES.OBLIGACION;
  return mismoId(item.created_by_person_id, personId) ? RELACIONES.ENCARGO_ENVIADO : RELACIONES.ENCARGO_RECIBIDO;
};
