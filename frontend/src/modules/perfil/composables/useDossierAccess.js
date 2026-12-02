import { computed } from "vue";
import { puede } from "@/core/utils/accessControl.js";

export function useDossierAccess() {
  const canCreateDossier = computed(() => puede("mi_dossier", "crear"));
  const canUpdateDossier = computed(() => puede("mi_dossier", "editar"));
  const canDeleteDossier = computed(() => puede("mi_dossier", "borrar"));

  return {
    canCreateDossier,
    canUpdateDossier,
    canDeleteDossier
  };
}
