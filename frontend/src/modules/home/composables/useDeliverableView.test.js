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
  selectedProcessPanel: ref(null),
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
