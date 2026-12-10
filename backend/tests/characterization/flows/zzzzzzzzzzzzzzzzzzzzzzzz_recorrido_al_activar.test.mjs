// La regla del recorrido al ACTIVAR una versión, también con ediciones ya publicadas (F36.P8.T10).
//
// La regla es una (`services/admin/templates/reglaDelRecorrido.js`): recorrido fijo pide al menos un
// paso de entrega; recorrido libre, ninguno; la misma edición fija en una versión y libre en otra no
// tiene pasos que cumplan las dos. Hasta el 2026-12-08 activar una versión sólo la corría sobre las
// ediciones EN BORRADOR —que son las que esa activación publica—, y el recorrido es del vínculo: en
// un borrador de versión se cambiaba a «Libre» el de una edición publicada con pasos, se activaba, y
// quedaba vigente un vínculo libre con pasos de reserva.
//
// Sin golden: se afirma el contrato (status, mensaje y que la versión NO queda vigente). El escenario
// se arma por SQL, como `dos_versiones`, porque lo que se prueba es la activación y no cómo se llega a
// ella; y se limpia solo. Va el último: inserta versiones y hace avanzar la secuencia.
//
//   edición 9511  publicada, 1 paso de entrega y 1 de firma   («Informe con pasos»)
//   edición 9521  publicada, sin pasos                        («Nota sin pasos»)
//
//   línea 9501 (A)  v1.0.0 vigente  -> 9511 fijo
//                   v1.1.0 borrador -> 9511 (lo que cada caso le ponga)
//   línea 9502 (B)  v1.0.0 borrador -> 9511 (lo que cada caso le ponga)
//   línea 9503 (C)  v1.0.0 borrador -> 9521 (lo que cada caso le ponga)
import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { put } from "../lib/http.mjs";
import { tokenFor } from "../lib/auth.mjs";
import { waitForReady } from "../lib/readiness.mjs";
import { query, closeDb } from "../lib/db.mjs";

// UN PROCESO PERMANENTE PROPIO (D-59): la regla que se prueba mezcla recorrido fijo y libre, y el
// libre sólo cabe en lo permanente. Todos sus vínculos son de emisión múltiple (R·P·F y R·P·L).
// Hasta el 2026-12-10 colgaba del proceso periódico de pruebas, con el tipo Semestre.
const PROCESO = "9500";
const LIMPIEZA = `
  DELETE FROM ediciones_de_proceso WHERE linea_id IN (9501, 9502, 9503);
  DELETE FROM lineas WHERE id IN (9501, 9502, 9503);
  DELETE FROM pasos_declarados WHERE edicion_id IN (9511, 9521);
  DELETE FROM ediciones_de_formato WHERE formato_id IN (9510, 9520);
  DELETE FROM formatos WHERE id IN (9510, 9520);
  DELETE FROM processes WHERE id = 9500;
`;
const ESCENARIO = `
  INSERT INTO processes (id, name, slug, ciclo) VALUES (9500, 'Recorrido al activar', 'zz-char-recorrido-al-activar', 'permanente');
  INSERT INTO formatos (id, code, display_name) VALUES
    (9510, 'recorrido-al-activar-informe', 'Informe con pasos'),
    (9520, 'recorrido-al-activar-nota', 'Nota sin pasos');
  INSERT INTO ediciones_de_formato (id, formato_id, version, lifecycle_state, base_object_prefix, archivos) VALUES
    (9511, 9510, '1.0.0', 'published', 'pruebas/recorrido-al-activar/informe/1.0.0/', '{}'),
    (9521, 9520, '1.0.0', 'published', 'pruebas/recorrido-al-activar/nota/1.0.0/', '{}');
  INSERT INTO pasos_declarados (id, accion, edicion_id, orden) VALUES
    (9551, 'entrega', 9511, 1),
    (9552, 'firma', 9511, 1);
  INSERT INTO participantes_declarados (paso_id, orden, resolver_type) VALUES
    (9551, 1, 'task_assignee'),
    (9552, 1, 'task_assignee');
  -- La identidad de una línea son sus ejes dentro del proceso: la tercera se distingue por el cargo.
  INSERT INTO lineas (id, process_id, nombre, cargo_id, unit_naturaleza, effective_from) VALUES
    (9501, ${PROCESO}, 'Recorrido al activar · A', NULL, 'jerarquica', DATE '2020-01-01'),
    (9502, ${PROCESO}, 'Recorrido al activar · B', NULL, 'colegiado',  DATE '2020-01-01'),
    (9503, ${PROCESO}, 'Recorrido al activar · C', (SELECT id FROM cargos ORDER BY id LIMIT 1), 'jerarquica', DATE '2020-01-01');
  INSERT INTO ediciones_de_proceso (id, linea_id, version, status, effective_from) VALUES
    (9531, 9501, '1.0.0', 'draft', DATE '2020-01-01'),
    (9532, 9501, '1.1.0', 'draft', DATE '2020-01-01'),
    (9533, 9502, '1.0.0', 'draft', DATE '2020-01-01'),
    (9534, 9503, '1.0.0', 'draft', DATE '2020-01-01');
  INSERT INTO vinculos (id, edicion_de_proceso_id, edicion_id, emision, recorrido) VALUES
    (9541, 9531, 9511, 'multiple', 'fijo'),
    (9542, 9532, 9511, 'multiple', 'fijo'),
    (9543, 9533, 9511, 'multiple', 'fijo'),
    (9544, 9534, 9521, 'multiple', 'libre');
  UPDATE ediciones_de_proceso SET status = 'active' WHERE id = 9531;
`;

const activar = async (versionId) =>
  put("/admin/sql/ediciones_de_proceso", {
    token: await tokenFor("admin"),
    body: { keys: { id: versionId }, data: { status: "active" } },
  });
const estadoDe = async (versionId) =>
  (await query("SELECT status FROM ediciones_de_proceso WHERE id = $1", [versionId]))[0]?.status;
const recorrido = (vinculoId, valor) =>
  query("UPDATE vinculos SET recorrido = $2 WHERE id = $1", [vinculoId, valor]);

before(async () => {
  await waitForReady();
});
beforeEach(async () => {
  await query(LIMPIEZA);
  await query(ESCENARIO);
});
after(async () => {
  await query(LIMPIEZA);
  await closeDb();
});

test("edición publicada con pasos y vínculo pasado a libre: activar se rechaza", async () => {
  // Sin la línea B: su borrador enlaza la misma edición como fija, y eso es el caso límite de abajo.
  await query("DELETE FROM ediciones_de_proceso WHERE id = 9533");
  await recorrido(9542, "libre");
  const res = await activar(9532);

  assert.equal(res.status, 400, JSON.stringify(res.body));
  // La vigente de la misma línea (9531, fija) es la que esta activación retira: no cuenta, y por eso
  // el motivo es «sobran pasos» y no «fijo en una y libre en otra».
  assert.match(
    res.body?.message || "",
    /^No se puede activar: la plantilla "Informe con pasos" está enlazada con recorrido libre y declara pasos/
  );
  assert.equal(await estadoDe(9532), "draft", "la versión NO queda vigente");
  assert.equal(await estadoDe(9531), "active", "y la anterior sigue vigente");
});

test("edición publicada sin pasos y vínculo pasado a fijo: activar se rechaza", async () => {
  await recorrido(9544, "fijo");
  const res = await activar(9534);

  assert.equal(res.status, 400, JSON.stringify(res.body));
  assert.match(
    res.body?.message || "",
    /^No se puede activar: la plantilla "Nota sin pasos" debe definir al menos un paso de flujo de entrega/
  );
  assert.equal(await estadoDe(9534), "draft");
});

test("edición publicada compartida con la vigente de OTRA línea, fija allí y libre aquí: activar se rechaza", async () => {
  await recorrido(9543, "libre");
  const res = await activar(9533);

  assert.equal(res.status, 400, JSON.stringify(res.body));
  assert.match(res.body?.message || "", /recorrido fijo en una configuración y libre en otra/);
  assert.equal(await estadoDe(9533), "draft");
});

test("lo coherente se sigue activando: fija con paso de entrega, y libre sin pasos", async () => {
  const conPasos = await activar(9532);
  assert.equal(conPasos.status, 200, JSON.stringify(conPasos.body));
  assert.equal(await estadoDe(9532), "active");
  assert.equal(await estadoDe(9531), "retired");

  const sinPasos = await activar(9534);
  assert.equal(sinPasos.status, 200, JSON.stringify(sinPasos.body));
  assert.equal(await estadoDe(9534), "active");
});
