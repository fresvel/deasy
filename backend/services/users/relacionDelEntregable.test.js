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
  assert.equal(relacionDelEntregable({ recorrido: "libre", origin_kind: "user_added", created_by_person_id: 7, assigned_person_id: 7 }, 7), RELACIONES.ENCARGO_ENVIADO);
  assert.equal(relacionDelEntregable({ recorrido: "libre", origin_kind: "user_added", created_by_person_id: 7, assigned_person_id: null }, 7), RELACIONES.ENCARGO_ENVIADO);
});

test("un encargo que creó otra persona es recibido", () => {
  assert.equal(relacionDelEntregable({ recorrido: "libre", origin_kind: "user_added", created_by_person_id: 24, assigned_person_id: 24 }, 7), RELACIONES.ENCARGO_RECIBIDO);
  assert.equal(relacionDelEntregable({ recorrido: "libre", origin_kind: "user_added", created_by_person_id: null }, 7), RELACIONES.ENCARGO_RECIBIDO);
});

test("compara los ids aunque lleguen como texto", () => {
  assert.equal(relacionDelEntregable({ recorrido: "libre", origin_kind: "user_added", created_by_person_id: "7" }, 7), RELACIONES.ENCARGO_ENVIADO);
});

// D-48 y D-54: el recorrido fijo es obligación, sea la emisión única o múltiple, aunque la fila la cree una persona.
test("una réplica es la misma obligación repetida: obligación, aunque la creara quien entrega", () => {
  assert.equal(relacionDelEntregable({ emision: "multiple", recorrido: "fijo", origin_kind: "user_added", created_by_person_id: 7 }, 7), RELACIONES.OBLIGACION);
  assert.equal(relacionDelEntregable({ emision: "unica", recorrido: "fijo", origin_kind: "user_added", created_by_person_id: 24 }, 7), RELACIONES.OBLIGACION);
});

test("un recorrido libre que creó el lanzamiento es obligación; uno creado a mano, encargo", () => {
  assert.equal(relacionDelEntregable({ recorrido: "libre", origin_kind: "process_defined" }, 7), RELACIONES.OBLIGACION);
  assert.equal(relacionDelEntregable({ recorrido: "libre", origin_kind: "user_added", created_by_person_id: 24 }, 7), RELACIONES.ENCARGO_RECIBIDO);
});
