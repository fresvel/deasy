import { describe, expect, it } from "vitest";
import {
  EMISIONES,
  RECORRIDOS,
  ayudaDeRecorrido,
  emisionDe,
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
});
