// @vitest-environment jsdom

/**
 * EL MENÚ DEL ASIDE (F32.P5.T3). Sustituyó a cuatro asides hechos a mano prometiendo el MISMO
 * marcado nodo a nodo, así que lo que se fija aquí es la anatomía de cada forma que traían, más
 * los dos contratos de acción: una entrada con `to` es un enlace y no emite; una sin `to` es un
 * botón que emite `select` con la entrada entera (lo que no pinta, como el hash, viaja con ella).
 */
import { describe, expect, it } from "vitest";
import { mount } from "@vue/test-utils";
import { createMemoryHistory, createRouter } from "vue-router";
import AppNavGroups from "./AppNavGroups.vue";

const Icono = { template: "<svg />" };

const router = createRouter({
  history: createMemoryHistory(),
  routes: [
    { path: "/", name: "raiz", component: { template: "<div />" } },
    { path: "/perfil", name: "perfil", component: { template: "<div />" } }
  ]
});

const montar = (props) => mount(AppNavGroups, { props, global: { plugins: [router] } });

const suelto = (items) => [{ key: "g", items }];

describe("AppNavGroups", () => {
  it("marco «grupo»: raíz, nivel mt-2, shell y una sección por grupo", () => {
    const w = montar({ groups: [{ key: "a", items: [] }, { key: "b", items: [] }] });
    const raiz = w.element;
    expect(raiz.className).toBe("deasy-nav-group scroll-mt-24");
    expect(raiz.firstElementChild.className).toBe("deasy-nav-group mt-2");
    const shell = raiz.firstElementChild.firstElementChild;
    expect(shell.className).toBe("deasy-nav-shell");
    expect(shell.querySelectorAll(":scope > .deasy-nav-section")).toHaveLength(2);
  });

  it("los atributos que no son props caen en la raíz (el `id` de /home)", () => {
    expect(montar({ id: "procesos", groups: [] }).element.id).toBe("procesos");
  });

  it("marco «desplazable»: el shell cuelga directamente de la raíz, sin nivel intermedio", () => {
    const w = montar({ marco: "desplazable", groups: [] });
    expect(w.element.className).toContain("overflow-y-auto");
    expect(w.element.firstElementChild.className).toBe("deasy-nav-shell");
  });

  it("mientras carga o con error, el aviso ocupa el sitio del menú", () => {
    expect(montar({ cargando: true, groups: suelto([]) }).text()).toBe("Cargando menú...");
    const w = montar({ error: "No se pudo", groups: suelto([]) });
    expect(w.find(".deasy-nav-feedback").text()).toBe("No se pudo");
    expect(w.find(".deasy-nav-shell").exists()).toBe(false);
  });

  it("una entrada sin ruta es un botón que emite `select` con la entrada entera", async () => {
    const entrada = { key: "x", label: "Solicitar", icon: Icono, hash: "#h", title: "Solicitar", active: true };
    const w = montar({ groups: suelto([entrada]) });
    const boton = w.get("button.deasy-nav-item");
    expect(boton.attributes("type")).toBe("button");
    expect(boton.attributes("title")).toBe("Solicitar");
    expect(boton.classes()).toContain("deasy-nav-item--active");
    expect(boton.get(".deasy-nav-item__icon svg").classes()).toEqual(["h-4.5", "w-4.5", "shrink-0"]);
    expect(boton.get(".deasy-nav-item__label").text()).toBe("Solicitar");
    await boton.trigger("click");
    expect(w.emitted("select")[0][0]).toMatchObject({ key: "x", hash: "#h" });
  });

  it("una entrada con ruta es un enlace y no emite", async () => {
    const w = montar({ groups: suelto([{ key: "p", label: "Inicio", icon: Icono, to: { name: "perfil" } }]) });
    const a = w.get("a.deasy-nav-item");
    expect(a.attributes("href")).toBe("/perfil");
    expect(a.attributes("title")).toBeUndefined();
    await a.trigger("click");
    expect(w.emitted("select")).toBeUndefined();
  });

  it("la insignia sale si `badge` no es null, también con 0, y con el tono pedido", () => {
    const w = montar({
      groups: suelto([
        { key: "a", label: "A", icon: Icono },
        { key: "b", label: "B", icon: Icono, badge: 3 },
        { key: "c", label: "C", icon: Icono, badge: 0, badgeTone: "count" }
      ])
    });
    const botones = w.findAll("button.deasy-nav-item");
    expect(botones[0].findAll("span")).toHaveLength(2);
    expect(botones[1].findAll("span")[2].classes()).toContain("bg-brand-100");
    const cuenta = botones[2].findAll("span")[2];
    expect(cuenta.text()).toBe("0");
    expect(cuenta.classes()).toContain("rounded-2xl");
  });

  it("`etiqueta-class` vacío deja la etiqueta sin clase (la forma de admin)", () => {
    const w = montar({ etiquetaClass: "", groups: suelto([{ key: "a", label: "Inicio", icon: Icono }]) });
    const etiqueta = w.get("button.deasy-nav-item").findAll("span")[1];
    expect(etiqueta.element.className).toBe("");
  });

  it("un grupo con título pinta cabecera y árbol; cerrado, el árbol se oculta", async () => {
    const grupo = { key: "g", title: "Usuarios", icon: Icono, header: "chevron", open: false,
      items: [
        { key: "t1", label: "Personas", icon: Icono },
        { key: "r", kind: "overline", label: "Relaciones y soporte" },
        { key: "t2", label: "Roles", icon: Icono }
      ] };
    const w = montar({ groups: [grupo] });
    const cabecera = w.get("button.deasy-nav-group-title");
    expect(cabecera.element.firstElementChild.tagName).toBe("DIV");
    expect(cabecera.find("svg.rotate-180").exists()).toBe(false);
    const arbol = w.get(".deasy-nav-tree");
    expect(arbol.element.style.display).toBe("none");
    expect([...arbol.element.children].map((n) => n.className)).toEqual([
      "deasy-nav-item", "deasy-overline pl-4 pt-2 pb-1", "deasy-nav-item"
    ]);
    await cabecera.trigger("click");
    expect(w.emitted("toggle-group")[0][0]).toEqual(grupo);

    await w.setProps({ groups: [{ ...grupo, open: true }] });
    expect(w.get(".deasy-nav-tree").element.style.display).toBe("");
    expect(w.get("button.deasy-nav-group-title").classes()).toContain("deasy-nav-item--subtle-active");
  });

  it("la cabecera «plain» va en un span, sin flecha y con el título recortado", () => {
    const w = montar({ groups: [{ key: "d", title: "Dossier profesional", icon: Icono, header: "plain", open: true, items: [] }] });
    const cabecera = w.get("button.deasy-nav-group-title");
    expect(cabecera.element.children).toHaveLength(1);
    expect(cabecera.element.firstElementChild.tagName).toBe("SPAN");
    expect(cabecera.get("span.truncate").text()).toBe("Dossier profesional");
  });

  // F33.P4.T4: RouterLink pone `aria-current="page"` cuando la ruta coincide, y no compara la query.
  // En /home, «Mis procesos» (`?section=processes`) se anunciaba como página actual en la portada.
  it("aria-current sale de `entrada.active`, no del router", async () => {
    await router.push("/perfil");
    const w = montar({ groups: suelto([
      { key: "q", label: "Con query", icon: Icono, to: { name: "perfil", query: { section: "x" } } },
      { key: "a", label: "Activa", icon: Icono, to: "/", active: true },
      { key: "b", label: "Botón activo", icon: Icono, active: true }
    ]) });
    const [conQuery, activa, boton] = w.findAll(".deasy-nav-item");
    expect(conQuery.attributes("aria-current")).toBeUndefined();
    expect(activa.attributes("aria-current")).toBe("page");
    expect(boton.attributes("aria-current")).toBe("page");
    // Ni las clases del router: lo seleccionado lo pinta sólo `deasy-nav-item--active`.
    expect(conQuery.classes()).not.toContain("router-link-active");
    expect(conQuery.classes()).not.toContain("router-link-exact-active");
    expect(activa.classes()).toContain("deasy-nav-item--active");
  });

  it("un grupo sin título pone sus entradas directamente en la sección", () => {
    const w = montar({ groups: suelto([{ key: "a", label: "A", icon: Icono }]) });
    const seccion = w.get(".deasy-nav-section");
    expect(seccion.element.firstElementChild.className).toBe("deasy-nav-item");
    expect(w.find(".deasy-nav-tree").exists()).toBe(false);
  });
});
