import { computed, ref } from "vue";
import { procesoQueSeLee } from "./encargoLibre.js";

/* EL CENTRO DOCUMENTAL ES EL ARCHIVO DE LO CERRADO (D-57, F36.P9.T3). El servidor manda sólo lo
   terminado y lo rechazado, cada documento con su `cierre`; lo vivo se atiende en «Mis procesos» y
   «Bandejas». Por eso aquí ya no hay filtro «Pendiente» (F32.P4.T8): no queda nada pendiente que
   filtrar, y el aviso «Entregas pendientes» de Inicio abre «Mis procesos». */
export const CIERRES = Object.freeze([
  { clave: "terminado", titulo: "Terminados", descripcion: "Entregados y, si llevaban firma, firmados." },
  { clave: "rechazado", titulo: "Rechazados", descripcion: "Rechazados por quien revisa o por quien firma." },
]);
const CLAVES_DE_CIERRE = CIERRES.map((c) => c.clave);

const FILTROS_VACIOS = () => ({
  query: "",
  year: "all",
  termType: "all",
  unit: "all",
  process: "all"
});

/** Valores distintos de una columna, sin vacios y ordenados: alimenta un desplegable de filtro.
    `key` es el nombre de la columna o una función que da lo que la columna enseña. */
const opcionesDe = (items, key) => {
  const values = new Set();
  const valorDe = typeof key === "function" ? key : (item) => item?.[key];
  (items || []).forEach((item) => {
    const normalized = String(valorDe(item) || "").trim();
    if (normalized) values.add(normalized);
  });
  return Array.from(values).sort((a, b) => a.localeCompare(b));
};

/**
 * Datos, filtros y pestañas del centro documental.
 *
 * POSEE su estado: los items, los filtros, la pestaña y el estado de carga son suyos, y por eso se
 * puede montar en una pagina propia. Solo recibe el `fetchDocuments(userId)` --la llamada depende del
 * servicio-- y el `userId`, que es un ref porque la pantalla lo resuelve al montar.
 *
 * Los filtros valen para las dos pestañas, y la cifra de cada pestaña cuenta lo que hay en ella con
 * esos filtros: dice lo que se vería al pulsarla.
 */
export function useDocumentCenter({ fetchDocuments, userId }) {
  const items = ref([]);
  const loading = ref(false);
  const error = ref("");
  const filters = ref(FILTROS_VACIOS());
  const cierre = ref(CIERRES[0].clave);

  const filterYears = computed(() => opcionesDe(items.value, "term_year").sort((a, b) => Number(b) - Number(a)));
  const filterTermTypes = computed(() => opcionesDe(items.value, "term_type_name"));
  const filterUnits = computed(() => opcionesDe(items.value, "unit_label"));
  // El proceso como se lee: un encargo libre dice «Encargo libre» (F36.P10.T6), en la columna, en el
  // filtro y en la búsqueda.
  const filterProcesses = computed(() => opcionesDe(items.value, (item) => procesoQueSeLee(item)));

  const filtrados = computed(() => {
    const f = filters.value;
    const query = String(f.query || "").trim().toLowerCase();
    return items.value.filter((item) => {
      const matchesQuery =
        !query ||
        [item.template_artifact_name, item.definition_name, procesoQueSeLee(item), item.unit_label, item.term_name, item.term_type_name]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
          .includes(query);
      const matchesYear = f.year === "all" || String(item.term_year || "") === String(f.year);
      const matchesTermType = f.termType === "all" || String(item.term_type_name || "") === f.termType;
      const matchesUnit = f.unit === "all" || String(item.unit_label || "") === f.unit;
      const matchesProcess = f.process === "all" || procesoQueSeLee(item) === f.process;
      return matchesQuery && matchesYear && matchesTermType && matchesUnit && matchesProcess;
    });
  });

  const pestanas = computed(() => CIERRES.map((c) => ({
    ...c,
    cifra: filtrados.value.filter((item) => item.cierre === c.clave).length,
  })));

  const filteredItems = computed(() => filtrados.value.filter((item) => item.cierre === cierre.value));

  const elegirCierre = (clave) => {
    if (CLAVES_DE_CIERRE.includes(clave)) cierre.value = clave;
  };

  const resetFilters = () => {
    filters.value = FILTROS_VACIOS();
  };

  const load = async () => {
    const id = userId.value;
    if (!id) return;
    loading.value = true;
    error.value = "";
    try {
      const response = await fetchDocuments(id);
      items.value = Array.isArray(response?.documents) ? response.documents : [];
      // Se abre en «Terminados», salvo que sólo haya rechazados: como «Bandejas», que abre en
      // «Recibidos» salvo que sólo haya enviados.
      const hay = (clave) => items.value.some((item) => item.cierre === clave);
      if (!hay(cierre.value)) cierre.value = CIERRES.find((c) => hay(c.clave))?.clave || CIERRES[0].clave;
    } catch (err) {
      console.error("Error al cargar el centro documental:", err);
      items.value = [];
      error.value = err?.response?.data?.message || "No se pudo cargar el centro documental.";
    } finally {
      loading.value = false;
    }
  };

  return {
    items,
    loading,
    error,
    filters,
    cierre,
    pestanas,
    elegirCierre,
    filteredItems,
    filterYears,
    filterTermTypes,
    filterUnits,
    filterProcesses,
    resetFilters,
    load
  };
}
