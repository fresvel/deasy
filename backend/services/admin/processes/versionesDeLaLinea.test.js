import test from "node:test";
import assert from "node:assert/strict";
import {
  ordenarVersiones,
  siguienteVersion,
  resumirVersiones,
  conSusVersiones,
  repartirPorVersion,
  ventanaDeRetiro,
  motivoDeNoRetirar,
  retiroEsFuturo
} from "./versionesDeLaLinea.js";

const V = (id, definition_version, status, linea_id = 1) => ({ id, definition_version, status, linea_id });

test("las versiones se ordenan por número, no por texto", () => {
  const orden = ordenarVersiones([V(1, "1.9.0", "retired"), V(2, "1.10.0", "active"), V(3, "1.2.0", "retired")]);
  assert.deepEqual(orden.map((v) => v.definition_version), ["1.10.0", "1.9.0", "1.2.0"]);
});

test("la versión siguiente sube un paso menor sobre la mayor, y la primera es 1.0.0", () => {
  assert.equal(siguienteVersion([]), "1.0.0");
  assert.equal(siguienteVersion([V(1, "1.0.0", "retired"), V(2, "1.1.0", "active")]), "1.2.0");
  assert.equal(siguienteVersion([V(1, "1.9.0", "retired"), V(2, "1.10.0", "active")]), "1.11.0");
  assert.equal(siguienteVersion([V(1, "ilegible", "active")]), "1.0.0");
});

test("el resumen dice cuál rige, cuál se prepara y cuántas quedaron atrás", () => {
  const resumen = resumirVersiones([V(1, "1.0.0", "retired"), V(6, "1.1.0", "active"), V(9, "1.2.0", "draft")]);
  assert.deepEqual(resumen.vigente, { id: 6, definition_version: "1.1.0", effective_from: null });
  assert.deepEqual(resumen.borrador, { id: 9, definition_version: "1.2.0", effective_from: null });
  assert.equal(resumen.retiradas, 1);
  assert.equal(resumen.versiones, 3);
  assert.equal(resumen.mostrada_id, 6);
});

test("sin vigente, lo que se enseña es el borrador; sin nada, nada", () => {
  assert.equal(resumirVersiones([V(9, "1.0.0", "draft")]).mostrada_id, 9);
  const vacio = resumirVersiones([]);
  assert.deepEqual(vacio, { vigente: null, borrador: null, retiradas: 0, versiones: 0, mostrada_id: null });
  // Sólo retiradas: no hay nada que rija ni que se prepare.
  assert.equal(resumirVersiones([V(1, "1.0.0", "retired")]).mostrada_id, null);
});

test("una línea sin versiones también sale en el mapa", () => {
  const lineas = conSusVersiones(
    [{ id: 1, nombre: "Con versión" }, { id: 5, nombre: "Sin versión" }],
    [V(6, "1.1.0", "active", 1), V(1, "1.0.0", "retired", 1)]
  );
  assert.equal(lineas.length, 2);
  assert.equal(lineas[0].vigente.id, 6);
  assert.equal(lineas[0].retiradas, 1);
  assert.equal(lineas[1].vigente, null);
  assert.equal(lineas[1].versiones, 0);
  assert.equal(lineas[1].nombre, "Sin versión");
});

test("los formatos y los tipos de periodo se reparten a su versión", () => {
  const versiones = repartirPorVersion(
    [V(1, "1.0.0", "retired"), V(6, "1.1.0", "active")],
    {
      vinculos: [{ id: 1, process_definition_id: 1 }, { id: 4, process_definition_id: 6 }, { id: 5, process_definition_id: 6 }],
      tipos_de_periodo: [{ id: 5, process_definition_id: 6 }]
    }
  );
  assert.deepEqual(versiones.map((v) => v.id), [6, 1]);
  assert.deepEqual(versiones[0].vinculos.map((x) => x.id), [4, 5]);
  assert.deepEqual(versiones[0].tipos_de_periodo.map((x) => x.id), [5]);
  assert.deepEqual(versiones[1].vinculos.map((x) => x.id), [1]);
  assert.deepEqual(versiones[1].tipos_de_periodo, []);
});

// --- Retirar una línea: desde qué día puede dejar de obligar ----------------------------------

const LINEA = { id: 1, effective_from: "2026-01-10", effective_to: null };
const CON_FECHAS = (status, desde, hasta = null) => ({ status, effective_from: desde, effective_to: hasta });

test("el primer día posible es el más tardío entre el inicio de la línea, el de la vigente y el fin de las retiradas", () => {
  const versiones = [
    CON_FECHAS("retired", "2026-01-10", "2026-03-01"),
    CON_FECHAS("active", "2026-03-01"),
    CON_FECHAS("draft", "2026-05-20"),
  ];
  assert.deepEqual(ventanaDeRetiro(LINEA, versiones, "2026-06-01"), { minimo: "2026-03-01", hoy: "2026-06-01" });
  // El borrador no cuenta: se descarta al retirar.
  assert.deepEqual(ventanaDeRetiro(LINEA, [CON_FECHAS("draft", "2026-05-20")], "2026-06-01"), { minimo: "2026-01-10", hoy: "2026-06-01" });
});

test("una fecha dentro de la ventana vale; fuera, se dice por qué", () => {
  const versiones = [CON_FECHAS("active", "2026-03-01")];
  assert.equal(motivoDeNoRetirar(LINEA, versiones, "2026-06-01", "2026-06-01"), null);
  assert.equal(motivoDeNoRetirar(LINEA, versiones, "2026-03-01", "2026-06-01"), null);
  assert.match(motivoDeNoRetirar(LINEA, versiones, "2026-02-28", "2026-06-01"), /antes del 2026-03-01/);
  // D-46: un día futuro vale. La línea rige hasta entonces y se retira sola.
  assert.equal(motivoDeNoRetirar(LINEA, versiones, "2026-06-02", "2026-06-01"), null);
  assert.equal(motivoDeNoRetirar(LINEA, versiones, "2999-01-01", "2026-06-01"), null);
  assert.match(motivoDeNoRetirar(LINEA, versiones, "", "2026-06-01"), /último día/);
});

test("una línea ya retirada o inexistente no se retira", () => {
  assert.match(motivoDeNoRetirar({ ...LINEA, effective_to: "2026-04-01" }, [], "2026-06-01", "2026-06-01"), /ya está retirada/);
  assert.match(motivoDeNoRetirar(null, [], "2026-06-01", "2026-06-01"), /no existe/);
});

test("una línea con el retiro ya programado no se retira otra vez, y se dice hasta cuándo obliga", () => {
  const programada = { ...LINEA, effective_to: "2026-09-01" };
  assert.match(motivoDeNoRetirar(programada, [], "2026-07-01", "2026-06-01"), /ya tiene fecha de retiro: obliga hasta el 2026-09-01/);
  // El día de fin ya cuenta como retirada, como al retirar hoy.
  assert.match(motivoDeNoRetirar({ ...LINEA, effective_to: "2026-06-01" }, [], "2026-07-01", "2026-06-01"), /ya está retirada/);
});

test("el retiro es a futuro sólo si el día es posterior a hoy", () => {
  assert.equal(retiroEsFuturo("2026-06-02", "2026-06-01"), true);
  assert.equal(retiroEsFuturo("2026-06-01", "2026-06-01"), false);
  assert.equal(retiroEsFuturo("2026-05-31", "2026-06-01"), false);
});
