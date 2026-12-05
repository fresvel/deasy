import { beforeEach, describe, expect, it, vi } from "vitest";
import { computed, ref } from "vue";
import { useProcessPanels } from "./useProcessPanels.js";

// El composable dejó de recibir los refs de HomeView para escribirlos (Fase E-1): ahora los POSEE.
// Estos tests fijan justo eso — el estado sale del composable y ninguna de las entradas se toca.

const panelDe = (id, over = {}) => ({
  definition: { id, name: `Proceso ${id}` },
  tasks: [],
  ...over
});

const montar = ({
  processes = [],
  selectedIds = [],
  userId = 7,
  getPanel = vi.fn(async (_u, definitionId) => panelDe(definitionId)),
  showProcessesPanel = false,
  activeConsolidatedUnitTab = null
} = {}) => {
  const entradas = {
    activeConsolidatedUnitTab: ref(activeConsolidatedUnitTab),
    consolidatedCargoProcesses: computed(() => processes),
    currentUserId: ref(userId),
    selectedConsolidatedProcessIds: ref(selectedIds),
    showProcessesPanel: ref(showProcessesPanel)
  };
  const resetTaskListFilters = vi.fn();
  const panels = useProcessPanels({
    ...entradas,
    processPanelService: { getPanel },
    resetTaskListFilters
  });
  return { panels, entradas, getPanel, resetTaskListFilters };
};

describe("useProcessPanels", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  describe("propiedad del estado", () => {
    it("devuelve sus propios refs con los valores iniciales", () => {
      const { panels } = montar();
      expect(panels.selectedProcessKey.value).toBeNull();
      expect(panels.selectedProcessPanel.value).toBeNull();
      expect(panels.selectedProcessPanels.value).toEqual([]);
      expect(panels.processPanelLoading.value).toBe(false);
      expect(panels.processPanelError.value).toBe("");
      expect(panels.processActionMessage.value).toBeNull();
    });

    it("dos instancias no comparten estado", async () => {
      const a = montar();
      const b = montar();
      await a.panels.loadProcessPanelsForProcesses([{ process_definition_id: 3 }]);
      expect(a.panels.selectedProcessKey.value).toBe("3");
      expect(b.panels.selectedProcessKey.value).toBeNull();
    });

    it("no escribe en ninguna de las dependencias que recibe", async () => {
      const { panels, entradas } = montar({
        processes: [{ process_definition_id: 4 }],
        selectedIds: ["4"],
        showProcessesPanel: true
      });
      const antes = Object.fromEntries(
        Object.entries(entradas).map(([k, r]) => [k, r.value])
      );
      await panels.loadSelectedProcessPanels();
      await panels.refreshActiveProcessPanel();
      panels.resetProcessPanelState();
      for (const [clave, valor] of Object.entries(antes)) {
        expect(entradas[clave].value).toEqual(valor);
      }
    });

    it("resetProcessPanelState deja el panel como recién abierto", async () => {
      const { panels } = montar();
      await panels.loadProcessPanelsForProcesses([{ process_definition_id: 5 }]);
      panels.setProcessActionInfo("hecho");
      panels.resetProcessPanelState();
      expect(panels.selectedProcessKey.value).toBeNull();
      expect(panels.selectedProcessPanel.value).toBeNull();
      expect(panels.selectedProcessPanels.value).toEqual([]);
      expect(panels.processPanelError.value).toBe("");
      expect(panels.processActionMessage.value).toBeNull();
    });

    it("setProcessActionInfo compone {text, type} y por defecto es success", () => {
      const { panels } = montar();
      panels.setProcessActionInfo("listo");
      expect(panels.processActionMessage.value).toEqual({ text: "listo", type: "success" });
      panels.setProcessActionInfo("falló", "error");
      expect(panels.processActionMessage.value).toEqual({ text: "falló", type: "error" });
    });
  });

  describe("loadSelectedProcessPanels", () => {
    it("carga solo los procesos marcados del cargo activo", async () => {
      const { panels, getPanel } = montar({
        processes: [{ process_definition_id: 1 }, { process_definition_id: 2 }, { id: 3 }],
        selectedIds: ["1", "3"]
      });
      await panels.loadSelectedProcessPanels();
      expect(getPanel.mock.calls.map((c) => c[1])).toEqual([1, 3]);
      expect(panels.selectedProcessPanels.value).toHaveLength(2);
      // El singular apunta al primero, por compatibilidad con el resto de la vista.
      expect(panels.selectedProcessKey.value).toBe("1");
      expect(panels.selectedProcessPanel.value.definition.id).toBe(1);
    });

    it("sin procesos marcados vacía la selección sin llamar al servicio", async () => {
      const { panels, getPanel } = montar({
        processes: [{ process_definition_id: 1 }],
        selectedIds: []
      });
      await panels.loadSelectedProcessPanels();
      expect(getPanel).not.toHaveBeenCalled();
      expect(panels.selectedProcessPanels.value).toEqual([]);
      expect(panels.selectedProcessPanel.value).toBeNull();
      expect(panels.selectedProcessKey.value).toBeNull();
    });
  });

  describe("loadProcessPanelsForProcesses", () => {
    it("sin usuario no llama al servicio y deja error", async () => {
      const { panels, getPanel } = montar({ userId: null });
      await panels.loadProcessPanelsForProcesses([{ process_definition_id: 1 }]);
      expect(getPanel).not.toHaveBeenCalled();
      expect(panels.processPanelError.value).toBe("No se pudo identificar al usuario.");
    });

    it("descarta los procesos sin id y los paneles vacíos", async () => {
      const getPanel = vi.fn(async (_u, id) => (id === 2 ? null : panelDe(id)));
      const { panels } = montar({ getPanel });
      await panels.loadProcessPanelsForProcesses([
        { process_definition_id: 1 },
        { process_definition_id: 2 },
        { nada: true }
      ]);
      expect(panels.selectedProcessPanels.value.map((p) => p.definitionId)).toEqual([1]);
    });

    it("fija clave, panel y lista, propaga access_source y resetea los filtros", async () => {
      const { panels, getPanel, resetTaskListFilters } = montar();
      await panels.loadProcessPanelsForProcesses([{ process_definition_id: 9, access_source: "cargo" }]);
      expect(getPanel).toHaveBeenCalledWith(7, 9, null);
      expect(panels.selectedProcessKey.value).toBe("9");
      expect(panels.selectedProcessPanel.value.definition.access_source).toBe("cargo");
      expect(panels.selectedProcessPanels.value).toHaveLength(1);
      expect(resetTaskListFilters).toHaveBeenCalled();
      expect(panels.processPanelLoading.value).toBe(false);
    });

    it("pide los paneles con la unidad del tablero si la hay", async () => {
      const { panels, getPanel } = montar({ activeConsolidatedUnitTab: "4" });
      await panels.loadProcessPanelsForProcesses([{ process_definition_id: 1 }]);
      expect(getPanel).toHaveBeenCalledWith(7, 1, 4);
    });

    it("con resetFilters:false no toca los filtros", async () => {
      const { panels, resetTaskListFilters } = montar();
      await panels.loadProcessPanelsForProcesses([{ process_definition_id: 1 }], { resetFilters: false });
      expect(resetTaskListFilters).not.toHaveBeenCalled();
    });

    it("ante un fallo limpia la selección y usa el mensaje por defecto", async () => {
      const getPanel = vi.fn().mockRejectedValue(new Error("red caída"));
      const { panels } = montar({ getPanel });
      await panels.loadProcessPanelsForProcesses([{ process_definition_id: 1 }]);
      expect(panels.selectedProcessPanels.value).toEqual([]);
      expect(panels.selectedProcessPanel.value).toBeNull();
      expect(panels.processPanelError.value).toBe("No se pudieron cargar los procesos seleccionados.");
    });

    it("si falla un panel de varios, se queda con los demás y no da error", async () => {
      // El 404 de un proceso que el menú anunciaba dejaba vacío todo el tablero (2026-12-04).
      const getPanel = vi.fn(async (_u, definitionId) => {
        if (definitionId === 1) throw Object.assign(new Error("404"), { response: { data: { message: "sin acceso" } } });
        return panelDe(definitionId);
      });
      const { panels } = montar({ getPanel });
      await panels.loadProcessPanelsForProcesses([{ process_definition_id: 1 }, { process_definition_id: 2 }]);
      expect(panels.selectedProcessPanels.value.map((p) => p.definitionId)).toEqual([2]);
      expect(panels.processPanelError.value).toBe("");
    });
  });

  describe("refreshActiveProcessPanel", () => {
    it("en modo consolidado recarga los marcados sin resetear filtros", async () => {
      const { panels, getPanel, resetTaskListFilters } = montar({
        processes: [{ process_definition_id: 1 }, { process_definition_id: 2 }],
        selectedIds: ["1", "2"],
        showProcessesPanel: true
      });
      await panels.loadSelectedProcessPanels();
      resetTaskListFilters.mockClear();
      await panels.refreshActiveProcessPanel();
      expect(getPanel).toHaveBeenCalledTimes(4);
      expect(resetTaskListFilters).not.toHaveBeenCalled();
    });

    it("con el tablero cerrado no recarga nada aunque haya paneles", async () => {
      const { panels, getPanel } = montar({
        processes: [{ process_definition_id: 1 }],
        selectedIds: ["1"]
      });
      await panels.loadSelectedProcessPanels();
      getPanel.mockClear();
      await panels.refreshActiveProcessPanel();
      expect(getPanel).not.toHaveBeenCalled();
    });

    it("sin paneles no hace nada", async () => {
      const { panels, getPanel } = montar();
      await panels.refreshActiveProcessPanel();
      expect(getPanel).not.toHaveBeenCalled();
    });
  });
});
