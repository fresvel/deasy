import { ref } from 'vue';

// Colapso/expansión de cada tarjeta de entregable. Extraído de HomeView.vue en la Fase B del refactor.
//
// El composable POSEE el conjunto de ids colapsados. El colapso de «todo el proceso» de una vez era
// de la vista de un solo proceso y se fue con ella (F25.P10.T17).
export function useDeliverableCollapse() {
  const collapsedDeliverableIds = ref(new Set());

  const getDeliverableCollapseKey = (payload) =>
    String(payload?.id || payload?.document_id || payload?.task_item_id || '');

  const isDeliverableCollapsed = (payload) =>
    collapsedDeliverableIds.value.has(getDeliverableCollapseKey(payload));

  const toggleDeliverableCard = (payload) => {
    const key = getDeliverableCollapseKey(payload);
    if (!key) return;
    const next = new Set(collapsedDeliverableIds.value);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    collapsedDeliverableIds.value = next;
  };

  return {
    isDeliverableCollapsed,
    toggleDeliverableCard,
  };
}
