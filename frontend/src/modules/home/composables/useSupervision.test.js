import { describe, it, expect, vi, beforeEach } from "vitest";

const get = vi.fn();
vi.mock("@/core/services/httpClient", () => ({ default: { get: (...args) => get(...args) } }));
vi.mock("@/core/config/apiConfig", () => ({ API_ROUTES: { TAREA_SUPERVISED_STUCK: "/supervision" } }));

import { useSupervision } from "./useSupervision.js";

describe("useSupervision · la pestaña «Atascados» del centro documental", () => {
  beforeEach(() => get.mockReset());

  it("dice si la persona supervisa y cuántos atascados hay, con una sola petición", async () => {
    get.mockResolvedValue({ data: { is_supervisor: true, items: [{ id: 1 }, { id: 2 }], staff: [{ person_id: 3 }] } });
    const s = useSupervision();
    await s.load();
    expect(get).toHaveBeenCalledTimes(1);
    expect(s.isSupervisor.value).toBe(true);
    expect(s.items.value).toHaveLength(2);
    expect(s.staff.value).toHaveLength(1);
  });

  it("quien no encabeza ninguna unidad no tiene pestaña", async () => {
    get.mockResolvedValue({ data: { is_supervisor: false, items: [], staff: [] } });
    const s = useSupervision();
    await s.load();
    expect(s.isSupervisor.value).toBe(false);
  });

});
