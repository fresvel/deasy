// LA EMISIÓN ÚNICA SÓLO CABE EN UN PROCESO PERIÓDICO (F36.P1.T1, D-52 y D-54).
//
// Un entregable de emisión única lo crea el lanzamiento, una vez por periodo; un proceso permanente
// no tiene periodos que lo repitan. La regla vive en la base, en dos disparadores, porque a la
// combinación se llega por dos lados y por más de una vía:
//
//   · desde el VÍNCULO  — enlazar o dejar en emisión única una plantilla de un proceso que ya es
//                         permanente (`trg_emision_unica_solo_periodico`);
//   · desde el PERIODO  — dar el tipo Permanente a un proceso que ya tiene, en cualquier versión de
//                         cualquier línea, un vínculo de emisión única (`trg_permanente_o_periodico`).
//
// Es regla del eje `emision` y no mira `recorrido`.
//
// Lo que se fija por HTTP es el contrato que ve la pantalla de quien configura: 409 y la frase del
// esquema, por las tres rutas que escriben (el CRUD de vínculos, el de tipos de periodo y el
// guardado de una plantilla nueva). Lo que no pasa por un servicio —mover un vínculo de versión—
// se comprueba contra la base, que es donde vive la regla (misma excepción que `dos_versiones` y
// `grafos_sin_ciclo`: cada sentencia corre en una transacción que termina en error y no deja filas).
//
//   proceso 9601  PERMANENTE     línea 9601 · versión 9611 (borrador, tipo Permanente)
//                                  vínculo 9641 -> edición 9631, emisión múltiple, recorrido fijo
//   proceso 9602  SIN TIPO AÚN   línea 9602 · versión 9612 (borrador) -> vínculo 9642, emisión ÚNICA
//                                línea 9603 · versión 9613 (borrador), sin vínculos

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { post, put } from "../lib/http.mjs";
import { tokenFor } from "../lib/auth.mjs";
import { waitForReady } from "../lib/readiness.mjs";
import { matchSnapshot } from "../lib/snapshot.mjs";
import { normalize } from "../lib/normalize.mjs";
import { query, closeDb, cleanupDraftArtifactByCode } from "../lib/db.mjs";

const SUITE = "emision_unica_solo_periodico";

const PERMANENTE = { proceso: 9601, version: 9611, vinculo: 9641 };
const SIN_TIPO = { proceso: 9602, version: 9612, otraVersion: 9613, vinculo: 9642 };
// El código que el servidor da a la plantilla del caso que la guarda: sale de su nombre.
const PLANTILLA = { nombre: "zz char emision unica en permanente", code: "zz-char-emision-unica-en-permanente" };

const FRASE_DEL_VINCULO = /^El proceso es permanente: un entregable de emision unica .* Dale emision multiple\.$/;
const FRASE_DEL_PERIODO = /^El proceso tiene entregables de emision unica: .* Dales emision multiple\.$/;

const ESCENARIO = `
  INSERT INTO processes (id, name, slug) VALUES
    (9601, 'Emisión única · permanente', 'zz-char-emision-permanente'),
    (9602, 'Emisión única · sin tipo de periodo', 'zz-char-emision-sin-tipo');
  INSERT INTO catalogo_documental (id, code, display_name) VALUES
    (9621, 'zz-char-emision-informe', 'Informe de prueba'),
    (9622, 'zz-char-emision-acta', 'Acta de prueba');
  INSERT INTO ediciones (id, catalogo_documental_id, storage_version, lifecycle_state, base_object_prefix, available_formats) VALUES
    (9631, 9621, '1.0.0', 'published', 'pruebas/emision-informe/1.0.0/', '{}'),
    (9632, 9622, '1.0.0', 'published', 'pruebas/emision-acta/1.0.0/', '{}');
  INSERT INTO lineas (id, process_id, nombre, unit_naturaleza, effective_from) VALUES
    (9601, 9601, 'Emisión única · permanente', 'colegiado', DATE '2020-01-01'),
    (9602, 9602, 'Emisión única · sin tipo A', 'colegiado', DATE '2020-01-01'),
    (9603, 9602, 'Emisión única · sin tipo B', 'jerarquica', DATE '2020-01-01');
  INSERT INTO process_definition_versions (id, linea_id, definition_version, status, effective_from) VALUES
    (9611, 9601, '1.0.0', 'draft', DATE '2020-01-01'),
    (9612, 9602, '1.0.0', 'draft', DATE '2020-01-01'),
    (9613, 9603, '1.0.0', 'draft', DATE '2020-01-01');
  INSERT INTO process_definition_period_types (process_definition_id, term_type_id)
    VALUES (9611, (SELECT id FROM term_types WHERE code = 'PERM'));
  INSERT INTO vinculos (id, process_definition_id, edicion_id, emision, recorrido) VALUES
    (9641, 9611, 9631, 'multiple', 'fijo'),
    (9642, 9612, 9632, 'unica', 'fijo');
`;
// Los vínculos y los tipos de periodo de las versiones se van en cascada con ellas.
const LIMPIEZA = `
  DELETE FROM process_definition_versions WHERE linea_id IN (9601, 9602, 9603);
  DELETE FROM lineas WHERE id IN (9601, 9602, 9603);
  DELETE FROM ediciones WHERE catalogo_documental_id IN (9621, 9622);
  DELETE FROM catalogo_documental WHERE id IN (9621, 9622);
  DELETE FROM processes WHERE id IN (9601, 9602);
`;
const limpiar = async () => {
  await cleanupDraftArtifactByCode(PLANTILLA.code);
  await query(LIMPIEZA);
};

// Una cadena de sentencias contra la base, deshecha siempre: varias sentencias en una sola consulta
// corren en una transacción implícita, así que o la rechaza la regla o la deshace el error del final.
const FIN = `DO $$ BEGIN RAISE EXCEPTION 'fin_de_prueba'; END $$;`;
const errorDe = async (sentencia) => {
  try {
    await query(`${sentencia}\n${FIN}`);
  } catch (error) {
    return error;
  }
  return assert.fail("la cadena tenía que terminar en error");
};
const entra = async (sentencia) => {
  const error = await errorDe(sentencia);
  assert.match(error.message, /fin_de_prueba/, `tenía que entrar y la base dijo: ${error.message}`);
};
const rechaza = async (frase, sentencia) => {
  const error = await errorDe(sentencia);
  assert.equal(error.code, "23001", `se esperaba el rechazo del disparador y llegó: ${error.message}`);
  assert.match(error.message, frase);
};

const emisionDe = async (vinculoId) =>
  (await query("SELECT emision FROM vinculos WHERE id = $1", [vinculoId]))[0]?.emision ?? null;
const tiposDe = async (procesoId) =>
  (await query(
    `SELECT tt.code
       FROM lineas l
       INNER JOIN process_definition_versions v ON v.linea_id = l.id
       INNER JOIN process_definition_period_types p ON p.process_definition_id = v.id
       INNER JOIN term_types tt ON tt.id = p.term_type_id
      WHERE l.process_id = $1
      ORDER BY tt.code`,
    [procesoId],
  )).map((fila) => fila.code);
const tipoDePeriodo = async (code) => Number((await query("SELECT id FROM term_types WHERE code = $1", [code]))[0].id);

before(async () => {
  await waitForReady();
  await limpiar();
  await query(ESCENARIO);
});
after(async () => {
  await limpiar();
  await closeDb();
});

// ── Desde el vínculo: el proceso ya es permanente ──────────────────────────────────────────────

test("pasar a emisión única el vínculo de un proceso permanente -> 409 con la frase de la regla", async () => {
  const token = await tokenFor("admin");
  const res = await put("/admin/sql/vinculos", {
    token,
    body: { keys: { id: PERMANENTE.vinculo }, data: { emision: "unica" } },
  });
  matchSnapshot(SUITE, "vinculo_a_emision_unica_en_permanente", { status: res.status, body: normalize(res.body) });
  assert.equal(res.status, 409, `la base debe rechazarlo: ${JSON.stringify(res.body)}`);
  assert.match(String(res.body?.message || ""), FRASE_DEL_VINCULO);
  assert.equal(await emisionDe(PERMANENTE.vinculo), "multiple", "lo rechazado no se escribe");
});

test("el recorrido no cuenta: en lo permanente la emisión múltiple admite fijo y libre", async () => {
  const token = await tokenFor("admin");
  for (const recorrido of ["libre", "fijo"]) {
    const res = await put("/admin/sql/vinculos", {
      token,
      body: { keys: { id: PERMANENTE.vinculo }, data: { recorrido } },
    });
    assert.equal(res.status, 200, `recorrido ${recorrido} debe entrar: ${JSON.stringify(res.body)}`);
  }
  // Y la emisión única no entra con ninguno de los dos.
  for (const recorrido of ["fijo", "libre"]) {
    await rechaza(FRASE_DEL_VINCULO, `UPDATE vinculos SET emision = 'unica', recorrido = '${recorrido}' WHERE id = ${PERMANENTE.vinculo};`);
  }
});

test("guardar una plantilla nueva de emisión única en un proceso permanente -> 409, y no queda nada", async () => {
  const token = await tokenFor("admin");
  const res = await post("/admin/sql/ediciones/draft", {
    token,
    form: {
      display_name: PLANTILLA.nombre,
      process_definition_id: String(PERMANENTE.version),
      // Sin `emision`: la pantalla y el servidor la dan por única.
      fill_workflow: JSON.stringify({ steps: [{ order: 1, resolver_type: "task_assignee", selection_mode: "auto_one" }] }),
      pdf_file: {
        filename: "referencia.pdf",
        contentType: "application/pdf",
        content: "%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n",
      },
    },
  });
  matchSnapshot(SUITE, "plantilla_nueva_de_emision_unica_en_permanente", { status: res.status, body: normalize(res.body) });
  assert.equal(res.status, 409, `la base debe rechazarlo: ${JSON.stringify(res.body)}`);
  assert.match(String(res.body?.message || ""), FRASE_DEL_VINCULO);
  const restos = await query("SELECT id FROM catalogo_documental WHERE code = $1", [PLANTILLA.code]);
  assert.equal(restos.length, 0, "la plantilla rechazada no debe quedar a medias");
});

test("la misma plantilla, declarada de emisión múltiple, sí entra en el proceso permanente", async () => {
  const token = await tokenFor("admin");
  const res = await post("/admin/sql/ediciones/draft", {
    token,
    form: {
      display_name: PLANTILLA.nombre,
      process_definition_id: String(PERMANENTE.version),
      emision: "multiple",
      fill_workflow: JSON.stringify({ steps: [{ order: 1, resolver_type: "task_assignee", selection_mode: "auto_one" }] }),
      pdf_file: {
        filename: "referencia.pdf",
        contentType: "application/pdf",
        content: "%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n",
      },
    },
  });
  assert.equal(res.status, 200, `de emisión múltiple debe entrar: ${JSON.stringify(res.body)}`);
  assert.equal(res.body?.template_code, PLANTILLA.code);
});

test("mover un vínculo de emisión única a la versión de un proceso permanente lo rechaza la base", async () => {
  await rechaza(FRASE_DEL_VINCULO, `UPDATE vinculos SET process_definition_id = ${PERMANENTE.version} WHERE id = ${SIN_TIPO.vinculo};`);
});

// ── Desde el tipo de periodo: el proceso ya tiene un vínculo de emisión única ──────────────────

test("dar Permanente a un proceso con un vínculo de emisión única -> 409 con la frase de la regla", async () => {
  const token = await tokenFor("admin");
  const res = await post("/admin/sql/process_definition_period_types", {
    token,
    body: { process_definition_id: SIN_TIPO.version, term_type_id: await tipoDePeriodo("PERM") },
  });
  matchSnapshot(SUITE, "permanente_con_vinculo_de_emision_unica", { status: res.status, body: normalize(res.body) });
  assert.equal(res.status, 409, `la base debe rechazarlo: ${JSON.stringify(res.body)}`);
  assert.match(String(res.body?.message || ""), FRASE_DEL_PERIODO);
  assert.deepEqual(await tiposDe(SIN_TIPO.proceso), [], "lo rechazado no se escribe");
});

test("vale para cualquier versión del proceso: tampoco en la línea que no tiene el vínculo", async () => {
  const token = await tokenFor("admin");
  const res = await post("/admin/sql/process_definition_period_types", {
    token,
    body: { process_definition_id: SIN_TIPO.otraVersion, term_type_id: await tipoDePeriodo("PERM") },
  });
  assert.equal(res.status, 409, `la base debe rechazarlo: ${JSON.stringify(res.body)}`);
  assert.match(String(res.body?.message || ""), FRASE_DEL_PERIODO);
  assert.deepEqual(await tiposDe(SIN_TIPO.proceso), []);
});

test("con el vínculo en emisión múltiple, el mismo proceso sí puede ser permanente", async () => {
  const permanente = await tipoDePeriodo("PERM");
  await entra(`
    UPDATE vinculos SET emision = 'multiple' WHERE id = ${SIN_TIPO.vinculo};
    INSERT INTO process_definition_period_types (process_definition_id, term_type_id) VALUES (${SIN_TIPO.version}, ${permanente});
  `);
});

test("y un tipo periódico entra sin tocar el vínculo: la emisión única es lo propio de lo periódico", async () => {
  const token = await tokenFor("admin");
  const res = await post("/admin/sql/process_definition_period_types", {
    token,
    body: { process_definition_id: SIN_TIPO.version, term_type_id: await tipoDePeriodo("SEM") },
  });
  assert.equal(res.status, 200, `Semestre debe entrar: ${JSON.stringify(res.body)}`);
  assert.deepEqual(await tiposDe(SIN_TIPO.proceso), ["SEM"]);
  assert.equal(await emisionDe(SIN_TIPO.vinculo), "unica");
});
