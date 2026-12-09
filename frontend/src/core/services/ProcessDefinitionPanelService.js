import axios from "@/core/services/httpClient";
import { API_ROUTES } from "@/core/config/apiConfig";
import { nombreDeContentDisposition } from "@/shared/utils/descarga.js";

class ProcessDefinitionPanelService {
  extractDownloadFileName(response, fallback = "archivo.bin") {
    return nombreDeContentDisposition(response?.headers?.["content-disposition"], fallback);
  }

  getAuthHeaders() {
    const token = localStorage.getItem("token");
    return token ? { Authorization: `Bearer ${token}` } : {};
  }

  // `soloLectura`: el panel llega con todo `can_*` apagado, como lo ve quien mira el trabajo de otra
  // persona. Lo pide el detalle del centro documental, que es un archivo (D-57).
  async getPanel(userId, processDefinitionId, scopeUnitId = null, { soloLectura = false } = {}) {
    if (!userId || !processDefinitionId) {
      throw new Error("Se requiere usuario y configuracion de proceso.");
    }
    const params = {
      ...(scopeUnitId ? { scope_unit_id: scopeUnitId } : {}),
      ...(soloLectura ? { solo_lectura: 1 } : {}),
    };
    const { data } = await axios.get(
      API_ROUTES.USERS_PROCESS_DEFINITION_PANEL(userId, processDefinitionId),
      { params: Object.keys(params).length ? params : undefined }
    );
    return data;
  }

  async getDocumentCenter(userId) {
    if (!userId) {
      throw new Error("Se requiere usuario.");
    }
    const { data } = await axios.get(API_ROUTES.USERS_DOCUMENT_CENTER(userId), {
      headers: {
        ...this.getAuthHeaders(),
      },
    });
    return data;
  }

  async getSignatureCenter(userId) {
    if (!userId) {
      throw new Error("Se requiere usuario.");
    }
    const { data } = await axios.get(API_ROUTES.USERS_SIGNATURE_CENTER(userId), {
      headers: {
        ...this.getAuthHeaders(),
      },
    });
    return data;
  }

  // Con `plantillaFile` el encargo viaja en multipart: el archivo es la plantilla personal que nace
  // con él (F25.P3.T10). Ahí todo campo es texto, así que el flujo va serializado y
  // lo que no tiene valor no se envía. Sin archivo sigue yendo en JSON, como siempre.
  async createGeneralTask(userId, payload = {}, { plantillaFile = null } = {}) {
    if (!userId) {
      throw new Error("Se requiere usuario.");
    }
    if (!plantillaFile) {
      const { data } = await axios.post(
        API_ROUTES.USERS_GENERAL_TASKS(userId),
        payload,
        { headers: { ...this.getAuthHeaders() } }
      );
      return data;
    }
    const formData = new FormData();
    for (const [campo, valor] of Object.entries(payload)) {
      if (valor === null || valor === undefined || valor === "") continue;
      formData.append(campo, typeof valor === "object" ? JSON.stringify(valor) : String(valor));
    }
    formData.append("plantilla_file", plantillaFile);
    const { data } = await axios.post(
      API_ROUTES.USERS_GENERAL_TASKS(userId),
      formData,
      { headers: { ...this.getAuthHeaders(), "Content-Type": "multipart/form-data" } }
    );
    return data;
  }

  // Las plantillas que la persona creó subiendo un archivo al encargar: sólo las ve su dueño. Son
  // de un proceso: con `sourceTaskId`, las del proceso de esa tarea; sin él, las del encargo libre.
  async listPersonalTemplates(userId, { sourceTaskId = null } = {}) {
    if (!userId) {
      throw new Error("Se requiere usuario.");
    }
    const { data } = await axios.get(
      API_ROUTES.USERS_PLANTILLAS_PERSONALES(userId),
      { headers: { ...this.getAuthHeaders() }, params: sourceTaskId ? { source_task_id: sourceTaskId } : {} }
    );
    return data;
  }

  // Los vínculos de emisión múltiple del proceso de una tarea: de ahí salen las plantillas de
  // recorrido libre que un encargo colgado de esa tarea puede llevar (D-50).
  async listAddableDeliverables(userId, { taskId } = {}) {
    if (!userId || !taskId) {
      throw new Error("Se requieren usuario y tarea.");
    }
    const { data } = await axios.get(
      API_ROUTES.USERS_ADDABLE_DELIVERABLES(userId),
      { headers: { ...this.getAuthHeaders() }, params: { task_id: taskId } }
    );
    return data;
  }

  // «Mis plantillas» (F25.P3.T17): todas las propias —vigentes y retiradas—, su archivo, renombrar
  // y retirar. Todo se pide por la edición, que es lo que ya devuelve la lista del encargo.
  async listAllPersonalTemplates(userId) {
    if (!userId) {
      throw new Error("Se requiere usuario.");
    }
    const { data } = await axios.get(
      API_ROUTES.USERS_PLANTILLAS_PERSONALES_TODAS(userId),
      { headers: { ...this.getAuthHeaders() } }
    );
    return data;
  }

  async renamePersonalTemplate(userId, edicionId, nombre) {
    if (!userId || !edicionId) {
      throw new Error("Se requiere usuario y plantilla.");
    }
    const { data } = await axios.patch(
      API_ROUTES.USERS_PLANTILLA_PERSONAL(userId, edicionId),
      { nombre },
      { headers: { ...this.getAuthHeaders() } }
    );
    return data;
  }

  async retirePersonalTemplate(userId, edicionId) {
    if (!userId || !edicionId) {
      throw new Error("Se requiere usuario y plantilla.");
    }
    const { data } = await axios.post(
      API_ROUTES.USERS_PLANTILLA_PERSONAL_RETIRAR(userId, edicionId),
      {},
      { headers: { ...this.getAuthHeaders() } }
    );
    return data;
  }

  async restorePersonalTemplate(userId, edicionId) {
    if (!userId || !edicionId) {
      throw new Error("Se requiere usuario y plantilla.");
    }
    const { data } = await axios.post(
      API_ROUTES.USERS_PLANTILLA_PERSONAL_RESTAURAR(userId, edicionId),
      {},
      { headers: { ...this.getAuthHeaders() } }
    );
    return data;
  }

  async downloadPersonalTemplate(userId, edicionId) {
    if (!userId || !edicionId) {
      throw new Error("Se requiere usuario y plantilla.");
    }
    const response = await axios.get(
      API_ROUTES.USERS_PLANTILLA_PERSONAL_ARCHIVO(userId, edicionId),
      { headers: { ...this.getAuthHeaders() }, responseType: "blob" }
    );
    return {
      blob: response.data,
      fileName: this.extractDownloadFileName(response, "plantilla"),
    };
  }

  async searchTaskRecipients(userId, query = "") {
    if (!userId) {
      throw new Error("Se requiere usuario.");
    }
    const { data } = await axios.get(
      API_ROUTES.USERS_TASK_RECIPIENTS(userId),
      { params: { q: query }, headers: { ...this.getAuthHeaders() } }
    );
    return data;
  }

  async listFlowCatalog(userId) {
    if (!userId) {
      throw new Error("Se requiere usuario.");
    }
    const { data } = await axios.get(
      API_ROUTES.USERS_FLOW_CATALOG(userId),
      { headers: { ...this.getAuthHeaders() } }
    );
    return data;
  }

  async listTaskItemObservations(userId, processDefinitionId, taskItemId) {
    if (!userId || !processDefinitionId || !taskItemId) {
      throw new Error("Se requiere usuario, configuración y entregable.");
    }
    const { data } = await axios.get(
      API_ROUTES.USERS_PROCESS_DEFINITION_TASK_ITEM_OBSERVATIONS(userId, processDefinitionId, taskItemId),
      { headers: { ...this.getAuthHeaders() } }
    );
    return data;
  }

  async addTaskItemObservation(userId, processDefinitionId, taskItemId, payload = {}) {
    if (!userId || !processDefinitionId || !taskItemId) {
      throw new Error("Se requiere usuario, configuración y entregable.");
    }
    const { data } = await axios.post(
      API_ROUTES.USERS_PROCESS_DEFINITION_TASK_ITEM_OBSERVATIONS(userId, processDefinitionId, taskItemId),
      payload,
      { headers: { ...this.getAuthHeaders() } }
    );
    return data;
  }

  async resolveTaskItemObservation(userId, processDefinitionId, taskItemId, observationId) {
    if (!userId || !processDefinitionId || !taskItemId || !observationId) {
      throw new Error("Se requiere usuario, configuración, entregable y observación.");
    }
    const { data } = await axios.post(
      API_ROUTES.USERS_PROCESS_DEFINITION_TASK_ITEM_OBSERVATION_RESOLVE(userId, processDefinitionId, taskItemId, observationId),
      {},
      { headers: { ...this.getAuthHeaders() } }
    );
    return data;
  }

  async uploadDeliverableFile(userId, processDefinitionId, taskItemId, file, options = {}) {
    if (!userId || !processDefinitionId || !taskItemId) {
      throw new Error("Se requiere usuario, configuración y entregable.");
    }
    if (!file) {
      throw new Error("Debes seleccionar un archivo.");
    }
    const formData = new FormData();
    formData.append("file", file);
    if (options.documentId) {
      formData.append("document_id", String(options.documentId));
    }
    const { data } = await axios.post(
      API_ROUTES.USERS_PROCESS_DEFINITION_TASK_ITEM_UPLOAD_FILE(userId, processDefinitionId, taskItemId),
      formData,
      {
        headers: {
          ...this.getAuthHeaders(),
          "Content-Type": "multipart/form-data",
        },
      }
    );
    return data;
  }

  async listDeliverableAttachments(userId, processDefinitionId, taskItemId, options = {}) {
    if (!userId || !processDefinitionId || !taskItemId) {
      throw new Error("Se requiere usuario, configuración y entregable.");
    }
    const { data } = await axios.get(
      API_ROUTES.USERS_PROCESS_DEFINITION_TASK_ITEM_ATTACHMENTS(userId, processDefinitionId, taskItemId),
      {
        headers: { ...this.getAuthHeaders() },
        params: options.documentId ? { document_id: options.documentId } : undefined,
      }
    );
    return data;
  }

  async uploadDeliverableAttachment(userId, processDefinitionId, taskItemId, file, options = {}) {
    if (!userId || !processDefinitionId || !taskItemId) {
      throw new Error("Se requiere usuario, configuración y entregable.");
    }
    if (!file) {
      throw new Error("Debes seleccionar un archivo.");
    }
    const formData = new FormData();
    formData.append("file", file);
    if (options.kind) formData.append("kind", String(options.kind));
    if (options.description) formData.append("description", String(options.description));
    if (options.documentId) formData.append("document_id", String(options.documentId));
    const { data } = await axios.post(
      API_ROUTES.USERS_PROCESS_DEFINITION_TASK_ITEM_ATTACHMENTS(userId, processDefinitionId, taskItemId),
      formData,
      {
        headers: { ...this.getAuthHeaders(), "Content-Type": "multipart/form-data" },
      }
    );
    return data;
  }

  async deleteDeliverableAttachment(userId, processDefinitionId, taskItemId, attachmentId) {
    if (!userId || !processDefinitionId || !taskItemId || !attachmentId) {
      throw new Error("Se requiere usuario, configuración, entregable y anexo.");
    }
    const { data } = await axios.delete(
      API_ROUTES.USERS_PROCESS_DEFINITION_TASK_ITEM_ATTACHMENT(userId, processDefinitionId, taskItemId, attachmentId),
      { headers: { ...this.getAuthHeaders() } }
    );
    return data;
  }

  async downloadDeliverableAttachment(userId, processDefinitionId, taskItemId, attachmentId) {
    if (!userId || !processDefinitionId || !taskItemId || !attachmentId) {
      throw new Error("Se requiere usuario, configuración, entregable y anexo.");
    }
    const response = await axios.get(
      API_ROUTES.USERS_PROCESS_DEFINITION_TASK_ITEM_ATTACHMENT_DOWNLOAD(userId, processDefinitionId, taskItemId, attachmentId),
      { headers: { ...this.getAuthHeaders() }, responseType: "blob" }
    );
    return {
      blob: response.data,
      fileName: this.extractDownloadFileName(response, "anexo.bin"),
      contentType: String(response.headers?.["content-type"] || "application/octet-stream"),
    };
  }

  async approveFillRequest(turnoId, payload = {}) {
    if (!turnoId) {
      throw new Error("Se requiere el turno de entrega.");
    }
    const { data } = await axios.post(
      API_ROUTES.SIGN_FILL_REQUEST_APPROVE(turnoId),
      payload,
      {
        headers: {
          ...this.getAuthHeaders(),
        },
      }
    );
    return data;
  }

  async startFillRequest(turnoId, payload = {}) {
    if (!turnoId) {
      throw new Error("Se requiere el turno de entrega.");
    }
    const { data } = await axios.post(
      API_ROUTES.SIGN_FILL_REQUEST_START(turnoId),
      payload,
      {
        headers: {
          ...this.getAuthHeaders(),
        },
      }
    );
    return data;
  }

  async returnFillRequest(turnoId, payload = {}) {
    if (!turnoId) {
      throw new Error("Se requiere el turno de entrega.");
    }
    const { data } = await axios.post(
      API_ROUTES.SIGN_FILL_REQUEST_RETURN(turnoId),
      payload,
      {
        headers: {
          ...this.getAuthHeaders(),
        },
      }
    );
    return data;
  }

  async rejectFillRequest(turnoId, payload = {}) {
    if (!turnoId) {
      throw new Error("Se requiere el turno de entrega.");
    }
    const { data } = await axios.post(
      API_ROUTES.SIGN_FILL_REQUEST_REJECT(turnoId),
      payload,
      {
        headers: {
          ...this.getAuthHeaders(),
        },
      }
    );
    return data;
  }

  async cancelFillRequest(turnoId, payload = {}) {
    if (!turnoId) {
      throw new Error("Se requiere el turno de entrega.");
    }
    const { data } = await axios.post(
      API_ROUTES.SIGN_FILL_REQUEST_CANCEL(turnoId),
      payload,
      {
        headers: {
          ...this.getAuthHeaders(),
        },
      }
    );
    return data;
  }

  async downloadDeliverableTemplate(userId, processDefinitionId, taskItemId) {
    if (!userId || !processDefinitionId || !taskItemId) {
      throw new Error("Se requiere usuario, configuración y entregable.");
    }
    const response = await axios.get(
      API_ROUTES.USERS_PROCESS_DEFINITION_TASK_ITEM_TEMPLATE_DOWNLOAD(userId, processDefinitionId, taskItemId),
      {
        headers: {
          ...this.getAuthHeaders(),
        },
        responseType: "blob",
      }
    );
    return {
      blob: response.data,
      fileName: this.extractDownloadFileName(response, "plantilla.zip"),
      contentType: String(response.headers?.["content-type"] || "application/octet-stream"),
    };
  }

  async downloadDeliverableFile(userId, processDefinitionId, taskItemId, kind = "best", options = {}) {
    if (!userId || !processDefinitionId || !taskItemId) {
      throw new Error("Se requiere usuario, configuración y entregable.");
    }
    const response = await axios.get(
      API_ROUTES.USERS_PROCESS_DEFINITION_TASK_ITEM_FILE(userId, processDefinitionId, taskItemId),
      {
        headers: {
          ...this.getAuthHeaders(),
        },
        params: {
          kind,
          ...(options.documentId ? { document_id: options.documentId } : {})
        },
        responseType: "blob",
      }
    );
    return response.data;
  }

  async resetDeliverableWorkflow(userId, processDefinitionId, taskItemId, options = {}) {
    if (!userId || !processDefinitionId || !taskItemId) {
      throw new Error("Se requiere usuario, configuración y entregable.");
    }
    const { data } = await axios.post(
      API_ROUTES.USERS_PROCESS_DEFINITION_TASK_ITEM_RESET_WORKFLOW(userId, processDefinitionId, taskItemId),
      options.documentId ? { document_id: options.documentId } : {},
      {
        headers: {
          ...this.getAuthHeaders(),
        },
      }
    );
    return data;
  }

  // Traza el recorrido de un entregable de recorrido libre que nadie ha trazado y lo inicia
  // (F36.P8.T12). `flow` tiene la forma del encargo: { entrega: [...], firma: [{ signers: [...] }] }.
  async trazarRecorrido(userId, processDefinitionId, taskItemId, flow) {
    if (!userId || !processDefinitionId || !taskItemId) {
      throw new Error("Se requiere usuario, configuración y entregable.");
    }
    const { data } = await axios.post(
      API_ROUTES.USERS_PROCESS_DEFINITION_TASK_ITEM_RECORRIDO(userId, processDefinitionId, taskItemId),
      { flow },
      { headers: { ...this.getAuthHeaders() } }
    );
    return data;
  }

  async getProcessThread(processId, scopeUnitId = null) {
    if (!processId) {
      throw new Error("Se requiere processId.");
    }
    const { data } = await axios.get(API_ROUTES.CHAT_PROCESS_THREAD(processId), {
      headers: {
        ...this.getAuthHeaders(),
      },
      params: scopeUnitId ? { scope_unit_id: scopeUnitId } : undefined
    });
    return data;
  }

  async createOrGetProcessThread(processId, scopeUnitId = null) {
    if (!processId) {
      throw new Error("Se requiere processId.");
    }
    const { data } = await axios.post(
      API_ROUTES.CHAT_PROCESS_THREAD(processId),
      scopeUnitId ? { scope_unit_id: scopeUnitId } : {},
      {
        headers: {
          ...this.getAuthHeaders(),
        },
      }
    );
    return data;
  }

  async listChatUnits() {
    const { data } = await axios.get(API_ROUTES.CHAT_UNITS, {
      headers: {
        ...this.getAuthHeaders(),
      },
    });
    return data;
  }

  async createOrGetUnitThread(unitId) {
    if (!unitId) {
      throw new Error("Se requiere unitId.");
    }
    const { data } = await axios.post(
      API_ROUTES.CHAT_UNIT_THREAD(unitId),
      {},
      {
        headers: {
          ...this.getAuthHeaders(),
        },
      }
    );
    return data;
  }

  async getConversation(conversationId) {
    if (!conversationId) {
      throw new Error("Se requiere conversationId.");
    }
    const { data } = await axios.get(API_ROUTES.CHAT_CONVERSATION(conversationId), {
      headers: {
        ...this.getAuthHeaders(),
      },
    });
    return data;
  }

  async getConversationMessages(conversationId, params = {}) {
    if (!conversationId) {
      throw new Error("Se requiere conversationId.");
    }
    const { data } = await axios.get(API_ROUTES.CHAT_CONVERSATION_MESSAGES(conversationId), {
      headers: {
        ...this.getAuthHeaders(),
      },
      params,
    });
    return data;
  }

  async sendConversationMessage(conversationId, payload = {}) {
    if (!conversationId) {
      throw new Error("Se requiere conversationId.");
    }
    const { data } = await axios.post(
      API_ROUTES.CHAT_CONVERSATION_MESSAGES(conversationId),
      payload,
      {
        headers: {
          ...this.getAuthHeaders(),
        },
      }
    );
    return data;
  }

  async markConversationRead(conversationId) {
    if (!conversationId) {
      throw new Error("Se requiere conversationId.");
    }
    const { data } = await axios.post(
      API_ROUTES.CHAT_CONVERSATION_READ(conversationId),
      {},
      {
        headers: {
          ...this.getAuthHeaders(),
        },
      }
    );
    return data;
  }

  async uploadConversationAttachments(conversationId, files = []) {
    if (!conversationId) {
      throw new Error("Se requiere conversationId.");
    }
    if (!Array.isArray(files) || !files.length) {
      throw new Error("Debes seleccionar al menos un archivo.");
    }
    const formData = new FormData();
    files.forEach((file) => {
      formData.append("files", file);
    });
    const { data } = await axios.post(
      API_ROUTES.CHAT_CONVERSATION_ATTACHMENTS(conversationId),
      formData,
      {
        headers: {
          ...this.getAuthHeaders(),
          "Content-Type": "multipart/form-data",
        },
      }
    );
    return data;
  }

  async downloadConversationAttachment(conversationId, messageId, attachmentIndex) {
    if (!conversationId || !messageId || attachmentIndex === null || attachmentIndex === undefined) {
      throw new Error("Se requiere conversación, mensaje y adjunto.");
    }
    const response = await axios.get(
      API_ROUTES.CHAT_MESSAGE_ATTACHMENT(conversationId, messageId, attachmentIndex),
      {
        headers: {
          ...this.getAuthHeaders(),
        },
        responseType: "blob",
      }
    );
    return response.data;
  }
}

export default ProcessDefinitionPanelService;
