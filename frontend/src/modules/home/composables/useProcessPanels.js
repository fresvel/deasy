import { ref } from 'vue';

// Carga de PANELES OPERATIVOS de proceso para el tablero «Mis procesos» (varios a la vez) y su refresco.
// La carga de un solo proceso (`loadSelectedProcessPanel`) era de la vista de un solo proceso y se fue
// con ella (F25.P10.T17).
// Extraído de HomeView.vue en la Fase B del refactor del God Object.
//
// El composable POSEE su estado (Fase E-1 del plan de calidad). Antes recibía los siete refs de
// HomeView y les escribía encima: 28 asignaciones a refs ajenos, el patrón "Middle Man" invertido
// que impide razonar sobre el estado y testearlo por separado. Ahora los declara aquí y los
// devuelve, como useDeliverableFilePreview / useDocumentCenter / useDossierSection.
//
// Lo que SIGUE inyectándose es solo lo que NO es suyo:
//  - el alcance del tablero (qué procesos, si está abierto),
//  - `processPanelService` (la dependencia de red),
//  - `resetTaskListFilters` (los filtros de la lista de tareas son de HomeView).
// Todas esas entradas son de SOLO LECTURA aquí: este módulo no escribe ni una.
export function useProcessPanels({
  activeConsolidatedUnitTab,
  consolidatedCargoProcesses,
  currentUserId,
  processPanelService,
  resetTaskListFilters,
  selectedConsolidatedProcessIds,
  showProcessesPanel,
}) {
  // --- Estado propio -------------------------------------------------------
  // Los paneles cargados: uno por configuración, y en el tablero son varios a la vez. NO hay «el
  // panel seleccionado»: hubo un `selectedProcessPanel` que apuntaba al primero «por compatibilidad»
  // y un `selectedProcessKey` con su configuración, y de leerlos como si fueran los del entregable
  // salieron tres defectos (404 de cinco acciones, 403 del chat, el detalle con otro proceso:
  // F36.P6.T9). Lo que es de un entregable lo lleva escrito el entregable (`tareasDeLosPaneles`).
  const selectedProcessPanels = ref([]);
  const processPanelLoading = ref(false);
  const processPanelError = ref('');
  const processActionMessage = ref(null);

  const setProcessActionInfo = (text, type = 'success') => {
    processActionMessage.value = { text, type };
  };

  // Deja el panel como recién abierto. Lo llama HomeView al abrir el tablero, junto con sus filtros.
  const resetProcessPanelState = () => {
    selectedProcessPanels.value = [];
    processPanelError.value = '';
    processActionMessage.value = null;
  };

  // --- Carga ---------------------------------------------------------------
  // Carga (en paralelo) los paneles de todos los procesos seleccionados del cargo activo.
  const loadSelectedProcessPanels = async () => {
    const processes = consolidatedCargoProcesses.value.filter((p) =>
      selectedConsolidatedProcessIds.value.includes(String(p.edicion_de_proceso_id || p.id))
    );
    if (!processes.length) {
      selectedProcessPanels.value = [];
      return;
    }
    await loadProcessPanelsForProcesses(processes);
  };

  // Carga en paralelo los paneles de varios procesos (multi-selección del panel consolidado).
  const loadProcessPanelsForProcesses = async (processes, { resetFilters = true } = {}) => {
    const userId = currentUserId.value;
    if (!userId) {
      processPanelError.value = 'No se pudo identificar al usuario.';
      return;
    }
    processPanelLoading.value = true;
    processPanelError.value = '';
    processActionMessage.value = null;
    const scopeUnitId = activeConsolidatedUnitTab.value ? Number(activeConsolidatedUnitTab.value) : null;
    try {
      // UN PANEL QUE FALLA NO TUMBA LOS DEMÁS. Con `Promise.all` bastaba un 404 —un proceso que el
      // menú anunciaba y el panel rechazaba— para dejar vacío todo el tablero de «Mis procesos» y
      // enseñar el error de ese proceso (2026-12-04). Sólo si fallan todos se dice.
      const resultados = await Promise.allSettled(
        processes.map(async (process) => {
          const definitionId = Number(process?.edicion_de_proceso_id || process?.id);
          if (!definitionId) return null;
          const panel = await processPanelService.getPanel(userId, definitionId, scopeUnitId);
          if (panel?.definition && process?.access_source) {
            panel.definition.access_source = process.access_source;
          }
          return panel ? { definitionId, process, panel } : null;
        })
      );
      const fallidos = resultados.filter((r) => r.status === 'rejected');
      fallidos.forEach((r) => console.error('Error al cargar un panel operativo:', r.reason));
      if (fallidos.length && fallidos.length === resultados.length) throw fallidos[0].reason;
      selectedProcessPanels.value = resultados.filter((r) => r.status === 'fulfilled').map((r) => r.value).filter(Boolean);
      if (resetFilters) resetTaskListFilters();
    } catch (error) {
      console.error('Error al cargar los paneles operativos:', error);
      selectedProcessPanels.value = [];
      processPanelError.value = error?.response?.data?.message || 'No se pudieron cargar los procesos seleccionados.';
    } finally {
      processPanelLoading.value = false;
    }
  };

  // Refresca los paneles del tablero tras una acción, preservando filtros y selección. Fuera del
  // tablero no hay paneles que refrescar.
  const refreshActiveProcessPanel = async () => {
    if (!showProcessesPanel.value || !selectedProcessPanels.value.length) return;
    const processes = consolidatedCargoProcesses.value.filter((p) =>
      selectedConsolidatedProcessIds.value.includes(String(p.edicion_de_proceso_id || p.id))
    );
    if (processes.length) {
      await loadProcessPanelsForProcesses(processes, { resetFilters: false });
    }
  };

  return {
    // estado propio
    processActionMessage,
    processPanelError,
    processPanelLoading,
    selectedProcessPanels,
    // acciones
    loadProcessPanelsForProcesses,
    loadSelectedProcessPanels,
    refreshActiveProcessPanel,
    resetProcessPanelState,
    setProcessActionInfo,
  };
}
