import { describe, expect, it } from "vitest";
import {
  EMISIONES,
  MOTIVO_SIN_EMISION_UNICA,
  MOTIVO_SIN_RECORRIDO_LIBRE,
  RECORRIDOS,
  ayudaDeRecorrido,
  emisionDe,
  emisionDeUnoNuevo,
  emisionInicial,
  emisionesPara,
  motivoDeLosEjes,
  recorridosPara,
  esProcesoPermanente,
  esRecorridoLibre,
  avisoDePasosQueSeRetiran,
  pasosQueSeRetiran,
  recetaQueViaja,
  recorridoDe,
  rotuloDeEmision,
  rotuloDeRecorrido
} from "./ejesDelVinculo.js";

describe("los dos ejes del vínculo (D-54)", () => {
  it("cada eje tiene dos valores, con las palabras de la base y de la pantalla", () => {
    expect(EMISIONES.map((o) => [o.value, o.label])).toEqual([["unica", "Única"], ["multiple", "Múltiple"]]);
    expect(RECORRIDOS.map((o) => [o.value, o.label])).toEqual([["fijo", "Fijo"], ["libre", "Libre"]]);
  });

  it("por defecto, única y fijo; un valor que no es del eje cae al valor por defecto", () => {
    expect([emisionDe(undefined), recorridoDe(undefined)]).toEqual(["unica", "fijo"]);
    expect([emisionDe({ emision: "routed" }), recorridoDe({ recorrido: "single" })]).toEqual(["unica", "fijo"]);
    expect([emisionDe({ emision: "multiple" }), recorridoDe({ recorrido: "libre" })]).toEqual(["multiple", "libre"]);
  });

  it("los ejes son independientes: las cuatro combinaciones se dicen", () => {
    for (const emision of ["unica", "multiple"]) {
      for (const recorrido of ["fijo", "libre"]) {
        const vinculo = { emision, recorrido };
        expect([emisionDe(vinculo), recorridoDe(vinculo)]).toEqual([emision, recorrido]);
        expect(esRecorridoLibre(vinculo)).toBe(recorrido === "libre");
      }
    }
    expect(rotuloDeEmision({ emision: "multiple" })).toBe("Múltiple");
    expect(rotuloDeRecorrido({ recorrido: "libre" })).toBe("Libre");
  });

  it("la línea de ayuda dice quién traza el recorrido", () => {
    expect(ayudaDeRecorrido({ recorrido: "fijo" })).toBe("Fijo: lo trazas tú en las pestañas Entrega y Firmas");
    expect(ayudaDeRecorrido({ recorrido: "libre" })).toBe("Libre: lo traza quien envía, cada vez");
    expect(ayudaDeRecorrido({})).toBe("Fijo: lo trazas tú en las pestañas Entrega y Firmas");
  });

  // F36.P8.T7: la base rechaza la emisión única en un proceso permanente; la pantalla no la ofrece.
  describe("la emisión única no se ofrece en un proceso permanente", () => {
    it("si el proceso es permanente lo dice el servidor, en el campo de la versión o de la línea", () => {
      expect(esProcesoPermanente({ proceso_es_permanente: true })).toBe(true);
      expect(esProcesoPermanente({ proceso_es_permanente: false })).toBe(false);
      // Sin el campo (una fila que no viene de esas dos respuestas) no se inventa: no es permanente.
      expect([esProcesoPermanente({}), esProcesoPermanente(null), esProcesoPermanente(undefined)]).toEqual([false, false, false]);
      // No se deduce de los tipos de periodo de la versión: eso sería una copia de la regla.
      expect(esProcesoPermanente({ tipos_de_periodo: [{ code: "PERM" }] })).toBe(false);
    });

    it("en uno permanente «Única» sigue en la lista, deshabilitada; en uno periódico caben las dos", () => {
      expect(emisionesPara(true).map((o) => [o.value, o.label, o.disabled]))
        .toEqual([["unica", "Única", true], ["multiple", "Múltiple", false]]);
      expect(emisionesPara(false).map((o) => [o.value, o.disabled])).toEqual([["unica", false], ["multiple", false]]);
      expect(MOTIVO_SIN_EMISION_UNICA).toBe("En un proceso permanente sólo cabe la emisión múltiple.");
    });

    it("en uno periódico «Libre» sigue en la lista, deshabilitado; en uno permanente caben los dos (D-59)", () => {
      expect(recorridosPara(false).map((o) => [o.value, o.disabled])).toEqual([["fijo", false], ["libre", true]]);
      expect(recorridosPara(true).map((o) => [o.value, o.disabled])).toEqual([["fijo", false], ["libre", false]]);
      expect(MOTIVO_SIN_RECORRIDO_LIBRE).toBe("En un proceso periódico el recorrido lo traza quien configura.");
      expect([motivoDeLosEjes(true), motivoDeLosEjes(false)]).toEqual([MOTIVO_SIN_EMISION_UNICA, MOTIVO_SIN_RECORRIDO_LIBRE]);
    });

    it("lo que se agrega nace múltiple en un proceso permanente, y como siempre en uno periódico", () => {
      expect([emisionInicial(true), emisionInicial(false)]).toEqual(["multiple", "unica"]);
    });

    it("el formulario de una plantilla nueva no se queda con una emisión que no cabe", () => {
      expect(emisionDeUnoNuevo({}, true)).toBe("multiple");
      expect(emisionDeUnoNuevo({ emision: "unica" }, true)).toBe("multiple");
      expect(emisionDeUnoNuevo({ emision: "multiple" }, true)).toBe("multiple");
      expect(emisionDeUnoNuevo({}, false)).toBe("unica");
      expect(emisionDeUnoNuevo({ emision: "unica" }, false)).toBe("unica");
      expect(emisionDeUnoNuevo({ emision: "multiple" }, false)).toBe("multiple");
      expect(emisionDeUnoNuevo({ emision: "routed" }, false)).toBe("unica");
    });
  });
});

// F36.P8.T11 — guardar declara la receta entera.
describe("la receta que viaja al guardar una plantilla", () => {
  const paso = (order) => ({ order, resolver_type: "task_assignee" });
  const conPasos = (recorrido) => ({
    recorrido,
    fill_workflow: { required: true, steps: [paso(1), paso(2)] },
    signature_workflow: { required: true, steps: [paso(1)] }
  });

  it("con recorrido fijo viajan los dos lados tal cual", () => {
    const formulario = conPasos("fijo");
    expect(recetaQueViaja(formulario)).toEqual({
      fill_workflow: formulario.fill_workflow,
      signature_workflow: formulario.signature_workflow
    });
  });

  it("un lado sin pasos viaja VACÍO, no deja de viajar: así se quita el último paso", () => {
    const receta = recetaQueViaja({ recorrido: "fijo", fill_workflow: { required: true, steps: [] }, signature_workflow: { required: false, steps: [] } });
    expect(receta.fill_workflow.steps).toEqual([]);
    expect(receta.signature_workflow.steps).toEqual([]);
    expect(recetaQueViaja({}).fill_workflow).toEqual({ steps: [] });
    expect(recetaQueViaja({}).signature_workflow).toEqual({ steps: [] });
  });

  it("con recorrido libre viajan vacíos los dos, aunque el formulario conserve pasos", () => {
    const receta = recetaQueViaja(conPasos("libre"));
    expect(receta.fill_workflow.steps).toEqual([]);
    expect(receta.signature_workflow.steps).toEqual([]);
  });

  it("cuenta los pasos que se retiran y lo avisa sólo con recorrido libre", () => {
    expect(pasosQueSeRetiran(conPasos("fijo"))).toBe(0);
    expect(avisoDePasosQueSeRetiran(conPasos("fijo"))).toBe("");
    expect(pasosQueSeRetiran(conPasos("libre"))).toBe(3);
    expect(avisoDePasosQueSeRetiran(conPasos("libre"))).toBe(
      "Con recorrido libre los pasos los traza quien envía: al guardar se retiran los 3 pasos que esta plantilla tiene."
    );
    expect(avisoDePasosQueSeRetiran({ recorrido: "libre", signature_workflow: { steps: [paso(1)] } })).toBe(
      "Con recorrido libre los pasos los traza quien envía: al guardar se retira el paso que esta plantilla tiene."
    );
    expect(avisoDePasosQueSeRetiran({ recorrido: "libre" })).toBe("");
  });
});
