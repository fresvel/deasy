// LA UNIDAD DESDE LA QUE SE RESUELVE UN RECORRIDO, escrita una vez para la entrega y la firma.
//
// «Por cargo en la misma unidad» y «la jefatura N niveles arriba» necesitan un punto de partida, y
// es, por este orden: la unidad de destino del entregable, la del puesto responsable, la de la
// tarea. Estaba escrita dos veces —`generation/queries.js` y `DocumentSignatureWorkflowService`— y
// a la de la firma le faltaba `target_unit_id`, que entró en la de la entrega con la unidad de
// destino: con destino distinto del puesto, la entrega y la firma del MISMO entregable partían de
// unidades distintas (F25.P9.T11).
//
// Es un fragmento y no una consulta: lo comparten dos SELECT que proyectan cosas distintas. Exige
// los alias `ti` (task_items), `up_item` (unit_positions del puesto responsable) y `t` (tasks).
export const UNIDAD_DE_PARTIDA_SQL = "COALESCE(ti.target_unit_id, up_item.unit_id, t.scope_unit_id)";
