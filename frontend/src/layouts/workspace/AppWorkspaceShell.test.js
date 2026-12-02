// @vitest-environment jsdom

/**
 * EL SHELL MONTA EL ASIDE, EL CHAT, LA FIRMA Y LAS NOTIFICACIONES ÉL MISMO (F33.P3.T4 y F32.P5.T8).
 * Lo que se fija: qué grupos pinta y cuál abre según la pantalla; que el chat depende de `chat.leer`;
 * que la firma y la campana no necesitan a la vista; y que la barra ya no lleva menú (F33.P3.T6).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { mount, flushPromises } from "@vue/test-utils";
import { createMemoryHistory, createRouter } from "vue-router";

const storage = new Map();
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: {
    getItem: (k) => (storage.has(k) ? storage.get(k) : null),
    setItem: (k, v) => storage.set(k, String(v)),
    removeItem: (k) => storage.delete(k),
    clear: () => storage.clear()
  }
});

const stub = (name, props = []) => ({ name, props, render: () => null });
vi.mock("@/shared/components/widgets/WorkspaceChatLauncher.vue", () => ({ default: stub("WorkspaceChatLauncher", ["currentPersonId"]) }));
vi.mock("@/shared/components/widgets/AppUserMenu.vue", () => ({ default: stub("AppUserMenu") }));
vi.mock("@/shared/components/widgets/UserProfile.vue", () => ({ default: stub("UserProfile") }));
vi.mock("@/layouts/core/SNotify.vue", () => ({ default: stub("SNotify", ["show"]) }));

const TABLAS = [
  { table: "processes", category: "Procesos", resource: "procesos" },
  { table: "persons", category: "Personas", resource: "personas" }
];
const mockCatalogo = vi.fn();
vi.mock("@/modules/admin/gruposDeGestion.js", async (original) => ({
  ...(await original()),
  cargarCatalogoDeTablas: (...args) => mockCatalogo(...args)
}));

const { PROFILE_SECTIONS } = await import("@/modules/perfil/profileSections.js");
const { default: AppWorkspaceShell } = await import("./AppWorkspaceShell.vue");
const { registrarRecursosDeTablas } = await import("@/core/utils/accessControl.js");

const vacio = { template: "<div />" };
const crearRouter = () => createRouter({
  history: createMemoryHistory(),
  routes: [
    ...["home", "home-documents", "home-signatures", "perfil", "admin", "process-management"].map((name) => ({
      path: name === "home" ? "/home" : `/${name}/:section?`, name, component: vacio
    })),
    ...PROFILE_SECTIONS.map((s) => ({ path: `/perfil-x/${s.slug}`, name: s.name, component: vacio }))
  ]
});

const PROPIOS = ["mi_cuenta.leer", "mi_dossier.leer", "mis_tareas.leer", "mis_documentos.leer", "firmas.leer", "firmas.firmar", "firmas.pedir", "chat.leer"];
const conUsuario = (permissions, extra = {}) =>
  storage.set("user", JSON.stringify({ id: 7, access: { permissions, ...extra } }));

const montarEn = async (path, attrs = {}) => {
  const router = crearRouter();
  router.push(path);
  await router.isReady();
  const wrapper = mount(AppWorkspaceShell, { attrs, global: { plugins: [router] } });
  await flushPromises();
  return { wrapper, router };
};

const grupos = (wrapper) =>
  wrapper.findAll(".deasy-nav-section").map((s) => {
    const arbol = s.find(".deasy-nav-tree");
    return `${s.find(".deasy-nav-group-title").text()}${arbol.attributes("style")?.includes("none") ? "" : " (abierto)"}`;
  });

beforeEach(() => {
  storage.clear();
  mockCatalogo.mockReset();
  mockCatalogo.mockResolvedValue(TABLAS);
  registrarRecursosDeTablas(TABLAS);
});

describe("el aside", () => {
  it("el de un usuario: sus dos grupos, con el de la pantalla abierto (Firmas está en Mi espacio)", async () => {
    conUsuario(PROPIOS);
    const { wrapper } = await montarEn("/home-signatures");
    expect(grupos(wrapper)).toEqual(["Mi espacio (abierto)", "Mi perfil"]);
    expect(wrapper.find(".deasy-nav-item--active").text()).toBe("Firmas");
    expect(mockCatalogo).not.toHaveBeenCalled();
  });

  it("el usuario puede abrir otro grupo sin cerrar el suyo", async () => {
    conUsuario(PROPIOS);
    const { wrapper } = await montarEn("/home");
    await wrapper.findAll(".deasy-nav-group-title")[1].trigger("click");
    expect(grupos(wrapper)).toEqual(["Mi espacio (abierto)", "Mi perfil (abierto)"]);
  });

  it("quien gestiona pide el catálogo y ve sus grupos de gestión", async () => {
    conUsuario(PROPIOS, { isAdmin: true });
    const { wrapper } = await montarEn("/admin/usuarios");
    expect(mockCatalogo).toHaveBeenCalledTimes(1);
    // El Administrador gestiona todo desde /admin (F33.P3.T9): no lleva «Gestión de procesos».
    expect(grupos(wrapper)).toEqual(["Mi espacio", "Mi perfil", "Gestión del sistema (abierto)"]);
    expect(wrapper.find(".deasy-nav-item--active").text()).toBe("Usuarios");
  });

  it("quien gestiona procesos sin administrar el sistema ve «Gestión de procesos», abierto en /procesos", async () => {
    conUsuario([...PROPIOS, "procesos.crear"]);
    const { wrapper } = await montarEn("/process-management/procesos");
    expect(grupos(wrapper)).toEqual(["Mi espacio", "Mi perfil", "Gestión de procesos (abierto)"]);
    expect(wrapper.find(".deasy-nav-item--active").text()).toBe("Procesos");
  });
});

describe("el cableado que era de las vistas (F32.P5.T8)", () => {
  it("el chat, sólo con `chat.leer`, y con la persona de la sesión", async () => {
    conUsuario(PROPIOS);
    const conChat = (await montarEn("/home")).wrapper.findComponent({ name: "WorkspaceChatLauncher" });
    expect(conChat.exists()).toBe(true);
    expect(conChat.props("currentPersonId")).toBe(7);
    conUsuario(PROPIOS.filter((p) => p !== "chat.leer"));
    expect((await montarEn("/home")).wrapper.findComponent({ name: "WorkspaceChatLauncher" }).exists()).toBe(false);
  });

  it("la firma de la barra lleva al centro de firmas", async () => {
    conUsuario(PROPIOS);
    const { wrapper, router } = await montarEn("/home");
    await wrapper.find('button[aria-label="Firmas"]').trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.name).toBe("home-signatures");
  });

  it("la campana abre y cierra las notificaciones", async () => {
    conUsuario(PROPIOS);
    const { wrapper } = await montarEn("/home");
    const notif = () => wrapper.findComponent({ name: "SNotify" }).props("show");
    expect(notif()).toBe(false);
    await wrapper.find('button[aria-label="Notificaciones"]').trigger("click");
    expect(notif()).toBe(true);
  });

  it("la barra no lleva menú: sólo logo, botón del aside, Firmas, notificaciones y la cuenta (F33.P3.T6)", async () => {
    conUsuario(PROPIOS);
    const { wrapper } = await montarEn("/home");
    const barra = wrapper.find("header");
    expect(barra.find("nav").exists()).toBe(false);
    expect(barra.findAll("button").map((b) => b.attributes("aria-label"))).toEqual(["Menu lateral", "Firmas", "Notificaciones"]);
    expect(barra.findAll("a").length).toBe(1);
  });

  it("en escritorio el botón del aside se oculta y el aside está abierto (F33.P3.T15)", async () => {
    conUsuario(PROPIOS);
    Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: 1905 });
    const { wrapper } = await montarEn("/home");
    expect(wrapper.find('header button[aria-label="Menu lateral"]').classes()).toContain("xl:hidden");
    expect(wrapper.findComponent({ name: "AppWorkspaceSidebar" }).props("show")).toBe(true);
    document.body.click();
    await flushPromises();
    expect(wrapper.findComponent({ name: "AppWorkspaceSidebar" }).props("show")).toBe(true);
  });

  it("en móvil el botón abre el aside y el velo lo cierra", async () => {
    conUsuario(PROPIOS);
    Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: 390 });
    const { wrapper } = await montarEn("/home");
    const aside = () => wrapper.findComponent({ name: "AppWorkspaceSidebar" }).props("show");
    expect(aside()).toBe(false);
    await wrapper.find('header button[aria-label="Menu lateral"]').trigger("click");
    expect(aside()).toBe(true);
    await wrapper.find('div[aria-hidden="true"].fixed').trigger("click");
    expect(aside()).toBe(false);
  });

  it("sin `firmas.leer`, la barra no lleva el acceso a Firmas", async () => {
    conUsuario(PROPIOS.filter((p) => !p.startsWith("firmas.")));
    const { wrapper } = await montarEn("/home");
    expect(wrapper.find('header button[aria-label="Firmas"]').exists()).toBe(false);
  });
});
