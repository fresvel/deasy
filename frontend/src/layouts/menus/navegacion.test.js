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
const ADMIN = { access: { isAdmin: true, permissions: [...PROPIOS, "seguridad.crear", "procesos.crear"] } };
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
// La cuenta que sólo administra (sin el rol Usuario): el comodín, sin nada propio en su lista.
const SOLO_ADMINISTRA = { access: { isAdmin: true, permissions: [] } };

const PARES = [
  ["Calendario", "calendario"], ["Contratos", "empleo"], ["Documentos", "ejecucion"], ["Estructura", "catalogos"],
  ["Estructura", "correcciones"], ["Estructura", "estructura"], ["Estructura", "puestos"], ["Firmas", "catalogos"],
  ["Geografia", "catalogos"], ["Personas", "catalogos"], ["Personas", "datos_sensibles"], ["Personas", "personas"],
  ["Plantillas", "plantillas"], ["Procesos", "procesos"], ["Recorrido", "ejecucion"], ["Recorrido", "plantillas"],
  ["Seguridad", "bitacora"], ["Seguridad", "seguridad"], ["Tareas", "ejecucion"], ["Tareas", "lanzamientos"],
  ["VocabularioPersona", "catalogos"]
];
const TABLAS = PARES.map(([category, resource], i) => ({ table: `t${i}_${resource}`, category, resource }));

beforeAll(() => registrarRecursosDeTablas(TABLAS));

const ruta = (name, extra = {}) => ({ name, query: {}, hash: "", params: {}, ...extra });
const mapa = (user, route = ruta("home")) =>
  Object.fromEntries(gruposDeNavegacion({ route, user, tablas: TABLAS }).map((g) => [g.title, g.items.map((i) => i.label)]));

const MI_ESPACIO = ["Inicio", "Mis procesos", "Centro documental"];
const FIRMAS = ["Turnos por firmar", "Solicitar firmas", "Validar documento", "Multifirmador", "Certificados de firma"];
const MI_PERFIL = ["Mi dossier", "Formación", "Experiencia", "Referencias", "Capacitación", "Certificación", "Investigación", "Mis cargos"];

describe("gruposDeNavegacion — qué ve cada cuenta (D-26)", () => {
  it("admin: los cinco grupos, con las cuatro áreas del sistema y las tres de procesos", () => {
    expect(mapa(ADMIN)).toEqual({
      "Mi espacio": MI_ESPACIO,
      Firmas: FIRMAS,
      "Mi perfil": MI_PERFIL,
      "Gestión de procesos": ["Procesos", "Tareas", "Documentos"],
      "Gestión del sistema": ["Institución", "Usuarios", "Contratos", "Seguridad"]
    });
  });

  it("gestor: lo propio y la gestión de procesos; Tareas por `lanzamientos.crear` y Documentos por las tablas de plantillas del recorrido", () => {
    expect(mapa(GESTOR)).toEqual({
      "Mi espacio": MI_ESPACIO,
      Firmas: FIRMAS,
      "Mi perfil": MI_PERFIL,
      "Gestión de procesos": ["Procesos", "Tareas", "Documentos"]
    });
  });

  it("usuario: sólo lo propio", () => {
    expect(mapa(USUARIO)).toEqual({ "Mi espacio": MI_ESPACIO, Firmas: FIRMAS, "Mi perfil": MI_PERFIL });
  });

  it("la cuenta que sólo administra no tiene espacio de usuario: sólo las dos gestiones", () => {
    expect(Object.keys(mapa(SOLO_ADMINISTRA))).toEqual(["Gestión de procesos", "Gestión del sistema"]);
  });

  it("cada entrada sale por su permiso, y un grupo sin entradas no aparece", () => {
    const sinFirmas = { access: { permissions: ["mi_cuenta.leer", "firmas.leer"] } };
    const m = mapa(sinFirmas);
    expect(m.Firmas).toEqual(["Validar documento", "Certificados de firma"]);
    expect(m["Mi espacio"]).toEqual(["Inicio"]);
    expect(m["Mi perfil"]).toEqual(["Mis cargos"]);
    expect(mapa({ access: { permissions: ["chat.leer"] } })).toEqual({ "Mi espacio": ["Inicio"] });
  });

  it("sin el catálogo de tablas, los grupos de gestión no salen", () => {
    const titulos = gruposDeNavegacion({ route: ruta("home"), user: ADMIN, tablas: [] }).map((g) => g.title);
    expect(titulos).toEqual(["Mi espacio", "Firmas", "Mi perfil"]);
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

  it("las anclas de firmas, Mis procesos y Mis cargos se conservan como destinos", () => {
    expect(destino("Turnos por firmar")).toEqual({ name: "home-signatures", hash: "#signature-launcher-pending" });
    expect(destino("Solicitar firmas")).toEqual({ name: "home-signatures", hash: "#signature-launcher-request" });
    expect(destino("Validar documento")).toEqual({ name: "home-signatures", hash: "#signature-launcher-validate" });
    expect(destino("Multifirmador")).toEqual({ name: "home-signatures", hash: "#signature-launcher-multi" });
    expect(destino("Certificados de firma")).toEqual({ name: "home-signatures", hash: "#signature-launcher-certificados" });
    expect(destino("Mis procesos")).toEqual({ name: "home", query: { section: "processes" } });
    expect(destino("Mis cargos")).toEqual({ name: "perfil", hash: "#mis-cargos" });
    expect(destino("Formación")).toEqual({ name: "perfil-formacion" });
    expect(destino("Documentos")).toEqual({ name: "process-management", params: { section: "documentos" } });
    expect(destino("Institución")).toEqual({ name: "admin", params: { section: "institucion" } });
  });

  it("activa por ruta, y por query o hash cuando aplica", () => {
    expect(activas(ruta("home"))).toEqual(["Inicio"]);
    expect(activas(ruta("home", { query: { section: "processes" } }))).toEqual(["Mis procesos"]);
    expect(activas(ruta("home-documents"))).toEqual(["Centro documental"]);
    expect(activas(ruta("home-signatures"))).toEqual([]);
    expect(activas(ruta("home-signatures", { hash: "#signature-launcher-multi" }))).toEqual(["Multifirmador"]);
    expect(activas(ruta("perfil"))).toEqual(["Mi dossier"]);
    expect(activas(ruta("perfil", { hash: "#mis-cargos" }))).toEqual(["Mis cargos"]);
    expect(activas(ruta("perfil-investigacion"))).toEqual(["Investigación"]);
    expect(activas(ruta("admin", { params: { section: "usuarios", item: "personas", table: "persons" } }))).toEqual(["Usuarios"]);
    expect(activas(ruta("process-management", { params: { section: "tareas" } }))).toEqual(["Tareas"]);
    expect(activas(ruta("admin"))).toEqual([]);
  });

  it("el grupo de la pantalla en curso", () => {
    expect(["home", "home-documents", "home-signatures", "perfil", "perfil-formacion", "process-management", "admin", "login"]
      .map((name) => grupoDeLaRuta(ruta(name))))
      .toEqual(["mi-espacio", "mi-espacio", "firmas", "mi-perfil", "mi-perfil", "gestion-procesos", "gestion-sistema", ""]);
  });
});
