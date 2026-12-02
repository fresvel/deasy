import { describe, expect, it } from "vitest";
import { redactarAvisosDeLinaje } from "./useAvisosDeLinaje.js";

const anterior = { id: 4, nombre: "IF · Coordinadores", process_id: 2 };
const nombreDeProceso = (id) => ({ 2: "Investigación formativa", 3: "Vinculación" }[id] || "");

describe("redactarAvisosDeLinaje", () => {
  it("sin línea anterior no avisa", () => {
    expect(redactarAvisosDeLinaje({ anterior: null, processId: 2 })).toEqual([]);
  });

  it("primera sucesora, del mismo proceso: no hay nada que avisar", () => {
    expect(redactarAvisosDeLinaje({ anterior, sucesoras: [], processId: 2, nombreDeProceso })).toEqual([]);
  });

  it("la anterior ya tiene una sucesora: la nombra y no bloquea", () => {
    const avisos = redactarAvisosDeLinaje({
      anterior, sucesoras: [{ id: 7, nombre: "IF · Carrera" }], processId: 2, nombreDeProceso
    });
    expect(avisos).toHaveLength(1);
    expect(avisos[0]).toContain("ya tiene una sucesora: «IF · Carrera»");
  });

  it("al editar, la propia línea no cuenta como otra sucesora", () => {
    const avisos = redactarAvisosDeLinaje({
      anterior, sucesoras: [{ id: 7, nombre: "IF · Carrera" }], idPropio: 7, processId: 2, nombreDeProceso
    });
    expect(avisos).toEqual([]);
  });

  it("la anterior es de otro proceso: dice cuál", () => {
    const avisos = redactarAvisosDeLinaje({ anterior, sucesoras: [], processId: 3, nombreDeProceso });
    expect(avisos).toHaveLength(1);
    expect(avisos[0]).toContain("es de otro proceso: Investigación formativa");
  });

  it("las dos cosas a la vez dan dos avisos", () => {
    const avisos = redactarAvisosDeLinaje({
      anterior,
      sucesoras: [{ id: 7, nombre: "IF · Carrera" }, { id: 8, nombre: "IF · Escuela" }],
      processId: 3,
      nombreDeProceso
    });
    expect(avisos).toHaveLength(2);
    expect(avisos[0]).toContain("ya tiene 2 sucesoras");
  });

  it("sin proceso elegido todavía no compara procesos", () => {
    expect(redactarAvisosDeLinaje({ anterior, sucesoras: [], processId: "", nombreDeProceso })).toEqual([]);
  });
});
