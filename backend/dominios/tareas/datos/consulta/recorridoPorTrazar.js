// ¿LE FALTA AL ENTREGABLE SU RECORRIDO? (F36.P8.T12, D-54)
//
// Un entregable de recorrido LIBRE no hereda pasos de su plantilla —la regla del vínculo exige que
// no declare ninguno—: su recorrido lo traza quien envía y se escribe sobre el propio entregable
// (`pasos_declarados.task_item_id`). En un encargo eso pasa al crearlo. En una EMISIÓN ÚNICA el
// entregable lo crea el lanzamiento, nadie ha trazado nada todavía, y lo traza quien lo recibe al
// pulsar «Iniciar». Hasta que lo hace, el entregable está «por trazar».
//
// La pregunta se escribe UNA vez y la hacen tres sitios: abrir el recorrido de una versión
// (`ensureFillFlowForDocumentVersion`, que no debe darlo por «Listo para firma»), el panel de la
// persona (que le ofrece «Iniciar») y el servicio que lo traza (que rechaza rehacerlo).
//
// `datos/consulta/` porque CRUZA: `pasos_declarados` es de `plantillas`.

/** El predicado, para incrustarlo en una consulta que ya tiene el entregable y su plantilla
 *  (la vista `plantilla_del_entregable`). Devuelve un booleano. */
export const recorridoPorTrazarSql = (entregable = "ti", plantilla = "pde") => `(
  ${plantilla}.recorrido = 'libre'
  AND NOT EXISTS (
    SELECT 1 FROM pasos_declarados pd_por_trazar WHERE pd_por_trazar.task_item_id = ${entregable}.id
  )
)`;

/** Lo que hace falta para decidir si una persona puede trazar el recorrido de un entregable. */
export const leerEntregableParaTrazar = async (connection, taskItemId) => {
  const [filas] = await connection.query(
    `SELECT ti.id AS task_item_id,
            ti.assigned_person_id,
            t.edicion_de_proceso_id,
            pde.recorrido,
            ${recorridoPorTrazarSql("ti", "pde")} AS recorrido_por_trazar
       FROM task_items ti
       INNER JOIN tasks t ON t.id = ti.task_id
       LEFT JOIN plantilla_del_entregable pde ON pde.task_item_id = ti.id
      WHERE ti.id = ?
      LIMIT 1`,
    [taskItemId]
  );
  return filas?.[0] || null;
};
