// @vitest-environment jsdom

// La marca de «una de varias» de la tarjeta (F36.P2.T1): la imagen sale junto al «n de m», y sólo
// cuando el servidor trae su serie (sólo la manda con emisión múltiple y recorrido fijo, F36.P10.T1).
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

  // F36.P10.T1: un memorando es de emisión múltiple y no es una obligación; el servidor no le manda
  // serie y la tarjeta no la deduce de `emision`.
  it("un memorando (múltiple, recorrido libre, sin serie del servidor) no la lleva", () => {
    expect(montar({ emision: "multiple", recorrido: "libre", serie_posicion: null, serie_total: null }).find(MARCA).exists()).toBe(false);
  });
});

// F36.P6.T12: el coordinador veía en «En espera» las tarjetas de sus docentes con «Iniciar»
// deshabilitado. El botón seguía a «¿está sin iniciar?» y no a «¿es tu turno?», que es lo que decide
// la columna. Ahora sigue a la columna: fuera de «Por iniciar» la tarjeta abre el detalle.
describe("DeliverableCard · «Iniciar» sólo a quien tiene el turno", () => {
  const montarEn = (estado) => mount(DeliverableCard, {
    props: {
      deliverable: { key: "k", item: { id: 7, template_artifact_name: "Informe" } },
      helpers: {
        ...helpers,
        getDeliverableCardState: () => estado,
        // Sin iniciar: lo que antes bastaba para enseñar el botón.
        shouldShowStartDeliverable: () => true,
        canStartDeliverableAction: () => estado === "start",
      },
    },
  });
  const botones = (tarjeta) => tarjeta.findAll(".deasy-entregable__acciones button.deasy-deliverable-action");

  it("en «En espera» (turno de otra persona) no hay «Iniciar»: el botón es «Abrir»", () => {
    const tarjeta = montarEn("idle");
    expect(botones(tarjeta).map((b) => b.text())).toEqual(["Abrir"]);
    expect(tarjeta.find(".deasy-deliverable-action--start").exists()).toBe(false);
  });

  it("en «Por iniciar» (turno tuyo) sale «Iniciar» y se puede pulsar", async () => {
    const tarjeta = montarEn("start");
    const iniciar = tarjeta.find(".deasy-deliverable-action--start");
    expect(iniciar.exists()).toBe(true);
    expect(iniciar.attributes("disabled")).toBeUndefined();
    await iniciar.trigger("click");
    expect(tarjeta.emitted("start")).toHaveLength(1);
  });
});
