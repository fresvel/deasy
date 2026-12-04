import { describe, it, expect } from "vitest";
import {
  NIVELES_DE_SUBIDA,
  SIN_CARGO,
  SIN_SUBIDA,
  SIN_UBICACION,
  relacionPreelegida,
  resumenDeSubida,
  rotuloDeNiveles,
  stepWhoMode,
  subidaInicial
} from "./quienHaceElPaso.js";

describe("quién hace el paso", () => {
  it("traduce el valor guardado a la opción del desplegable", () => {
    expect(stepWhoMode({ resolver_type: "task_assignee" })).toBe("task_assignee");
    expect(stepWhoMode({ resolver_type: "cargo_in_scope" })).toBe("scope");
    expect(stepWhoMode({ resolver_type: "specific_person" })).toBe("person");
    // Sin esta rama, una plantilla reabierta pintaría la jefatura superior como «Por cargo».
    expect(stepWhoMode({ resolver_type: "ancestor_unit_head" })).toBe("ancestor");
    expect(stepWhoMode({})).toBe("task_assignee");
  });

  it("ofrece de 1 a 10 niveles, el techo del esquema", () => {
    expect(NIVELES_DE_SUBIDA).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(rotuloDeNiveles(1)).toBe("1 nivel");
    expect(rotuloDeNiveles(2)).toBe("2 niveles");
  });

  it("da por elegida la única relación, o la única jerárquica; con dos no adivina", () => {
    expect(relacionPreelegida([])).toBe(null);
    expect(relacionPreelegida([{ id: 5, hereda: false }])).toBe(5);
    expect(relacionPreelegida([{ id: 1, hereda: true }, { id: 2, hereda: false }])).toBe(1);
    expect(relacionPreelegida([{ id: 1, hereda: true }, { id: 2, hereda: true }])).toBe(null);
    expect(relacionPreelegida([{ id: 1, hereda: false }, { id: 2, hereda: false }])).toBe(null);
  });

  it("al elegir la jefatura superior deja sus dos campos y limpia ubicación, cargo, unidad, tipo y persona", () => {
    const antes = { resolver_type: "cargo_in_scope", unit_scope_type: "unit_type", cargo_id: 7, unit_id: 8, unit_type_id: 4, filter_unit_type_id: 4, person_id: 3 };
    const despues = { ...antes, ...subidaInicial([{ id: 1, hereda: true }, { id: 2, hereda: false }]) };
    expect(despues).toEqual({
      resolver_type: "ancestor_unit_head",
      unit_scope_type: null,
      cargo_id: null, unit_id: null, unit_type_id: null, filter_unit_type_id: null,
      person_id: null,
      relation_type_id: 1,
      niveles: 1
    });
  });

  it("al salir de la jefatura superior se limpian relación y niveles", () => {
    const subida = { resolver_type: "ancestor_unit_head", relation_type_id: 1, niveles: 2 };
    expect({ ...subida, resolver_type: "task_assignee", ...SIN_SUBIDA }).toEqual({
      resolver_type: "task_assignee", relation_type_id: null, niveles: null
    });
    expect(Object.keys(SIN_CARGO)).toEqual(["cargo_id", "unit_id", "unit_type_id", "filter_unit_type_id"]);
  });

  it("al salir de «Por cargo» la ubicación se limpia con el cargo, la unidad y el tipo", () => {
    const porCargo = { resolver_type: "cargo_in_scope", unit_scope_type: "unit_exact", cargo_id: 7, unit_id: 8, unit_type_id: null, filter_unit_type_id: null };
    for (const resolver_type of ["task_assignee", "specific_person"]) {
      expect({ ...porCargo, resolver_type, ...SIN_UBICACION }).toEqual({
        resolver_type, unit_scope_type: null, cargo_id: null, unit_id: null, unit_type_id: null, filter_unit_type_id: null
      });
    }
    // «Por cargo» limpia el cargo y NO la ubicación, que es lo que acaba de elegirse.
    expect(Object.keys(SIN_CARGO)).not.toContain("unit_scope_type");
  });

  it("resume el paso plegado", () => {
    expect(resumenDeSubida({ niveles: 1 })).toBe("Jefatura · 1 nivel arriba");
    expect(resumenDeSubida({ niveles: 3 })).toBe("Jefatura · 3 niveles arriba");
    expect(resumenDeSubida({})).toBe("La jefatura de una unidad superior");
  });
});
