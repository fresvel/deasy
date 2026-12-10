// LAS CINCO COMBINACIONES DEL VÍNCULO (D-59, F40.P6.T1).
//
// Emisión S (única) o R (múltiple) · ciclo C (periódico) o P (permanente) · recorrido F (fijo) o L
// (libre). Valen S·C·F, S·P·L (la puerta para encargar, sin plantilla), R·C·F, R·P·F y R·P·L. Se
// prohíben S·C·L, R·C·L y S·P·F, y una S·P con plantilla. La regla vive en la base, en una función
// (`combinacion_prohibida`) que usan los dos lados desde los que se llega a una combinación:
//
//   · desde el VÍNCULO  — enlazar, cambiar los ejes o la plantilla, o mover un vínculo de versión
//                         (`trg_combinacion_del_vinculo`);
//   · desde el PROCESO  — cambiar el ciclo de un proceso aún no lanzado (`trg_ciclo_del_proceso`).
//
// Hasta el 2026-12-10 este fichero era `…_emision_unica_solo_periodico`: la regla era «la emisión
// única sólo en lo periódico» y no miraba el recorrido.
//
// Lo que se fija por HTTP es el contrato que ve la pantalla de quien configura: 409 y la frase del
// esquema, por las rutas que escriben (el CRUD de vínculos, el de procesos, el de tipos de periodo y
// el guardado de una plantilla nueva). Lo que no pasa por un servicio se comprueba contra la base,
// que es donde vive la regla (misma excepción que `dos_versiones` y `grafos_sin_ciclo`: cada
// sentencia corre en una transacción que termina en error y no deja filas).
//
//   proceso 9601  PERMANENTE     línea 9601 · versión 9611 (borrador)
//                                  vínculo 9641 -> edición 9631, emisión múltiple, recorrido fijo
//   proceso 9602  PERIÓDICO, SIN TIPO AÚN, NUNCA LANZADO
//                                línea 9602 · versión 9612 (borrador) -> vínculo 9642, emisión única, fijo
//                                línea 9603 · versión 9613 (borrador), sin vínculos

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { post, put } from "../lib/http.mjs";
import { tokenFor } from "../lib/auth.mjs";
import { waitForReady } from "../lib/readiness.mjs";
import { matchSnapshot } from "../lib/snapshot.mjs";
import { normalize } from "../lib/normalize.mjs";
import { query, closeDb, cleanupDraftArtifactByCode } from "../lib/db.mjs";

const SUITE = "combinaciones_del_vinculo";

const PERMANENTE = { proceso: 9601, version: 9611, vinculo: 9641 };
const SIN_TIPO = { proceso: 9602, version: 9612, otraVersion: 9613, vinculo: 9642 };
// El código que el servidor da a la plantilla del caso que la guarda: sale de su nombre.
const PLANTILLA = { nombre: "zz char emision unica en permanente", code: "zz-char-emision-unica-en-permanente" };

const FRASE_PERIODICO_LIBRE = /^El proceso es periódico: lo que se entrega por periodo sigue el recorrido que traza quien configura\. Dale recorrido fijo\.$/;
const FRASE_UNICA_FIJA = /^El proceso es permanente: la emisión única en él es la puerta para encargar, y su recorrido lo traza quien encarga\. Dale recorrido libre, o emisión múltiple\.$/;
const FRASE_PUERTA_CON_PLANTILLA = /^El proceso es permanente: la emisión única en él es la puerta para encargar y no lleva plantilla; quien encarga pone la suya\. Quítale la plantilla, o dale emisión múltiple\.$/;
const FRASE_DEL_TIPO = /^El proceso es permanente: no corre por periodos y no admite un tipo de periodo\.$/;

const ESCENARIO = `
  INSERT INTO processes (id, name, slug, ciclo) VALUES
    (9601, 'Emisión única · permanente', 'zz-char-emision-permanente', 'permanente'),
    (9602, 'Emisión única · sin tipo de periodo', 'zz-char-emision-sin-tipo', 'periodico');
  INSERT INTO formatos (id, code, display_name) VALUES
    (9621, 'zz-char-emision-informe', 'Informe de prueba'),
    (9622, 'zz-char-emision-acta', 'Acta de prueba');
  INSERT INTO ediciones_de_formato (id, formato_id, version, lifecycle_state, base_object_prefix, archivos) VALUES
    (9631, 9621, '1.0.0', 'published', 'pruebas/emision-informe/1.0.0/', '{}'),
    (9632, 9622, '1.0.0', 'published', 'pruebas/emision-acta/1.0.0/', '{}');
  INSERT INTO lineas (id, process_id, nombre, unit_naturaleza, effective_from) VALUES
    (9601, 9601, 'Emisión única · permanente', 'colegiado', DATE '2020-01-01'),
    (9602, 9602, 'Emisión única · sin tipo A', 'colegiado', DATE '2020-01-01'),
    (9603, 9602, 'Emisión única · sin tipo B', 'jerarquica', DATE '2020-01-01');
  INSERT INTO ediciones_de_proceso (id, linea_id, version, status, effective_from) VALUES
    (9611, 9601, '1.0.0', 'draft', DATE '2020-01-01'),
    (9612, 9602, '1.0.0', 'draft', DATE '2020-01-01'),
    (9613, 9603, '1.0.0', 'draft', DATE '2020-01-01');
  INSERT INTO vinculos (id, edicion_de_proceso_id, edicion_id, emision, recorrido) VALUES
    (9641, 9611, 9631, 'multiple', 'fijo'),
    (9642, 9612, 9632, 'unica', 'fijo');
`;
// Los vínculos y los tipos de periodo de las versiones se van en cascada con ellas.
const LIMPIEZA = `
  DELETE FROM ediciones_de_proceso WHERE linea_id IN (9601, 9602, 9603);
  DELETE FROM lineas WHERE id IN (9601, 9602, 9603);
  DELETE FROM ediciones_de_formato WHERE formato_id IN (9621, 9622);
  DELETE FROM formatos WHERE id IN (9621, 9622);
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
       INNER JOIN ediciones_de_proceso v ON v.linea_id = l.id
       INNER JOIN periodos_de_edicion p ON p.edicion_de_proceso_id = v.id
       INNER JOIN term_types tt ON tt.id = p.term_type_id
      WHERE l.process_id = $1
      ORDER BY tt.code`,
    [procesoId],
  )).map((fila) => fila.code);
const cicloDe = async (procesoId) => (await query("SELECT ciclo FROM processes WHERE id = $1", [procesoId]))[0]?.ciclo ?? null;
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

// ── Desde el vínculo, en un proceso permanente ─────────────────────────────────────────────

test("S·P·F: pasar a emisión única un vínculo fijo de un proceso permanente -> 409 con la frase", async () => {
  const token = await tokenFor("admin");
  const res = await put("/admin/sql/vinculos", {
    token,
    body: { keys: { id: PERMANENTE.vinculo }, data: { emision: "unica" } },
  });
  matchSnapshot(SUITE, "unica_fija_en_permanente", { status: res.status, body: normalize(res.body) });
  assert.equal(res.status, 409, `la base debe rechazarlo: ${JSON.stringify(res.body)}`);
  assert.match(String(res.body?.message || ""), FRASE_UNICA_FIJA);
  assert.equal(await emisionDe(PERMANENTE.vinculo), "multiple", "lo rechazado no se escribe");
});

test("R·P·F y R·P·L: en lo permanente la emisión múltiple admite los dos recorridos", async () => {
  const token = await tokenFor("admin");
  for (const recorrido of ["libre", "fijo"]) {
    const res = await put("/admin/sql/vinculos", {
      token,
      body: { keys: { id: PERMANENTE.vinculo }, data: { recorrido } },
    });
    assert.equal(res.status, 200, `recorrido ${recorrido} debe entrar: ${JSON.stringify(res.body)}`);
  }
});

test("S·P·L con plantilla no entra: la puerta no lleva plantilla", async () => {
  await rechaza(FRASE_PUERTA_CON_PLANTILLA, `UPDATE vinculos SET emision = 'unica', recorrido = 'libre' WHERE id = ${PERMANENTE.vinculo};`);
});

test("S·P·L sin plantilla entra: es la puerta para encargar", async () => {
  await entra(`UPDATE vinculos SET emision = 'unica', recorrido = 'libre', edicion_id = NULL WHERE id = ${PERMANENTE.vinculo};`);
});

test("sin plantilla sólo la puerta: un vínculo de emisión múltiple sin plantilla lo rechaza la base", async () => {
  const error = await errorDe(`UPDATE vinculos SET edicion_id = NULL WHERE id = ${PERMANENTE.vinculo};`);
  assert.equal(error.code, "23514", `se esperaba el CHECK y llegó: ${error.message}`);
  assert.match(error.message, /ck_vinculos_sin_plantilla_solo_la_puerta/);
});

test("una configuración tiene una puerta como mucho", async () => {
  const error = await errorDe(`
    UPDATE vinculos SET emision = 'unica', recorrido = 'libre', edicion_id = NULL WHERE id = ${PERMANENTE.vinculo};
    INSERT INTO vinculos (edicion_de_proceso_id, edicion_id, emision, recorrido) VALUES (${PERMANENTE.version}, NULL, 'unica', 'libre');
  `);
  assert.equal(error.code, "23505", `se esperaba el único y llegó: ${error.message}`);
});

test("guardar una plantilla nueva sin decir la emisión en un proceso permanente -> 409 (nace S·P·F), y no queda nada", async () => {
  const token = await tokenFor("admin");
  const res = await post("/admin/sql/ediciones_de_formato/draft", {
    token,
    form: {
      display_name: PLANTILLA.nombre,
      edicion_de_proceso_id: String(PERMANENTE.version),
      // Sin `emision`: la pantalla y el servidor la dan por única, y el recorrido por fijo.
      fill_workflow: JSON.stringify({ steps: [{ order: 1, resolver_type: "task_assignee", selection_mode: "auto_one" }] }),
      pdf_file: {
        filename: "referencia.pdf",
        contentType: "application/pdf",
        content: "%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n",
      },
    },
  });
  matchSnapshot(SUITE, "plantilla_nueva_unica_en_permanente", { status: res.status, body: normalize(res.body) });
  assert.equal(res.status, 409, `la base debe rechazarlo: ${JSON.stringify(res.body)}`);
  assert.match(String(res.body?.message || ""), FRASE_UNICA_FIJA);
  const restos = await query("SELECT id FROM formatos WHERE code = $1", [PLANTILLA.code]);
  assert.equal(restos.length, 0, "la plantilla rechazada no debe quedar a medias");
});

test("la misma plantilla, declarada de emisión múltiple, sí entra en el proceso permanente", async () => {
  const token = await tokenFor("admin");
  const res = await post("/admin/sql/ediciones_de_formato/draft", {
    token,
    form: {
      display_name: PLANTILLA.nombre,
      edicion_de_proceso_id: String(PERMANENTE.version),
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

test("mover un vínculo S·C·F a la versión de un proceso permanente lo rechaza la base", async () => {
  await rechaza(FRASE_UNICA_FIJA, `UPDATE vinculos SET edicion_de_proceso_id = ${PERMANENTE.version} WHERE id = ${SIN_TIPO.vinculo};`);
});

// ── Desde el vínculo, en un proceso periódico ──────────────────────────────────────────────

test("S·C·L: dar recorrido libre a un vínculo de un proceso periódico -> 409 con la frase", async () => {
  const token = await tokenFor("admin");
  const res = await put("/admin/sql/vinculos", {
    token,
    body: { keys: { id: SIN_TIPO.vinculo }, data: { recorrido: "libre" } },
  });
  matchSnapshot(SUITE, "libre_en_periodico", { status: res.status, body: normalize(res.body) });
  assert.equal(res.status, 409, `la base debe rechazarlo: ${JSON.stringify(res.body)}`);
  assert.match(String(res.body?.message || ""), FRASE_PERIODICO_LIBRE);
});

test("R·C·L tampoco entra, y R·C·F sí", async () => {
  await rechaza(FRASE_PERIODICO_LIBRE, `UPDATE vinculos SET emision = 'multiple', recorrido = 'libre' WHERE id = ${SIN_TIPO.vinculo};`);
  await entra(`UPDATE vinculos SET emision = 'multiple' WHERE id = ${SIN_TIPO.vinculo};`);
});

// ── Desde el proceso: el ciclo cambia antes de lanzar ──────────────────────────────────────

test("declarar permanente un proceso con un vínculo S·C·F -> 409: quedaría S·P·F", async () => {
  const token = await tokenFor("admin");
  const res = await put("/admin/sql/processes", {
    token,
    body: { keys: { id: SIN_TIPO.proceso }, data: { ciclo: "permanente" } },
  });
  matchSnapshot(SUITE, "permanente_con_vinculo_unico_fijo", { status: res.status, body: normalize(res.body) });
  assert.equal(res.status, 409, `la base debe rechazarlo: ${JSON.stringify(res.body)}`);
  assert.match(String(res.body?.message || ""), FRASE_UNICA_FIJA);
  assert.equal(await cicloDe(SIN_TIPO.proceso), "periodico", "lo rechazado no se escribe");
});

test("declarar periódico un proceso con un vínculo de recorrido libre lo rechaza la base", async () => {
  await rechaza(FRASE_PERIODICO_LIBRE, `
    UPDATE vinculos SET recorrido = 'libre' WHERE id = ${PERMANENTE.vinculo};
    UPDATE processes SET ciclo = 'periodico' WHERE id = ${PERMANENTE.proceso};
  `);
});

test("un tipo de periodo no entra en un proceso permanente -> 409", async () => {
  const token = await tokenFor("admin");
  const res = await post("/admin/sql/periodos_de_edicion", {
    token,
    body: { edicion_de_proceso_id: PERMANENTE.version, term_type_id: await tipoDePeriodo("SEM") },
  });
  matchSnapshot(SUITE, "tipo_de_periodo_en_permanente", { status: res.status, body: normalize(res.body) });
  assert.equal(res.status, 409, `la base debe rechazarlo: ${JSON.stringify(res.body)}`);
  assert.match(String(res.body?.message || ""), FRASE_DEL_TIPO);
  assert.deepEqual(await tiposDe(PERMANENTE.proceso), []);
});

test("con el vínculo en emisión múltiple y fijo, el mismo proceso sí puede ser permanente (R·P·F)", async () => {
  await entra(`
    UPDATE vinculos SET emision = 'multiple' WHERE id = ${SIN_TIPO.vinculo};
    UPDATE processes SET ciclo = 'permanente' WHERE id = ${SIN_TIPO.proceso};
  `);
});

test("un proceso con tipos de periodo no pasa a permanente: primero se le quitan", async () => {
  await rechaza(/^El proceso tiene tipos de periodo: quítaselos antes de hacerlo permanente\.$/, `
    UPDATE vinculos SET emision = 'multiple' WHERE id = ${SIN_TIPO.vinculo};
    INSERT INTO periodos_de_edicion (edicion_de_proceso_id, term_type_id) VALUES (${SIN_TIPO.version}, ${await tipoDePeriodo("SEM")});
    UPDATE processes SET ciclo = 'permanente' WHERE id = ${SIN_TIPO.proceso};
  `);
});

test("el ciclo de un proceso ya lanzado no cambia (F39.P1.T3)", async () => {
  // El memorando de los datos de ejemplo: permanente y lanzado en el bootstrap.
  await rechaza(/^El proceso ya se lanzó: su ciclo no cambia\./, `UPDATE processes SET ciclo = 'periodico' WHERE slug = 'memorando';`);
});

test("y un tipo periódico entra sin tocar el vínculo S·C·F", async () => {
  const token = await tokenFor("admin");
  const res = await post("/admin/sql/periodos_de_edicion", {
    token,
    body: { edicion_de_proceso_id: SIN_TIPO.version, term_type_id: await tipoDePeriodo("SEM") },
  });
  assert.equal(res.status, 200, `Semestre debe entrar: ${JSON.stringify(res.body)}`);
  assert.deepEqual(await tiposDe(SIN_TIPO.proceso), ["SEM"]);
  assert.equal(await emisionDe(SIN_TIPO.vinculo), "unica");
});
