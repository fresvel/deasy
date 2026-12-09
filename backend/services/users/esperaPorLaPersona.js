// «ESTO ESPERA POR TI», escrito una sola vez.
//
// La cifra de cada tarjeta de «Bandejas», el aviso de la portada de Inicio y la pestaña «Recibidos»
// cuentan lo mismo: los entregables en los que AHORA le toca a la persona. Es la misma pregunta que
// ya contestaban, cada uno por su lado, el centro documental («lo que te toca entregar»,
// `getUserDocumentCenterRows`) y el centro de firmas (`getUserGlobalPendingSignatureRows`), y aquí
// se escribe con sus mismos dos predicados, sobre la última versión del documento:
//
//   · entrega: un turno suyo sin responder en el paso por el que va el recorrido;
//   · firma:   un turno suyo sin responder con el documento ya en firma.
//
// Los turnos de TODOS los pasos existen desde que se abre el recorrido: sin el «paso por el que va»
// contaría como pendiente lo que todavía espera a otra persona.
//
// Devuelve una expresión booleana correlacionada con el alias del entregable. Lleva UN parámetro,
// la persona.
//
// Con `soloEntrega` mira sólo la rama de la entrega: es «te toca entregar», la cifra del aviso
// «Entregas pendientes» de Inicio. Hasta D-57 (F36.P9.T2) la daba el centro documental
// (`pending_fill_count`) con este mismo predicado; el centro pasó a ser el archivo de lo cerrado y
// lo pendiente ya no se cuenta allí. Lo que espera tu firma tiene su aviso propio, «Firmas pendientes».
export const esperaPorLaPersonaSql = (entregable = "ti", { soloEntrega = false } = {}) => `EXISTS (
         SELECT 1
         FROM document_versions dv_esp
         INNER JOIN recorridos r_esp ON r_esp.document_version_id = dv_esp.id
         INNER JOIN turnos tu_esp ON tu_esp.recorrido_id = r_esp.id
         INNER JOIN participantes_declarados pa_esp ON pa_esp.id = tu_esp.participante_id
         INNER JOIN pasos_declarados pd_esp ON pd_esp.id = pa_esp.paso_id
         WHERE dv_esp.task_item_id = ${entregable}.id
           AND dv_esp.version = (
             SELECT MAX(dv_ult.version) FROM document_versions dv_ult WHERE dv_ult.task_item_id = ${entregable}.id
           )
           AND tu_esp.persona_id = ?
           AND tu_esp.respondido IS NULL
           AND (
             (r_esp.accion = 'entrega' AND pd_esp.orden = r_esp.paso_actual)${soloEntrega ? "" : `
             OR (
               r_esp.accion = 'firma'
               AND LOWER(COALESCE(dv_esp.status, '')) IN ('listo para firma', 'pendiente de firma', 'firmado parcial')
             )`}
           )
       )`;
