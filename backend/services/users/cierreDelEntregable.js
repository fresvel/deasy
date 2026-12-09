// «ESTÁ CERRADO», escrito una sola vez (D-57, F36.P6.T13).
//
// Un entregable está cerrado si:
//
//   · terminado  su documento llegó a «Final»: entregado y, si llevaba firma, firmado (sin pasos de
//                firma termina en «Final» al aprobarse la entrega, F25.P9.T45);
//   · rechazado  algún recorrido de su ÚLTIMA versión está rechazado. Si se rehace, la versión nueva
//                trae recorridos nuevos y deja de estar cerrado.
//
// Lo leen el centro documental —que es el archivo de lo cerrado y sólo lista lo que aquí no da NULL—
// y el tablero de «Mis procesos» —que pone lo cerrado en la columna «Terminado»—. Hasta F36.P6.T13
// la regla vivía dos veces: el centro miraba «Final» o un recorrido rechazado, y el tablero, en el
// cliente, sólo el tono del estado del documento. Un rechazado deja el documento en «Observado», así
// que el tablero lo mandaba a «En espera» con «Responsable no resuelto» (visto en la semilla: el
// informe de docente.ti03 rechazado por coordinador.ti).
//
// Devuelve una expresión `'terminado' | 'rechazado' | NULL` correlacionada con el alias del
// entregable (`task_items`). No lleva parámetros: los dos valores que compara son constantes del modelo.
import { ESTADO_RECORRIDO } from "../documents/DocumentWorkflowCatalog.js";

export const CIERRES = Object.freeze({ TERMINADO: "terminado", RECHAZADO: "rechazado" });

// El estado del documento que dice «terminado».
export const DOCUMENTO_TERMINADO = "Final";

export const cierreDelEntregableSql = (entregable = "ti") => `(CASE
         WHEN ${entregable}.document_status = '${DOCUMENTO_TERMINADO}' THEN '${CIERRES.TERMINADO}'
         WHEN EXISTS (
           SELECT 1
           FROM document_versions dv_cie
           INNER JOIN recorridos r_cie ON r_cie.document_version_id = dv_cie.id
           WHERE dv_cie.task_item_id = ${entregable}.id
             AND dv_cie.version = (
               SELECT MAX(dv_cie_ult.version) FROM document_versions dv_cie_ult WHERE dv_cie_ult.task_item_id = ${entregable}.id
             )
             AND r_cie.estado = '${ESTADO_RECORRIDO.RECHAZADO}'
         ) THEN '${CIERRES.RECHAZADO}'
       END)`;
