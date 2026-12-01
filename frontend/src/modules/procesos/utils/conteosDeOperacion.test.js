import { describe, expect, it } from "vitest";
import { conteosDeOperacion } from "./conteosDeOperacion.js";

describe("conteosDeOperacion", () => {
  it("pone cada conteo en la clave de su tarjeta", () => {
    const conteos = conteosDeOperacion({
      tasks: { byStatus: { pendiente: 10, en_proceso: 2, completada: 40 }, overdue: 1 },
      documents: { byStatus: { "En proceso": 1, "Firmado completo": 1, Borrador: 9 } },
      deliveries: { byStatus: { pendiente: 1 } },
      signatures: { byStatus: { completado: 1 } }
    });
    expect(conteos).toEqual({
      tareas: { total: "13", que: "13 tareas abiertas" },
      documentos: { total: "2", que: "2 documentos" },
      recorrido: { total: "1", que: "1 entrega" },
      firmas: { total: "1", que: "1 firma" }
    });
  });

  it("deja sin clave lo que no vino, y sin nada si no hay datos", () => {
    expect(conteosDeOperacion({ tasks: { byStatus: {} } })).toEqual({
      tareas: { total: "0", que: "0 tareas abiertas" }
    });
    expect(conteosDeOperacion(null)).toEqual({});
  });
});
