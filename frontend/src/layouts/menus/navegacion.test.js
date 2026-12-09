/**
 * LA NAVEGACIÓN DEL ASIDE (F33.P3.T4, D-26). Qué grupos y qué entradas ve cada cuenta, con los
 * permisos que hoy tienen las tres cuentas de referencia (`/users/me` de la pila A, 2026-12-01) y una
 * tabla por cada par categoría/recurso que hoy sirve `/admin/sql/meta`.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { registrarRecursosDeTablas } from "@/core/utils/accessControl.js";
import { grupoDeLaRuta, gruposDeNavegacion, necesitaCatalogo } from "./navegacion.js";

const PROPIOS = [
  "chat.escribir", "chat.leer", "firmas.firmar", "firmas.leer", "firmas.pedir", "mi_cuenta.editar",
  "mi_cuenta.leer", "mi_dossier.borrar", "mi_dossier.crear", "mi_dossier.editar", "mi_dossier.leer",
  "mis_documentos.leer", "mis_tareas.crear", "mis_tareas.editar", "mis_tareas.leer"
];
// Lo que `isAdmin` concede, como lo manda el backend en la lista EFECTIVA (F33.P4.T4): cada acción
// DECLARADA de cada recurso de configuración (`permisosDelAdministrador()` de backend/config/rbacCatalog.js).
const CONFIGURACION_DEL_ADMIN = [
  "procesos.leer", "procesos.crear", "procesos.editar", "procesos.borrar", "plantillas.leer",
  "plantillas.crear", "plantillas.editar", "plantillas.borrar", "lanzamientos.leer",
  "lanzamientos.crear", "ejecucion.leer", "ejecucion.editar", "estructura.leer", "estructura.crear",
  "estructura.editar", "estructura.borrar", "correcciones.leer", "correcciones.crear", "puestos.leer",
  "puestos.crear", "puestos.editar", "puestos.borrar", "personas.leer", "personas.crear", "personas.editar",
  "personas.borrar", "datos_sensibles.leer", "datos_sensibles.editar", "datos_pago.leer",
  "datos_pago.editar", "bitacora.leer", "empleo.leer", "empleo.crear", "empleo.editar", "empleo.borrar",
  "seguridad.leer", "seguridad.crear", "seguridad.editar", "seguridad.borrar", "calendario.leer",
  "calendario.crear", "calendario.editar", "calendario.borrar", "catalogos.leer", "catalogos.crear",
  "catalogos.editar", "catalogos.borrar", "canales.leer", "canales.vincular", "documentos_legales.leer",
  "documentos_legales.redactar", "documentos_legales.publicar"
];
const ADMIN = { access: { isAdmin: true, permissions: [...PROPIOS, ...CONFIGURACION_DEL_ADMIN] } };
const GESTOR = {
  access: {
    isAdmin: false,
    permissions: [
      ...PROPIOS, "calendario.leer", "estructura.leer", "puestos.leer", "lanzamientos.crear", "lanzamientos.leer",
      "plantillas.borrar", "plantillas.crear", "plantillas.editar", "plantillas.leer",
      "procesos.borrar", "procesos.crear", "procesos.editar", "procesos.leer"
    ]
  }
};
const USUARIO = { access: { isAdmin: false, permissions: [...PROPIOS] } };
// La cuenta que sólo administra (sin el rol Usuario): la configuración, sin nada propio en su lista.
const SOLO_ADMINISTRA = { access: { isAdmin: true, permissions: [...CONFIGURACION_DEL_ADMIN] } };

const PARES = [
  ["Calendario", "calendario"], ["Contratos", "empleo"], ["Documentos", "ejecucion"], ["Estructura", "catalogos"],
  ["Estructura", "correcciones"], ["Estructura", "estructura"], ["Estructura", "puestos"], ["Firmas", "catalogos"],
  ["Geografia", "catalogos"], ["Personas", "catalogos"], ["Personas", "datos_sensibles"], ["Personas", "personas"],
  ["Plantillas", "plantillas"], ["Procesos", "procesos"], ["Recorrido", "ejecucion"],
  ["Seguridad", "bitacora"], ["Seguridad", "seguridad"], ["Tareas", "ejecucion"], ["Tareas", "lanzamientos"],
  ["VocabularioPersona", "catalogos"]
];
const TABLAS = PARES.map(([category, resource], i) => ({ table: `t${i}_${resource}`, category, resource }));

beforeAll(() => registrarRecursosDeTablas(TABLAS));

const ruta = (name, extra = {}) => ({ name, query: {}, hash: "", params: {}, ...extra });
const mapa = (user, route = ruta("home")) =>
  Object.fromEntries(gruposDeNavegacion({ route, user, tablas: TABLAS }).map((g) => [g.title, g.items.map((i) => i.label)]));

const MI_ESPACIO = ["Mis procesos", "Bandejas", "Firmas", "Centro documental"];
const MI_PERFIL = ["Formación", "Experiencia", "Referencias", "Capacitación", "Certificación", "Investigación"];

describe("gruposDeNavegacion — qué ve cada cuenta (D-26)", () => {
  // F33.P3.T9: el Administrador gestiona todo desde /admin, con los siete grupos en su orden.
  it("admin: lo propio y «Gestión del sistema» con los siete grupos; sin «Gestión de procesos»", () => {
    expect(mapa(ADMIN)).toEqual({
      "Mi espacio": MI_ESPACIO,
      "Mi perfil": MI_PERFIL,
      "Gestión del sistema": ["Institución", "Procesos", "Tareas", "Documentos", "Usuarios", "Contratos", "Seguridad"]
    });
  });

  it("gestor: lo propio y la gestión de procesos; Tareas por `lanzamientos.crear`, y sin Documentos: los pasos declarados son de Plantillas (F33.P3.T13)", () => {
    expect(mapa(GESTOR)).toEqual({
      "Mi espacio": MI_ESPACIO,
      "Mi perfil": MI_PERFIL,
      "Gestión de procesos": ["Procesos", "Tareas"]
    });
  });

  it("usuario: sólo lo propio", () => {
    expect(mapa(USUARIO)).toEqual({ "Mi espacio": MI_ESPACIO, "Mi perfil": MI_PERFIL });
  });

  it("la cuenta que sólo administra no tiene espacio de usuario: sólo la gestión del sistema", () => {
    expect(Object.keys(mapa(SOLO_ADMINISTRA))).toEqual(["Gestión del sistema"]);
  });

  it("en el sistema cuenta también la trazabilidad que se LEE; en procesos, no", () => {
    const traza = [
      { table: "accesos_sensibles", category: "Seguridad", resource: "bitacora" },
      { table: "task_items", category: "Tareas", resource: "ejecucion" }
    ];
    const tablas = [...TABLAS, ...traza];
    registrarRecursosDeTablas(tablas);
    const ver = (permissions) => Object.fromEntries(
      gruposDeNavegacion({ route: ruta("home"), user: { access: { permissions } }, tablas })
        .map((g) => [g.title, g.items.map((i) => i.label)]));
    // Escribe contratos y LEE la bitácora: Seguridad sale por la bitácora, que escribe el sistema.
    expect(ver(["empleo.crear", "bitacora.leer"])).toEqual({ "Gestión del sistema": ["Contratos", "Seguridad"] });
    // Escribe procesos y lee la ejecución: en /procesos no hay trazabilidad, así que Tareas no sale.
    expect(ver(["procesos.crear", "ejecucion.leer"])).toEqual({ "Gestión de procesos": ["Procesos"] });
    registrarRecursosDeTablas(TABLAS);
  });

  it("cada entrada sale por su permiso, y un grupo sin entradas no aparece", () => {
    const m = mapa({ access: { permissions: ["mi_cuenta.leer", "firmas.leer"] } });
    expect(m["Mi espacio"]).toEqual(["Firmas"]);
    expect(m.Firmas).toBeUndefined();
    expect(m["Mi perfil"]).toBeUndefined();
    expect(mapa({ access: { permissions: ["mi_dossier.leer"] } })["Mi perfil"]).toEqual(MI_PERFIL);
    // Sin ninguna sección visible, Mi espacio no sale: ya no tiene entrada a la portada.
    expect(mapa({ access: { permissions: ["chat.leer"] } })).toEqual({});
  });

  it("sin el catálogo de tablas, los grupos de gestión no salen", () => {
    const titulos = gruposDeNavegacion({ route: ruta("home"), user: ADMIN, tablas: [] }).map((g) => g.title);
    expect(titulos).toEqual(["Mi espacio", "Mi perfil"]);
  });

  it("el catálogo sólo hace falta a quien gestiona algo", () => {
    expect([ADMIN, GESTOR, USUARIO].map(necesitaCatalogo)).toEqual([true, true, false]);
  });
});

describe("gruposDeNavegacion — destinos y entrada activa", () => {
  const activas = (route, user = ADMIN) =>
    gruposDeNavegacion({ route, user, tablas: TABLAS }).flatMap((g) => g.items.filter((i) => i.active).map((i) => i.label));
  const destino = (label, user = ADMIN) =>
    gruposDeNavegacion({ route: ruta("home"), user, tablas: TABLAS }).flatMap((g) => g.items).find((i) => i.label === label)?.to;

  it("Firmas abre la página de firmas; Mis procesos tiene ruta propia; las portadas no tienen entrada", () => {
    expect(destino("Firmas")).toEqual({ name: "home-signatures" });
    expect(destino("Mis procesos")).toEqual({ name: "home-processes" });
    // «Bandejas» (D-55): lo que se inicia cuando uno quiere, junto a «Mis procesos».
    expect(destino("Bandejas")).toEqual({ name: "home-bandejas" });
    expect(destino("Resumen")).toBeUndefined();
    expect(destino("Inicio")).toBeUndefined();
    expect(destino("Mis cargos")).toBeUndefined();
    expect(destino("Formación")).toEqual({ name: "perfil-formacion" });
    expect(destino("Documentos")).toEqual({ name: "admin", params: { section: "documentos" } });
    expect(destino("Documentos", GESTOR)).toBeUndefined();
    expect(destino("Tareas", GESTOR)).toEqual({ name: "process-management", params: { section: "tareas" } });
    expect(destino("Institución")).toEqual({ name: "admin", params: { section: "institucion" } });
  });

  it("activa por ruta, y por query o hash cuando aplica", () => {
    expect(activas(ruta("home"))).toEqual([]);
    expect(activas(ruta("home-processes"))).toEqual(["Mis procesos"]);
    // La página de tarjetas y la bandeja abierta son la misma ruta, con y sin parámetro.
    expect(activas(ruta("home-bandejas"))).toEqual(["Bandejas"]);
    expect(activas(ruta("home-bandejas", { params: { bandeja: "encargo" } }))).toEqual(["Bandejas"]);
    expect(activas(ruta("home", { query: { section: "processes" } }))).toEqual([]);
    expect(activas(ruta("home-documents"))).toEqual(["Centro documental"]);
    expect(activas(ruta("home-signatures"))).toEqual(["Firmas"]);
    // «Mis plantillas» no tiene entrada en el aside: se llega por su tarjeta de la portada.
    expect(activas(ruta("home-templates"))).toEqual([]);
    expect(activas(ruta("home-signatures", { hash: "#signature-launcher-multi" }))).toEqual(["Firmas"]);
    expect(activas(ruta("perfil"))).toEqual([]);
    expect(activas(ruta("perfil-investigacion"))).toEqual(["Investigación"]);
    expect(activas(ruta("admin", { params: { section: "usuarios", item: "personas", table: "persons" } }))).toEqual(["Usuarios"]);
    expect(activas(ruta("admin", { params: { section: "tareas" } }))).toEqual(["Tareas"]);
    expect(activas(ruta("process-management", { params: { section: "tareas" } }), GESTOR)).toEqual(["Tareas"]);
    expect(activas(ruta("admin"))).toEqual([]);
  });

  it("el grupo de la pantalla en curso", () => {
    expect(["home", "home-documents", "home-signatures", "home-templates", "perfil", "perfil-formacion", "process-management", "admin", "login"]
      .map((name) => grupoDeLaRuta(ruta(name))))
      .toEqual(["mi-espacio", "mi-espacio", "mi-espacio", "mi-espacio", "mi-perfil", "mi-perfil", "gestion-procesos", "gestion-sistema", ""]);
  });
});
