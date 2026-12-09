// LA PUERTA del dominio `tareas` — **parcial a propósito, y conviene saberlo**.
//
// Hoy este dominio sólo tiene `datos/`: sus `routes/`, `controllers/` y `services/` siguen en
// `backend/services/` y se mueven en **F7.5**, que es la fase que los reparte tabla por tabla. La
// carpeta nació con el piloto de F7 —que necesitaba el SQL de tres dominios fuera del flujo— y esta
// puerta se abrió al integrarlo, porque sin ella los tres `UPDATE` que `services/documents` hacía por
// su cuenta no tenían por dónde entrar.
//
// ⚠️ Así que esto NO es el contrato de un dominio terminado: es su `datos/` con la puerta puesta. El
// contrato completo está en `chat`, `organizacion` e `identidad`.
export {
  actualizarArchivoVigente,
  actualizarEstado,
  getMaxDocumentVersionForTaskItem,
  insertDocumentVersion,
  listarFicherosDeLaVersion,
  rutasQueSiguenEnUso
} from "./datos/documentVersions.js";
export { getLatestDocumentVersionForTaskItem } from "./datos/consulta/ultimaVersionDelEntregable.js";

// La ejecucion del recorrido unificado (frente 24, fase 4). `recorridos` y `turnos` son de este
// dominio y se escriben por su `datos/`.
export {
  abrirRecorrido,
  abrirTurno,
  anotarPuestoDelTurno,
  borrarTurnos,
  actualizarAvanceDelRecorrido,
  actualizarTurno,
  buscarRecorrido,
  cancelarRecorrido,
  cancelarTurnosAbiertos,
  reabrirRecorridoRechazado,
  reabrirTurnos,
  responderTurno,
} from "./datos/recorrido.js";
export {
  idsDeTurnosDelPaso,
  leerTurnosDelRecorrido,
  turnoAbiertoDelUsuarioEnPasoActual
} from "./datos/consulta/turnosConSuPaso.js";
// Un entregable de recorrido libre que aún no tiene el suyo (F36.P8.T12).
export { leerEntregableParaTrazar, recorridoPorTrazarSql } from "./datos/consulta/recorridoPorTrazar.js";

// El documento firmado de un acto (frente 27): el enlace vive aquí porque apunta a una versión de
// documento; lo pide el dominio de la organización, que es el dueño del acto.
export { desenlazarDocumentoDelActo, enlazarDocumentoAlActo } from "./datos/actoDocumentos.js";
export { buscarDocumentosFirmados } from "./datos/consulta/documentosFirmados.js";
