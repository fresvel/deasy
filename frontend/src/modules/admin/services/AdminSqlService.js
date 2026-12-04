import axios from "@/core/services/httpClient";
import { API_ROUTES } from "@/core/config/apiConfig";

export class AdminSqlService {
  constructor(httpClient = axios) {
    this.httpClient = httpClient;
  }

  list(table, params = {}) {
    return this.httpClient.get(API_ROUTES.ADMIN_SQL_TABLE(table), { params });
  }

  getOperationStats() {
    return this.httpClient.get(API_ROUTES.ADMIN_SQL_OPERATION_STATS);
  }

  getUnitGraph(relationType = "org") {
    return this.httpClient.get(API_ROUTES.ADMIN_SQL_UNITS_GRAPH(relationType));
  }

  createUnitWithParent(payload) {
    return this.httpClient.post(API_ROUTES.ADMIN_SQL_UNITS_WITH_PARENT, payload);
  }

  getUnitDetail(unitId) {
    return this.httpClient.get(API_ROUTES.ADMIN_SQL_UNIT_DETAIL(unitId));
  }

  getProcessGraph() {
    return this.httpClient.get(API_ROUTES.ADMIN_SQL_PROCESSES_GRAPH);
  }

  getProcessDetail(processId) {
    return this.httpClient.get(API_ROUTES.ADMIN_SQL_PROCESS_DETAIL(processId));
  }

  /* La línea abierta en el mapa: ella, sus versiones y lo que cada una entrega. */
  getLineaDetail(lineaId) {
    return this.httpClient.get(API_ROUTES.ADMIN_SQL_LINEA_DETAIL(lineaId));
  }

  /* Retirar la línea en una operación: descarta su borrador, cierra la versión que rige y le pone
     fecha de fin. `hasta` es el último día en que obliga. */
  retirarLinea(lineaId, hasta) {
    return this.httpClient.post(API_ROUTES.ADMIN_SQL_LINEA_RETIRAR(lineaId), { hasta });
  }

  createProcessWithParent(payload) {
    return this.httpClient.post(API_ROUTES.ADMIN_SQL_PROCESSES_WITH_PARENT, payload);
  }

  /* `extras` = { vigente_desde, origen, acto_id }: sólo hacen falta al mover una relación que ya rige. */
  setProcessParent(processId, parentId, extras = {}) {
    return this.httpClient.patch(API_ROUTES.ADMIN_SQL_PROCESS_PARENT(processId), { ...extras, parent_id: parentId });
  }

  /* Qué se cerraría al suprimir una `unidad`, un `puesto` o un `proceso`: para advertirlo antes. */
  getEfectosDeSuprimir(clase, id) {
    return this.httpClient.get(API_ROUTES.ADMIN_SQL_ESTRUCTURA_EFECTOS(clase, id));
  }

  /* Los puestos entre los que elegir el sucesor de uno que se suprime: de todas las unidades. */
  getPuestosCandidatosASuceder() {
    return this.httpClient.get(API_ROUTES.ADMIN_SQL_ESTRUCTURA_PUESTOS_CANDIDATOS);
  }

  /* Los puestos entre los que elegir el origen de un asiento por derecho propio, con su ocupante. */
  getPuestosDeOrigen() {
    return this.httpClient.get(API_ROUTES.ADMIN_SQL_ESTRUCTURA_PUESTOS_DE_ORIGEN);
  }

  /* CORREGIR algo de la estructura que ya rigió: { tabla, id?, cambios, motivo }. Pide un permiso
     propio (`correcciones.crear`) y deja el antes y el después en su bitácora. */
  corregirEstructura(payload) {
    return this.httpClient.post(API_ROUTES.ADMIN_SQL_ESTRUCTURA_CORRECCIONES, payload);
  }

  /* Las vidas de una `unidad`, un `puesto` o un `proceso`, cada una con el nombre de su nodo. */
  getVidasConSuNodo(clase) {
    return this.httpClient.get(API_ROUTES.ADMIN_SQL_ESTRUCTURA_VIDAS(clase));
  }

  /* LOS ACTOS Y SU PAPEL (frente 27, F27.P4.T11). Cada acto con su documento —«firmado», «adjunto»
     o ninguno— y si ya ordena algo, que es lo que hace de cambiar su fichero una corrección. */
  getActosYSuDocumento({ soloSinDocumento = false } = {}) {
    return this.httpClient.get(API_ROUTES.ADMIN_SQL_ACTOS_DOCUMENTOS, { params: soloSinDocumento ? { sin_documento: 1 } : {} });
  }

  /* Sube el PDF de un acto externo, o lo cambia. Con `motivo` va por la ruta de correcciones, que
     pide su permiso: es la que vale cuando el acto ya ordena algo. */
  adjuntarAlActo(actoId, archivo, { motivo = "" } = {}) {
    const cuerpo = new FormData();
    cuerpo.append("archivo", archivo);
    if (motivo) cuerpo.append("motivo", motivo);
    const ruta = API_ROUTES.ADMIN_SQL_ACTO_ADJUNTO(actoId);
    return this.httpClient.post(motivo ? `${ruta}/correccion` : ruta, cuerpo);
  }

  quitarAdjuntoDelActo(actoId, { motivo = "" } = {}) {
    const ruta = API_ROUTES.ADMIN_SQL_ACTO_ADJUNTO(actoId);
    return motivo ? this.httpClient.post(`${ruta}/correccion/quitar`, { motivo }) : this.httpClient.delete(ruta);
  }

  /* EL DOCUMENTO FIRMADO EN EL SISTEMA: buscarlo por entregable, proceso o unidad, y enlazarlo. */
  buscarDocumentosFirmados(texto = "") {
    return this.httpClient.get(API_ROUTES.ADMIN_SQL_ACTOS_DOCUMENTOS_FIRMADOS, { params: { q: texto } });
  }

  enlazarDocumentoAlActo(actoId, documentVersionId) {
    return this.httpClient.post(API_ROUTES.ADMIN_SQL_ACTO_DOCUMENTO(actoId), { document_version_id: documentVersionId });
  }

  desenlazarDocumentoDelActo(actoId) {
    return this.httpClient.delete(API_ROUTES.ADMIN_SQL_ACTO_DOCUMENTO(actoId));
  }

  descargarAdjuntoDelActo(actoId) {
    return this.httpClient.get(API_ROUTES.ADMIN_SQL_ACTO_ADJUNTO(actoId), { responseType: "blob" });
  }

  /* payload = { parent_unit_id, relation_type_id, vigente_desde?, origen?, acto_id? } */
  setUnitParent(unitId, payload) {
    return this.httpClient.patch(API_ROUTES.ADMIN_SQL_UNIT_PARENT(unitId), payload);
  }

  getUnitProcesses(unitId) {
    return this.httpClient.get(API_ROUTES.ADMIN_SQL_UNIT_PROCESSES(unitId));
  }

  addUnitPosition(unitId, payload) {
    return this.httpClient.post(API_ROUTES.ADMIN_SQL_UNIT_POSITIONS(unitId), payload);
  }

  updateUnitPosition(positionId, payload) {
    return this.httpClient.put(API_ROUTES.ADMIN_SQL_UNIT_POSITION(positionId), payload);
  }

  /* Suprime de una vez los puestos que rigen en la unidad: { vigente_hasta, fin_origen, fin_acto_id? }. */
  suprimirPuestosDeUnidad(unitId, payload) {
    return this.httpClient.post(API_ROUTES.ADMIN_SQL_UNIT_POSITIONS_SUPRIMIR(unitId), payload);
  }

  removeUnitPosition(positionId) {
    return this.httpClient.delete(API_ROUTES.ADMIN_SQL_UNIT_POSITION(positionId));
  }

  assignUnitPosition(positionId, personId) {
    return this.httpClient.post(API_ROUTES.ADMIN_SQL_UNIT_POSITION_ASSIGN(positionId), { person_id: personId });
  }

  unassignUnitPosition(positionId) {
    return this.httpClient.post(API_ROUTES.ADMIN_SQL_UNIT_POSITION_UNASSIGN(positionId));
  }

  create(table, payload, config = {}) {
    return this.httpClient.post(API_ROUTES.ADMIN_SQL_TABLE(table), payload, config);
  }

  update(table, keys, data, config = {}) {
    return this.httpClient.put(
      API_ROUTES.ADMIN_SQL_TABLE(table),
      { keys, data },
      config
    );
  }

  remove(table, keys, config = {}) {
    return this.httpClient.delete(API_ROUTES.ADMIN_SQL_TABLE(table), {
      data: { keys },
      ...config
    });
  }

  getTemplateArtifactSchema(artifactId) {
    return this.httpClient.get(API_ROUTES.ADMIN_SQL_TEMPLATE_ARTIFACT_SCHEMA(artifactId));
  }

  setTemplateArtifactActive(artifactId, isActive) {
    return this.httpClient.patch(API_ROUTES.ADMIN_SQL_TEMPLATE_ARTIFACT_ACTIVE(artifactId), { is_active: isActive });
  }

  createTemplateArtifactVersion(artifactId, bumpLevel = "minor") {
    return this.httpClient.post(API_ROUTES.ADMIN_SQL_TEMPLATE_ARTIFACT_VERSION(artifactId), { bump_level: bumpLevel });
  }

  // Qué líneas cambian de versión si se publica esta edición (D-28). Sólo lee.
  alcanceDePublicar(edicionId) {
    return this.httpClient.get(API_ROUTES.ADMIN_SQL_EDICION_ALCANCE_DE_PUBLICAR(edicionId));
  }

  publishTemplateArtifact(artifactId) {
    return this.httpClient.patch(API_ROUTES.ADMIN_SQL_TEMPLATE_ARTIFACT_PUBLISH(artifactId));
  }

  // Sólo el administrador (`generadores.editar`). `null` quita el generador (D-41, F25.P9.T12).
  asignarGenerador(edicionId, generadorId) {
    return this.httpClient.patch(API_ROUTES.ADMIN_SQL_EDICION_GENERADOR(edicionId), { generador_id: generadorId });
  }

  retireTemplateArtifact(artifactId) {
    return this.httpClient.patch(API_ROUTES.ADMIN_SQL_TEMPLATE_ARTIFACT_RETIRE(artifactId));
  }

  getTemplateVersions(templateCode) {
    return this.httpClient.get(API_ROUTES.ADMIN_SQL_TEMPLATE_VERSIONS(templateCode));
  }

  getConfigActivationDiff(definitionId) {
    return this.httpClient.get(API_ROUTES.ADMIN_SQL_CONFIG_ACTIVATION_DIFF(definitionId));
  }

  useTemplateVersionInConfig(definitionId, templateArtifactId) {
    return this.httpClient.post(API_ROUTES.ADMIN_SQL_TEMPLATE_USE_IN_CONFIG(), {
      definition_id: definitionId,
      edicion_id: templateArtifactId
    });
  }

  startGuidedTemplateUpdate(definitionId, templateArtifactId, bumpLevel = "minor") {
    return this.httpClient.post(API_ROUTES.ADMIN_SQL_TEMPLATE_GUIDED_UPDATE_START(), {
      definition_id: definitionId,
      edicion_id: templateArtifactId,
      bump_level: bumpLevel
    });
  }

  finishGuidedTemplateUpdate(templateArtifactId, configDefinitionId) {
    return this.httpClient.post(API_ROUTES.ADMIN_SQL_TEMPLATE_GUIDED_UPDATE_FINISH(), {
      edicion_id: templateArtifactId,
      config_definition_id: configDefinitionId
    });
  }

  saveDraftTemplateArtifact(formData, artifactId = "", config = {}) {
    if (artifactId) {
      return this.httpClient.put(
        API_ROUTES.ADMIN_SQL_TEMPLATE_ARTIFACT_DRAFT_UPDATE(artifactId),
        formData,
        config
      );
    }

    return this.httpClient.post(API_ROUTES.ADMIN_SQL_TEMPLATE_ARTIFACT_DRAFT, formData, config);
  }

  getTermLaunchStatus(termId) {
    return this.httpClient.get(API_ROUTES.ADMIN_TERM_LAUNCH_STATUS(termId));
  }

  launchProcessDefinition(definitionId, payload = {}) {
    return this.httpClient.post(API_ROUTES.ADMIN_LAUNCH_PROCESS_DEFINITION(definitionId), payload);
  }

  getProcessDefinitionLaunchInfo(definitionId) {
    return this.httpClient.get(API_ROUTES.ADMIN_PROCESS_DEFINITION_LAUNCH_INFO(definitionId));
  }
}

export const adminSqlService = new AdminSqlService();
