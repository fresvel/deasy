// Las acciones de un entregable del panel (F36.P5.T11): un solo constructor, y `can_return` /
// `can_reject` con la regla de D-56.
import test from "node:test";
import assert from "node:assert/strict";

import { construirAcciones } from "./user_controler.panel.js";

const base = {
  documentId: 1, edicionId: 3, hasTemplateFile: true, totalSignatureCount: 0,
  fillRequests: [], signatureSteps: [], signatureRequests: [], userSignatures: [],
};
const recorrido = (pasoActual) => ({
  estado: "en_progreso",
  paso_actual: pasoActual,
  pasos: [
    { step_order: 1, estado: pasoActual === 1 ? "en_progreso" : "completado", assigned_person_id: 4,
      responded_at: pasoActual === 1 ? null : "2026-12-01" },
    { step_order: 2, estado: "pendiente", assigned_person_id: 9, responded_at: null },
  ],
});

test("quien tiene el turno del paso 1 no puede devolver ni rechazar", () => {
  const acciones = construirAcciones({ ...base, userId: 4, fillWorkflow: recorrido(1) });
  assert.equal(acciones.can_return, false);
  assert.equal(acciones.can_reject, false);
  assert.equal(acciones.can_reset_workflow, false, "rehacer: nada respondido ni subido todavía (F36.P10.T3)");
  assert.equal(
    construirAcciones({ ...base, userId: 4, fillWorkflow: recorrido(1), archivoSubido: true }).can_reset_workflow,
    true,
    "con el archivo subido hay algo que rehacer"
  );
});

test("quien tiene el turno del paso 2 sí, y nadie más", () => {
  assert.equal(construirAcciones({ ...base, userId: 9, fillWorkflow: recorrido(2) }).can_return, true);
  assert.equal(construirAcciones({ ...base, userId: 9, fillWorkflow: recorrido(2) }).can_reject, true);
  assert.equal(construirAcciones({ ...base, userId: 4, fillWorkflow: recorrido(2) }).can_return, false);
  assert.equal(construirAcciones({ ...base, userId: 9, fillWorkflow: recorrido(1) }).can_return, false, "aún no le llega");
});

test("el resto de acciones sale como salía", () => {
  const acciones = construirAcciones({ ...base, userId: 9, fillWorkflow: { paso_actual: null, pasos: [] } });
  assert.deepEqual(
    { ...acciones, implemented: undefined },
    {
      can_upload_deliverable: true, can_download_template: true, can_manage_fill: true,
      can_review_signature_flow: false, can_sign: false, can_reset_workflow: false,
      can_return: false, can_reject: false, can_trace_route: false, can_open_process_chat: true,
      implemented: undefined,
    },
  );
});

// F36.P8.T12 viaja por la misma función: sin entregable no hay recorrido que trazar.
test("trazar el recorrido sólo se ofrece con el entregable y a quien responde de él", () => {
  const sinEntregable = construirAcciones({ ...base, userId: 9, fillWorkflow: { paso_actual: null, pasos: [] } });
  assert.equal(sinEntregable.can_trace_route, false);
});
