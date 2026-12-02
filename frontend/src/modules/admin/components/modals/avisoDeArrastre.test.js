import { describe, expect, it } from "vitest";
import { lineasAlcanzadas, tituloDelArrastre } from "./avisoDeArrastre.js";

describe("avisoDeArrastre", () => {
  it("sin líneas no hay título", () => {
    expect(tituloDelArrastre([])).toBe("");
  });

  it("una línea se dice en singular", () => {
    expect(tituloDelArrastre([{ linea_id: 3 }])).toBe("Una línea cambia de versión");
    expect(tituloDelArrastre([{ linea_id: 3 }], { ademas: true })).toBe("Otra línea también cambia de versión");
  });

  it("cuenta líneas, no filas: la misma línea con dos formatos es una", () => {
    const filas = [{ linea_id: 3, formato_nombre: "A" }, { linea_id: 3, formato_nombre: "B" }, { linea_id: 5 }];
    expect(lineasAlcanzadas(filas)).toBe(2);
    expect(tituloDelArrastre(filas)).toBe("2 líneas cambian de versión");
    expect(tituloDelArrastre(filas, { ademas: true })).toBe("Otras 2 líneas también cambian de versión");
  });
});
