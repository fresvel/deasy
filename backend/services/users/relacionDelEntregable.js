// POR QUÉ ESTE ENTREGABLE ES DE ESTA PERSONA — la primera división de «Mis procesos».
//
// UN ENCARGO ES UN ENTREGABLE CON PADRE (`source_task_item_id`), y nada más (D-59, F40.P6.T4):
//
//   obligacion        sin padre: lo que el proceso pide —por el cargo, una vez o n veces—, o lo
//                     que una persona emite en él (un memorando, otra entrega D-48)
//   encargo_enviado   con padre, creado por esta persona
//   encargo_recibido  con padre, creado por otra
//
// Hasta el 2026-12-10 se ADIVINABA por la forma —recorrido `libre` y creado a mano (`persona`)—, y
// eso obligaba a separar el memorando, que tiene la misma forma, mirando si su proceso era
// permanente. Con el padre como dato, el memorando no es un encargo porque no sale de nada.
//
// Si el entregable va al tablero o a una bandeja lo decide `destinoDelEntregable`, más abajo.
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

const tienePadre = (item) => item?.source_task_item_id !== null && item?.source_task_item_id !== undefined;

export const relacionDelEntregable = (item, personId) => {
  if (!tienePadre(item)) return RELACIONES.OBLIGACION;
  return mismoId(item.created_by_person_id, personId) ? RELACIONES.ENCARGO_ENVIADO : RELACIONES.ENCARGO_RECIBIDO;
};

// ── TABLERO O BANDEJA: EL REPARTO, EN UN SOLO SITIO (D-55, D-59) ────────────────────────────────
//
// El tablero de «Mis procesos» es de lo periódico; lo que una persona inicia cuando quiere va a
// «Bandejas» (/home/bandejas), con una bandeja por cosa. La regla no nombra ningún proceso:
//
//   · todo ENCARGO —un entregable con padre— va a la bandeja «Encargo», salga de donde salga;
//   · lo demás de un proceso PERMANENTE (un memorando, un oficio) va a la bandeja de su proceso;
//   · el resto es del tablero (`bandeja: null`).
//
// `encargo_origen` es lo que la bandeja «Encargo» enseña como origen: `libre` si vive en la tarea
// de una PUERTA (`en_tarea_de_puerta`, que da la consulta: cada puerta tiene su tarea, y ahí viven
// sus encargos y los que cuelgan de ellos), o `tarea` si salió de un entregable de otro proceso.
// Hasta el 2026-12-10 lo decía el id del proceso que aloja los encargos, que llegaba de fuera.
//
// En una bandeja la persona está de un lado o del otro: `enviado` si lo creó ella, `recibido` si
// lo creó otra (y participa en él: sin participación no llega hasta aquí). Tampoco se mira
// `assigned_person_id`, por lo dicho arriba.
export const BANDEJA_DE_ENCARGOS = "encargo";
export const claveDeBandejaDeProceso = (processId) => `proceso-${Number(processId)}`;
export const LADOS = Object.freeze({ ENVIADO: "enviado", RECIBIDO: "recibido" });

const EN_EL_TABLERO = Object.freeze({ bandeja: null, lado: null, encargo_origen: null });

/**
 * ¿Es este el proceso que aloja los encargos libres? Ya no reparte nada (D-59): lo usan sólo los
 * rótulos que hablan de un PROCESO y no de un entregable —«Mis plantillas», cuyas plantillas son de
 * un proceso, y el título del hilo del chat de proceso—, además del centro documental y la lista de
 * firmas. Cuál es el proceso lo dice quien llama (`getProcesoDeEncargosId`).
 */
export const esDelProcesoDeEncargos = (processId, procesoDeEncargosId) => mismoId(processId, procesoDeEncargosId);

export const destinoDelEntregable = (item, personId) => {
  let bandeja = null;
  if (tienePadre(item)) bandeja = BANDEJA_DE_ENCARGOS;
  else if (item?.proceso_permanente) bandeja = claveDeBandejaDeProceso(item.process_id);
  if (!bandeja) return EN_EL_TABLERO;
  let origen = null;
  if (bandeja === BANDEJA_DE_ENCARGOS) origen = item.en_tarea_de_puerta ? "libre" : "tarea";
  return {
    bandeja,
    lado: mismoId(item.created_by_person_id, personId) ? LADOS.ENVIADO : LADOS.RECIBIDO,
    encargo_origen: origen,
  };
};
