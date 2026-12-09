export function useAdminEditorFlow({
  props,
  formData,
  fkDisplay,
  editorMode,
  selectedRow,
  modalError,
  processDefinitionCloneSourceId,
  processDefinitionChecklistLoading,
  processDefinitionChecklist,
  isTemplateArtifactsTable,
  isProcessDefinitionFilterTable,
  isProcessDefinitionTemplatesTable,
  closeProcessDefinitionVersioningModal,
  resetForm,
  applyUnitRelationDefaults,
  ensureEditorInstance,
  getEditorInstance,
  openDraftArtifactModal,
  openProcessWizardFromScratch,
  openProcessDefinitionWizard,
  openProcessDefinitionVersionWizard,
  showFeedbackToast,
  buildFormFromRow,
  refreshFormFkDisplayLabels,
  refreshProcessDefinitionChecklist,
  setFkLabel,
  formatFkOptionLabel,
  getNextSemanticVersion
}) {
  const openCreate = async () => {
    if (!props.table) {
      return;
    }
    closeProcessDefinitionVersioningModal();
    processDefinitionCloneSourceId.value = "";
    editorMode.value = "create";
    selectedRow.value = null;
    processDefinitionChecklistLoading.value = false;
    processDefinitionChecklist.value = {
      rules: false,
      triggers: false,
      artifacts: false
    };
    modalError.value = "";
    if (props.table?.table === "ediciones_de_proceso" && typeof openProcessWizardFromScratch === "function") {
      await openProcessWizardFromScratch();
      return { redirected: true };
    }
    resetForm();
    fkDisplay.value = {};
    await applyUnitRelationDefaults();
    ensureEditorInstance();
    getEditorInstance()?.show();
  };

  const handlePrimaryCreateAction = async () => {
    if (isTemplateArtifactsTable.value) {
      await openDraftArtifactModal();
      return;
    }
    if (isProcessDefinitionFilterTable.value && typeof openProcessWizardFromScratch === "function") {
      await openProcessWizardFromScratch();
      return;
    }
    await openCreate();
  };

  const openEdit = async (row) => {
    if (
      props.table?.table === "ediciones_de_formato"
      && String(row?.lifecycle_state || "published") !== "draft"
    ) {
      showFeedbackToast({
        kind: "info",
        title: "Plantilla publicada",
        message: "Esta versión está publicada (inmutable). Usa “Versionar” para crear una versión editable."
      });
      return { blocked: true };
    }
    if (props.table?.table === "ediciones_de_formato") {
      await openDraftArtifactModal(row);
      return { redirected: true };
    }
    if (props.table?.table === "ediciones_de_proceso" && typeof openProcessDefinitionWizard === "function") {
      closeProcessDefinitionVersioningModal();
      processDefinitionCloneSourceId.value = "";
      editorMode.value = "edit";
      selectedRow.value = row;
      modalError.value = "";
      buildFormFromRow(row);
      await refreshFormFkDisplayLabels();
      await refreshProcessDefinitionChecklist(row);
      await openProcessDefinitionWizard(row, { step: "definition", readonly: false });
      return { redirected: true };
    }
    closeProcessDefinitionVersioningModal();
    processDefinitionCloneSourceId.value = "";
    editorMode.value = "edit";
    selectedRow.value = row;
    modalError.value = "";
    buildFormFromRow(row);
    await refreshFormFkDisplayLabels();
    if (props.table?.table === "ediciones_de_proceso") {
      await refreshProcessDefinitionChecklist(row);
    }
    ensureEditorInstance();
    getEditorInstance()?.show();
    return { redirected: false, blocked: false };
  };

  const startProcessDefinitionTemplateFromArtifact = async (row) => {
    if (!row || !isProcessDefinitionTemplatesTable.value) {
      return;
    }
    closeProcessDefinitionVersioningModal();
    processDefinitionCloneSourceId.value = "";
    editorMode.value = "create";
    selectedRow.value = null;
    processDefinitionChecklistLoading.value = false;
    processDefinitionChecklist.value = {
      rules: false,
      triggers: false,
      artifacts: false
    };
    modalError.value = "";
    resetForm();
    fkDisplay.value = {};
    formData.value = {
      ...formData.value,
      edicion_id: row.id ? String(row.id) : ""
    };
    if (row.id !== null && row.id !== undefined && row.id !== "") {
      setFkLabel("ediciones_de_formato", row.id, formatFkOptionLabel("ediciones_de_formato", row));
    }
    await refreshFormFkDisplayLabels();
    ensureEditorInstance();
    getEditorInstance()?.show();
  };

  const startProcessDefinitionVersioning = async (row) => {
    if (!row) {
      return;
    }
    if (props.table?.table === "ediciones_de_proceso" && typeof openProcessDefinitionVersionWizard === "function") {
      closeProcessDefinitionVersioningModal();
      modalError.value = "";
      await openProcessDefinitionVersionWizard(row);
      return { redirected: true };
    }
    closeProcessDefinitionVersioningModal();
    processDefinitionCloneSourceId.value = row.id ? String(row.id) : "";
    editorMode.value = "create";
    selectedRow.value = null;
    modalError.value = "";
    buildFormFromRow(row);
    formData.value = {
      ...formData.value,
      process_id: row.process_id ?? formData.value.process_id ?? "",
      linea_id: row.linea_id ?? formData.value.linea_id ?? "",
      definition_version: getNextSemanticVersion(row.definition_version),
      status: "draft"
    };
    await refreshFormFkDisplayLabels();
    ensureEditorInstance();
    getEditorInstance()?.show();
  };

  return {
    openCreate,
    handlePrimaryCreateAction,
    openEdit,
    startProcessDefinitionTemplateFromArtifact,
    startProcessDefinitionVersioning
  };
}
