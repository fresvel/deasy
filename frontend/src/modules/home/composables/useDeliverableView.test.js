// El tono que la tarjeta le pasa a `AppTag` tiene que ser una variante viva (F36.P2.T4). `muted`
// murió en `AppTag` el 2026-08-15 y siguió aquí: un entregable sin vencimiento pedía
// `variant="muted"`, la pastilla caía a `neutral` y la consola avisaba. Ninguna puerta lo veía,
// porque `:variant` se compone en tiempo de ejecución (`check-variants` sólo lee literales).
import { describe, expect, it } from "vitest";
import { ref } from "vue";
import { variantClassMap } from "@/shared/components/data/AppTag.vue";
import { useDeliverableView } from "./useDeliverableView.js";

const vista = () => useDeliverableView({
  currentUserId: ref(1),
  startedDeliverableIds: ref(new Set()),
  unitGroups: ref([]),
  userFullName: ref("Ana"),
  userUnits: ref([]),
});

describe("useDeliverableView · el tono de las pastillas de la tarjeta", () => {
  it("el plazo: sin vencimiento, con una fecha ilegible y con fecha", () => {
    const { getDeliverableDueState } = vista();
    const tonos = [{}, { end_date: "no-es-fecha" }, { end_date: "2020-01-01" }, { end_date: "2999-01-01" }]
      .map((item) => getDeliverableDueState(item).variant);
    expect(tonos[0]).toBe("neutral");
    expect(tonos[1]).toBe("neutral");
    tonos.forEach((tono) => expect(Object.keys(variantClassMap)).toContain(tono));
  });

  it("quién la tiene: sin nadie resuelto también es una variante viva", () => {
    const { getDeliverableCurrentResponsibility } = vista();
    expect(Object.keys(variantClassMap)).toContain(getDeliverableCurrentResponsibility({}).variant);
  });
});

// F36.P6.T9: el detalle decía el proceso del panel seleccionado. Ya no hay panel que consultar: la
// vista ni lo recibe, y lo que dice de un entregable sale del entregable.
describe("useDeliverableView · lo que es del entregable sale del entregable", () => {
  it("el proceso es el que trae escrito; si no trae ninguno, lo dice y no inventa", () => {
    const { getDeliverableProcessLabel, getDeliverableWorkspacePayload } = vista();
    expect(getDeliverableProcessLabel(null, { process_label: "Verificación P6T4" })).toBe("Verificación P6T4");
    expect(getDeliverableProcessLabel(null, { process_name: "Informe de gestión docente" })).toBe("Informe de gestión docente");
    expect(getDeliverableProcessLabel(null, {})).toBe("Proceso no definido");
    // F36.P10.T2: un encargo libre dice «Encargo libre», aunque el tablero le haya escrito el
    // nombre del proceso que lo aloja; el de una tarea sigue diciendo su proceso.
    expect(getDeliverableProcessLabel(null, { encargo_origen: "libre", process_label: "Proceso por defecto · 1.0.0", process_name: "Proceso por defecto" }))
      .toBe("Encargo libre");
    expect(getDeliverableProcessLabel(null, { encargo_origen: "tarea", process_name: "Informe de gestión docente" }))
      .toBe("Informe de gestión docente");
    expect(getDeliverableWorkspacePayload({ task: {}, item: { id: 1, process_label: "Verificación P6T4" } }).process_label)
      .toBe("Verificación P6T4");
  });

  it("el proceso del chat es el del entregable, o ninguno", () => {
    const { getDeliverableSubject } = vista();
    expect(getDeliverableSubject({ id: 1, process_id: 6 }).processId).toBe(6);
    expect(getDeliverableSubject({ id: 1 }).processId).toBeNull();
  });

  it("la pastilla de acceso mira por dónde llega ESE entregable", () => {
    const { getDeliverableAccessSource } = vista();
    expect(getDeliverableAccessSource({ id: 1, access_source: "flow" })).toBe("Derivado");
    expect(getDeliverableAccessSource({ id: 2, access_source: "process" })).toBe("Directo");
  });
});

// F36.P8.T12: un entregable de recorrido libre que nadie ha trazado no tiene turnos. Caía en «En
// espera» con «Responsable no resuelto»; es de quien lo recibe, que lo traza al pulsar «Iniciar».
describe("useDeliverableView · recorrido libre por trazar", () => {
  const porTrazar = (extra = {}) => ({
    id: 16,
    document_id: 16,
    document_status: "Borrador",
    recorrido: "libre",
    recorrido_por_trazar: true,
    assigned_person_id: 1,
    assigned_person_name: "Ana Pérez",
    actions: { can_trace_route: true },
    workflow: { turnos_entrega: [], pasos_entrega: [], turnos_firma: [], pasos_firma: [] },
    ...extra,
  });

  it("a quien lo recibe le toca iniciarlo: columna «Por iniciar» y botón activo", () => {
    const { getDeliverableCardState, shouldShowStartDeliverable, canStartDeliverableAction, debeTrazarRecorrido } = vista();
    const item = porTrazar();
    expect(debeTrazarRecorrido(item)).toBe(true);
    expect(getDeliverableCardState(item)).toBe("start");
    expect(shouldShowStartDeliverable(item)).toBe(true);
    expect(canStartDeliverableAction(item)).toBe(true);
  });

  it("el responsable es quien lo recibió, no «no resuelto»", () => {
    const { getDeliverableCurrentResponsibility } = vista();
    expect(getDeliverableCurrentResponsibility(porTrazar())).toMatchObject({ type: "fill", name: "Ana" });
    expect(getDeliverableCurrentResponsibility(porTrazar({ assigned_person_id: 9, actions: {} })))
      .toMatchObject({ type: "fill", name: "Ana Pérez" });
  });

  it("a quien no lo recibe no se le ofrece: el servidor no le da la acción", () => {
    const { getDeliverableCardState, shouldShowStartDeliverable } = vista();
    const ajeno = porTrazar({ assigned_person_id: 9, actions: {} });
    expect(getDeliverableCardState(ajeno)).toBe("idle");
    expect(shouldShowStartDeliverable(ajeno)).toBe(false);
  });
});

// D-56 (F36.P5.T11): Devolver, Rechazar y el rótulo «Aprobar»/«Enviar» leen el dato del servidor.
// Antes decidía la clase de resolutor del paso, y a quien recibe un encargo (`specific_person` en el
// paso 1) le salían los dos botones.
describe("useDeliverableView · devolver y rechazar los manda el servidor", () => {
  const paso1DeUnEncargo = {
    id: 1,
    actions: { can_return: false, can_reject: false },
    workflow: { turnos_entrega: [{ step_order: 1, resolver_type: "specific_person", assigned_person_id: 1, estado: "en_progreso" }] },
  };

  it("en el paso 1, aunque el resolutor sea una persona concreta, no hay Devolver ni Rechazar y se Envía", () => {
    const v = vista();
    expect(v.canReturnFillRequestForPayload(paso1DeUnEncargo)).toBe(false);
    expect(v.canRejectFillRequestForPayload(paso1DeUnEncargo)).toBe(false);
    expect(v.getFillApproveActionLabelForPayload(paso1DeUnEncargo)).toBe("Enviar");
  });

  it("con el dato del servidor, Devolver, Rechazar y Aprobar", () => {
    const v = vista();
    const revisa = { ...paso1DeUnEncargo, actions: { can_return: true, can_reject: true } };
    expect(v.canReturnFillRequestForPayload(revisa)).toBe(true);
    expect(v.canRejectFillRequestForPayload(revisa)).toBe(true);
    expect(v.getFillApproveActionLabelForPayload(revisa)).toBe("Aprobar");
  });

  it("sin acciones (un entregable sin panel) no se ofrece nada", () => {
    const v = vista();
    expect(v.canReturnFillRequestForPayload({ id: 2 })).toBe(false);
    expect(v.canRejectFillRequestForPayload({ id: 2 })).toBe(false);
  });
});

// F36.P5.T3: cambiar el archivo es de quien entrega; quien revisa aprueba, devuelve o rechaza.
describe("useDeliverableView · cambiar el archivo", () => {
  const entregable = (actions, pasoActual) => ({
    id: 3,
    working_file_path: "x/entrega.pdf",
    actions: { can_upload_deliverable: true, ...actions },
    workflow: {
      paso_actual_entrega: pasoActual,
      turnos_entrega: [{ step_order: pasoActual, assigned_person_id: 1, estado: "en_progreso", responded_at: null }],
    },
  });

  it("quien entrega el paso 1 lo puede cambiar", () => {
    expect(vista().shouldShowUploadDeliverable(entregable({ can_return: false }, 1))).toBe(true);
  });

  it("quien revisa en el paso 2 no, aunque tenga el turno", () => {
    expect(vista().shouldShowUploadDeliverable(entregable({ can_return: true, can_reject: true }, 2))).toBe(false);
  });
});

// F36.P6.T13: lo cerrado lo dice el servidor (`cierre`), con la regla del centro documental. Un
// rechazado deja el documento en «Observado» y la tarjeta caía en «En espera» con «Responsable no
// resuelto»; ahora va a la columna de lo terminado, con su estado.
describe("useDeliverableView · lo cerrado va a «Terminado»", () => {
  const rechazado = {
    id: 3,
    assigned_person_id: 30,
    document: { document_id: 3, document_status: "Observado", cierre: "rechazado" },
    workflow: {
      turnos_entrega: [{ id: 6, step_order: 2, status: "rechazado", responded_at: "2026-12-09T16:42:27Z" }],
      recorrido_entrega: { estado: "rechazado", paso_actual: 2, pasos: [] },
      pasos_entrega: [], turnos_firma: [], pasos_firma: [],
    },
  };

  it("un rechazado sale en la columna «Terminado» y dice «Rechazado», no «Responsable no resuelto»", () => {
    const { getDeliverableCardState, getDeliverableCurrentResponsibility } = vista();
    expect(getDeliverableCardState(rechazado)).toBe("done");
    expect(getDeliverableCurrentResponsibility(rechazado)).toEqual({ type: "done", name: "Rechazado", variant: "danger" });
  });

  it("un terminado sigue en «Terminado»", () => {
    const { getDeliverableCardState, getDeliverableCurrentResponsibility } = vista();
    const terminado = { ...rechazado, document: { document_id: 3, document_status: "Final", cierre: "terminado" } };
    expect(getDeliverableCardState(terminado)).toBe("done");
    expect(getDeliverableCurrentResponsibility(terminado)).toMatchObject({ name: "Terminado" });
  });

  it("sin cierre del servidor no está cerrado, aunque el documento esté «Observado»", () => {
    const { getDeliverableCardState } = vista();
    expect(getDeliverableCardState({ ...rechazado, document: { document_id: 3, document_status: "Observado" } })).not.toBe("done");
  });
});

// F36.P5.T13: la tarjeta recibe el entregable y el detalle el payload del espacio de trabajo, que
// llevaba además la fecha de fin de la tarea. Con el entregable sin plazo, los dos dicen lo mismo.
describe("useDeliverableView · el plazo es el del entregable (D-52)", () => {
  it("tarjeta y detalle dicen «Sin vencimiento» aunque la tarea tenga fecha de fin", () => {
    const { getDeliverableDueState, getDeliverableWorkspacePayload } = vista();
    const item = { id: 21, end_date: null };
    const tarjeta = getDeliverableDueState(item);
    const detalle = getDeliverableDueState(getDeliverableWorkspacePayload({ item, task: { end_date: "2027-02-28" } }));
    expect(tarjeta.value).toBe("Sin vencimiento");
    expect(detalle.value).toBe("Sin vencimiento");
  });

  it("con plazo propio, los dos dan la fecha del entregable y no la de la tarea", () => {
    const { getDeliverableDueState, getDeliverableWorkspacePayload } = vista();
    const item = { id: 22, end_date: "2999-01-15" };
    const detalle = getDeliverableDueState(getDeliverableWorkspacePayload({ item, task: { end_date: "2999-06-30" } }));
    expect(detalle.value).toBe(getDeliverableDueState(item).value);
  });
});
