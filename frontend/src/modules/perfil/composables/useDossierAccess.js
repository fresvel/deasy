import { computed } from "vue";
import { canAccessResource } from "@/core/utils/accessControl.js";

export function useDossierAccess() {
  const canCreateDossier = computed(() => canAccessResource("mi_dossier", "crear"));
  const canUpdateDossier = computed(() => canAccessResource("mi_dossier", "editar"));
  const canDeleteDossier = computed(() => canAccessResource("mi_dossier", "borrar"));

  return {
    canCreateDossier,
    canUpdateDossier,
    canDeleteDossier
  };
}
