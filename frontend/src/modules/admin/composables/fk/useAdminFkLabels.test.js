// @vitest-environment jsdom
/**
 * LAS ETIQUETAS DE CLAVE AJENA NO SE PIDEN A UNA TABLA QUE LA CUENTA NO PUEDE LEER (F33.P4.T4).
 * El gestor ve en `process_runs` la columna «Creada por», que apunta a `persons`; su rol no tiene
 * `personas.leer` (decisión 5 de D-25), y pedir la etiqueta era un 403 en cada carga.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ref } from "vue";
import { registrarRecursosDeTablas } from "@/core/utils/accessControl.js";

// Un almacén de mentira: el `localStorage` de node tapa al de jsdom y no trae `clear`.
const almacen = new Map();
Object.defineProperty(window, "localStorage", {
  configurable: true,
  value: {
    getItem: (k) => (almacen.has(k) ? almacen.get(k) : null),
    setItem: (k, v) => almacen.set(k, String(v)),
    clear: () => almacen.clear()
  }
});

const get = vi.fn();
vi.mock("@/core/services/httpClient", () => ({ default: { get: (...args) => get(...args) } }));
vi.mock("@/core/config/apiConfig", () => ({
  API_ROUTES: { ADMIN_SQL_TABLE: (tabla) => `/admin/sql/${tabla}` }
}));

const { useAdminFkLabels } = await import("./useAdminFkLabels.js");

const conPermisos = (permissions) =>
  window.localStorage.setItem("user", JSON.stringify({ access: { isAdmin: false, permissions } }));

const montar = () => {
  const fkLabelCache = ref({});
  const api = useAdminFkLabels({
    fkLabelCache,
    allTablesMap: ref({}),
    processIdByDefinitionId: ref({}),
    processDefinitionMetaById: ref({}),
    unitTypeByUnitId: ref({}),
    positionMetaById: ref({}),
    resolveFkTable: () => "",
    resolveDisplayField: () => "name"
  });
  return { fkLabelCache, ...api };
};

beforeEach(() => {
  get.mockReset();
  window.localStorage.clear();
  registrarRecursosDeTablas([{ table: "persons", resource: "personas" }]);
});

describe("useAdminFkLabels — fetchFkLabel", () => {
  it("sin permiso de leer la tabla no la pide y la celda se queda con el id", async () => {
    conPermisos(["lanzamientos.leer", "lanzamientos.crear"]);
    const { fetchFkLabel, fkLabelCache } = montar();
    await fetchFkLabel("persons", 1);
    expect(get).not.toHaveBeenCalled();
    expect(fkLabelCache.value.persons[1]).toBe("1");
  });

  it("una tabla que el catálogo de la cuenta no trae (sin recurso registrado) tampoco se pide", async () => {
    conPermisos(["personas.leer"]);
    const { fetchFkLabel } = montar();
    await fetchFkLabel("tabla_que_no_esta", 4);
    expect(get).not.toHaveBeenCalled();
  });

  it("con permiso de leer la pide y pinta el nombre", async () => {
    conPermisos(["personas.leer"]);
    get.mockResolvedValue({ data: [{ id: 1, first_name: "Ada", last_name: "Lovelace" }] });
    const { fetchFkLabel, fkLabelCache } = montar();
    await fetchFkLabel("persons", 1);
    expect(get).toHaveBeenCalledWith("/admin/sql/persons", { params: { filter_id: 1, limit: 1 } });
    expect(fkLabelCache.value.persons[1]).toBe("Lovelace Ada");
  });
});
