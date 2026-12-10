import test from "node:test";
import assert from "node:assert/strict";

import { armarBandejas, configuracionesDelTablero, entregasPendientesDelTablero } from "./bandejasDeLaPersona.js";

const YO = 7;
const OTRA = 24;
const HOST = 1;

const encargoLibre = (over = {}) => ({
  id: 1, process_id: HOST, edicion_de_proceso_id: 10, process_name: "Proceso general", proceso_permanente: true,
  recorrido: "libre", origen: "persona", created_by_person_id: OTRA, espera_por_mi: false,
  source_task_item_id: 20, en_tarea_de_puerta: true, ...over,
});
const memorando = (over = {}) => ({
  id: 2, process_id: 3, edicion_de_proceso_id: 30, process_name: "Memorando", proceso_permanente: true,
  recorrido: "libre", origen: "persona", created_by_person_id: OTRA, espera_por_mi: false, ...over,
});
const delMenu = (over = {}) => ({
  id: 3, name: "Memorando", edicion_de_proceso_id: 30, unit_id: 100, permanente: true, access_source: "process", ...over,
});

test("«Encargo» va la primera y existe aunque esté vacía, mientras haya dónde encargar", () => {
  const bandejas = armarBandejas({ procesoDeEncargosId: HOST, personId: YO });
  assert.deepEqual(bandejas, [{
    clave: "encargo", encargo: true, nombre: null, process_id: null, definiciones: [], recibidos_pendientes: 0, crear: [],
  }]);
  assert.deepEqual(armarBandejas({ procesoDeEncargosId: null, personId: YO }), []);
});

test("el proceso que aloja los encargos no tiene bandeja propia, aunque el menú lo reparta", () => {
  const bandejas = armarBandejas({
    procesoDeEncargosId: HOST,
    personId: YO,
    procesosDelMenu: [delMenu({ id: HOST, name: "Proceso general", edicion_de_proceso_id: 10 }), delMenu()],
  });
  assert.deepEqual(bandejas.map((b) => b.clave), ["encargo", "proceso-3"]);
});

test("un proceso periódico del menú no tiene bandeja", () => {
  const bandejas = armarBandejas({
    procesoDeEncargosId: HOST, personId: YO,
    procesosDelMenu: [delMenu({ id: 2, name: "Informe", edicion_de_proceso_id: 20, permanente: false })],
  });
  assert.deepEqual(bandejas.map((b) => b.clave), ["encargo"]);
});

test("la bandeja «Encargo» reúne los libres y los de una tarea periódica, y carga las dos configuraciones", () => {
  const bandejas = armarBandejas({
    procesoDeEncargosId: HOST,
    personId: YO,
    entregables: [
      encargoLibre({ id: 1, espera_por_mi: true }),
      { id: 5, process_id: 2, edicion_de_proceso_id: 20, process_name: "Informe", proceso_permanente: false, recorrido: "libre", origen: "persona", created_by_person_id: OTRA, espera_por_mi: true, source_task_item_id: 4 },
      // Una obligación del mismo proceso periódico: es del tablero, no cuenta ni suma configuración.
      { id: 6, process_id: 4, edicion_de_proceso_id: 40, process_name: "Actas", proceso_permanente: false, recorrido: "fijo", origen: "lanzamiento", espera_por_mi: true },
    ],
  });
  assert.equal(bandejas.length, 1);
  assert.deepEqual(bandejas[0].definiciones, [
    { edicion_de_proceso_id: 10, nombre: "Proceso general" },
    { edicion_de_proceso_id: 20, nombre: "Informe" },
  ]);
  assert.equal(bandejas[0].recibidos_pendientes, 2);
});

test("la cifra es lo RECIBIDO que espera por la persona: lo enviado y lo que espera a otro no suman", () => {
  const [encargo] = armarBandejas({
    procesoDeEncargosId: HOST,
    personId: YO,
    entregables: [
      encargoLibre({ id: 1, espera_por_mi: true }),
      encargoLibre({ id: 2, espera_por_mi: false }),
      // Lo envié yo y me toca firmarlo: espera por mí, pero no es «recibido».
      encargoLibre({ id: 3, created_by_person_id: YO, espera_por_mi: true }),
    ],
  });
  assert.equal(encargo.recibidos_pendientes, 1);
});

test("un proceso permanente sale por el menú o por lo que ya se recibió de él, una sola vez", () => {
  const bandejas = armarBandejas({
    procesoDeEncargosId: HOST,
    personId: YO,
    procesosDelMenu: [delMenu()],
    entregables: [memorando({ espera_por_mi: true }), memorando({ id: 9, process_id: 5, edicion_de_proceso_id: 50, process_name: "Convocatorias" })],
  });
  assert.deepEqual(bandejas.map((b) => [b.clave, b.nombre, b.recibidos_pendientes]), [
    ["encargo", null, 0],
    ["proceso-5", "Convocatorias", 0],
    ["proceso-3", "Memorando", 1],
  ]);
  assert.deepEqual(bandejas[2].definiciones, [{ edicion_de_proceso_id: 30, nombre: "Memorando" }]);
});

test("crear: sólo lo que se puede emitir donde la línea alcanza a un puesto de la persona", () => {
  const emision = (over = {}) => ({
    process_id: 3, edicion_de_proceso_id: 30, source_task_id: 55, unit_id: 100, unit_label: "TI", vinculo_id: 9, recorrido: "libre", nombre: "Memorando", ...over,
  });
  const bandejas = armarBandejas({
    procesoDeEncargosId: HOST,
    personId: YO,
    procesosDelMenu: [delMenu()],
    emisiones: [
      emision(),
      // Tiene puesto en la unidad 200, pero la línea no lo alcanza ahí: no se ofrece.
      emision({ source_task_id: 56, unit_id: 200, unit_label: "SI" }),
      // Lo del proceso que aloja los encargos se crea por «Encargar», no por aquí.
      emision({ process_id: HOST, edicion_de_proceso_id: 10 }),
    ],
  });
  assert.deepEqual(bandejas[1].crear, [
    { source_task_id: 55, unit_id: 100, unit_label: "TI", vinculo_id: 9, recorrido: "libre", nombre: "Memorando" },
  ]);
  assert.deepEqual(bandejas[0].crear, []);
});

test("un proceso que sólo llega por un paso abierto tiene bandeja, pero no ofrece crear", () => {
  const bandejas = armarBandejas({
    procesoDeEncargosId: HOST,
    personId: YO,
    procesosDelMenu: [delMenu({ access_source: "flow" })],
    emisiones: [{ process_id: 3, edicion_de_proceso_id: 30, source_task_id: 55, unit_id: 100, vinculo_id: 9, recorrido: "libre", nombre: "Memorando" }],
  });
  assert.deepEqual(bandejas[1].crear, []);
});

// F36.P3.T3, F42.P2.T1: `con_entregables` carga lo que puede ir al tablero, sea del ciclo que sea (D-60).
test("configuracionesDelTablero: lo recibido y lo propio de cualquier ciclo; lo enviado sólo si espera por mí", () => {
  const obligacion = (over = {}) => ({
    id: 6, process_id: 4, edicion_de_proceso_id: 40, process_name: "Actas", process_slug: "actas", proceso_permanente: false,
    recorrido: "fijo", origen: "lanzamiento", ...over,
  });
  const lista = configuracionesDelTablero({
    personId: YO,
    entregables: [
      encargoLibre(),
      memorando({ process_slug: "memorando" }),
      // Un encargo salido de una tarea de «Informe», recibido.
      { id: 5, process_id: 2, edicion_de_proceso_id: 20, process_name: "Informe", process_slug: "informe", proceso_permanente: false, recorrido: "libre", origen: "persona", created_by_person_id: OTRA, source_task_item_id: 4 },
      obligacion(),
      obligacion({ id: 7 }),
      // Un oficio que envié y espera a otros: se sigue en «Enviados», no en el tablero.
      memorando({ id: 11, process_id: 5, edicion_de_proceso_id: 50, process_name: "Oficio", created_by_person_id: YO }),
      // Otro que envié y ahora espera por mí (lo estoy redactando): sí.
      memorando({ id: 12, process_id: 6, edicion_de_proceso_id: 60, process_name: "Acta", process_slug: "acta", created_by_person_id: YO, espera_por_mi: true }),
    ],
  });
  assert.deepEqual(lista.map((c) => c.edicion_de_proceso_id), [10, 30, 20, 40, 60]);
  assert.deepEqual(lista[1], { edicion_de_proceso_id: 30, process_id: 3, name: "Memorando", slug: "memorando" });
  assert.deepEqual(configuracionesDelTablero({ personId: YO }), []);
});

// «Entregas pendientes» de Inicio (D-57, F36.P9.T2): sólo lo del tablero en que te toca entregar.
// Lo de una bandeja tiene su aviso y lo que espera tu firma, el suyo.
test("entregasPendientesDelTablero cuenta lo del tablero en que te toca entregar, no lo de las bandejas", () => {
  const delTablero = (over = {}) => ({
    id: 9, process_id: 5, edicion_de_proceso_id: 50, process_name: "Informe", proceso_permanente: false,
    recorrido: "fijo", origen: "lanzamiento", created_by_person_id: null, te_toca_entregar: true, ...over,
  });
  const entregables = [
    delTablero({ id: 1 }),
    delTablero({ id: 2, te_toca_entregar: false }),
    delTablero({ id: 3, te_toca_entregar: 1 }),
    encargoLibre({ id: 4, te_toca_entregar: true }),
    memorando({ id: 5, te_toca_entregar: true }),
  ];
  assert.equal(entregasPendientesDelTablero({ entregables, procesoDeEncargosId: HOST, personId: YO }), 2);
  assert.equal(entregasPendientesDelTablero({ procesoDeEncargosId: HOST, personId: YO }), 0);
});
