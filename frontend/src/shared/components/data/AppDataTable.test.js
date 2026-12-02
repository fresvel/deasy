// @vitest-environment jsdom
// (el entorno por defecto de este repo es `node`; montar un componente necesita DOM)

import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";

import AppDataTable from "./AppDataTable.vue";

/* F32.P5.T12 (2026-12-01): dos defectos de la tabla compartida que se vieron en pantalla.
   - Un rótulo vacío caía al `name` (`label || name`): la cabecera decía «sera» en el dossier y
     «select» en «Turnos por firmar».
   - El vacío era un `<p class="my-3">` suelto, sin la bandeja de `AppEmpty`.
   Se afirma sobre la ESTRUCTURA (clases de `AppEmpty`, texto de cabecera), no sobre colores. */

const montar = (props = {}) =>
  mount(AppDataTable, { props: { rowKey: (r) => r.id, ...props } });

describe("AppDataTable", () => {
  it("respeta un rótulo vacío: la cabecera no enseña el name", () => {
    const w = montar({ fields: [{ name: "sera", label: "" }, { name: "titulo", label: "TÍTULO" }] });
    const ths = w.findAll("thead th");
    expect(ths[0].text()).toBe("");
    expect(ths[1].text()).toBe("TÍTULO");
  });

  it("sin `label` declarado sigue cayendo al name", () => {
    const w = montar({ fields: [{ name: "codigo" }] });
    expect(w.find("thead th").text()).toBe("codigo");
  });

  it("un rótulo vacío con `srLabel` se anuncia sin verse", () => {
    const w = montar({ fields: [{ name: "select", label: "", srLabel: "Selección" }] });
    const oculto = w.find("thead th .sr-only");
    expect(oculto.exists()).toBe(true);
    expect(oculto.text()).toBe("Selección");
  });

  it("sin filas pinta AppEmpty con su ilustración y el texto pedido", () => {
    const w = montar({ fields: [{ name: "a", label: "A" }], emptyText: "No hay registros." });
    const vacio = w.find("tbody .deasy-empty");
    expect(vacio.exists()).toBe(true);
    expect(vacio.find(".deasy-empty__imagen").exists()).toBe(true);
    expect(vacio.text()).toContain("No hay registros.");
    expect(w.find("tbody p.my-3").exists()).toBe(false);
  });
});
