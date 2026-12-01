// @vitest-environment jsdom

import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/core/services/httpClient", () => ({ default: { get: vi.fn() } }));
vi.mock("@/core/services/userPhotoService.js", () => ({
  DEFAULT_USER_PHOTO: "/images/avatar.png",
  invalidateUserPhoto: vi.fn(),
  resolveUserPhotoUrl: vi.fn()
}));

const axios = (await import("@/core/services/httpClient")).default;
const photoService = await import("@/core/services/userPhotoService.js");
const { fullNameOf, signatureMarkerOf, useCurrentUser } = await import("./useCurrentUser.js");

// El `localStorage` de jsdom choca con el experimental de Node en este contenedor: se usa uno de mentira,
// el mismo para `window` (getStoredUser) y `globalThis` (storeUser), que en jsdom son el mismo objeto.
const memoria = new Map();
vi.stubGlobal("localStorage", {
  getItem: (k) => (memoria.has(k) ? memoria.get(k) : null),
  setItem: (k, v) => memoria.set(k, String(v)),
  removeItem: (k) => memoria.delete(k),
  clear: () => memoria.clear()
});

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
const guardar = (user) => localStorage.setItem("user", JSON.stringify(user));
const guardado = () => JSON.parse(localStorage.getItem("user"));

describe("fullNameOf", () => {
  it("une nombre y apellido", () => {
    expect(fullNameOf({ first_name: "Ana", last_name: "Paz" })).toBe("Ana Paz");
  });
  it("cae al fallback sin usuario o con los dos vacios", () => {
    expect(fullNameOf(null)).toBe("Usuario");
    expect(fullNameOf({ first_name: " ", last_name: "" }, "Administrador")).toBe("Administrador");
  });
});

describe("signatureMarkerOf", () => {
  it("prefiere el marcador que trae el backend", () => {
    expect(signatureMarkerOf({ signatureMarker: "!-X-!", signatureToken: "Y" })).toBe("!-X-!");
  });
  it("lo arma con signatureToken, y si no con token", () => {
    expect(signatureMarkerOf({ signatureToken: "FIRMAdemo1" })).toBe("!-FIRMAdemo1-!");
    expect(signatureMarkerOf({ token: "abc" })).toBe("!-abc-!");
  });
  it("vacio si no hay nada", () => {
    expect(signatureMarkerOf(null)).toBe("");
  });
});

describe("useCurrentUser", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    photoService.resolveUserPhotoUrl.mockImplementation(async (user) =>
      user?.photoUrl ? `blob:foto-de-${user.id}` : "/images/avatar.png"
    );
  });

  it("lee el usuario guardado al crearse, sin esperar a onMounted", () => {
    guardar({ id: 7, first_name: "Ana", last_name: "Paz" });
    const { currentUser, currentUserId, userFullName } = useCurrentUser();
    expect(currentUser.value.first_name).toBe("Ana");
    expect(currentUserId.value).toBe(7);
    expect(userFullName.value).toBe("Ana Paz");
  });

  it("el id cae a `_id`, el del objeto del login", () => {
    guardar({ _id: 9 });
    expect(useCurrentUser().currentUserId.value).toBe(9);
  });

  it("resuelve la FOTO REAL si el usuario tiene una: el defecto de /admin y /procesos", async () => {
    guardar({ id: 1, first_name: "Administrador", photoUrl: "personas/1/foto.png" });
    const { userPhoto } = useCurrentUser({ fallbackName: "Administrador" });
    expect(userPhoto.value).toBe("/images/avatar.png");
    await flush();
    expect(photoService.resolveUserPhotoUrl).toHaveBeenCalledWith(expect.objectContaining({ id: 1 }));
    expect(userPhoto.value).toBe("blob:foto-de-1");
  });

  it("sin foto, o sin usuario, queda el avatar por defecto", async () => {
    guardar({ id: 2 });
    const conUsuario = useCurrentUser();
    localStorage.clear();
    const sinUsuario = useCurrentUser();
    await flush();
    expect(conUsuario.userPhoto.value).toBe("/images/avatar.png");
    expect(sinUsuario.userPhoto.value).toBe("/images/avatar.png");
    expect(sinUsuario.userFullName.value).toBe("Usuario");
  });

  it("un `user` corrupto en localStorage degrada a sin usuario", () => {
    localStorage.setItem("user", "{no es json");
    expect(useCurrentUser().currentUser.value).toBeNull();
  });

  it("refresh mezcla /users/me con lo guardado y lo guarda sin datos personales", async () => {
    guardar({ id: 3, first_name: "Viejo", roles: ["Usuario"] });
    axios.get.mockResolvedValue({
      data: { user: { id: 3, first_name: "Nuevo", photoUrl: "p.png", datos_personales: { genero: "x" } } }
    });
    const { refresh, currentUser, userPhoto } = useCurrentUser();
    await refresh();
    expect(currentUser.value).toMatchObject({ first_name: "Nuevo", roles: ["Usuario"] });
    expect(guardado().datos_personales).toBeUndefined();
    expect(guardado().first_name).toBe("Nuevo");
    expect(userPhoto.value).toBe("blob:foto-de-3");
  });

  it("refresh que falla no rompe ni cambia el usuario", async () => {
    guardar({ id: 4, first_name: "Igual" });
    axios.get.mockRejectedValue(new Error("caido"));
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const { refresh, currentUser } = useCurrentUser();
    await refresh();
    expect(currentUser.value.first_name).toBe("Igual");
    spy.mockRestore();
  });

  it("replacePhoto invalida la cacheada, guarda la referencia y resuelve la nueva: /perfil la sigue reflejando", async () => {
    guardar({ id: 5 });
    const { replacePhoto, userPhoto } = useCurrentUser();
    await replacePhoto("personas/5/nueva.png");
    expect(photoService.invalidateUserPhoto).toHaveBeenCalledWith(5);
    expect(guardado().photoUrl).toBe("personas/5/nueva.png");
    expect(userPhoto.value).toBe("blob:foto-de-5");
    // La siguiente vista que se monte lee la foto nueva de localStorage.
    const otraVista = useCurrentUser();
    await flush();
    expect(otraVista.userPhoto.value).toBe("blob:foto-de-5");
  });

  it("cada vista recibe su propio estado", () => {
    guardar({ id: 6 });
    const a = useCurrentUser();
    const b = useCurrentUser();
    a.currentUser.value = null;
    expect(b.currentUser.value).not.toBeNull();
  });
});
