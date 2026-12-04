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
  assert.equal(relacionDelEntregable({ origin_kind: "user_added", created_by_person_id: 7, assigned_person_id: 7 }, 7), RELACIONES.ENCARGO_ENVIADO);
  assert.equal(relacionDelEntregable({ origin_kind: "user_added", created_by_person_id: 7, assigned_person_id: null }, 7), RELACIONES.ENCARGO_ENVIADO);
});

test("un encargo que creó otra persona es recibido", () => {
  assert.equal(relacionDelEntregable({ origin_kind: "user_added", created_by_person_id: 24, assigned_person_id: 24 }, 7), RELACIONES.ENCARGO_RECIBIDO);
  assert.equal(relacionDelEntregable({ origin_kind: "user_added", created_by_person_id: null }, 7), RELACIONES.ENCARGO_RECIBIDO);
});

test("compara los ids aunque lleguen como texto", () => {
  assert.equal(relacionDelEntregable({ origin_kind: "user_added", created_by_person_id: "7" }, 7), RELACIONES.ENCARGO_ENVIADO);
});
