import test from "node:test";
import assert from "node:assert/strict";
import { RELACIONES, relacionDelEntregable } from "./relacionDelEntregable.js";

test("lo que crea el proceso es una obligación, lo haya creado quien lo haya creado", () => {
  assert.equal(relacionDelEntregable({ origin_kind: "process_defined", assigned_person_id: 7 }, 7), RELACIONES.OBLIGACION);
  assert.equal(relacionDelEntregable({ origin_kind: "process_defined", created_by_person_id: 7 }, 7), RELACIONES.OBLIGACION);
  assert.equal(relacionDelEntregable({}, 7), RELACIONES.OBLIGACION);
});

test("un encargo que creé es enviado, aunque su dueño (assigned) sea yo", () => {
  // Así los deja el alta de un encargo: assigned_person_id = created_by_person_id = quien lo pide.
  assert.equal(relacionDelEntregable({ item_mode: "routed", origin_kind: "user_added", created_by_person_id: 7, assigned_person_id: 7 }, 7), RELACIONES.ENCARGO_ENVIADO);
  assert.equal(relacionDelEntregable({ item_mode: "routed", origin_kind: "user_added", created_by_person_id: 7, assigned_person_id: null }, 7), RELACIONES.ENCARGO_ENVIADO);
});

test("un encargo que creó otra persona es recibido", () => {
  assert.equal(relacionDelEntregable({ item_mode: "routed", origin_kind: "user_added", created_by_person_id: 24, assigned_person_id: 24 }, 7), RELACIONES.ENCARGO_RECIBIDO);
  assert.equal(relacionDelEntregable({ item_mode: "routed", origin_kind: "user_added", created_by_person_id: null }, 7), RELACIONES.ENCARGO_RECIBIDO);
});

test("compara los ids aunque lleguen como texto", () => {
  assert.equal(relacionDelEntregable({ item_mode: "routed", origin_kind: "user_added", created_by_person_id: "7" }, 7), RELACIONES.ENCARGO_ENVIADO);
});

// D-48 (F25.P10.T7): single y replicated son obligación aunque la fila la cree una persona.
test("una réplica es la misma obligación repetida: obligación, aunque la creara quien entrega", () => {
  assert.equal(relacionDelEntregable({ item_mode: "replicated", origin_kind: "user_added", created_by_person_id: 7 }, 7), RELACIONES.OBLIGACION);
  assert.equal(relacionDelEntregable({ item_mode: "single", origin_kind: "user_added", created_by_person_id: 24 }, 7), RELACIONES.OBLIGACION);
});

test("un routed que creó el proceso es obligación; uno creado a mano, encargo", () => {
  assert.equal(relacionDelEntregable({ item_mode: "routed", origin_kind: "process_defined" }, 7), RELACIONES.OBLIGACION);
  assert.equal(relacionDelEntregable({ item_mode: "routed", origin_kind: "user_added", created_by_person_id: 24 }, 7), RELACIONES.ENCARGO_RECIBIDO);
});
