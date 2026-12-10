import { describe, expect, it } from "vitest";
import { personAssignmentsAdminService as servicio } from "./PersonAssignmentsAdminService.js";

// El puesto principal (D-59): lo marca Talento Humano en la ocupación. Una ocupación cerrada no es
// principal; la base lo impone, y la pantalla no lo pide.
describe("buildCargoPayload · principal", () => {
  const base = { position_id: "7", start_date: "2026-01-01", end_date: "", is_current: "1" };

  it("lleva la marca cuando la ocupación está vigente", () => {
    expect(servicio.buildCargoPayload(3, { ...base, principal: "1" }).payload.principal).toBe(1);
  });

  it("no la lleva si no se marca", () => {
    expect(servicio.buildCargoPayload(3, { ...base, principal: "0" }).payload.principal).toBe(0);
  });

  it("no la pide para una ocupación cerrada", () => {
    expect(servicio.buildCargoPayload(3, { ...base, is_current: "0", principal: "1" }).payload.principal).toBe(0);
  });

  it("el formulario nuevo nace sin marca: la primera ocupación la recibe de la base", () => {
    expect(servicio.createCargoForm().principal).toBe("0");
  });
});
