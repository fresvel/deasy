// @vitest-environment jsdom

// La marca de «una de varias» de la tarjeta (F36.P2.T1): la imagen sale junto al «n de m», y sólo
// cuando el entregable es de emisión múltiple y el servidor trae su serie.
import { describe, expect, it } from "vitest";
import { mount } from "@vue/test-utils";
import DeliverableCard from "./DeliverableCard.vue";

const helpers = {
  getDeliverableCardState: () => "pending",
  getDeliverableProgress: () => ({ percent: 50, label: "Entrega", current: 1, total: 2 }),
  getDeliverableDueState: () => ({ variant: "neutral", value: "Sin plazo" }),
  getDeliverableCurrentResponsibility: () => ({ name: "Ana" }),
  getDeliverableIdentidad: () => "",
  getDeliverableSubject: () => ({}),
  shouldShowStartDeliverable: () => false,
  canApproveFillRequestForPayload: () => false,
  shouldShowTemplateDownload: () => false,
  isDeliverableCollapsed: () => false,
  shouldShowUploadDeliverable: () => false,
  shouldShowSign: () => false,
};

const montar = (item) => mount(DeliverableCard, {
  props: { deliverable: { key: "k", item: { id: 7, template_artifact_name: "Acta", ...item } }, helpers },
});

const MARCA = '[role="img"][aria-label="Una de varias entregas de la misma obligación"]';

describe("DeliverableCard · la marca de la serie", () => {
  it("con serie: la imagen va junto al «n de m»", () => {
    const tarjeta = montar({ emision: "multiple", serie_posicion: 2, serie_total: 3 });
    const marca = tarjeta.find(MARCA);
    expect(marca.exists()).toBe(true);
    expect(marca.find("svg").exists()).toBe(true);
    expect(marca.element.parentElement.textContent).toContain("2 de 3");
  });

  it("sin serie (`serie_total` nulo) no hay marca ni «n de m»", () => {
    const tarjeta = montar({ emision: "multiple", serie_posicion: null, serie_total: null });
    expect(tarjeta.find(MARCA).exists()).toBe(false);
    expect(tarjeta.text()).not.toContain(" de ");
  });

  // F36.P2.T4: en la fila de «quién la tiene» y la fecha no cabía (la fecha se salía del borde).
  it("con serie: va en su propia fila, y la de quién la tiene y la fecha queda como sin serie", () => {
    const filaDeQuien = (tarjeta) => tarjeta.find(".deasy-entregable__quien").element.parentElement;
    const conSerie = montar({ emision: "multiple", serie_posicion: 2, serie_total: 3 });
    const sinSerie = montar({ emision: "unica" });
    expect(filaDeQuien(conSerie).querySelector(".deasy-entregable__serie")).toBeNull();
    expect(filaDeQuien(conSerie).innerHTML).toBe(filaDeQuien(sinSerie).innerHTML);
    expect(conSerie.findAll(".deasy-entregable__fila")).toHaveLength(3);
    expect(sinSerie.findAll(".deasy-entregable__fila")).toHaveLength(2);
  });

  it("una emisión única no la lleva", () => {
    expect(montar({ emision: "unica", serie_posicion: 1, serie_total: 1 }).find(MARCA).exists()).toBe(false);
  });
});
