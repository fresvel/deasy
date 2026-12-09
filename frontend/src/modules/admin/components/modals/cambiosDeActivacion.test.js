import { describe, expect, it } from "vitest";
import { cambiaLaVersion, cambiosDeEjes } from "./cambiosDeActivacion.js";

describe("cambiosDeActivacion", () => {
  it("el cambio de emisión se dice con los rótulos de pantalla", () => {
    const fila = { from_version: "1.0.0", to_version: "1.0.0", cambios: [{ campo: "emision", de: "multiple", a: "unica" }] };
    expect(cambiosDeEjes(fila)).toEqual(["Emisión: Múltiple → Única"]);
    expect(cambiaLaVersion(fila)).toBe(false);
  });

  it("el cambio de recorrido también, y la versión no se repite entre los ejes", () => {
    const fila = {
      from_version: "1.0.0", to_version: "1.0.1",
      cambios: [{ campo: "version", de: "1.0.0", a: "1.0.1" }, { campo: "recorrido", de: "fijo", a: "libre" }]
    };
    expect(cambiosDeEjes(fila)).toEqual(["Recorrido: Fijo → Libre"]);
    expect(cambiaLaVersion(fila)).toBe(true);
  });

  it("sin `cambios` (fila agregada o respuesta sin el campo) no hay ejes y la versión se compara sola", () => {
    expect(cambiosDeEjes({ from_version: "1.0.0", to_version: "1.1.0" })).toEqual([]);
    expect(cambiaLaVersion({ from_version: "1.0.0", to_version: "1.1.0" })).toBe(true);
    expect(cambiaLaVersion({ from_version: "1.0.0", to_version: "1.0.0" })).toBe(false);
  });

  it("un valor que no está en la lista se enseña tal cual", () => {
    expect(cambiosDeEjes({ cambios: [{ campo: "emision", de: "otra", a: "unica" }] })).toEqual(["Emisión: otra → Única"]);
  });
});
