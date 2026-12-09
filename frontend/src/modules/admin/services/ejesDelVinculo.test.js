import { describe, expect, it } from "vitest";
import {
  EMISIONES,
  MOTIVO_SIN_EMISION_UNICA,
  RECORRIDOS,
  ayudaDeRecorrido,
  emisionDe,
  emisionDeUnoNuevo,
  emisionInicial,
  emisionesPara,
  esProcesoPermanente,
  esRecorridoLibre,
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
