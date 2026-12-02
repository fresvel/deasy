// @vitest-environment jsdom

/**
 * PerfilView como LAYOUT del dossier.
 *
 * Este fichero congelaba antes lo contrario: que los 7 ficheros perfil/views/*View.vue NO eran rutas,
 * sino pestanas que una cadena de v-if elegia comparando un string en espanol CON TILDE. Se escribio
 * como red para la fase 3.4, y la 3.4 lo rompio entero --que era la senal de exito--. Reescrito: ahora
 * describe el layout, y el contrato de URLs vive donde le toca, en core/router/index.test.js.
 *
 * Lo que se probaba antes y ya no hace falta probar, porque no puede pasar:
 * - "una etiqueta que no casa es un no-op silencioso": no hay etiquetas; hay nombres de ruta y
 *   vue-router avisa.
 * - "el estado de la seccion no sobrevive al cambio de pestana": sigue sin sobrevivir (el <router-view>
 *   tambien remonta), pero ya no es un accidente del v-if: es como funcionan las rutas.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import { mount } from "@vue/test-utils";
import { createRouter, createMemoryHistory } from "vue-router";
import { PROFILE_SECTIONS } from "@/modules/perfil/profileSections.js";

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

const stub = (name) => ({ name, render: () => null });

// El doble del shell apunta qué ranuras le rellena la vista: desde F33.P3.T4 ninguna rellena el aside.
const ranurasDelShell = [];
vi.mock("@/layouts/workspace/AppWorkspaceShell.vue", () => ({
  default: {
    name: "AppWorkspaceShell",
    setup: (_props, { slots }) => () => {
      ranurasDelShell.splice(0, ranurasDelShell.length, ...Object.keys(slots));
      return [slots.header?.(), slots.default?.()];
    }
  }
}));
// Ni `create` ni `interceptors` los usa la vista: los usa `core/services/httpClient`, que ahora fabrica
// su propia instancia con `axios.create()` y le engancha el interceptor al CARGAR el modulo. La vista
// entra en ese grafo por partida doble (su propio import y el de `userPhotoService`). Si el doble no
// trae las dos cosas, la suite muere al importar PerfilView.vue sin ejecutar un solo caso: *Failed
// Suite* con 0 tests, que no es un cero, es un fallo (§6 regla 11 del plan de calidad).
const interceptorStub = () => ({ use: vi.fn(), eject: vi.fn() });
const httpClientStub = {
  get: vi.fn().mockResolvedValue({ data: {} }),
  put: vi.fn().mockResolvedValue({ data: {} }),
  interceptors: { request: interceptorStub(), response: interceptorStub() }
};
vi.mock("axios", () => ({
  default: { ...httpClientStub, create: () => httpClientStub }
}));

const { default: PerfilView } = await import("./PerfilView.vue");

/** Router de memoria con las mismas hijas que el real, pero con secciones stubeadas. */
const crearRouter = () =>
  createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/home", name: "home", component: stub("HomeView") },
      { path: "/home/firmas", name: "home-signatures", component: stub("SignatureCenterView") },
      {
        path: "/perfil",
        component: PerfilView,
        children: [
          { path: "", name: "perfil", component: stub("ProfileHomePanel") },
          ...PROFILE_SECTIONS.map((s) => ({
            path: s.slug,
            name: s.name,
            component: stub(`${s.slug}-section`)
          }))
        ]
      }
    ]
  });

const montarEn = async (path) => {
  const router = crearRouter();
  router.push(path);
  await router.isReady();
  const wrapper = mount({ template: "<router-view />" }, { global: { plugins: [router] } });
  await new Promise((r) => setTimeout(r, 0));
  return { wrapper, router };
};

beforeEach(() => {
  storage.clear();
  localStorage.setItem("user", JSON.stringify({ id: 1, cedula: "0987654321", first_name: "Gestor" }));
});

/* EL ASIDE YA NO ES DE ESTA VISTA (F33.P3.T4, D-26). Aquí se probaba el grupo «Dossier profesional»
 * que PerfilView pasaba al shell: Inicio y las secciones, sus URLs, sus contadores y cuál estaba activa.
 * Ese menú es ahora el grupo «Mi perfil» de la navegación común y sus pruebas viven con ella
 * (`layouts/menus/navegacion.test.js`: destinos, entrada activa por ruta y por ancla). Aquí queda que
 * la vista no lo rellena, y que el chat tampoco es suyo (F32.P5.T8). */
describe("el armazón es del shell", () => {
  it("la vista sólo rellena la cabecera y el contenido: ni aside ni chat", async () => {
    const { wrapper } = await montarEn("/perfil");
    expect(ranurasDelShell.sort()).toEqual(["default", "header"]);
    expect(wrapper.findComponent({ name: "WorkspaceChatLauncher" }).exists()).toBe(false);
  });
});

describe("la URL manda", () => {
  it("monta la seccion de la URL, y solo esa", async () => {
    const { wrapper } = await montarEn("/perfil/experiencia");
    expect(wrapper.findComponent({ name: "experiencia-section" }).exists()).toBe(true);
    expect(wrapper.findComponent({ name: "formacion-section" }).exists()).toBe(false);
    expect(wrapper.findComponent({ name: "ProfileHomePanel" }).exists()).toBe(false);
  });

  it("deep-link: entrar directo en una seccion la monta, sin pasar por Inicio", async () => {
    // Lo que antes era imposible: /perfil siempre abria en Inicio y F5 te devolvia ahi.
    const { wrapper } = await montarEn("/perfil/investigacion");
    expect(wrapper.findComponent({ name: "investigacion-section" }).exists()).toBe(true);
  });
});

describe("cabecera", () => {
  /* ⚠️ ESTE BLOQUE CAMBIO DE SENTIDO EL 2026-08-16, y lo cazo el propio test — que es justo para
   * lo que estaba.
   *
   * `AppContextHeader` dejo de pintar su subtitulo por decision del dueño, y al medirlo resulto
   * ser un DUPLICADO: en `/admin` la barra repetia palabra por palabra el subtitulo del hero que
   * hay tres centimetros mas abajo, y en `/home` la carrera que el propio menu lateral ya nombra.
   * La prop sigue existiendo y las cuatro vistas la siguen pasando; lo que se fue es el `<div>`
   * que la pintaba.
   *
   * Asi que la pareja «con subtitulo / sin subtitulo» ya no puede afirmarse. Lo que SI sigue
   * teniendo sentido —y era lo que de verdad se vigilaba— es que el TITULO cambia segun donde
   * estes: generico en la portada del dossier y el nombre de la seccion dentro. Eso se conserva
   * entero, y los dos casos pasan a afirmar que el subtitulo NO se pinta, que es la garantia
   * nueva y la que se romperia si alguien lo devolviera sin querer. */
  it("en Inicio, titulo generico y sin subtitulo", async () => {
    const { wrapper } = await montarEn("/perfil");
    expect(wrapper.find(".deasy-context-header__title").text()).toBe("Dossier profesional");
    expect(wrapper.find(".deasy-context-header__subtitle").exists()).toBe(false);
  });

  it("en una seccion, su nombre y sin subtitulo", async () => {
    const { wrapper } = await montarEn("/perfil/capacitacion");
    expect(wrapper.find(".deasy-context-header__title").text()).toBe("Capacitación");
    expect(wrapper.find(".deasy-context-header__subtitle").exists()).toBe(false);
  });
});

describe("navegacion", () => {
  it("cambiar la URL cambia lo que se monta", async () => {
    const { wrapper, router } = await montarEn("/perfil");
    await router.push("/perfil/referencias");
    await new Promise((r) => setTimeout(r, 0));
    expect(wrapper.findComponent({ name: "referencias-section" }).exists()).toBe(true);
    expect(wrapper.findComponent({ name: "ProfileHomePanel" }).exists()).toBe(false);
  });

  it("se puede volver a Inicio desde una seccion", async () => {
    const { wrapper, router } = await montarEn("/perfil/formacion");
    await router.push({ name: "perfil" });
    await new Promise((r) => setTimeout(r, 0));
    expect(wrapper.findComponent({ name: "ProfileHomePanel" }).exists()).toBe(true);
  });
});
