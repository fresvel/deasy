// @vitest-environment jsdom

/**
 * El buscador mínimo de personas (F33.P2.T5): busca por la ruta de firmas, no por el directorio,
 * pinta sólo lo que la ruta devuelve y emite la persona elegida.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";

const get = vi.fn();
vi.mock("@/core/services/httpClient", () => ({ default: { get: (...args) => get(...args) } }));

import AppBuscadorDePersona from "./AppBuscadorDePersona.vue";
import { API_ROUTES } from "@/core/config/apiConfig";

const ANA = { id: 8, first_name: "Ana", last_name: "Pérez", email: "ana@x.ec", cargo_name: "Docente", unit_name: "EHIC" };

describe("AppBuscadorDePersona", () => {
  beforeEach(() => { vi.useFakeTimers(); get.mockReset(); });
  afterEach(() => { vi.useRealTimers(); });

  const teclear = async (wrapper, texto) => {
    await wrapper.find("input").setValue(texto);
    vi.advanceTimersByTime(300);
    await flushPromises();
  };

  it("busca por /sign/signer-candidates y emite la persona elegida", async () => {
    get.mockResolvedValue({ data: [ANA] });
    const wrapper = mount(AppBuscadorDePersona, { props: { id: "p1", modelValue: null } });
    await teclear(wrapper, "an");

    expect(get).toHaveBeenCalledWith(API_ROUTES.SIGN_SIGNER_CANDIDATES, { params: { search: "an" } });
    expect(API_ROUTES.SIGN_SIGNER_CANDIDATES).toMatch(/\/sign\/signer-candidates$/);
    const boton = wrapper.find("button");
    expect(boton.text()).toContain("Ana Pérez");
    expect(boton.text()).toContain("ana@x.ec · Docente · EHIC");

    await boton.trigger("click");
    expect(wrapper.emitted("elegida")[0][0]).toEqual({ id: 8, name: "Ana Pérez" });
    expect(wrapper.emitted("update:modelValue").at(-1)).toEqual([8]);
    expect(wrapper.find("input").element.value).toBe("Ana Pérez");
  });

  it("teclear sobre una persona elegida la suelta, y sin resultados lo dice", async () => {
    get.mockResolvedValue({ data: [] });
    const wrapper = mount(AppBuscadorDePersona, { props: { id: "p1", modelValue: 8, nombre: "Ana Pérez" } });
    expect(wrapper.find("input").element.value).toBe("Ana Pérez");
    await teclear(wrapper, "a");

    expect(wrapper.emitted("update:modelValue")[0]).toEqual([null]);
    expect(wrapper.text()).toContain("al menos dos letras");
  });
});
