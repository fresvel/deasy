// Las dos versiones: la del formato y la de la configuración (frente 25, fase 4 — D-18 y D-28).
//
// Fija dos cosas distintas:
//
//  1. LOS TRES CANDADOS DE LA BASE, contra SQL y no por HTTP, por la misma razón que
//     `grafos_sin_ciclo`: viven en disparadores para valer por cualquier vía, y por HTTP el guardia
//     del código responde antes. Cada caso va en una cadena de sentencias que PostgreSQL ejecuta
//     como transacción implícita y que termina en error, así que no deja nada.
//
//     ⚠️ El tercer candado se comprueba AL CONFIRMAR (`DEFERRABLE INITIALLY DEFERRED`), y estas
//     cadenas nunca confirman: `SET CONSTRAINTS ALL IMMEDIATE` lo adelanta para verlo.
//
//  2. EL ARRASTRE, por HTTP, que es donde vive: publicar una edición saca la versión siguiente de
//     cada línea que tenía vigente la anterior. Este sí confirma, y limpia lo suyo al terminar.
//
// Va el último (un `z` más que nadie): el arrastre inserta versiones y hace avanzar la secuencia.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { get, patch } from "../lib/http.mjs";
import { tokenFor } from "../lib/auth.mjs";
import { waitForReady } from "../lib/readiness.mjs";
import { query, closeDb } from "../lib/db.mjs";
import { FIXTURE } from "../config.mjs";

// Un formato con dos ediciones (la 1.0.0 publicada y la 2.0.0 en borrador) y dos líneas del mismo
// proceso que lo comparten. La línea A tiene además un borrador que ya usa la edición nueva.
//
//   línea 9301 (A)  v1.0.0 vigente  -> edición 9311 (1.0.0)
//                   v1.1.0 borrador -> edición 9312 (2.0.0)
//   línea 9302 (B)  v1.0.0 vigente  -> edición 9311 (1.0.0)
// El proceso es el periódico de pruebas del harness (`setup/proceso_periodico.mjs`), y sus versiones
// llevan el tipo Semestre: varios casos enlazan una edición sin decir la emisión, que nace única, y
// la emisión única no cabe en un proceso permanente (F36.P1.T1). Hasta el 2026-12-08 era el Proceso
// por defecto, con el tipo Permanente.
const PROCESO = String(FIXTURE.periodicProcessId);
const SEMESTRE = "(SELECT id FROM term_types WHERE code = 'SEM')";
const ESCENARIO = `
  INSERT INTO formatos (id, code, display_name) VALUES
    (9310, 'dos-versiones-informe', 'Informe de prueba'),
    (9320, 'dos-versiones-acta', 'Acta de prueba');
  INSERT INTO ediciones_de_formato (id, formato_id, version, lifecycle_state, base_object_prefix, archivos) VALUES
    (9311, 9310, '1.0.0', 'published', 'pruebas/dos-versiones/1.0.0/', '{}'),
    (9312, 9310, '2.0.0', 'draft',     'pruebas/dos-versiones/2.0.0/', '{}'),
    (9321, 9320, '1.0.0', 'published', 'pruebas/dos-versiones-acta/1.0.0/', '{}');
  -- Recorrido fijo (D-59: lo periódico no admite el libre), así que la edición que se publica
  -- declara su paso de entrega.
  INSERT INTO pasos_declarados (id, accion, edicion_id, orden) VALUES (9351, 'entrega', 9312, 1);
  INSERT INTO participantes_declarados (paso_id, orden, resolver_type) VALUES (9351, 1, 'task_assignee');
  INSERT INTO lineas (id, process_id, nombre, unit_naturaleza, effective_from) VALUES
    (9301, ${PROCESO}, 'Dos versiones · A', 'jerarquica', DATE '2020-01-01'),
    (9302, ${PROCESO}, 'Dos versiones · B', 'colegiado',  DATE '2020-01-01');
  INSERT INTO ediciones_de_proceso (id, linea_id, version, status, effective_from) VALUES
    (9331, 9301, '1.0.0', 'draft', DATE '2020-01-01'),
    (9332, 9301, '1.1.0', 'draft', DATE '2020-01-01'),
    (9333, 9302, '1.0.0', 'draft', DATE '2020-01-01');
  INSERT INTO periodos_de_edicion (edicion_de_proceso_id, term_type_id)
  SELECT id, ${SEMESTRE} FROM ediciones_de_proceso WHERE id IN (9331, 9332, 9333);
  INSERT INTO vinculos (id, edicion_de_proceso_id, edicion_id, emision, recorrido) VALUES
    (9341, 9331, 9311, 'multiple', 'fijo'),
    (9342, 9332, 9312, 'multiple', 'fijo'),
    (9343, 9333, 9311, 'multiple', 'fijo');
  UPDATE ediciones_de_proceso SET status = 'active' WHERE id IN (9331, 9333);
`;
// Lo que el escenario y el arrastre dejan, en el orden que las claves ajenas piden. Los vínculos
// de las versiones se van en cascada con ellas.
const LIMPIEZA = `
  DELETE FROM ediciones_de_proceso WHERE linea_id IN (9301, 9302);
  DELETE FROM lineas WHERE id IN (9301, 9302);
  DELETE FROM pasos_declarados WHERE edicion_id IN (9311, 9312, 9321);
  DELETE FROM ediciones_de_formato WHERE formato_id IN (9310, 9320);
  DELETE FROM formatos WHERE id IN (9310, 9320);
`;
const FIN = `DO $$ BEGIN RAISE EXCEPTION 'fin_de_prueba'; END $$;`;
const AL_CONFIRMAR = "SET CONSTRAINTS ALL IMMEDIATE;";

const errorDe = async (...sentencias) => {
  try {
    await query([ESCENARIO, ...sentencias, FIN].join("\n"));
  } catch (error) {
    return error;
  }
  return assert.fail("la cadena tenía que terminar en error");
};
const entra = async (...sentencias) => {
  const error = await errorDe(...sentencias);
  assert.match(error.message, /fin_de_prueba/, `tenía que entrar y la base dijo: ${error.message}`);
};
const rechaza = async (patron, ...sentencias) => {
  const error = await errorDe(...sentencias);
  assert.match(error.message, patron);
};

before(async () => {
  await waitForReady();
  await query(LIMPIEZA);
});
after(async () => {
  await query(LIMPIEZA);
  await closeDb();
});

// ── (a) Los vínculos de una versión que no es borrador no se tocan ─────────────────────────────

test("el escenario entero entra: armar en borrador y activar después es el camino", async () => {
  await entra(AL_CONFIRMAR);
});

test("no se agrega un entregable a una versión vigente", async () => {
  await rechaza(
    /ya no es un borrador/,
    "INSERT INTO vinculos (edicion_de_proceso_id, edicion_id) VALUES (9331, 9321);"
  );
});

test("no se cambia la edición ni el modo de un entregable de una versión vigente", async () => {
  await rechaza(/ya no es un borrador/, "UPDATE vinculos SET edicion_id = 9312 WHERE id = 9341;");
  await rechaza(/ya no es un borrador/, "UPDATE vinculos SET emision = 'unica' WHERE id = 9341;");
});

test("no se quita un entregable de una versión vigente, ni de una retirada", async () => {
  await rechaza(/ya no es un borrador/, "DELETE FROM vinculos WHERE id = 9341;");
  await rechaza(
    /ya no es un borrador/,
    "UPDATE ediciones_de_proceso SET status = 'retired' WHERE id = 9331;",
    "DELETE FROM vinculos WHERE id = 9341;"
  );
});

test("en un borrador sí se agrega, se cambia y se quita", async () => {
  await entra(
    "INSERT INTO vinculos (edicion_de_proceso_id, edicion_id) VALUES (9332, 9321);",
    "UPDATE vinculos SET recorrido = 'fijo' WHERE id = 9342;",
    "DELETE FROM vinculos WHERE id = 9342;"
  );
});

test("un entregable no se mueve de una versión a otra", async () => {
  await rechaza(
    /no se mueve de una versión a otra/,
    "INSERT INTO ediciones_de_proceso (id, linea_id, version, status, effective_from) VALUES (9334, 9302, '1.1.0', 'draft', DATE '2020-01-01');",
    "UPDATE vinculos SET edicion_de_proceso_id = 9334 WHERE id = 9342;"
  );
});

test("borrar una versión se lleva sus vínculos: el candado no estorba a la cascada", async () => {
  await entra("DELETE FROM ediciones_de_proceso WHERE id = 9332;");
});

// ── (b) Una sola edición de cada formato en una versión ────────────────────────────────────────

test("una versión no admite dos ediciones del mismo formato", async () => {
  await rechaza(
    /ya tiene una edición de "Informe de prueba"/,
    "INSERT INTO vinculos (edicion_de_proceso_id, edicion_id) VALUES (9332, 9311);"
  );
});

test("cambiar la edición que ya tiene por otra del mismo formato sí entra", async () => {
  await entra("UPDATE vinculos SET edicion_id = 9311 WHERE id = 9342;");
});

// ── (c) Una versión vigente sólo apunta a ediciones publicadas ─────────────────────────────────

test("no se activa una versión con una edición en borrador", async () => {
  await rechaza(
    /solo puede usar ediciones publicadas/,
    "UPDATE ediciones_de_proceso SET status = 'retired' WHERE id = 9331;",
    "UPDATE ediciones_de_proceso SET status = 'active' WHERE id = 9332;",
    AL_CONFIRMAR
  );
});

test("no se retira una edición que una versión vigente está usando", async () => {
  await rechaza(
    /solo puede usar ediciones publicadas/,
    "UPDATE ediciones_de_formato SET lifecycle_state = 'retired' WHERE id = 9311;",
    AL_CONFIRMAR
  );
});

test("retirar la anterior y publicar la nueva sin mover las líneas no se confirma", async () => {
  await rechaza(
    /solo puede usar ediciones publicadas/,
    "UPDATE ediciones_de_formato SET lifecycle_state = 'retired' WHERE id = 9311;",
    "UPDATE ediciones_de_formato SET lifecycle_state = 'published' WHERE id = 9312;",
    AL_CONFIRMAR
  );
});

test("una edición sin uso vigente se retira sin problema", async () => {
  await entra("UPDATE ediciones_de_formato SET lifecycle_state = 'retired' WHERE id = 9321;", AL_CONFIRMAR);
});

// ── El arrastre (D-28), por HTTP ───────────────────────────────────────────────────────────────

const versiones = async (lineaId) => {
  const rows = await query(
    `SELECT pdv.version, pdv.status, ed.version AS edicion
       FROM ediciones_de_proceso pdv
       INNER JOIN vinculos v ON v.edicion_de_proceso_id = pdv.id
       INNER JOIN ediciones_de_formato ed ON ed.id = v.edicion_id
      WHERE pdv.linea_id = $1
      ORDER BY pdv.version`,
    [lineaId]
  );
  return rows.map((r) => `${r.version} ${r.status} -> ${r.edicion}`);
};

test("publicar la edición nueva dice antes a qué líneas alcanza, y las arrastra a las dos", async () => {
  await query(ESCENARIO);
  const token = await tokenFor("admin");

  const alcance = await get("/admin/sql/ediciones_de_formato/9312/alcance-de-publicar", { token });
  assert.equal(alcance.status, 200);
  assert.deepEqual(
    alcance.body.lineas.map((l) => [l.linea_nombre, l.de_version, l.a_version, l.de_edicion, l.a_edicion]),
    [
      ["Dos versiones · A", "1.0.0", "1.0.1", "1.0.0", "2.0.0"],
      ["Dos versiones · B", "1.0.0", "1.0.1", "1.0.0", "2.0.0"],
    ]
  );

  const publicada = await patch("/admin/sql/ediciones_de_formato/9312/publish", { token });
  assert.equal(publicada.status, 200, JSON.stringify(publicada.body));
  assert.deepEqual(
    publicada.body.lineas_arrastradas.map((l) => [l.linea_nombre, l.de_version, l.a_version]),
    [
      ["Dos versiones · A", "1.0.0", "1.0.1"],
      ["Dos versiones · B", "1.0.0", "1.0.1"],
    ]
  );

  // La vigente anterior queda retirada CON su edición: es la foto de lo que se lanzó con ella. La
  // nueva es un parche de la vigente, y el borrador de la línea A conserva su número.
  assert.deepEqual(await versiones(9301), [
    "1.0.0 retired -> 1.0.0",
    "1.0.1 active -> 2.0.0",
    "1.1.0 draft -> 2.0.0",
  ]);
  assert.deepEqual(await versiones(9302), ["1.0.0 retired -> 1.0.0", "1.0.1 active -> 2.0.0"]);

  // Ya no queda nadie que arrastrar.
  const despues = await get("/admin/sql/ediciones_de_formato/9312/alcance-de-publicar", { token });
  assert.deepEqual(despues.body.lineas, []);
});
