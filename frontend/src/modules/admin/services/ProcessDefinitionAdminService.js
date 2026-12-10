import { adminSqlService } from "@/modules/admin/services/AdminSqlService";
import { EMISIONES, RECORRIDOS, esProcesoPermanente } from "@/modules/admin/services/ejesDelVinculo";

export class ProcessDefinitionAdminService {
  constructor(sqlService = adminSqlService) {
    this.sqlService = sqlService;
  }

  // AQUI VIVIA EL FORMULARIO DE LA REGLA DE REPARTO, y su historia es la de la tabla: siete campos,
  // dos tras `P10`, uno tras `P25`, ninguno tras `P26` — `process_target_rules` se retiro entera y
  // el «quien» es la LINEA. Lo que queda de aquella pantalla es un campo mas en `lineas`.

  createTriggerForm() {
    return {
      term_type_id: "",
      is_active: "1"
    };
  }

  createTriggerLabels() {
    return {
      term_type_id: ""
    };
  }

  createArtifactForm() {
    // creates_task ya no se expone (toda plantilla materializa un entregable) y el orden lo asigna el backend.
    return {
      edicion_id: "",
      sort_order: ""
    };
  }

  createArtifactLabels() {
    return {
      edicion_id: ""
    };
  }

  // ESTOS DOS SE BORRARON POR ARRASTRE con `buildRulePayload` (P26, ec6ae96c): iban en el mismo
  // bloque que el de la regla retirada y el gestor los seguía llamando, así que «Agregar periodo»,
  // «Seleccionar existente» y «Modo de emisión» reventaban con «is not a function» sin petición ni
  // mensaje (F25.P9.T7 y T8). Sus tablas no cambiaron.
  buildTriggerPayload(definitionId, form) {
    return {
      edicion_de_proceso_id: Number(definitionId),
      term_type_id: form.term_type_id ? Number(form.term_type_id) : null,
      is_active: Number(form.is_active) === 1 ? 1 : 0
    };
  }

  buildArtifactPayload(definitionId, form) {
    const payload = {
      edicion_de_proceso_id: Number(definitionId),
      edicion_id: Number(form.edicion_id)
    };
    // El orden se asigna automáticamente al crear; en edición se conserva el existente si llega en el form.
    const sortOrder = Number(form.sort_order);
    if (Number.isFinite(sortOrder) && sortOrder > 0) {
      payload.sort_order = sortOrder;
    }
    // Los dos ejes del vínculo (D-54); el valor por defecto de cada uno lo pone el backend.
    if (EMISIONES.some((opcion) => opcion.value === String(form.emision ?? ""))) {
      payload.emision = String(form.emision);
    }
    if (RECORRIDOS.some((opcion) => opcion.value === String(form.recorrido ?? ""))) {
      payload.recorrido = String(form.recorrido);
    }
    return payload;
  }

  listTriggers(edicionDeProcesoId) {
    return this.sqlService.list("periodos_de_edicion", {
      filter_edicion_de_proceso_id: edicionDeProcesoId,
      orderBy: "created_at",
      order: "desc",
      limit: 200
    });
  }

  saveTrigger(triggerId, payload) {
    if (triggerId) {
      return this.sqlService.update("periodos_de_edicion", { id: Number(triggerId) }, payload);
    }

    return this.sqlService.create("periodos_de_edicion", payload);
  }

  deleteTrigger(triggerId) {
    return this.sqlService.remove("periodos_de_edicion", { id: Number(triggerId) });
  }

  hasActiveTriggers(edicionDeProcesoId) {
    return this.sqlService.list("periodos_de_edicion", {
      filter_edicion_de_proceso_id: edicionDeProcesoId,
      filter_is_active: 1,
      limit: 1
    });
  }

  listArtifacts(edicionDeProcesoId) {
    return this.sqlService.list("vinculos", {
      filter_edicion_de_proceso_id: edicionDeProcesoId,
      orderBy: "sort_order",
      order: "asc",
      limit: 200
    });
  }

  saveArtifact(artifactId, payload) {
    if (artifactId) {
      return this.sqlService.update("vinculos", { id: Number(artifactId) }, payload);
    }

    return this.sqlService.create("vinculos", payload);
  }

  deleteArtifact(artifactId) {
    return this.sqlService.remove("vinculos", { id: Number(artifactId) });
  }

  hasArtifacts(edicionDeProcesoId) {
    return this.sqlService.list("vinculos", {
      filter_edicion_de_proceso_id: edicionDeProcesoId,
      limit: 1
    });
  }

  // ¿El proceso de esta versión es permanente? Lo responde el servidor con la función del esquema
  // (`proceso_es_permanente`), en la fila de la versión; aquí no se deduce de sus tipos de periodo,
  // porque lo permanente se mira en todas las líneas del proceso (F36.P8.T7). `false` si no se pudo
  // leer: la base sigue rechazando lo que no cabe.
  async procesoEsPermanente(edicionDeProcesoId) {
    if (!edicionDeProcesoId) return false;
    const { data } = await this.sqlService.list("ediciones_de_proceso", { filter_id: Number(edicionDeProcesoId), limit: 1 });
    const fila = (Array.isArray(data) ? data : data?.rows || data?.data || [])[0];
    return esProcesoPermanente(fila);
  }

  // El estado del proceso es DERIVADO de sus vidas (`process_vigencias`): borrador, programado,
  // vigente o suprimido. Devuelve `null` si no se pudo leer.
  async estadoDelProceso(processId) {
    if (!processId) return null;
    const { data } = await this.sqlService.list("processes", { filter_id: Number(processId), limit: 1 });
    const fila = (Array.isArray(data) ? data : data?.rows || data?.data || [])[0];
    return fila?.estado || null;
  }

  async evaluateChecklist(edicionDeProcesoId) {
    if (!edicionDeProcesoId) {
      return {
        triggers: false,
        artifacts: false
      };
    }

    // DOS COMPROBACIONES, Y ERAN TRES (frente 25, P26): la de las reglas contaba filas de una tabla
    // retirada, y lo que contaba no era si alguien recibia el trabajo sino si alguien habia pulsado
    // «Agregar regla».
    const [triggersResponse, artifactsResponse, permanente] = await Promise.all([
      this.hasActiveTriggers(edicionDeProcesoId),
      this.hasArtifacts(edicionDeProcesoId),
      this.procesoEsPermanente(edicionDeProcesoId)
    ]);

    return {
      // Un proceso permanente no corre por periodos (D-58): no le falta ningún tipo.
      triggers: permanente || (Array.isArray(triggersResponse.data) && triggersResponse.data.length > 0),
      artifacts: Array.isArray(artifactsResponse.data) && artifactsResponse.data.length > 0
    };
  }
}

export const processDefinitionAdminService = new ProcessDefinitionAdminService();
