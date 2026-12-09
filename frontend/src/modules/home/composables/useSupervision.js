import { ref } from "vue";
import axios from "@/core/services/httpClient";
import { API_ROUTES } from "@/core/config/apiConfig";

/* LA SUPERVISIÓN DE ENTREGABLES ATASCADOS (F36.P9.T7). Vivía dentro de `SupervisorStuckPanel`, que
   pedía sus datos al montarse y no pintaba nada si la persona no encabeza ninguna unidad. Desde que
   el panel es una pestaña del centro documental, la página necesita saber ANTES de pintarlo si la
   pestaña existe y cuántos hay: la carga sale aquí y el panel la recibe. Una sola petición. */
export function useSupervision() {
  const isSupervisor = ref(false);
  const items = ref([]);
  const staff = ref([]);
  const loading = ref(false);
  const error = ref("");

  const load = async () => {
    loading.value = true;
    error.value = "";
    try {
      const { data } = await axios.get(API_ROUTES.TAREA_SUPERVISED_STUCK);
      isSupervisor.value = Boolean(data?.is_supervisor);
      items.value = Array.isArray(data?.items) ? data.items : [];
      staff.value = Array.isArray(data?.staff) ? data.staff : [];
    } catch {
      error.value = "No se pudo cargar la supervisión.";
    } finally {
      loading.value = false;
    }
  };

  return { isSupervisor, items, staff, loading, error, load };
}
