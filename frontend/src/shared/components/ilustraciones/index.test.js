import { describe, expect, it } from "vitest";
import { ILUSTRACION_POR_DEFECTO, ilustracionDe, ilustracionDeTabla, tieneIlustracion } from "./index.js";

describe("el registro de ilustraciones", () => {
  it("resuelve una clave declarada a su propia imagen", () => {
    expect(tieneIlustracion("geografia")).toBe(true);
    expect(ilustracionDe("geografia")).not.toBe(ILUSTRACION_POR_DEFECTO);
    expect(ilustracionDe("grupo:seguridad")).not.toBe(ilustracionDe("grupo:tareas"));
  });

  it("una clave desconocida cae en la imagen por defecto, nunca en nada", () => {
    expect(tieneIlustracion("no-existe")).toBe(false);
    expect(ilustracionDe("no-existe")).toBe(ILUSTRACION_POR_DEFECTO);
    expect(ilustracionDe()).toBe(ILUSTRACION_POR_DEFECTO);
  });

  it("una tabla se resuelve por su nombre, y gana la regla más específica", () => {
    expect(ilustracionDeTabla("document_signatures")).toBe(ilustracionDe("firmas"));
    expect(ilustracionDeTabla("process_definition_versions")).not.toBe(ilustracionDeTabla("processes"));
    expect(ilustracionDeTabla("cargo_role_map")).toBe(ilustracionDeTabla("roles"));
    expect(ilustracionDeTabla("tabla_que_no_existe")).toBe(ILUSTRACION_POR_DEFECTO);
  });
});
