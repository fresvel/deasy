// Tests unitarios del gate de activación de configuraciones.
//
// `ensureDefinitionHasArtifactsForActivation` es el ÚNICO punto por el que pasan los dos caminos de
// activación (el CRUD genérico y el update guiado), así que es donde vive la invariante del 1.12:
// una configuración ACTIVA no puede llevar dentro un entregable sin publicar. Por HTTP el tercer
// guard no es alcanzable —los dos llamadores publican los borradores antes de llegar—, y por eso se
// prueba aquí: la red unitaria ve lo que char no puede.
//
// El método solo usa `connection.query`, así que el doble es una fila de agregados: exactamente lo
// que devuelve la consulta real (verificada con PREPARE contra PostgreSQL).

import test from "node:test";
import assert from "node:assert/strict";

import SqlAdminService from "./SqlAdminService.js";

// Pool inerte: el constructor solo lo guarda y se lo pasa a los sub-servicios.
const service = new SqlAdminService({ query: async () => [[]] });

const connectionWith = (row) => ({
  query: async () => [[row]],
});

const gate = (row) => service.ensureDefinitionHasArtifactsForActivation(1, connectionWith(row));

test("sin ninguna plantilla vinculada, no se puede activar", async () => {
  await assert.rejects(
    gate({ total: 0, published_total: 0, draft_total: 0, draft_names: null }),
    /al menos un paquete \(plantilla\) vinculado/
  );
});

test("con plantillas vinculadas pero todas retiradas, no se puede activar", async () => {
  await assert.rejects(
    gate({ total: 2, published_total: 0, draft_total: 0, draft_names: null }),
    /al menos una plantilla vinculada y publicada/
  );
});

// El defecto 1.12: esta fila —dos vinculadas, una todavía en borrador— es EXACTAMENTE la que el gate
// viejo dejaba pasar, porque solo miraba `is_active` (retirada en F25.P9.T40).
test("con un entregable en borrador vinculado, la activacion se RECHAZA (1.12)", async () => {
  await assert.rejects(
    gate({ total: 2, published_total: 2, draft_total: 1, draft_names: "Informe de evento" }),
    /1 entregable\(s\) sin publicar \(Informe de evento\)/
  );
});

test("el mensaje del rechazo nombra TODOS los borradores que quedan", async () => {
  await assert.rejects(
    gate({ total: 3, published_total: 3, draft_total: 2, draft_names: "Acta, Informe" }),
    /2 entregable\(s\) sin publicar \(Acta, Informe\)/
  );
});

// `draft_names` es NULL cuando el LEFT JOIN a `catalogo_documental` no resuelve el nombre. El mensaje debe
// seguir siendo legible, sin un "()" vacío colgando.
test("sin nombres resolubles, el mensaje no arrastra un parentesis vacio", async () => {
  await assert.rejects(
    gate({ total: 1, published_total: 1, draft_total: 1, draft_names: null }),
    (error) => {
      assert.match(error.message, /1 entregable\(s\) sin publicar\. Publicalos/);
      assert.doesNotMatch(error.message, /\(\)/);
      return true;
    }
  );
});

test("con todo publicado, el gate deja pasar", async () => {
  await assert.doesNotReject(gate({ total: 2, published_total: 2, draft_total: 0, draft_names: null }));
});

// EL ORDEN DE LOS TRES GUARDS ES CONTRATO: el de borradores se añadió el ÚLTIMO justo para no mover
// los mensajes que ya estaban caracterizados. Una fila que viola los tres debe seguir respondiendo
// con el mensaje MÁS ANTIGUO.
test("el orden de los guards no cambia: sin vinculos gana el mensaje de siempre", async () => {
  await assert.rejects(
    gate({ total: 0, published_total: 0, draft_total: 0, draft_names: null }),
    /al menos un paquete \(plantilla\) vinculado/
  );
});

// Sin `is_active` (F25.P9.T40), «ninguna publicada» sólo salta si tampoco hay borradores —todas
// retiradas—. Con borradores, el mensaje útil es el que los nombra.
test("con sólo borradores vinculados, el mensaje nombra los borradores", async () => {
  await assert.rejects(
    gate({ total: 2, published_total: 0, draft_total: 2, draft_names: "Acta, Informe" }),
    /2 entregable\(s\) sin publicar \(Acta, Informe\)/
  );
});

// Guarda de entrada preexistente: sin id no hay nada que validar y NO se consulta la base.
test("sin definitionId, el gate no consulta nada y no lanza", async () => {
  let consultas = 0;
  await service.ensureDefinitionHasArtifactsForActivation(0, {
    query: async () => {
      consultas += 1;
      return [[]];
    },
  });
  assert.equal(consultas, 0, "una definicion vacia no debe llegar a la base");
});

// F36.P8.T7: la pantalla que elige la emision de un vinculo no ofrece «Unica» en un proceso
// permanente, y para saberlo no copia la regla: lee este campo, que sale de la MISMA funcion del
// esquema que usa el disparador trg_emision_unica_solo_periodico. El doble guarda el SQL emitido.
test("la lista de versiones dice si su proceso es permanente, con la funcion del esquema", async () => {
  const emitidas = [];
  const conPool = new SqlAdminService({
    query: async (sql) => {
      emitidas.push(String(sql));
      return [[{ id: 1, proceso_es_permanente: true }]];
    },
  });
  const filas = await conPool.list("process_definition_versions", { limit: 1 });
  assert.equal(filas[0].proceso_es_permanente, true);
  assert.match(emitidas.join("\n"), /proceso_es_permanente\(lin_pdv\.process_id\) AS proceso_es_permanente/);
});

test("el detalle de la linea dice si su proceso es permanente, con la funcion del esquema", async () => {
  const emitidas = [];
  const conPool = new SqlAdminService({
    query: async (sql) => {
      emitidas.push(String(sql));
      return [emitidas.length === 1 ? [{ id: 5, process_id: 2, proceso_es_permanente: true, hoy: "2026-12-08" }] : []];
    },
  });
  const detalle = await conPool.getLineaDetail(5);
  assert.equal(detalle.linea.proceso_es_permanente, true);
  assert.match(emitidas[0], /proceso_es_permanente\(lin\.process_id\) AS proceso_es_permanente/);
});

// F36.P6.T11: la fila de una configuración trae el nombre de su proceso, derivado de su línea. La
// pantalla lo pedía (`process_name`) y nunca llegó: el asistente decía «Proceso: 3».
test("el listado de configuraciones proyecta el nombre del proceso, derivado de la línea", async () => {
  const consultas = [];
  const conPool = new SqlAdminService({
    query: async (sql) => {
      consultas.push(String(sql));
      return [[]];
    },
  });
  await conPool.list("process_definition_versions", {});
  const listado = consultas.find((sql) => sql.includes("AS linea_nombre"));
  assert.ok(listado, "no se lanzó el listado de configuraciones");
  assert.match(listado, /lin_pdv\.process_id AS process_id/);
  assert.match(listado, /\(SELECT p_pdv\.name FROM processes p_pdv WHERE p_pdv\.id = lin_pdv\.process_id\) AS process_name/);
});
