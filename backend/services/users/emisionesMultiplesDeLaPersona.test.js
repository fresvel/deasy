import test from "node:test";
import assert from "node:assert/strict";
import { armarEmisionesMultiples } from "./emisionesMultiplesDeLaPersona.js";

const delMenu = (extra = {}) => ({
  id: 2, name: "Requerimiento docente", process_definition_id: 2, unit_id: 8,
  permanente: false, access_source: "process", ...extra,
});
const fila = (extra = {}) => ({
  process_id: 2, process_name: "Requerimiento docente", process_definition_id: 2,
  source_task_id: 26, start_date: "2026-09-01", end_date: new Date("2027-02-28T00:00:00Z"),
  term_name: "Semestre 2026-2 (ejemplo)", unit_id: 8, unit_label: "Carrera de TI",
  vinculo_id: 2, nombre: "Requerimiento docente", entregas: "0", ...extra,
});

test("una obligación recién lanzada sale con cero entregas, con su proceso, su periodo y su plazo", () => {
  assert.deepEqual(armarEmisionesMultiples({ procesosDelMenu: [delMenu()], emisiones: [fila()] }), [{
    source_task_id: 26, vinculo_id: 2, nombre: "Requerimiento docente",
    process_id: 2, process_name: "Requerimiento docente", process_definition_id: 2,
    unit_id: 8, unit_label: "Carrera de TI", term_name: "Semestre 2026-2 (ejemplo)",
    start_date: "2026-09-01", end_date: "2027-02-28", entregas: 0,
  }]);
});

test("con n entregas sigue saliendo, con su cuenta", () => {
  const [una] = armarEmisionesMultiples({ procesosDelMenu: [delMenu()], emisiones: [fila({ entregas: 3 })] });
  assert.equal(una.entregas, 3);
});

test("sólo donde la línea alcanza a un puesto de la persona en esa unidad", () => {
  // Tiene puesto en la unidad 8 (docente), pero el menú no le reparte la línea ahí.
  assert.deepEqual(armarEmisionesMultiples({ procesosDelMenu: [delMenu({ unit_id: 9 })], emisiones: [fila()] }), []);
  // Llega al proceso por un turno (acceso por flujo), no por la regla: no emite.
  assert.deepEqual(armarEmisionesMultiples({ procesosDelMenu: [delMenu({ access_source: "flow" })], emisiones: [fila()] }), []);
  assert.deepEqual(armarEmisionesMultiples({ procesosDelMenu: [], emisiones: [fila()] }), []);
});

test("lo permanente no entra: tiene su bandeja", () => {
  assert.deepEqual(armarEmisionesMultiples({ procesosDelMenu: [delMenu({ permanente: true })], emisiones: [fila()] }), []);
});

test("cada lanzamiento es su obligación: dos tareas, dos filas", () => {
  const dos = armarEmisionesMultiples({
    procesosDelMenu: [delMenu()],
    emisiones: [fila(), fila({ source_task_id: 40, term_name: "Semestre 2027-1" })],
  });
  assert.deepEqual(dos.map((una) => una.source_task_id), [26, 40]);
});

test("sin plazo ni nombre de plantilla no revienta", () => {
  const [una] = armarEmisionesMultiples({ procesosDelMenu: [delMenu()], emisiones: [fila({ end_date: null, nombre: null })] });
  assert.equal(una.end_date, null);
  assert.equal(una.nombre, "Requerimiento docente");
});
