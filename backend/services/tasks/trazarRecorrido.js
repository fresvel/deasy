// TRAZAR EL RECORRIDO AL INICIAR (F36.P8.T12, D-54).
//
// Un entregable de emisión ÚNICA y recorrido LIBRE lo crea el lanzamiento, y nadie ha dicho todavía
// quién lo elabora ni quién lo firma: eso lo decide quien lo recibe (respuesta del dueño en
// F36.P8.T9). Hasta el 2026-12-08 nacía atascado —0 pasos, «Listo para firma», «En espera» sin
// responsable— porque el único sitio donde se trazaba un recorrido libre era al crear un encargo.
//
// Aquí no hay un camino nuevo: es el del encargo. El recorrido se escribe sobre el entregable con
// `materializeRuntimeFlowForTaskItem`, se abre con `ensureFillFlowForDocumentVersion` y el primer
// turno, si es de quien traza, se inicia con `operarTurnoDeEntrega`, lo mismo que hace «Iniciar» en
// cualquier otro entregable. Todo en una transacción: o queda trazado e iniciado, o nada.
//
// EL ORDEN DE LOS GUARDS es el del contrato que fija `zz…_trazar_recorrido_al_iniciar`:
//   no existe (404) -> no es de quien lo pide (403) -> no le falta recorrido (409) ->
//   el recorrido no dice quién lo elabora (400).
import { conTransaccion } from "../../config/postgres.js";
import { badRequest, conflict, forbidden, notFound } from "../../errors/HttpError.js";
import {
  getLatestDocumentVersionForTaskItem,
  leerEntregableParaTrazar,
  turnoAbiertoDelUsuarioEnPasoActual,
} from "../../dominios/tareas/index.js";
import {
  ensureFillFlowForDocumentVersion,
  materializeRuntimeFlowForTaskItem,
} from "../admin/generation/documents.js";
import { operarTurnoDeEntrega } from "../documents/FillRequestWorkflowService.js";
import { ESTADO_RECORRIDO } from "../documents/DocumentWorkflowCatalog.js";

export const FRASES_DEL_TRAZADO = Object.freeze({
  noExiste: "No se encontró el entregable solicitado.",
  noEsTuyo: "Sólo quien responde de este entregable traza su recorrido.",
  esFijo: "Este entregable tiene el recorrido fijo: lo trazó quien configuró su plantilla.",
  yaTrazado: "El recorrido de este entregable ya está trazado y no se rehace al iniciarlo.",
  sinRecorrido: "Para iniciar este entregable traza su recorrido: indica al menos quién lo elabora.",
});

/** Las comprobaciones, puras: reciben el entregable leído y quién lo pide. */
export const comprobarQuePuedeTrazar = ({ entregable, userId, definitionId }) => {
  if (!entregable || (definitionId && Number(entregable.process_definition_id) !== Number(definitionId))) {
    throw notFound(FRASES_DEL_TRAZADO.noExiste);
  }
  if (Number(entregable.assigned_person_id || 0) !== Number(userId)) {
    throw forbidden(FRASES_DEL_TRAZADO.noEsTuyo);
  }
  if (!entregable.recorrido_por_trazar) {
    throw conflict(entregable.recorrido === "libre" ? FRASES_DEL_TRAZADO.yaTrazado : FRASES_DEL_TRAZADO.esFijo);
  }
};

// Se arman al llamar, no al cargar: este módulo entra en un ciclo de imports (FillRequestWorkflowService
// -> … -> este) y leer `operarTurnoDeEntrega` en la columna cero revienta con «before initialization».
const dependenciasPorDefecto = () => ({
  transaccion: conTransaccion,
  leerEntregable: leerEntregableParaTrazar,
  ultimaVersion: getLatestDocumentVersionForTaskItem,
  materializar: materializeRuntimeFlowForTaskItem,
  abrirRecorrido: ensureFillFlowForDocumentVersion,
  turnoQueToca: turnoAbiertoDelUsuarioEnPasoActual,
  operarTurno: operarTurnoDeEntrega,
});

/**
 * Traza el recorrido del entregable e inicia su primer turno si es de quien lo traza.
 * `flow` tiene la forma del encargo: `{ entrega: [...], firma: [{ signers: [...] }] }`.
 */
export const trazarRecorridoAlIniciar = async (
  { userId, definitionId, taskItemId, flow },
  dependencias = {},
) => {
  const d = { ...dependenciasPorDefecto(), ...dependencias };
  return d.transaccion(async (connection) => {
    const entregable = await d.leerEntregable(connection, Number(taskItemId));
    comprobarQuePuedeTrazar({ entregable, userId, definitionId });

    const { fillSteps, signatureSteps } = await d.materializar(connection, { taskItemId: Number(taskItemId), flow });
    if (!fillSteps) {
      throw badRequest(FRASES_DEL_TRAZADO.sinRecorrido);
    }

    const version = await d.ultimaVersion(connection, Number(entregable.process_definition_id), Number(taskItemId));
    const documentVersionId = Number(version?.document_version_id || 0);
    if (!documentVersionId) {
      throw conflict("El entregable no tiene versión documental que abrir.");
    }
    await d.abrirRecorrido(connection, documentVersionId);

    // Si el primer paso es suyo, «Iniciar» lo inicia; si lo elabora otra persona, el turno la espera.
    const turno = await d.turnoQueToca(connection, documentVersionId, "entrega", Number(userId));
    const iniciado = turno?.turno_id
      ? await d.operarTurno(connection, {
          user: { id: Number(userId) },
          turnoId: Number(turno.turno_id),
          action: "start",
          nextStatus: ESTADO_RECORRIDO.EN_PROGRESO,
          note: "Inicio del recorrido trazado al iniciar el entregable.",
        })
      : null;

    return {
      task_item_id: Number(taskItemId),
      document_version_id: documentVersionId,
      pasos_entrega: fillSteps,
      pasos_firma: signatureSteps,
      turno_iniciado: iniciado ? Number(iniciado.turnoId) : null,
    };
  });
};
