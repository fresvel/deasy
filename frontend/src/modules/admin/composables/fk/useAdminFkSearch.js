import axios from "@/core/services/httpClient";
import { API_ROUTES } from "@/core/config/apiConfig";

export function useAdminFkSearch({
  formData,
  fkDisplay,
  fkTable,
  fkRows,
  fkSearch,
  fkLoading,
  fkError,
  fkField,
  fkSetter,
  fkCreateForm,
  fkCreateError,
  fkCreateExitTarget,
  fkNestedExitTarget,
  unitTypeByUnitId,
  fkPositionFilters,
  resetFkFilters,
  resetFkUnitPositionFilters,
  loadFkUnitTypeOptions,
  loadFkUnitOptions,
  loadFkCargoOptions,
  loadFkProcessDefinitionProcessOptions,
  resolveFkTable,
  resolveDisplayField,
  isForeignKeyField,
  prefetchFkLabelsForRows,
  prefetchUnitTypeForUnitPositions,
  buildFkFilterParams,
  getFkCachedLabel,
  formatCell,
  fkPrimaryListField,
  ensureFkInstance,
  getFkInstance,
  hideParentModals,
  allTablesMap
}) {
  // Núcleo headless: computa las filas FK para una tabla/campo dados sin tocar el
  // estado del modal. Es la única fuente de verdad de las reglas de negocio
  // (exclusión de puestos asignados, filtro activo, merge por tipo de unidad,
  // series no-legacy). Lo reutilizan `fetchFkRows` (modal) y `resolveFkSuggestions`
  // (dropdown inline de recomendaciones).
  const computeFkRows = async ({ tableObj, field, search, positionFilters, filterParams }) => {
    const tableName = tableObj.table;
    const params = filterParams || {};
    const inheritedUnitId = params.filter_unit_id;
    const cleanFilterParams = { ...params };
    if (cleanFilterParams.filter_unit_id !== undefined) {
      delete cleanFilterParams.filter_unit_id;
    }
    const baseParams = {
      q: search || undefined,
      ...cleanFilterParams
    };
    const posFilters = positionFilters || {};

    let rowsData = [];
    if (tableName === "unit_positions") {
      const selectedUnitId = posFilters.unit_id || inheritedUnitId || "";
      const selectedUnitTypeId = posFilters.unit_type_id || "";
      const selectedCargoId = posFilters.cargo_id || "";
      const cargoFilter = selectedCargoId ? { filter_cargo_id: selectedCargoId } : {};
      // Sólo los puestos que RIGEN: su estado sale de sus vidas (frente 27, D-03).
      const activeFilter = { filter_estado: "vigente" };
      if (selectedUnitId) {
        const response = await axios.get(API_ROUTES.ADMIN_SQL_TABLE("unit_positions"), {
          params: {
            ...baseParams,
            filter_unit_id: selectedUnitId,
            ...cargoFilter,
            ...activeFilter,
            limit: 200
          }
        });
        rowsData = response.data || [];
      } else if (selectedUnitTypeId) {
        const unitsResponse = await axios.get(API_ROUTES.ADMIN_SQL_TABLE("units"), {
          params: {
            filter_unit_type_id: selectedUnitTypeId,
            limit: 500
          }
        });
        const unitIds = Array.from(
          new Set(
            (unitsResponse.data || [])
              .map((row) => row?.id)
              .filter((value) => value !== null && value !== undefined && value !== "")
          )
        );
        if (!unitIds.length) {
          rowsData = [];
        } else {
          const responses = await Promise.all(
            unitIds.map((unitId) =>
              axios.get(API_ROUTES.ADMIN_SQL_TABLE("unit_positions"), {
                params: {
                  ...baseParams,
                  filter_unit_id: unitId,
                  ...cargoFilter,
                  ...activeFilter,
                  limit: 200
                }
              })
            )
          );
          const mergedRows = new Map();
          responses.forEach((response) => {
            (response.data || []).forEach((row) => {
              const key = row?.id !== undefined ? String(row.id) : JSON.stringify(row);
              mergedRows.set(key, row);
            });
          });
          rowsData = Array.from(mergedRows.values());
        }
      } else {
        const response = await axios.get(API_ROUTES.ADMIN_SQL_TABLE("unit_positions"), {
          params: {
            ...baseParams,
            ...cargoFilter,
            ...activeFilter,
            limit: 25
          }
        });
        rowsData = response.data || [];
      }

      const activeAssignmentsResponse = await axios.get(API_ROUTES.ADMIN_SQL_TABLE("position_assignments"), {
        params: {
          filter_is_current: 1,
          limit: 5000
        }
      });
      const assignedPositionIds = new Set(
        (activeAssignmentsResponse.data || [])
          .map((row) => row?.position_id)
          .filter((value) => value !== null && value !== undefined && value !== "")
          .map((value) => String(value))
      );
      rowsData = rowsData.filter((row) => !assignedPositionIds.has(String(row?.id)));
    } else if (tableName === "units") {
      const selectedUnitTypeId = posFilters.unit_type_id || "";
      const unitTypeFilter = selectedUnitTypeId
        ? { filter_unit_type_id: selectedUnitTypeId }
        : {};
      const response = await axios.get(API_ROUTES.ADMIN_SQL_TABLE("units"), {
        params: {
          ...baseParams,
          ...unitTypeFilter,
          limit: 100
        }
      });
      rowsData = response.data || [];
    } else {
      const response = await axios.get(API_ROUTES.ADMIN_SQL_TABLE(tableName), {
        params: {
          ...baseParams,
          limit: 25
        }
      });
      rowsData = response.data || [];
    }

    // Una línea RETIRADA no admite configuraciones nuevas, así que no se ofrece. Antes el filtro
    // era la bandera `is_active` de la serie; hoy es la vigencia, que es el dato.
    if (tableName === "lineas" && field === "linea_id") {
      rowsData = rowsData.filter((row) => !row?.effective_to);
    }

    return rowsData;
  };

  const prefetchFkRowLabels = async (rows, tableObj) => {
    const fkFields = (tableObj.fields || [])
      .filter((field) => isForeignKeyField(field))
      .map((field) => field.name);
    await prefetchFkLabelsForRows(rows, fkFields);
    if (tableObj.table === "unit_positions") {
      await prefetchUnitTypeForUnitPositions(rows);
    }
  };

  const fetchFkRows = async () => {
    if (!fkTable.value) {
      fkRows.value = [];
      return;
    }
    fkLoading.value = true;
    fkError.value = "";
    try {
      const rowsData = await computeFkRows({
        tableObj: fkTable.value,
        field: fkField.value,
        search: fkSearch.value,
        positionFilters: fkPositionFilters.value,
        filterParams: buildFkFilterParams()
      });
      fkRows.value = rowsData;
      await prefetchFkRowLabels(fkRows.value, fkTable.value);
    } catch (err) {
      fkError.value = err?.response?.data?.message || "No se pudo cargar la información.";
    } finally {
      fkLoading.value = false;
    }
  };

  // Headless: devuelve recomendaciones para un campo FK sin abrir el modal ni
  // tocar su estado. Alimenta el combobox inline de `AdminLookupField`.
  const resolveFkSuggestions = async (fieldName, options = {}) => {
    const tableName = resolveFkTable(fieldName);
    const tableObj = tableName ? (allTablesMap.value[tableName] || null) : null;
    if (!tableObj) {
      return { rows: [], tableObj: null, error: "" };
    }
    const initialPositionFilters = options.initialPositionFilters || null;
    const positionFilters = initialPositionFilters
      ? {
          unit_type_id: initialPositionFilters.unit_type_id ? String(initialPositionFilters.unit_type_id) : "",
          unit_id: initialPositionFilters.unit_id ? String(initialPositionFilters.unit_id) : "",
          cargo_id: initialPositionFilters.cargo_id ? String(initialPositionFilters.cargo_id) : ""
        }
      : {};
    try {
      const rows = await computeFkRows({
        tableObj,
        field: fieldName,
        search: options.q || "",
        positionFilters,
        filterParams: {}
      });
      await prefetchFkRowLabels(rows, tableObj);
      return { rows, tableObj, error: "" };
    } catch (err) {
      return {
        rows: [],
        tableObj,
        error: err?.response?.data?.message || "No se pudo cargar la información."
      };
    }
  };

  const openFkSearch = async (field, onSelect = null, options = {}) => {
    const tableName = resolveFkTable(field.name);
    if (!tableName) {
      return;
    }
    hideParentModals();
    fkSetter.value = onSelect;
    fkField.value = field.name;
    fkTable.value = allTablesMap.value[tableName] || null;
    unitTypeByUnitId.value = {};
    resetFkFilters();
    fkCreateForm.value = {};
    fkCreateError.value = "";
    fkCreateExitTarget.value = "none";
    fkNestedExitTarget.value = "none";
    fkSearch.value = "";
    resetFkUnitPositionFilters();
    const initialPositionFilters = options?.initialPositionFilters || null;
    if ((tableName === "unit_positions" || tableName === "units") && initialPositionFilters) {
      fkPositionFilters.value = {
        ...fkPositionFilters.value,
        unit_type_id: initialPositionFilters.unit_type_id ? String(initialPositionFilters.unit_type_id) : "",
        unit_id: initialPositionFilters.unit_id ? String(initialPositionFilters.unit_id) : "",
        cargo_id: initialPositionFilters.cargo_id ? String(initialPositionFilters.cargo_id) : ""
      };
    }
    if (tableName === "unit_positions" || tableName === "units") {
      await loadFkUnitTypeOptions();
    }
    if (tableName === "unit_positions") {
      await loadFkCargoOptions();
      if (fkPositionFilters.value.unit_type_id && typeof loadFkUnitOptions === "function") {
        await loadFkUnitOptions();
      }
    }
    if (tableName === "ediciones_de_proceso" || tableName === "ediciones_de_formato") {
      await loadFkProcessDefinitionProcessOptions();
    }
    await fetchFkRows();
    ensureFkInstance();
    getFkInstance()?.show();
  };

  const applyFkSelection = (row) => {
    if (!fkField.value || !row) {
      return;
    }
    if (fkSetter.value) {
      fkSetter.value(row);
      fkSetter.value = null;
      return;
    }
    formData.value[fkField.value] = row.id ?? row[fkField.value] ?? "";
    const displayField = resolveDisplayField(fkTable.value);
    const labelValue = row[displayField] ?? row.id;
    fkDisplay.value = {
      ...fkDisplay.value,
      [fkField.value]: labelValue ? String(labelValue) : ""
    };
  };

  const selectFkRow = (row) => {
    applyFkSelection(row);
    getFkInstance()?.hide();
  };

  const formatFkListCell = (row, field) => {
    if (!row || !field) {
      return "—";
    }
    if (field.name === "__unit_type_id") {
      const unitId = row.unit_id;
      if (unitId === null || unitId === undefined || unitId === "") {
        return "—";
      }
      const unitTypeId = unitTypeByUnitId.value[String(unitId)];
      if (unitTypeId === null || unitTypeId === undefined || unitTypeId === "") {
        return "—";
      }
      const unitTypeLabel = getFkCachedLabel("unit_types", unitTypeId);
      return unitTypeLabel ?? unitTypeId;
    }
    return formatCell(row[field.name], field);
  };

  const formatFkPrimaryCell = (row) => {
    if (!row) {
      return "—";
    }
    if (!fkPrimaryListField.value) {
      const displayField = resolveDisplayField(fkTable.value) || "id";
      const value = row[displayField];
      return value === null || value === undefined || value === "" ? "—" : String(value);
    }
    return formatFkListCell(row, fkPrimaryListField.value);
  };

  return {
    fetchFkRows,
    resolveFkSuggestions,
    openFkSearch,
    applyFkSelection,
    selectFkRow,
    formatFkListCell,
    formatFkPrimaryCell
  };
}
