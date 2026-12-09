// D-56 (F36.P5.T11): quién puede devolver y rechazar una entrega.
import test from "node:test";
import assert from "node:assert/strict";

import { esPasoDeRevision, puedeDevolverORechazar, puedeDevolverORechazarEnElRecorrido } from "./reglaDeRevision.js";

const turno = (extra = {}) => ({ step_order: 2, estado: "pendiente", assigned_person_id: 9, is_manual: false, ...extra });

test("el primer paso entrega; los siguientes revisan", () => {
  assert.equal(esPasoDeRevision(1), false);
  assert.equal(esPasoDeRevision(2), true);
  assert.equal(esPasoDeRevision(null), false);
});

test("turno propio, abierto, en el paso vigente de orden > 1: sí", () => {
  assert.equal(puedeDevolverORechazar({ turno: turno(), userId: 9, pasoActual: 2 }), true);
  assert.equal(puedeDevolverORechazar({ turno: turno({ estado: "en_progreso" }), userId: 9, pasoActual: 2 }), true);
});

test("el paso 1 nunca, aunque el turno sea propio y esté abierto", () => {
  assert.equal(puedeDevolverORechazar({ turno: turno({ step_order: 1 }), userId: 9, pasoActual: 1 }), false);
});

test("un turno ajeno, cerrado o de un paso que no es el vigente: no", () => {
  assert.equal(puedeDevolverORechazar({ turno: turno(), userId: 7, pasoActual: 2 }), false);
  for (const estado of ["completado", "rechazado", "devuelto", "cancelado"]) {
    assert.equal(puedeDevolverORechazar({ turno: turno({ estado }), userId: 9, pasoActual: 2 }), false, estado);
  }
  assert.equal(puedeDevolverORechazar({ turno: turno({ step_order: 3 }), userId: 9, pasoActual: 2 }), false);
  assert.equal(puedeDevolverORechazar({ turno: null, userId: 9 }), false);
});

test("el turno manual sin persona lo opera cualquiera (como antes), pero sólo fuera del paso 1", () => {
  const manual = turno({ assigned_person_id: null, is_manual: true });
  assert.equal(puedeDevolverORechazar({ turno: manual, userId: 5, pasoActual: 2 }), true);
  assert.equal(puedeDevolverORechazar({ turno: { ...manual, step_order: 1 }, userId: 5, pasoActual: 1 }), false);
  assert.equal(puedeDevolverORechazar({ turno: { ...manual, is_manual: false }, userId: 5, pasoActual: 2 }), false);
});

test("en el recorrido: mira sólo los turnos sin responder del paso vigente", () => {
  const recorrido = {
    paso_actual: 2,
    pasos: [
      { step_order: 1, estado: "completado", assigned_person_id: 4, responded_at: "2026-12-01" },
      { step_order: 2, estado: "pendiente", assigned_person_id: 9, responded_at: null },
    ],
  };
  assert.equal(puedeDevolverORechazarEnElRecorrido({ recorrido, userId: 9 }), true);
  assert.equal(puedeDevolverORechazarEnElRecorrido({ recorrido, userId: 4 }), false, "quien entregó el paso 1");
  assert.equal(puedeDevolverORechazarEnElRecorrido({ recorrido: { ...recorrido, paso_actual: 1 }, userId: 4 }), false);
  assert.equal(puedeDevolverORechazarEnElRecorrido({ recorrido: { paso_actual: null, pasos: [] }, userId: 9 }), false);
  assert.equal(puedeDevolverORechazarEnElRecorrido({ recorrido: null, userId: 9 }), false);
});
