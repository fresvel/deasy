// EL ASISTENTE NO SE CIERRA SI LA ACTIVACIÓN FALLÓ, Y DICE POR QUÉ (2026-12-08).
//
// Abierto desde la tabla de configuraciones, «Sí, activar» pasaba por el guardado del editor de
// registros: el 400 del servidor se escribía en un modal cerrado y el asistente se cerraba igual.
import { describe, it, expect, vi } from "vitest";
import { ref } from "vue";
import { useActivarDesdeElAsistente } from "./useActivarDesdeElAsistente.js";

const montar = (update) => {
  const piezas = {
    definicion: ref({ id: "4", status: "draft", definition_version: "1.0.1" }),
    comprobando: ref(false),
    errorDelAsistente: ref("previo"),
    adminSqlService: { update },
    showFeedbackToast: vi.fn(),
    alActivar: vi.fn(async () => {})
  };
  return { ...piezas, ...useActivarDesdeElAsistente(piezas) };
};

describe("useActivarDesdeElAsistente", () => {
  it("manda sólo el estado: activar no reenvía el formulario del editor", async () => {
    const h = montar(vi.fn(async () => ({ data: {} })));
    await h.activar();
    expect(h.adminSqlService.update).toHaveBeenCalledWith("process_definition_versions", { id: 4 }, { status: "active" });
  });

  it("si el servidor rechaza, lo dice en el asistente y en un toast, y no lo cierra", async () => {
    const rechazo = "No se puede activar: la plantilla \"Acta\" está enlazada con recorrido libre y declara pasos de entrega o de firma. Quita los pasos o cambia el recorrido a fijo.";
    const h = montar(vi.fn(async () => { throw { response: { data: { message: rechazo } } }; }));
    await expect(h.activar()).resolves.toBe(false);
    expect(h.errorDelAsistente.value).toBe(rechazo);
    expect(h.showFeedbackToast).toHaveBeenCalledWith({ kind: "error", title: "No se pudo activar", message: rechazo });
    expect(h.alActivar).not.toHaveBeenCalled();
    expect(h.definicion.value.status).toBe("draft");
    expect(h.comprobando.value).toBe(false);
  });

  it("sin mensaje del servidor dice uno propio", async () => {
    const h = montar(vi.fn(async () => { throw new Error("red"); }));
    await h.activar();
    expect(h.errorDelAsistente.value).toBe("No se pudo activar la configuración.");
  });

  it("si activa, limpia el aviso, marca la versión como activa y entonces cierra", async () => {
    const h = montar(vi.fn(async () => ({ data: { __notice: "Se retiró la v1.0.0." } })));
    await expect(h.activar()).resolves.toBe(true);
    expect(h.errorDelAsistente.value).toBe("");
    expect(h.definicion.value.status).toBe("active");
    expect(h.showFeedbackToast).toHaveBeenCalledWith({ kind: "success", title: "Configuración activada", message: "Se retiró la v1.0.0.", duration: 6200 });
    expect(h.alActivar).toHaveBeenCalledTimes(1);
  });

  it("sin versión no hace nada", async () => {
    const h = montar(vi.fn());
    h.definicion.value = null;
    await expect(h.activar()).resolves.toBe(false);
    expect(h.adminSqlService.update).not.toHaveBeenCalled();
  });
});
