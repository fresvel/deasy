// La regla del recorrido al publicar (D-54, F36.P8.T4), sin base y con un doble de conexión.
import test from "node:test";
import assert from "node:assert/strict";

import {
  INFRACCIONES,
  exigirRecorridoCoherenteAlCrear,
  exigirRecorridoCoherenteAlPublicar,
  laEdicionSoloTieneRecorridoLibre,
  soloHayRecorridoLibre,
  infraccionDelRecorrido,
  mensajeDeLaInfraccion,
} from "./reglaDelRecorrido.js";

const EDICION = 7;

// --- La regla, pura --------------------------------------------------------------------------------

test("recorrido fijo: se publica con paso de entrega y no sin él", () => {
  assert.equal(infraccionDelRecorrido({ recorridos: ["fijo"], tienePasosDeEntrega: true }), null);
  assert.equal(infraccionDelRecorrido({ recorridos: ["fijo", "fijo"], tienePasosDeEntrega: true, tienePasosDeFirma: true }), null);
  assert.equal(infraccionDelRecorrido({ recorridos: ["fijo"] }), INFRACCIONES.FALTA_PASO_DE_ENTREGA);
  // La firma no sustituye a la entrega: firma vacía significa «no se firma», entrega vacía no significa nada.
  assert.equal(infraccionDelRecorrido({ recorridos: ["fijo"], tienePasosDeFirma: true }), INFRACCIONES.FALTA_PASO_DE_ENTREGA);
});

test("recorrido libre: se publica sin pasos y no con alguno, sea de entrega o de firma", () => {
  assert.equal(infraccionDelRecorrido({ recorridos: ["libre"] }), null);
  assert.equal(infraccionDelRecorrido({ recorridos: ["libre", "libre"] }), null);
  assert.equal(infraccionDelRecorrido({ recorridos: ["libre"], tienePasosDeEntrega: true }), INFRACCIONES.SOBRAN_PASOS);
  assert.equal(infraccionDelRecorrido({ recorridos: ["libre"], tienePasosDeFirma: true }), INFRACCIONES.SOBRAN_PASOS);
});

test("el caso límite: fijo en un vínculo y libre en otro no se puede cumplir, tenga los pasos que tenga", () => {
  for (const tienePasosDeEntrega of [false, true]) {
    assert.equal(
      infraccionDelRecorrido({ recorridos: ["libre", "fijo"], tienePasosDeEntrega }),
      INFRACCIONES.RECORRIDOS_EN_CONFLICTO
    );
  }
});

test("sin vínculos se exige el paso de entrega, como antes de la regla única", () => {
  assert.equal(infraccionDelRecorrido({ recorridos: [] }), INFRACCIONES.FALTA_PASO_DE_ENTREGA);
  assert.equal(infraccionDelRecorrido({ recorridos: [], tienePasosDeEntrega: true }), null);
  assert.equal(infraccionDelRecorrido(), INFRACCIONES.FALTA_PASO_DE_ENTREGA);
});

// --- Cómo se dice ----------------------------------------------------------------------------------

test("«falta el paso» conserva los tres textos que cada camino ya decía", () => {
  const falta = INFRACCIONES.FALTA_PASO_DE_ENTREGA;
  assert.equal(mensajeDeLaInfraccion(falta, { accion: "crear" }), "Debes definir al menos un paso en el flujo de entrega.");
  assert.equal(
    mensajeDeLaInfraccion(falta),
    "No se puede publicar: la plantilla debe definir al menos un paso de flujo de entrega."
  );
  assert.equal(
    mensajeDeLaInfraccion(falta, { accion: "activar", nombre: "Informe" }),
    'No se puede activar: la plantilla "Informe" debe definir al menos un paso de flujo de entrega antes de publicarse.'
  );
});

test("toda infracción tiene texto para publicar y para activar", () => {
  for (const infraccion of Object.values(INFRACCIONES)) {
    for (const accion of ["publicar", "activar"]) {
      assert.match(mensajeDeLaInfraccion(infraccion, { accion, nombre: "X" }), new RegExp(`^No se puede ${accion}: `));
    }
  }
});

// --- Al crear --------------------------------------------------------------------------------------

test("al crear se juzga lo que trae la petición, en los dos sentidos", () => {
  assert.doesNotThrow(() => exigirRecorridoCoherenteAlCrear({ recorrido: "fijo", tienePasosDeEntrega: true }));
  assert.doesNotThrow(() => exigirRecorridoCoherenteAlCrear({ recorrido: "libre" }));
  assert.throws(
    () => exigirRecorridoCoherenteAlCrear({ recorrido: "fijo", tienePasosDeEntrega: false }),
    /Debes definir al menos un paso en el flujo de entrega/
  );
  assert.throws(
    () => exigirRecorridoCoherenteAlCrear({ recorrido: "libre", tienePasosDeEntrega: true }),
    /Con recorrido libre la plantilla no declara pasos/
  );
  assert.throws(
    () => exigirRecorridoCoherenteAlCrear({ recorrido: "libre", tienePasosDeFirma: true }),
    /Con recorrido libre la plantilla no declara pasos/
  );
});

// --- Al publicar, contra la base -------------------------------------------------------------------

const conexionDe = ({ recorridos = ["fijo"], entrega = 0, firma = 0, falla = false } = {}) => {
  const calls = [];
  return {
    calls,
    query: async (sql, params) => {
      calls.push({ sql: String(sql).replace(/\s+/g, " ").trim(), params });
      if (falla) throw new Error("se cayo la base");
      if (String(sql).includes("AS hay")) return [[{ hay: params[1] === "entrega" ? entrega : firma }]];
      return [recorridos.map((recorrido) => ({ recorrido }))];
    },
  };
};

test("al publicar lee TODOS los vínculos de la edición en versiones no retiradas, y sus dos recetas", async () => {
  const cx = conexionDe({ recorridos: ["fijo"], entrega: 1 });
  await exigirRecorridoCoherenteAlPublicar(cx, EDICION);

  assert.equal(cx.calls.length, 3);
  assert.match(cx.calls[0].sql, /FROM vinculos pdt INNER JOIN process_definition_versions pdv/);
  assert.match(cx.calls[0].sql, /WHERE pdt\.edicion_id = \? AND pdv\.status <> 'retired'$/);
  assert.deepEqual(cx.calls[0].params, [EDICION]);
  assert.deepEqual(cx.calls.slice(1).map((call) => call.params), [[EDICION, "entrega"], [EDICION, "firma"]]);
});

test("al publicar rechaza las tres infracciones y deja pasar lo coherente", async () => {
  await assert.rejects(
    () => exigirRecorridoCoherenteAlPublicar(conexionDe({ recorridos: ["fijo"] }), EDICION),
    /debe definir al menos un paso de flujo de entrega/
  );
  await assert.rejects(
    () => exigirRecorridoCoherenteAlPublicar(conexionDe({ recorridos: ["libre"], firma: 1 }), EDICION),
    /enlazada con recorrido libre y declara pasos/
  );
  await assert.rejects(
    () => exigirRecorridoCoherenteAlPublicar(conexionDe({ recorridos: ["fijo", "libre"], entrega: 1 }), EDICION, { accion: "activar", nombre: "Acta" }),
    /No se puede activar: la plantilla "Acta" está enlazada con recorrido fijo en una configuración y libre en otra/
  );
  await exigirRecorridoCoherenteAlPublicar(conexionDe({ recorridos: ["libre"] }), EDICION);
  await exigirRecorridoCoherenteAlPublicar(conexionDe({ recorridos: [], entrega: 1 }), EDICION);
});

// F36.P8.T11 — la pregunta del guardado de un borrador: ¿la edición se queda sin pasos?
test("sólo hay recorrido libre si algún vínculo lo es y ninguno es fijo; sin vínculos, no", () => {
  assert.equal(soloHayRecorridoLibre(["libre"]), true);
  assert.equal(soloHayRecorridoLibre(["libre", "libre"]), true);
  assert.equal(soloHayRecorridoLibre(["fijo"]), false);
  assert.equal(soloHayRecorridoLibre(["fijo", "libre"]), false);
  assert.equal(soloHayRecorridoLibre([]), false);
});

test("la pregunta del borrador lee los mismos vínculos que la regla al publicar", async () => {
  const cx = conexionDe({ recorridos: ["libre"] });
  assert.equal(await laEdicionSoloTieneRecorridoLibre(cx, EDICION), true);
  assert.equal(cx.calls.length, 1);
  assert.match(cx.calls[0].sql, /WHERE pdt\.edicion_id = \? AND pdv\.status <> 'retired'$/);
  assert.equal(await laEdicionSoloTieneRecorridoLibre(conexionDe({ recorridos: ["fijo", "libre"] }), EDICION), false);
});

// F36.P8.T10 — al activar, la vigente de la misma línea que esa activación retira no cuenta.
test("al activar una versión descuenta la vigente de su línea, y sólo ésa", async () => {
  const cx = conexionDe({ recorridos: ["libre"] });
  await exigirRecorridoCoherenteAlPublicar(cx, EDICION, { accion: "activar", versionQueSeActiva: 20 });

  assert.match(cx.calls[0].sql, /WHERE pdt\.edicion_id = \? AND pdv\.status <> 'retired' AND NOT \(pdv\.status = 'active' AND pdv\.id <> \?/);
  assert.match(cx.calls[0].sql, /pdv\.linea_id = \(SELECT activada\.linea_id FROM process_definition_versions activada WHERE activada\.id = \?\)\)$/);
  assert.deepEqual(cx.calls[0].params, [EDICION, 20, 20]);
});

test("un error de la base SUBE: no se traduce en «no define flujo»", async () => {
  // Es lo que garantizaba `hasFillStepsForArtifact`: los gates viejos leían el `meta.yaml` envueltos
  // en un `catch {}` que convertía cualquier fallo en «falta el paso de entrega».
  await assert.rejects(() => exigirRecorridoCoherenteAlPublicar(conexionDe({ falla: true }), EDICION), /se cayo la base/);
});
