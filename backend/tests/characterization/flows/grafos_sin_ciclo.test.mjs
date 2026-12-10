// La base rechaza una arista que cierra un ciclo (frente 26, D-01), y un linaje no cierra un
// círculo (D-10): los que escribe el programa no cambian, y el de las líneas se corrige sin cerrarlo.
//
// ── Por qué asierta contra SQL ────────────────────────────────────────────────────────────
// La regla vive en un disparador, `rechazar_ciclo_de_aristas`, justamente para que valga por
// CUALQUIER vía de escritura, también por las que no pasan por un servicio. Por HTTP sólo se
// llega a las vías que ya llevan su guardia en el código, y ese guardia responde antes: la
// respuesta no diría si la base sabe defenderse sola. El oráculo es la base.
//
// ── Por qué no deja nada ──────────────────────────────────────────────────────────────────
// Una vida que ya empezó no se borra (`rechazar_borrado_de_vida_empezada`), así que estas
// unidades no se podrían limpiar. Cada caso va en UNA sola cadena de varias sentencias, que
// PostgreSQL ejecuta como una transacción implícita: el error de la última lo deshace todo.
// Los casos que deben ENTRAR terminan con un error puesto a propósito, `fin_de_prueba`, y lo
// que se comprueba es que el error sea ése y no el del disparador. Los ids van escritos, sin
// pasar por las secuencias, para que los goldens de las demás suites no se muevan.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { waitForReady } from "../lib/readiness.mjs";
import { query, closeDb } from "../lib/db.mjs";

before(async () => {
  await waitForReady();
});
after(async () => {
  await closeDb();
});

const ORG = "(SELECT id FROM relation_unit_types WHERE code = 'org')";
const ORGANO = "(SELECT id FROM relation_unit_types WHERE code = 'organo')";

// Trece unidades jerárquicas y un órgano colegiado (la 9007), todas rigiendo desde 2019, y un
// tipo de relación que no comparte grafo con nadie.
const ESCENARIO = `
  INSERT INTO unit_types (id, name, naturaleza, funcion)
  VALUES (9001, 'Tipo de prueba', 'jerarquica', NULL), (9002, 'Consejo de prueba', 'colegiado', 'gobierno');
  INSERT INTO relation_unit_types (id, code, name) VALUES (9003, 'funcional_prueba', 'Funcional');
  INSERT INTO units (id, name, slug, unit_type_id)
  SELECT 9000 + g, 'U' || g, 'ciclo-u' || g, CASE WHEN g = 7 THEN 9002 ELSE 9001 END FROM generate_series(1, 13) g;
  INSERT INTO unit_vigencias (unit_id, vigente_desde, inicio_origen)
  SELECT id, DATE '2019-01-01', 'carga_inicial' FROM units WHERE id > 9000;
  INSERT INTO processes (id, name, slug, ciclo)
  SELECT 9000 + g, 'P' || g, 'ciclo-p' || g, 'periodico' FROM generate_series(1, 3) g;
  INSERT INTO process_vigencias (process_id, vigente_desde, inicio_origen)
  SELECT id, DATE '2019-01-01', 'carga_inicial' FROM processes WHERE id > 9000;
`;

let siguiente = 9000;
const arista = (tipo, padre, hijo, { desde = "2019-01-01", hasta = null } = {}) => {
  siguiente += 1;
  const inicio = desde ? `DATE '${desde}', 'carga_inicial'` : "NULL, NULL";
  const fin = hasta ? `DATE '${hasta}', 'carga_inicial'` : "NULL, NULL";
  return `INSERT INTO unit_relations (id, relation_type_id, parent_unit_id, child_unit_id, vigente_desde, inicio_origen, vigente_hasta, fin_origen)
          VALUES (${siguiente}, ${tipo}, ${9000 + padre}, ${9000 + hijo}, ${inicio}, ${fin});`;
};
const aristaDeProceso = (padre, hijo) => {
  siguiente += 1;
  return `INSERT INTO process_relations (id, parent_process_id, child_process_id, vigente_desde, inicio_origen)
          VALUES (${siguiente}, ${9000 + padre}, ${9000 + hijo}, DATE '2019-01-01', 'carga_inicial');`;
};
const FIN = `DO $$ BEGIN RAISE EXCEPTION 'fin_de_prueba'; END $$;`;

// Ejecuta el escenario y las sentencias en una transacción implícita y devuelve el error que la
// deshizo. Siempre hay uno: el del disparador o el `fin_de_prueba`.
const errorDe = async (...sentencias) => {
  try {
    await query([ESCENARIO, ...sentencias, FIN].join("\n"));
  } catch (error) {
    return error;
  }
  throw new Error("la transacción de prueba terminó sin error: habría dejado filas en la base");
};

const esRechazoPorCiclo = (error, quien) => {
  assert.equal(error.code, "23001", `se esperaba el rechazo del disparador y llegó: ${error.message}`);
  assert.match(error.message, /cerraría un ciclo/);
  if (quien) assert.match(error.message, quien);
};
const entro = (error) => assert.equal(error.message, "fin_de_prueba");

test("organigrama: un ciclo de tres unidades por la relación orgánica se rechaza", async () => {
  const error = await errorDe(arista(ORG, 1, 2), arista(ORG, 2, 3), arista(ORG, 3, 1));
  esRechazoPorCiclo(error, /«U3» ya depende de «U1»/);
});

test("organigrama: un ciclo de dos unidades se rechaza", async () => {
  esRechazoPorCiclo(await errorDe(arista(ORG, 1, 2), arista(ORG, 2, 1)));
});

test("organigrama: el ciclo que cruza «orgánica» con «es órgano de» se rechaza", async () => {
  // La 7 es órgano de la 3, que desciende de la 1; colgar la 1 de la 7 vuelve a la 1.
  const error = await errorDe(arista(ORG, 1, 2), arista(ORG, 2, 3), arista(ORGANO, 3, 7), arista(ORG, 7, 1));
  esRechazoPorCiclo(error, /«U7» ya depende de «U1»/);
});

test("organigrama: un tipo que no comparte grafo es otro grafo, con su propio ciclo", async () => {
  entro(await errorDe(arista(ORG, 1, 2), arista(ORG, 2, 3), arista(9003, 3, 1)));
  esRechazoPorCiclo(await errorDe(arista(9003, 3, 1), arista(9003, 1, 3)));
});

test("organigrama: dos aristas que no coinciden ningún día no son un ciclo", async () => {
  const terminada = arista(ORG, 8, 9, { desde: "2020-01-01", hasta: "2021-01-01" });
  entro(await errorDe(terminada, arista(ORG, 9, 8, { desde: "2022-01-01" })));
  esRechazoPorCiclo(await errorDe(terminada, arista(ORG, 9, 8, { desde: "2020-06-01", hasta: "2020-09-01" })));
});

test("organigrama: un borrador cuenta, porque puede entrar en vigor cualquier día", async () => {
  esRechazoPorCiclo(await errorDe(arista(ORG, 10, 11, { desde: null }), arista(ORG, 11, 10)));
});

test("organigrama: reemparejar un borrador no puede cerrar un ciclo, y fecharlo no recorre nada", async () => {
  const base = [arista(ORG, 1, 2), arista(ORG, 2, 3), arista(ORG, 10, 11, { desde: null })];
  const borrador = "parent_unit_id = 9010 AND child_unit_id = 9011";
  esRechazoPorCiclo(
    await errorDe(...base, `UPDATE unit_relations SET parent_unit_id = 9003, child_unit_id = 9001 WHERE ${borrador};`)
  );
  entro(
    await errorDe(...base, `UPDATE unit_relations SET vigente_desde = DATE '2019-01-01', inicio_origen = 'carga_inicial' WHERE ${borrador};`)
  );
});

test("procesos: un ciclo en el árbol de procesos se rechaza", async () => {
  const error = await errorDe(aristaDeProceso(1, 2), aristaDeProceso(2, 3), aristaDeProceso(3, 1));
  esRechazoPorCiclo(error, /«P3» ya depende de «P1»/);
});

// --- LOS LINAJES (D-10) ---------------------------------------------------------------------------

const esRechazoDe = (error, frase) => {
  assert.equal(error.code, "23001", `se esperaba el rechazo de un disparador y llegó: ${error.message}`);
  assert.match(error.message, frase);
};

// Tres líneas ya retiradas, cada una de un proceso de la prueba: sólo una retirada puede ser sucedida.
const LINEAS = `
  INSERT INTO lineas (id, process_id, nombre, effective_from, effective_to)
  SELECT 9000 + g, 9000 + g, 'L' || g, DATE '2020-01-01', DATE '2021-01-01' FROM generate_series(1, 3) g;
  UPDATE lineas SET linea_anterior_id = 9001 WHERE id = 9002;
  UPDATE lineas SET linea_anterior_id = 9002 WHERE id = 9003;
`;
const vieneDe = (linea, anterior) =>
  `UPDATE lineas SET linea_anterior_id = ${anterior ? 9000 + anterior : "NULL"} WHERE id = ${9000 + linea};`;

test("líneas: el cambio que cierra un círculo se rechaza, a dos y a tres pasos", async () => {
  esRechazoDe(await errorDe(LINEAS, vieneDe(1, 3)), /cerraría un círculo: «L3» ya viene de «L1»/);
  esRechazoDe(await errorDe(LINEAS, vieneDe(1, 2)), /cerraría un círculo: «L2» ya viene de «L1»/);
});

test("líneas: el enlace se corrige y se quita mientras no cierre un círculo", async () => {
  // La 3 pasa a venir de la 1, la 2 se queda sin anterior y entonces la 1 puede venir de la 2.
  entro(await errorDe(LINEAS, vieneDe(3, 1), vieneDe(2, null), vieneDe(1, 2)));
});

// Dos corridas y dos mensajes sobre filas de la fixture: lo que escribe el programa no cambia.
const CORRIDAS = `
  INSERT INTO process_runs (id, edicion_de_proceso_id, source_run_id)
  SELECT 9000 + g, (SELECT MIN(id) FROM ediciones_de_proceso), CASE WHEN g = 2 THEN 9001 END
    FROM generate_series(1, 3) g;
`;
const MENSAJES = `
  INSERT INTO chat_conversations (id, type, created_by) VALUES (9001, 'group', (SELECT MIN(id) FROM persons));
  INSERT INTO chat_messages (id, conversation_id, sender_person_id, content, reply_to_message_id)
  SELECT 9000 + g, 9001, (SELECT MIN(id) FROM persons), 'm' || g, CASE WHEN g = 2 THEN 9001 END
    FROM generate_series(1, 3) g;
`;

test("linajes del programa: el origen de una corrida no cambia, ni para quitarlo ni para ponerlo", async () => {
  const noCambia = /No se puede cambiar process_runs\.source_run_id una vez escrito/;
  esRechazoDe(await errorDe(CORRIDAS, "UPDATE process_runs SET source_run_id = 9003 WHERE id = 9002;"), noCambia);
  esRechazoDe(await errorDe(CORRIDAS, "UPDATE process_runs SET source_run_id = NULL WHERE id = 9002;"), noCambia);
  esRechazoDe(await errorDe(CORRIDAS, "UPDATE process_runs SET source_run_id = 9002 WHERE id = 9001;"), noCambia);
  // Escribir el mismo valor no es cambiarlo: el editor genérico manda la fila entera.
  entro(await errorDe(CORRIDAS, "UPDATE process_runs SET source_run_id = 9001, reason = 'igual' WHERE id = 9002;"));
});

test("linajes del programa: una fila no viene de sí misma", async () => {
  const error = await errorDe(
    "INSERT INTO process_runs (id, edicion_de_proceso_id, source_run_id) VALUES (9009, (SELECT MIN(id) FROM ediciones_de_proceso), 9009);"
  );
  assert.equal(error.code, "23514");
  assert.equal(error.constraint, "ck_process_runs_no_viene_de_si_misma");
});

test("linajes del programa: una respuesta no cambia de mensaje, pero se queda sin él si se borra", async () => {
  esRechazoDe(
    await errorDe(MENSAJES, "UPDATE chat_messages SET reply_to_message_id = 9003 WHERE id = 9002;"),
    /No se puede cambiar chat_messages\.reply_to_message_id una vez escrito/
  );
  entro(await errorDe(MENSAJES, "DELETE FROM chat_messages WHERE id = 9001;"));
});
