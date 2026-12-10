import test from "node:test";
import assert from "node:assert/strict";

import { buildUserMenu, laLineaLeReparte, puestosParaEncargar } from "./UserMenuService.js";

// El servicio solo lee: se le puede dar un pool falso que despacha por el SQL que recibe.
// El orden de las comprobaciones importa — la consulta operativa lleva dentro subconsultas
// sobre `position_assignments`, así que se descarta antes que la de puestos.
const makePool = ({ org = [{ id: 1 }], positions = [], orgTree = [], rules = [], operational = [], conEntregables = [], tareasVisibles = [{ id: 1 }], general = [], paraBandejas = [], emisiones = [], emisionesMultiples = [] } = {}) => ({
  async query(sql) {
    // Las tres lecturas de las bandejas (bandejasDeLaPersona.js): el proceso que aloja los encargos
    // (dos consultas de GeneralTaskService), los entregables de la persona y lo que puede emitir.
    if (sql.includes("WHERE p.slug = ? AND pdv.status = 'active'")) return [general];
    if (sql.includes("SELECT lin.process_id")) return [general.map((fila) => ({ process_id: fila.process_id }))];
    // `conEntregables` son las configuraciones periódicas donde la persona tiene una obligación: se
    // dan como una fila de entregable de recorrido fijo creado por el lanzamiento, que es del tablero.
    if (sql.includes("AS espera_por_mi")) {
      return [[...paraBandejas, ...conEntregables.map((c, indice) => ({
        id: 9000 + indice, process_id: c.process_id, edicion_de_proceso_id: c.edicion_de_proceso_id,
        process_name: c.name, process_slug: c.slug, proceso_permanente: false,
        recorrido: "fijo", origen: "lanzamiento", created_by_person_id: null, espera_por_mi: false,
      }))]];
    }
    // Las obligaciones de emisión múltiple del tablero (emisionesMultiplesDeLaPersona.js).
    if (sql.includes("AS entregas")) return [emisionesMultiples];
    if (sql.includes("AS source_task_id")) return [emisiones];
    // Las tareas que el panel deja ver, la misma consulta que usa el panel.
    // LEFT desde D-58: una tarea de un proceso permanente no tiene periodo.
    if (sql.includes("LEFT JOIN terms trm ON trm.id = t.term_id") && sql.includes("tt.code AS term_type_code")) return [tareasVisibles];
    if (sql.includes("relation_unit_types WHERE code = 'org'")) return [org];
    if (sql.includes("operational.source_unit_type_id")) return [operational];
    if (sql.includes("FROM position_assignments pa")) return [positions];
    if (sql.includes("FROM unit_relations ur")) return [orgTree];
    if (sql.includes("INNER JOIN ediciones_de_proceso pdv")) return [rules];
    throw new Error(`consulta inesperada: ${sql.slice(0, 80)}`);
  },
});

const position = (overrides = {}) => ({
  position_id: 10,
  position_type: "titular",
  unit_id: 100,
  unit_name: "Escuela A",
  unit_label: "ESC-A",
  unit_type_id: 5,
  group_unit_id: null,
  group_unit_name: null,
  group_unit_label: null,
  cargo_id: 20,
  cargo_name: "Docente",
  ...overrides,
});

const rule = (overrides = {}) => ({
  process_id: 1,
  process_name: "Sílabo",
  process_slug: "silabo",
  edicion_de_proceso_id: 700,
  linea_id: null,
  linea_nombre: null,
  version: 1,
  rule_id: 900,
  // CON PREFIJO `linea_`, y el prefijo es el contrato: el cargo y el ámbito salieron de la regla con
  // `P10` (frente 25, 2026-10-14) porque eran copia de `lineas`. La fila que devuelve la consulta
  // mezcla las dos tablas, y `priority` se fue del todo —sólo aparecía en un `ORDER BY`—.
  linea_unit_scope_type: "unit_exact",
  linea_unit_id: 100,
  linea_unit_type_id: null,
  linea_cargo_id: null,
  position_id: null,
  recipient_policy: null,
  ...overrides,
});

const operationalRow = (overrides = {}) => ({
  process_id: 2,
  process_name: "Informe",
  process_slug: "informe",
  edicion_de_proceso_id: 800,
  linea_id: null,
  linea_nombre: null,
  version: 1,
  source_position_id: null,
  source_cargo_id: null,
  source_unit_id: null,
  source_unit_type_id: null,
  ...overrides,
});

// ⚠️ AQUI HABIA TRES PRUEBAS DE `unit_subtree`, Y SE FUERON CON EL VALOR (frente 25, P19).
// Fijaban que el ámbito alcanzara al descendiente, que no alcanzara fuera del subárbol, y que un
// CICLO en `unit_relations` no colgara el recorrido. Esa tercera era la única prueba de ciclos del
// repositorio; su materia pasa al frente 26, que los censó en seis grafos.

test("sin la relación 'org' lanza un error de configuración con statusCode 500", async () => {
  await assert.rejects(
    () => buildUserMenu(makePool({ org: [] }), 7),
    (error) => {
      assert.equal(error.statusCode, 500);
      assert.match(error.message, /relation_unit_types con code='org'/);
      return true;
    }
  );
});

test("sin puestos vigentes devuelve la forma corta, SIN unit_groups", async () => {
  const menu = await buildUserMenu(makePool({ positions: [] }), 7);
  assert.deepEqual(menu, { user_id: 7, units: [], consolidated: [], con_entregables: [], bandejas: [], emisiones_multiples: [], entregas_pendientes: 0, puestos: [] });
  assert.equal("unit_groups" in menu, false);
});

test("una regla unit_exact reparte el proceso al cargo de esa unidad y al consolidado", async () => {
  const menu = await buildUserMenu(
    makePool({ positions: [position()], rules: [rule()] }),
    7
  );

  assert.equal(menu.units.length, 1);
  assert.equal(menu.units[0].cargos.length, 1);
  const [proceso] = menu.units[0].cargos[0].processes;
  assert.equal(proceso.edicion_de_proceso_id, 700);
  assert.equal(proceso.access_source, "process");
  assert.equal(proceso.unit_id, 100);
  assert.equal(menu.consolidated[0].processes.length, 1);
});

test("una regla unit_exact de OTRA unidad no reparte nada", async () => {
  const menu = await buildUserMenu(
    makePool({ positions: [position()], rules: [rule({ linea_unit_id: 999 })] }),
    7
  );
  assert.deepEqual(menu.units[0].cargos[0].processes, []);
  assert.deepEqual(menu.consolidated[0].processes, []);
});




test("all_units reparte a cualquier puesto; unit_type solo al tipo de unidad que coincide", async () => {
  const todos = await buildUserMenu(
    makePool({ positions: [position({ unit_id: 777 })], rules: [rule({ linea_unit_scope_type: "all_units", linea_unit_id: null })] }),
    7
  );
  assert.equal(todos.units[0].cargos[0].processes.length, 1);

  const porTipo = await buildUserMenu(
    makePool({
      positions: [position({ unit_type_id: 5 })],
      rules: [rule({ linea_unit_scope_type: "unit_type", linea_unit_id: null, linea_unit_type_id: 9 })],
    }),
    7
  );
  assert.deepEqual(porTipo.units[0].cargos[0].processes, []);
});

// AQUI HABIA DOS PRUEBAS DEL PUESTO EXACTO —que mandaba sobre el ambito, y que sin puesto no casaba
// con nadie— y las dos se fueron con la politica (frente 25, P25). La primera fijaba justo lo que la
// retirada corrige: una regla alcanzaba a un puesto de OTRA unidad que la de su obligacion.
test("un position_id en la regla ya no puede saltarse el ambito de la obligacion", async () => {
  const menu = await buildUserMenu(
    makePool({ positions: [position()], rules: [rule({ position_id: 10, linea_unit_id: 999 })] }),
    7
  );
  assert.deepEqual(
    menu.units[0].cargos[0].processes,
    [],
    "la unidad de la linea es 999 y la del puesto no: la plaza ya no manda sobre ella"
  );
});

test("una regla con cargo distinto no casa aunque la unidad coincida", async () => {
  const menu = await buildUserMenu(
    makePool({ positions: [position()], rules: [rule({ linea_cargo_id: 99 })] }),
    7
  );
  assert.deepEqual(menu.units[0].cargos[0].processes, []);
});

test("el acceso operativo entra por cargo y se marca access_source='flow'", async () => {
  const menu = await buildUserMenu(
    makePool({
      positions: [position()],
      operational: [operationalRow({ source_cargo_id: 20 })],
    }),
    7
  );
  const [proceso] = menu.units[0].cargos[0].processes;
  assert.equal(proceso.edicion_de_proceso_id, 800);
  assert.equal(proceso.access_source, "flow");
});

// F36.P6.T1. Quien ocupa varios puestos y es convocada desde UNO (el turno lo anota y llega como
// `source_position_id`) ve el proceso bajo ese puesto y no bajo los demás, aunque el cargo que la
// fila arrastra del entregable sea el de otro.
test("con varios puestos, el proceso cuelga sólo del puesto desde el que se la convoca", async () => {
  const menu = await buildUserMenu(
    makePool({
      positions: [
        position(),
        position({ position_id: 11, unit_id: 200, unit_name: "Escuela B", unit_label: "ESC-B", cargo_id: 21, cargo_name: "Director" }),
      ],
      operational: [operationalRow({ source_position_id: 11, source_cargo_id: 21, source_unit_id: 200 })],
    }),
    7
  );
  const porUnidad = Object.fromEntries(menu.units.map((u) => [u.id, u.cargos.flatMap((c) => c.processes)]));
  assert.deepEqual(porUnidad[100], [], "no bajo el otro puesto");
  assert.equal(porUnidad[200].length, 1);
  assert.equal(porUnidad[200][0].edicion_de_proceso_id, 800);
  assert.equal(porUnidad[200][0].unit_id, 200);
});

test("una fila operativa sin ninguna pista de origen no engancha a nadie", async () => {
  const menu = await buildUserMenu(
    makePool({ positions: [position()], operational: [operationalRow()] }),
    7
  );
  assert.deepEqual(menu.units[0].cargos[0].processes, []);
});

test("el mismo proceso por regla y por flujo aparece UNA vez, y gana el de regla", async () => {
  const menu = await buildUserMenu(
    makePool({
      positions: [position()],
      rules: [rule({ edicion_de_proceso_id: 700 })],
      operational: [operationalRow({ edicion_de_proceso_id: 700, source_cargo_id: 20 })],
    }),
    7
  );
  assert.equal(menu.units[0].cargos[0].processes.length, 1);
  assert.equal(menu.units[0].cargos[0].processes[0].access_source, "process");
  assert.equal(menu.consolidated[0].processes.length, 1);
});

test("los procesos y los cargos salen ordenados alfabéticamente", async () => {
  const menu = await buildUserMenu(
    makePool({
      positions: [position(), position({ position_id: 11, cargo_id: 19, cargo_name: "Coordinador" })],
      rules: [
        rule({ edicion_de_proceso_id: 701, process_name: "Zeta", linea_unit_scope_type: "all_units", linea_unit_id: null }),
        rule({ edicion_de_proceso_id: 702, process_name: "Alfa", linea_unit_scope_type: "all_units", linea_unit_id: null }),
      ],
    }),
    7
  );
  assert.deepEqual(menu.units[0].cargos.map((c) => c.name), ["Coordinador", "Docente"]);
  assert.deepEqual(menu.units[0].cargos[0].processes.map((p) => p.name), ["Alfa", "Zeta"]);
  assert.deepEqual(menu.consolidated.map((c) => c.name), ["Coordinador", "Docente"]);
});

test("una unidad sin grupo se agrupa consigo misma; con grupo cuelga del grupo", async () => {
  const sinGrupo = await buildUserMenu(makePool({ positions: [position()] }), 7);
  assert.equal(sinGrupo.unit_groups.length, 1);
  assert.equal(sinGrupo.unit_groups[0].id, 100);
  assert.equal(sinGrupo.unit_groups[0].name, "Escuela A");
  assert.deepEqual(sinGrupo.unit_groups[0].units.map((u) => u.id), [100]);

  const conGrupo = await buildUserMenu(
    makePool({
      positions: [position({ group_unit_id: 50, group_unit_name: "Facultad", group_unit_label: "FAC" })],
    }),
    7
  );
  assert.equal(conGrupo.unit_groups[0].id, 50);
  assert.equal(conGrupo.unit_groups[0].label, "FAC");
  assert.deepEqual(conGrupo.unit_groups[0].units.map((u) => u.id), [100]);
  assert.equal(conGrupo.units[0].group_id, 50);
});

test("con_entregables: los procesos donde ya hay entregables, aunque la regla no alcance al puesto", async () => {
  const conEntregables = [{ edicion_de_proceso_id: 2, process_id: 2, name: "Informe", slug: "informe" }];
  const menu = await buildUserMenu(makePool({ positions: [position()], conEntregables }), 7);
  assert.deepEqual(menu.con_entregables, conEntregables);
  assert.deepEqual(menu.consolidated.flatMap((cargo) => cargo.processes), []);
});

test("con_entregables no anuncia un proceso cuyo panel no abre: el encargo aún no iniciado", async () => {
  // Quien recibe un encargo figura en él antes de tener turno; el panel le contesta 404.
  const conEntregables = [{ edicion_de_proceso_id: 1, process_id: 1, name: "Informe", slug: "informe" }];
  const menu = await buildUserMenu(makePool({ positions: [position()], conEntregables, tareasVisibles: [] }), 7);
  assert.deepEqual(menu.con_entregables, []);
});

// D-44 (F36.P4.T3): quien recibe un encargo sin tener cargo lo trabaja. Hasta entonces este caso
// afirmaba lo contrario («el panel exige un puesto») y el tablero no le cargaba nada.
test("con_entregables llega también a quien no tiene puesto vigente, si su panel abre", async () => {
  const conEntregables = [{ edicion_de_proceso_id: 1, process_id: 1, name: "Informe", slug: "informe" }];
  const menu = await buildUserMenu(makePool({ conEntregables }), 7);
  assert.deepEqual(menu, { user_id: 7, units: [], consolidated: [], con_entregables: conEntregables, bandejas: [], emisiones_multiples: [], entregas_pendientes: 0, puestos: [] });
});

test("sin puesto y sin una tarea que ver, con_entregables sigue vacío", async () => {
  const conEntregables = [{ edicion_de_proceso_id: 1, process_id: 1, name: "Informe", slug: "informe" }];
  const menu = await buildUserMenu(makePool({ conEntregables, tareasVisibles: [] }), 7);
  assert.deepEqual(menu.con_entregables, []);
});

// F36.P3.T3 (D-48): lo permanente no va al tablero de «Mis procesos». El menú lo sigue listando
// —de él saldrá su página— y lo marca; quien arma el tablero se salta lo marcado.
test("cada proceso del menú dice si es permanente, venga por regla o por un paso abierto", async () => {
  const menu = await buildUserMenu(
    makePool({
      positions: [position()],
      rules: [rule({ es_permanente: true }), rule({ process_id: 2, edicion_de_proceso_id: 701, process_name: "Informe", es_permanente: false })],
      operational: [operationalRow({ process_id: 3, edicion_de_proceso_id: 702, process_name: "Memorando", source_cargo_id: 20, es_permanente: true })],
    }),
    7
  );
  const porDefinicion = new Map(menu.consolidated.flatMap((cargo) => cargo.processes).map((p) => [p.edicion_de_proceso_id, p.permanente]));
  assert.deepEqual([...porDefinicion].sort(), [[700, true], [701, false], [702, true]]);
});

// D-55, F36.P3.T4: el menú lleva las bandejas de «Bandejas». El reparto y el agrupado tienen sus
// pruebas en relacionDelEntregable.test.js y bandejasDeLaPersona.test.js; aquí se fija que el menú
// las entrega, con y sin puesto.
test("el menú lleva las bandejas: «Encargo» y la de cada proceso permanente que alcanza a un puesto", async () => {
  const menu = await buildUserMenu(
    makePool({
      positions: [position()],
      rules: [
        rule({ process_id: 1, edicion_de_proceso_id: 700, process_name: "El que aloja los encargos", es_permanente: true }),
        rule({ process_id: 3, edicion_de_proceso_id: 703, process_name: "Memorando", es_permanente: true }),
        rule({ process_id: 2, edicion_de_proceso_id: 701, process_name: "Informe", es_permanente: false }),
      ],
      general: [{ id: 700, process_id: 1 }],
      emisiones: [{ process_id: 3, edicion_de_proceso_id: 703, source_task_id: 55, unit_id: 100, unit_label: "ESC-A", vinculo_id: 9, recorrido: "libre", nombre: "Memorando" }],
    }),
    7
  );
  assert.deepEqual(menu.bandejas.map((b) => [b.clave, b.encargo, b.nombre]), [
    ["encargo", true, null],
    ["proceso-3", false, "Memorando"],
  ]);
  assert.deepEqual(menu.bandejas[1].crear, [
    { source_task_id: 55, unit_id: 100, unit_label: "ESC-A", vinculo_id: 9, recorrido: "libre", nombre: "Memorando" },
  ]);
});

test("sin puesto, quien recibió un encargo tiene la bandeja «Encargo» con lo que espera por él", async () => {
  const menu = await buildUserMenu(
    makePool({
      general: [{ id: 700, process_id: 1 }],
      paraBandejas: [
        { id: 40, process_id: 1, edicion_de_proceso_id: 700, process_name: "El que aloja los encargos", proceso_permanente: true, recorrido: "libre", origen: "persona", created_by_person_id: 24, espera_por_mi: true, source_task_item_id: 39, en_tarea_de_puerta: true },
      ],
    }),
    7
  );
  assert.deepEqual(menu.units, []);
  assert.deepEqual(menu.bandejas, [{
    clave: "encargo", encargo: true, nombre: null, process_id: null,
    definiciones: [{ edicion_de_proceso_id: 700, nombre: "El que aloja los encargos" }],
    recibidos_pendientes: 1, crear: [],
  }]);
});

// F36.P3.T3 (D-55): el tablero es sólo de lo periódico. `con_entregables` sale del mismo reparto que
// las bandejas, así que ni lo permanente ni un encargo salido de una tarea periódica lo alimentan.
// D-60 (F42.P2.T1): el tablero tiene también lo recibido, sea encargo o de un permanente.
test("con_entregables lleva al tablero también las configuraciones de lo recibido: un encargo y un memorando", async () => {
  const fila = (over) => ({
    id: 1, process_id: 2, edicion_de_proceso_id: 20, process_name: "Informe", process_slug: "informe", proceso_permanente: false,
    recorrido: "libre", origen: "persona", created_by_person_id: 24, espera_por_mi: true, source_task_item_id: 39, ...over,
  });
  const menu = await buildUserMenu(
    makePool({
      general: [{ id: 10, process_id: 1 }],
      paraBandejas: [
        fila({ id: 1 }),
        fila({ id: 2, process_id: 3, edicion_de_proceso_id: 30, process_name: "Memorando", process_slug: "memorando", proceso_permanente: true, source_task_item_id: null }),
        fila({ id: 3, process_id: 4, edicion_de_proceso_id: 40, process_name: "Actas", process_slug: "actas", recorrido: "fijo", origen: "lanzamiento", created_by_person_id: null, source_task_item_id: null }),
      ],
    }),
    7
  );
  assert.deepEqual(menu.con_entregables.map((c) => c.edicion_de_proceso_id), [20, 30, 40]);
  assert.deepEqual(menu.bandejas.map((b) => [b.clave, b.recibidos_pendientes]), [["encargo", 1], ["proceso-3", 1]]);
});

test("emisiones_multiples: la obligación periódica que la línea reparte al puesto, con cero entregas", async () => {
  const pool = makePool({
    positions: [position()],
    rules: [rule()],
    emisionesMultiples: [{
      process_id: 1, process_name: "Sílabo", edicion_de_proceso_id: 700, source_task_id: 26,
      start_date: "2026-09-01", end_date: "2027-02-28", term_name: "Semestre", unit_id: 100,
      unit_label: "ESC-A", vinculo_id: 2, nombre: "Sílabo", entregas: 0,
    }],
  });
  const menu = await buildUserMenu(pool, 7);
  assert.deepEqual(menu.emisiones_multiples.map((una) => [una.source_task_id, una.vinculo_id, una.entregas]), [[26, 2, 0]]);
});

// F36.P2.T5: lo que el servidor pregunta antes de aceptar una entrega más de una obligación. Es el
// mismo menú con la misma pregunta que `emisiones_multiples`, así que tienen que coincidir.
test("laLineaLeReparte: sí a quien la línea reparte la configuración en esa unidad, y a nadie más", async () => {
  const coordinador = makePool({
    positions: [position({ cargo_id: 21, cargo_name: "Coordinador" })],
    rules: [rule({ linea_cargo_id: 21 })],
  });
  assert.equal(await laLineaLeReparte(coordinador, 7, { definitionId: 700, unitId: 100 }), true);
  assert.equal(await laLineaLeReparte(coordinador, 7, { definitionId: 700, unitId: 101 }), false, "en otra unidad, no");
  assert.equal(await laLineaLeReparte(coordinador, 7, { definitionId: 701, unitId: 100 }), false, "otra configuración, no");

  // El docente tiene un puesto en la misma unidad, pero la línea es del cargo del coordinador.
  const docente = makePool({ positions: [position()], rules: [rule({ linea_cargo_id: 21 })] });
  assert.equal(await laLineaLeReparte(docente, 8, { definitionId: 700, unitId: 100 }), false);

  // Llegar al proceso por un turno abierto no da la obligación.
  const porTurno = makePool({
    positions: [position()],
    operational: [operationalRow({ edicion_de_proceso_id: 700, source_position_id: 10, source_unit_id: 100 })],
  });
  assert.equal(await laLineaLeReparte(porTurno, 8, { definitionId: 700, unitId: 100 }), false);

  assert.equal(await laLineaLeReparte(makePool(), 9, { definitionId: 700, unitId: 100 }), false, "sin puesto, no");
});

// D-59 (F40.P6.T3): desde qué puestos encarga la persona, el principal primero.
test("puestosParaEncargar pone el principal primero y dice cargo y unidad", () => {
  const puestos = puestosParaEncargar([
    { position_id: "41", unit_id: "9", unit_name: "SI", unit_label: null, cargo_name: "Docente", principal: 0 },
    { position_id: "25", unit_id: "8", unit_name: "TI", unit_label: "Tecnologías", cargo_name: "Docente", principal: 1 },
  ]);
  assert.deepEqual(puestos, [
    { position_id: 25, unit_id: 8, unit_name: "Tecnologías", cargo_name: "Docente", principal: true },
    { position_id: 41, unit_id: 9, unit_name: "SI", cargo_name: "Docente", principal: false },
  ]);
});
