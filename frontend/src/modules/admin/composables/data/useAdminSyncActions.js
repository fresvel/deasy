import axios from "@/core/services/httpClient";
import { API_ROUTES } from "@/core/config/apiConfig";

export function useAdminSyncActions({
  props,
  formData,
  fkDisplay,
  allTablesMap,
  resolveDisplayField,
  setFkLabel
}) {

  const applyUnitRelationDefaults = async () => {
    if (props.table?.table !== "unit_relations") {
      return;
    }
    try {
      const response = await axios.get(API_ROUTES.ADMIN_SQL_TABLE("relation_unit_types"), {
        params: {
          filter_code: "org",
          limit: 1
        }
      });
      const row = response.data?.[0];
      if (!row?.id) {
        return;
      }
      formData.value = {
        ...formData.value,
        relation_type_id: String(row.id)
      };
      const displayField = resolveDisplayField(allTablesMap.value?.relation_unit_types);
      const labelValue = row[displayField] ?? row.id;
      setFkLabel("relation_unit_types", row.id, String(labelValue));
      fkDisplay.value = {
        ...fkDisplay.value,
        relation_type_id: String(labelValue)
      };
    } catch {
      // Default remains empty if org type cannot be resolved.
    }
  };

  return {
    applyUnitRelationDefaults
  };
}
