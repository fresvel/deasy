import { describe, it, expect } from "vitest";
import {
  fechaDelDia,
  rotuloDeQuien,
  acotacionDeLaLinea,
  detalleDelEntregable,
  rotuloDeDonde,
  lineaRetirada,
  versionDelNodo,
  estadoDeLaLinea,
  entregablesDeLaLinea,
  ordenarPorSucesion,
  aristasDeSucesion,
  coberturaDeLineas,
  rotuloDeLosEjes,
  pasosParaActivar,
  sePuedeActivar,
  repartirVersiones,
  fechaDeRetiroValida,
  fechaDeRetiroPropuesta,
  retiroAFuturo
} from "./lineaDelGrafo.js";

describe("quién debe y dónde", () => {
  it("dice los tres estados del quién", () => {
    expect(rotuloDeQuien({ cargo_name: "Coordinador" })).toBe("Coordinador");
    expect(rotuloDeQuien({ cargo_name: null })).toBe("Cualquier cargo");
    expect(rotuloDeQuien({ recipient_policy: "unit_head", cargo_name: null })).toBe("La jefatura de cada unidad");
  });

  it("dice el dónde según el alcance", () => {
    expect(rotuloDeDonde({ unit_scope_type: "all_units" })).toBe("Todas las unidades y órganos");
    expect(rotuloDeDonde({ unit_scope_type: "all_units", unit_naturaleza: "colegiado" })).toBe("Todos los órganos colegiados");
    expect(rotuloDeDonde({ unit_scope_type: "unit_type", unit_type_name: "Carrera" })).toBe("Unidades de tipo Carrera");
    expect(rotuloDeDonde({ unit_scope_type: "unit_exact", unit_name: "Escuela de Hábitat" })).toBe("Escuela de Hábitat");
  });
});

describe("las fechas de una línea son días", () => {
  it("el primero de julio no se lee como treinta de junio", () => {
    expect(fechaDelDia("2026-07-01")).toMatch(/^0?1 jul/);
    expect(fechaDelDia(null)).toBe("—");
  });
});

describe("lo que el nodo dice de sus versiones", () => {
  it("con vigente y borrador enseña las dos", () => {
    const v = versionDelNodo({ vigente: { version: "1.1.0" }, borrador: { version: "1.2.0" } });
    expect(v.principal).toEqual({ texto: "v1.1.0", detalle: "vigente", tono: "success" });
    expect(v.borrador).toEqual({ texto: "v1.2.0", detalle: "en preparación" });
  });

  it("sin vigente avisa, salvo que la línea ya esté retirada", () => {
    // Los mismos tonos que un proceso: sin versión vigente es «borrador» (neutro) y retirada es
    // «suprimido» (ámbar).
    expect(versionDelNodo({ vigente: null, borrador: null }).principal.tono).toBe("neutral");
    expect(versionDelNodo({ vigente: null, effective_to: "2026-06-30" }).principal).toEqual({ texto: "Retirada", detalle: "", tono: "warning" });
    expect(estadoDeLaLinea({ vigente: { version: "1.0.0" } })).toBe("vigente");
    expect(estadoDeLaLinea({ vigente: null })).toBe("borrador");
    expect(estadoDeLaLinea({ vigente: null, effective_to: "2026-06-30" })).toBe("suprimido");
    expect(versionDelNodo({ vigente: null }).borrador).toBe(null);
  });

  it("una línea está retirada cuando su fecha de fin ya llegó, no antes", () => {
    expect(lineaRetirada({ effective_to: "2026-06-30" })).toBe(true);
    expect(lineaRetirada({ effective_to: null })).toBe(false);
    expect(lineaRetirada({ effective_to: "2026-12-20" }, "2026-12-04")).toBe(false);
    expect(lineaRetirada({ effective_to: "2026-12-04" }, "2026-12-04")).toBe(true);
    expect(lineaRetirada({ effective_to: "2026-12-03T00:00:00.000Z" }, "2026-12-04")).toBe(true);
    // El último día de un retiro puesto a futuro la versión sigue vigente: todavía obliga (D-46).
    expect(lineaRetirada({ effective_to: "2026-12-04", vigente: { version: "1.0.0" } }, "2026-12-04")).toBe(false);
    expect(lineaRetirada({ effective_to: "2026-12-04", vigente: { version: "1.0.0" } }, "2026-12-05")).toBe(true);
    expect(estadoDeLaLinea({ vigente: { version: "1.0.0" }, effective_to: "2999-01-01" })).toBe("vigente");
  });
});

describe("los entregables que el mapa enseña", () => {
  const vinculos = [
    { id: 1, definition_id: 1 },
    { id: 4, definition_id: 6 },
    { id: 5, definition_id: 6 }
  ];

  it("son los de la versión mostrada, no los de las retiradas", () => {
    expect(entregablesDeLaLinea({ mostrada_id: 6 }, vinculos).map((v) => v.id)).toEqual([4, 5]);
  });

  it("una línea sin versión no enseña ninguno", () => {
    expect(entregablesDeLaLinea({ mostrada_id: null }, vinculos)).toEqual([]);
  });
});

describe("la sucesión entre líneas", () => {
  const lineas = [
    { id: 6, linea_anterior_id: 5, effective_from: "2026-07-01" },
    { id: 5, linea_anterior_id: null, effective_from: "2026-01-01" },
    { id: 7, linea_anterior_id: 5, effective_from: "2026-07-01" }
  ];

  it("pone a la antecesora antes que sus sucesoras", () => {
    expect(ordenarPorSucesion(lineas).map((l) => l.id)).toEqual([5, 6, 7]);
  });

  it("no se cuelga con un círculo", () => {
    const circulo = [{ id: 1, linea_anterior_id: 2 }, { id: 2, linea_anterior_id: 1 }];
    expect(ordenarPorSucesion(circulo)).toHaveLength(2);
  });

  it("sólo dibuja la arista si las dos líneas se ven", () => {
    expect(aristasDeSucesion(lineas, new Set([5, 6, 7]))).toEqual([
      { id: "ls-5-6", desde: 5, hasta: 6 },
      { id: "ls-5-7", desde: 5, hasta: 7 }
    ]);
    expect(aristasDeSucesion(lineas, new Set([6, 7]))).toEqual([]);
  });
});

describe("la cobertura de un proceso", () => {
  it("cuenta las líneas que obligan y cuántas tienen versión vigente", () => {
    const cobertura = coberturaDeLineas([
      { id: 1, vigente: { id: 6 } },
      { id: 6, vigente: null },
      { id: 5, vigente: null, effective_to: "2026-06-30" }
    ]);
    expect(cobertura).toEqual({ total: 2, conVigente: 1, retiradas: 1 });
  });
});

describe("preparar y activar la versión siguiente", () => {
  it("un borrador vacío no se puede activar, y dice qué le falta", () => {
    const pasos = pasosParaActivar({ vinculos: [], tipos_de_periodo: [] });
    expect(pasos.map((p) => p.listo)).toEqual([false, false]);
    expect(pasos[0].texto).toBe("Falta al menos un entregable");
    expect(sePuedeActivar({ vinculos: [], tipos_de_periodo: [] })).toBe(false);
  });

  it("un tipo de periodo apagado no cuenta", () => {
    expect(sePuedeActivar({ vinculos: [{ id: 1 }], tipos_de_periodo: [{ is_active: 0 }] })).toBe(false);
    expect(sePuedeActivar({ vinculos: [{ id: 1 }], tipos_de_periodo: [{ is_active: 1 }] })).toBe(true);
    // Un proceso permanente no corre por periodos (D-58): no le falta ningún tipo.
    expect(sePuedeActivar({ vinculos: [{ id: 1 }], tipos_de_periodo: [] }, { permanente: true })).toBe(true);
    expect(sePuedeActivar({ vinculos: [], tipos_de_periodo: [] }, { permanente: true })).toBe(false);
  });

  it("reparte las versiones en vigente, borrador y retiradas", () => {
    const partes = repartirVersiones([{ id: 9, status: "draft" }, { id: 6, status: "active" }, { id: 1, status: "retired" }]);
    expect(partes.vigente.id).toBe(6);
    expect(partes.borrador.id).toBe(9);
    expect(partes.retiradas.map((v) => v.id)).toEqual([1]);
  });

  it("los dos ejes se dicen con las palabras del modelo, y por defecto son única y fijo", () => {
    expect(rotuloDeLosEjes({ emision: "unica", recorrido: "fijo" })).toBe("Única · Fijo");
    expect(rotuloDeLosEjes({ emision: "multiple", recorrido: "fijo" })).toBe("Múltiple · Fijo");
    expect(rotuloDeLosEjes({ emision: "multiple", recorrido: "libre" })).toBe("Múltiple · Libre");
    expect(rotuloDeLosEjes({ emision: "unica", recorrido: "libre" })).toBe("Única · Libre");
    expect(rotuloDeLosEjes(undefined)).toBe("Única · Fijo");
    expect(rotuloDeLosEjes({ emision: "routed" })).toBe("Única · Fijo");
  });
});

describe("acotacionDeLaLinea", () => {
  it("una línea sin acotar no dice nada", () => {
    expect(acotacionDeLaLinea({ unit_scope_type: "all_units" })).toBe("");
  });

  it("dice sólo lo que la línea acota", () => {
    expect(acotacionDeLaLinea({ cargo_name: "Docente", unit_scope_type: "all_units" })).toBe("Docente");
    expect(acotacionDeLaLinea({ unit_scope_type: "all_units", unit_naturaleza: "colegiado" })).toBe("Todos los órganos colegiados");
    expect(acotacionDeLaLinea({ recipient_policy: "unit_head", unit_scope_type: "unit_type", unit_type_name: "Carrera" }))
      .toBe("La jefatura de cada unidad · Unidades de tipo Carrera");
  });
});

describe("detalleDelEntregable", () => {
  it("dice la edición y los dos ejes", () => {
    expect(detalleDelEntregable({ version: "1.0.0", emision: "multiple", recorrido: "fijo", lifecycle_state: "published" })).toBe("Edición 1.0.0 · Múltiple · Fijo");
  });

  it("sólo nombra el estado si la edición no está publicada", () => {
    expect(detalleDelEntregable({ version: "2.0.0", emision: "unica", recorrido: "fijo", lifecycle_state: "draft" })).toBe("Edición 2.0.0 · Única · Fijo · en borrador");
  });

  it("calla los ejes cuando se eligen al lado", () => {
    expect(detalleDelEntregable({ version: "1.0.0", emision: "multiple", recorrido: "libre", lifecycle_state: "published" }, { conModo: false })).toBe("Edición 1.0.0");
  });
});

describe("fechaDeRetiroValida", () => {
  const retiro = { minimo: "2026-03-01", hoy: "2026-06-01" };
  it("vale desde el primer día posible, y también a futuro (D-46)", () => {
    expect(fechaDeRetiroValida("2026-03-01", retiro)).toBe(true);
    expect(fechaDeRetiroValida("2026-06-01", retiro)).toBe(true);
    expect(fechaDeRetiroValida("2026-06-02", retiro)).toBe(true);
    expect(fechaDeRetiroValida("2999-01-01", retiro)).toBe(true);
  });
  it("no vale antes, ni vacía, ni sin ventana", () => {
    expect(fechaDeRetiroValida("2026-02-28", retiro)).toBe(false);
    expect(fechaDeRetiroValida("", retiro)).toBe(false);
    expect(fechaDeRetiroValida("2026-04-15", null)).toBe(false);
  });
  it("propone hoy, o el primer día posible si es posterior", () => {
    expect(fechaDeRetiroPropuesta(retiro)).toBe("2026-06-01");
    expect(fechaDeRetiroPropuesta({ minimo: "2026-07-01", hoy: "2026-06-01" })).toBe("2026-07-01");
  });
  it("es a futuro sólo si el día es posterior a hoy", () => {
    expect(retiroAFuturo("2026-06-02", retiro)).toBe(true);
    expect(retiroAFuturo("2026-06-01", retiro)).toBe(false);
    expect(retiroAFuturo("", retiro)).toBe(false);
  });
});
