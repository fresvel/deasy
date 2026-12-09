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
