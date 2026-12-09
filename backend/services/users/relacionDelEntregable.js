// POR QUÉ ESTE ENTREGABLE ES DE ESTA PERSONA — la primera división de «Mis procesos».
//
// Reparte por la relación de la persona con el entregable, y la relación sale del RECORRIDO del
// vínculo y de quién lo creó (D-48, D-54). La emisión —cuántas veces se entrega— no decide esto:
//
//   obligacion        recorrido `fijo`: lo que el proceso pide por el cargo, una vez o n veces en el
//                     periodo. Da igual quién creó la fila: una entrega múltiple la crea a mano
//                     quien entrega, y sigue siendo la misma obligación repetida.
//   encargo_enviado   recorrido `libre` creado a mano (`user_added`) por esta persona: la extensión
//                     de una tarea que envió a otra
//   encargo_recibido  recorrido `libre` creado a mano por otra persona
//
// Un recorrido `libre` que creó el lanzamiento (`process_defined`) es una obligación: el gestor lo
// configuró así (D-54). Una plantilla personal llega sin vínculo y la vista la da como `libre`.
//
// ⚠️ HASTA F36.P2.T1 SE MIRABA SÓLO `origin_kind`, y `GeneralTaskService` graba como `user_added`
// tanto la réplica como el envío: una réplica de recorrido fijo salía en «Encargos enviados» (medido
// en F25.P10.T1).
// Si el entregable va al tablero o a una bandeja lo decide `destinoDelEntregable`, más abajo (D-55).
//
// ⚠️ NO SE MIRA `assigned_person_id`. En un encargo esa columna es la del DUEÑO, que es quien lo crea
// (medido el 2026-12-04 en la pila D: los cuatro encargos de prueba tenían assigned = created_by), y
// quien lo recibe va en el recorrido de entrega. La primera versión lo usaba para decidir «recibido»
// y los dos encargos que la persona había enviado salieron como recibidos.
export const RELACIONES = Object.freeze({
  OBLIGACION: "obligacion",
  ENCARGO_RECIBIDO: "encargo_recibido",
  ENCARGO_ENVIADO: "encargo_enviado",
});

const mismoId = (a, b) => a !== null && a !== undefined && b !== null && b !== undefined && String(a) === String(b);

export const relacionDelEntregable = (item, personId) => {
  const esEncargo = item?.recorrido === "libre" && item?.origin_kind === "user_added";
  if (!esEncargo) return RELACIONES.OBLIGACION;
  return mismoId(item.created_by_person_id, personId) ? RELACIONES.ENCARGO_ENVIADO : RELACIONES.ENCARGO_RECIBIDO;
};

// ── TABLERO O BANDEJA: EL REPARTO, EN UN SOLO SITIO (D-55, F36.P3.T4 y T5) ──────────────────────
//
// El tablero de «Mis procesos» es de lo periódico; lo que una persona inicia cuando quiere va a
// «Bandejas» (/home/bandejas), con una bandeja por cosa. La regla no nombra ningún proceso:
//
//   · lo que pertenece a un proceso PERMANENTE va a la bandeja de ese proceso;
//   · todo ENCARGO —recorrido `libre` creado a mano por una persona— va a la bandeja «Encargo»,
//     salga de donde salga: el libre, o el que cuelga de una tarea de un proceso periódico;
//   · el resto es del tablero (`bandeja: null`).
//
// Los encargos libres viven en un proceso permanente que sólo existe para alojarlos. Ese proceso
// no tiene bandeja propia: la suya ES «Encargo». Cuál es no se sabe aquí —lo dice quien llama, con
// el mismo dato con el que se crean (`getActiveGeneralDefinition` de GeneralTaskService)—, y aquí
// llega como un id. Sin él, ese proceso se trataría como un permanente más.
//
// Un memorando también es `libre` + `user_added`, y no es un encargo: es de su proceso. Por eso lo
// permanente se mira ANTES que la forma del entregable.
//
// En una bandeja la persona está de un lado o del otro: `enviado` si lo creó ella, `recibido` si
// lo creó otra (y participa en él: sin participación no llega hasta aquí). Tampoco se mira
// `assigned_person_id`, por lo dicho arriba.
//
// `encargo_origen` es lo que la bandeja «Encargo» enseña como origen: `libre`, o `tarea` si salió
// de una tarea de otro proceso.
export const BANDEJA_DE_ENCARGOS = "encargo";
export const claveDeBandejaDeProceso = (processId) => `proceso-${Number(processId)}`;
export const LADOS = Object.freeze({ ENVIADO: "enviado", RECIBIDO: "recibido" });

const EN_EL_TABLERO = Object.freeze({ bandeja: null, lado: null, encargo_origen: null });

/**
 * ¿Es este el proceso que aloja los encargos libres? Lo que sale de él es un encargo LIBRE; lo que
 * cuelga de una tarea de otro proceso, no, aunque también sea un encargo. Cuál es el proceso lo
 * dice quien llama (`getProcesoDeEncargosId`): aquí no se mira ni su nombre ni su slug.
 *
 * Es la ÚNICA definición de «encargo libre» en el servidor (F36.P10.T6): la usan la bandeja de
 * abajo, «Mis plantillas», el centro documental, la lista de firmas y el título del hilo del chat.
 * Si una pantalla tiene que distinguirlo, la marca sale de aquí, no de otra comparación.
 */
export const esDelProcesoDeEncargos = (processId, procesoDeEncargosId) => mismoId(processId, procesoDeEncargosId);

export const destinoDelEntregable = (item, personId, { procesoDeEncargosId = null } = {}) => {
  const alojaLosEncargos = esDelProcesoDeEncargos(item?.process_id, procesoDeEncargosId);
  const esEncargo = item?.recorrido === "libre" && item?.origin_kind === "user_added";
  let bandeja = null;
  if (alojaLosEncargos) bandeja = BANDEJA_DE_ENCARGOS;
  else if (item?.proceso_permanente) bandeja = claveDeBandejaDeProceso(item.process_id);
  else if (esEncargo) bandeja = BANDEJA_DE_ENCARGOS;
  if (!bandeja) return EN_EL_TABLERO;
  let origen = null;
  if (bandeja === BANDEJA_DE_ENCARGOS) origen = alojaLosEncargos ? "libre" : "tarea";
  return {
    bandeja,
    lado: mismoId(item.created_by_person_id, personId) ? LADOS.ENVIADO : LADOS.RECIBIDO,
    encargo_origen: origen,
  };
};
