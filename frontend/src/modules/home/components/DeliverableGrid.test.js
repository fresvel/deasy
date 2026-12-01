// @vitest-environment jsdom

import { describe, expect, it } from "vitest";
import { mount } from "@vue/test-utils";
import DeliverableGrid from "./DeliverableGrid.vue";

const EVENTOS = ["toggle", "open", "start", "upload", "sign", "approve", "download", "template", "preview", "chat"];

// La tarjeta real necesita todos los helpers de HomeView; aqui solo interesa lo que recibe y lo que emite.
const DeliverableCardStub = {
  name: "DeliverableCard",
  props: ["deliverable", "helpers", "processingFillItemId", "fillWorkflowSubmitting", "isUploadingDeliverable"],
  emits: EVENTOS,
  template: `<article class="tarjeta">{{ deliverable.key }}</article>`,
};

const filas = [
  { id: "r-0", items: [{ key: "1-1" }, { key: "1-2" }, { key: "1-3" }] },
  { id: "r-1", items: [{ key: "2-1" }] },
];

const montar = (props = {}) =>
  mount(DeliverableGrid, {
    props: { rows: filas, helpers: { marca: true }, ...props },
    global: { stubs: { DeliverableCard: DeliverableCardStub } },
  });

describe("DeliverableGrid", () => {
  it("pinta una <section> por fila, con su rejilla y una tarjeta por entregable", () => {
    const w = montar();
    const secciones = w.findAll("section");
    expect(secciones).toHaveLength(2);
    expect(secciones[0].find(".grid").findAll(".tarjeta").map((t) => t.text())).toEqual(["1-1", "1-2", "1-3"]);
    expect(secciones[1].findAll(".tarjeta").map((t) => t.text())).toEqual(["2-1"]);
  });

  it("sin filas no pinta nada", () => {
    expect(montar({ rows: [] }).findAll("section")).toHaveLength(0);
  });

  it("pasa a cada tarjeta las props compartidas", () => {
    const w = montar({ processingFillItemId: 7, fillWorkflowSubmitting: true, isUploadingDeliverable: true });
    const tarjeta = w.findComponent(DeliverableCardStub);
    expect(tarjeta.props()).toMatchObject({
      deliverable: { key: "1-1" },
      helpers: { marca: true },
      processingFillItemId: 7,
      fillWorkflowSubmitting: true,
      isUploadingDeliverable: true,
    });
  });

  it.each(EVENTOS)("reemite «%s» con el mismo payload", (evento) => {
    const w = montar();
    const payload = { id: evento };
    w.findAllComponents(DeliverableCardStub)[3].vm.$emit(evento, payload);
    expect(w.emitted(evento)).toEqual([[payload]]);
  });
});
