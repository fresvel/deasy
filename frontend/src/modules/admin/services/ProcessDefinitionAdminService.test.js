import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { ProcessDefinitionAdminService } from "./ProcessDefinitionAdminService";

/* F25.P9.T7 y T8: dos métodos se borraron por arrastre y el gestor los seguía llamando. El lint no lo
   ve —es una propiedad de un objeto— y sólo reventaba al pulsar el botón. */
describe("ProcessDefinitionAdminService", () => {
  const servicio = new ProcessDefinitionAdminService({});

  it("define todos los métodos que el gestor del asistente le llama", () => {
    const gestor = readFileSync(
      new URL("../composables/processes/useProcessDefinitionManager.js", import.meta.url),
      "utf8",
    );
    const llamados = [...new Set([...gestor.matchAll(/processDefinitionAdminService\.([A-Za-z]+)\(/g)].map((m) => m[1]))];
    expect(llamados.length).toBeGreaterThan(5);
    expect(llamados.filter((nombre) => typeof servicio[nombre] !== "function")).toEqual([]);
  });

  it("arma el periodo y el vínculo con las columnas de sus tablas", () => {
    expect(servicio.buildTriggerPayload("7", { term_type_id: "3", is_active: "1" }))
      .toEqual({ process_definition_id: 7, term_type_id: 3, is_active: 1 });
    expect(servicio.buildArtifactPayload(7, { edicion_id: "12", sort_order: "", emision: "multiple", recorrido: "libre" }))
      .toEqual({ process_definition_id: 7, edicion_id: 12, emision: "multiple", recorrido: "libre" });
    expect(servicio.buildArtifactPayload(7, { edicion_id: "12", emision: "routed", recorrido: "" }))
      .toEqual({ process_definition_id: 7, edicion_id: 12 });
  });

  // F36.P8.T7: la pantalla no calcula si el proceso es permanente; lee lo que dice el servidor.
  it("pregunta al servidor si el proceso de la versión es permanente", async () => {
    const pedidos = [];
    const con = (data) => new ProcessDefinitionAdminService({
      list: async (tabla, params) => { pedidos.push([tabla, params]); return { data }; }
    });
    expect(await con([{ id: 7, proceso_es_permanente: true }]).procesoEsPermanente("7")).toBe(true);
    expect(pedidos[0]).toEqual(["process_definition_versions", { filter_id: 7, limit: 1 }]);
    expect(await con([{ id: 7, proceso_es_permanente: false }]).procesoEsPermanente(7)).toBe(false);
    expect(await con([]).procesoEsPermanente(7)).toBe(false);
    expect(await con([{ id: 7 }]).procesoEsPermanente("")).toBe(false);
  });
});
