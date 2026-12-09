import test from "node:test";
import assert from "node:assert/strict";
import { RELACIONES, destinoDelEntregable, esDelProcesoDeEncargos, relacionDelEntregable } from "./relacionDelEntregable.js";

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

// ── D-55: tablero o bandeja ───────────────────────────────────────────────────────────────────
const YO = 7;
const OTRA = 24;
const HOST = 1; // el proceso permanente que aloja los encargos libres
const destino = (item) => destinoDelEntregable(item, YO, { procesoDeEncargosId: HOST });

test("lo periódico de recorrido fijo, y lo libre que creó el lanzamiento, se quedan en el tablero", () => {
  assert.deepEqual(destino({ process_id: 2, proceso_permanente: false, recorrido: "fijo", origin_kind: "process_defined" }), { bandeja: null, lado: null, encargo_origen: null });
  assert.equal(destino({ process_id: 2, proceso_permanente: false, recorrido: "fijo", origin_kind: "user_added", created_by_person_id: YO }).bandeja, null);
  assert.equal(destino({ process_id: 2, proceso_permanente: false, recorrido: "libre", origin_kind: "process_defined" }).bandeja, null);
});

test("el encargo libre va a la bandeja «Encargo», enviado o recibido según quién lo creó", () => {
  const libre = { process_id: HOST, proceso_permanente: true, recorrido: "libre", origin_kind: "user_added" };
  assert.deepEqual(destino({ ...libre, created_by_person_id: YO }), { bandeja: "encargo", lado: "enviado", encargo_origen: "libre" });
  assert.deepEqual(destino({ ...libre, created_by_person_id: OTRA }), { bandeja: "encargo", lado: "recibido", encargo_origen: "libre" });
  // El id llega como texto desde la base en algunas rutas.
  assert.equal(destinoDelEntregable({ ...libre, process_id: "1", created_by_person_id: "7" }, YO, { procesoDeEncargosId: 1 }).lado, "enviado");
});

test("el encargo que sale de una tarea periódica va a la MISMA bandeja, con su origen", () => {
  const deTarea = { process_id: 2, proceso_permanente: false, recorrido: "libre", origin_kind: "user_added", created_by_person_id: OTRA };
  assert.deepEqual(destino(deTarea), { bandeja: "encargo", lado: "recibido", encargo_origen: "tarea" });
});

test("lo de un proceso permanente va a la bandeja de su proceso, sea su recorrido fijo o libre", () => {
  // Un memorando es libre y creado a mano, como un encargo: lo separa el proceso, no la forma.
  assert.deepEqual(
    destino({ process_id: 3, proceso_permanente: true, recorrido: "libre", origin_kind: "user_added", created_by_person_id: YO }),
    { bandeja: "proceso-3", lado: "enviado", encargo_origen: null }
  );
  assert.deepEqual(
    destino({ process_id: 5, proceso_permanente: true, recorrido: "fijo", origin_kind: "user_added", created_by_person_id: OTRA }),
    { bandeja: "proceso-5", lado: "recibido", encargo_origen: null }
  );
});

test("sin saber qué proceso aloja los encargos, ese proceso es un permanente más", () => {
  const libre = { process_id: HOST, proceso_permanente: true, recorrido: "libre", origin_kind: "user_added", created_by_person_id: YO };
  assert.equal(destinoDelEntregable(libre, YO).bandeja, "proceso-1");
});

// F36.P10.T6: la única definición de «encargo libre» en el servidor. Es el id del proceso que los
// aloja; sin ese id nada es libre (el centro documental y las firmas no inventan la marca).
test("encargo libre es lo del proceso que aloja los encargos, por su id", () => {
  assert.equal(esDelProcesoDeEncargos(1, 1), true);
  assert.equal(esDelProcesoDeEncargos("1", 1), true);
  assert.equal(esDelProcesoDeEncargos(3, 1), false);
  assert.equal(esDelProcesoDeEncargos(1, null), false);
  assert.equal(esDelProcesoDeEncargos(null, null), false);
});
