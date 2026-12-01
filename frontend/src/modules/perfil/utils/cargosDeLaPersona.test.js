import { describe, expect, it } from "vitest";
import { cargosDeLaPersona, tipoDePuesto } from "@/modules/perfil/utils/cargosDeLaPersona.js";

describe("cargosDeLaPersona", () => {
  it("sin puestos (la forma corta del menú) no da filas", () => {
    expect(cargosDeLaPersona({ user_id: 1, units: [], consolidated: [] })).toEqual([]);
    expect(cargosDeLaPersona(null)).toEqual([]);
  });

  it("da una fila por cargo y unidad, con su tipo de puesto, ordenadas por cargo", () => {
    const menu = {
      unit_groups: [
        {
          id: 1,
          label: "Escuela de Ingeniería",
          units: [
            { id: 10, label: "Carrera de Software", cargos: [{ id: 3, name: "Docente", position_type: "real" }] },
            { id: 11, label: "Carrera de Redes", cargos: [{ id: 2, name: "Coordinador", position_type: "promocion" }] }
          ]
        },
        {
          id: 20,
          label: "Rectorado",
          units: [{ id: 20, label: "Rectorado", cargos: [{ id: 3, name: "Docente", position_type: "simbolico" }] }]
        }
      ]
    };
    const filas = cargosDeLaPersona(menu);
    expect(filas.map((f) => [f.cargo, f.unidad, f.grupo, f.tipo.texto])).toEqual([
      ["Coordinador", "Carrera de Redes", "Escuela de Ingeniería", "Puesto de promoción"],
      ["Docente", "Carrera de Software", "Escuela de Ingeniería", "Puesto real"],
      ["Docente", "Rectorado", "", "Puesto simbólico"]
    ]);
  });

  it("no repite la misma unidad y cargo", () => {
    const unidad = { id: 10, label: "U", cargos: [{ id: 3, name: "Docente", position_type: "real" }] };
    const filas = cargosDeLaPersona({ unit_groups: [{ id: 1, label: "G", units: [unidad, unidad] }] });
    expect(filas).toHaveLength(1);
  });
});

describe("tipoDePuesto", () => {
  it("traduce los tres tipos, en neutro (clasificación de pares), y deja pasar uno desconocido", () => {
    expect(tipoDePuesto("real")).toEqual({ texto: "Puesto real", variante: "neutral" });
    expect(tipoDePuesto("promocion")).toEqual({ texto: "Puesto de promoción", variante: "neutral" });
    expect(tipoDePuesto("otro")).toEqual({ texto: "otro", variante: "neutral" });
    expect(tipoDePuesto(null)).toBeNull();
  });
});
