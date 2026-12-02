// @vitest-environment jsdom

/**
 * LOS DOS CONTROLES DE LA ESQUINA IZQUIERDA, que parecen uno.
 *
 * El 2026-08-17 se pregunto si el logo y el boton de menu hacian lo mismo y si sobraba uno. No lo
 * hacen: el logo NAVEGA (`<a href="/home">`) y el boton ALTERNA la barra. Este fichero lo fija,
 * porque es la clase de duplicidad aparente que alguien retira de buena fe.
 *
 * Y fija lo que al boton le faltaba: `aria-expanded`. La prop `menuOpen` llevaba declarada sin un
 * solo consumidor —la prop estaba, el atributo no—, asi que un lector de pantalla anunciaba
 * «boton» sin decir si la barra estaba abierta.
 */

import { describe, expect, it } from "vitest";
import { mount } from "@vue/test-utils";
import SHeader from "./SHeader.vue";

const montar = (props = {}) =>
  mount(SHeader, {
    props,
    global: {
      stubs: {
        AppMarca: { props: ["to"], template: '<a :href="to" aria-label="Ir al inicio">logo</a>' },
        IconMenu2: true
      }
    }
  });

const boton = (wrapper) => wrapper.find("button.deasy-nav-action");

describe("SHeader — el boton de la barra lateral", () => {
  it("dice si la barra esta abierta", () => {
    expect(boton(montar({ menuOpen: true })).attributes("aria-expanded")).toBe("true");
    expect(boton(montar({ menuOpen: false })).attributes("aria-expanded")).toBe("false");
  });

  it("su nombre accesible NO cambia con el estado: eso lo dice `aria-expanded`", () => {
    const abierto = boton(montar({ menuOpen: true })).attributes("aria-label");
    const cerrado = boton(montar({ menuOpen: false })).attributes("aria-label");
    expect(abierto).toBe(cerrado);
    expect(abierto).toBeTruthy();
  });

  it("solo existe en movil: en escritorio (`xl`) se oculta (F33.P3.T15)", () => {
    expect(boton(montar({ menuOpen: true })).classes()).toContain("xl:hidden");
  });

  it("pulsarlo pide alternar el menu, no navegar", async () => {
    const wrapper = montar({ menuOpen: false });
    await boton(wrapper).trigger("click");
    expect(wrapper.emitted("onclick")).toEqual([["User"]]);
  });
});

describe("SHeader — el logo no es el boton", () => {
  it("el logo es un enlace a /home y el boton no navega", () => {
    const wrapper = montar({ menuOpen: false });
    const logo = wrapper.find('[aria-label="Ir al inicio"]');

    expect(logo.exists()).toBe(true);
    expect(logo.attributes("href")).toBe("/home");
    expect(boton(wrapper).attributes("href")).toBeUndefined();
  });
});

/**
 * LA CELDA DE MARCA YA NO SIGUE A LA BARRA LATERAL (2026-11-27). Lo hacía mientras la barra superior
 * iba de borde a borde: el logo se centraba sobre la columna de la barra lateral, y estas pruebas
 * fijaban que su ancho la siguiera en los dos estados. La barra superior es ahora una tarjeta
 * flotante, separada de los bordes, así que no hay canto con el que alinearse: la marca es el logo
 * con su nombre, pegada a la izquierda, y mide lo mismo con la barra lateral abierta que plegada.
 */
describe("SHeader — la marca", () => {
  const celda = (wrapper) => wrapper.find(".deasy-header-marca");

  it("no cambia de ancho con el estado de la barra lateral", () => {
    for (const menuOpen of [true, false]) {
      const anchos = celda(montar({ menuOpen })).classes().filter((c) => c.includes("w-"));
      expect(anchos).toEqual([]);
    }
  });

  it("el logo vive DENTRO de la celda, no suelto en el header", () => {
    expect(celda(montar({ menuOpen: true })).find('[aria-label="Ir al inicio"]').exists()).toBe(true);
  });

  /* Desde el 2026-12-01 la marca ya lleva escrito «Deasy»: un nombre suelto al lado lo repetiría. */
  it("no repite el nombre junto a la marca", () => {
    expect(celda(montar({ menuOpen: true })).find(".deasy-header-marca__nombre").exists()).toBe(false);
  });
});
