// @vitest-environment jsdom

/**
 * Characterization tests del router.
 *
 * NO describen el router que queremos: describen el que HAY, incluidas sus rarezas. Existen para que el
 * split de HomeView en paginas enrutadas y la introduccion de layouts por ruta
 * (docs/planes/referencia/frontend.md, fases 2 y 3) puedan afirmar que no cambiaron el comportamiento
 * observable. Si un cambio rompe uno de estos tests, o es un bug o es una decision deliberada que hay
 * que reflejar aqui a proposito.
 *
 * Las vistas se stubean: aqui se prueba el ENRUTADO y los GUARDS, no lo que pinta cada pagina. Montar
 * HomeView (5663 L, socket.io, pdfjs) haria el test lento e inutil para lo que interesa.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

// jsdom bajo vitest 4 expone window.localStorage como un objeto vacio, sin metodos. Como el router solo
// necesita getItem("token"), se instala un stub propio: ademas de sortear la incompatibilidad, deja la
// entrada del guard explicita en el test en vez de depender de un global ambiental.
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

// --- Stubs de las vistas: el router solo necesita que sean componentes validos.
const stub = (name) => ({ name, render: () => null });
vi.mock("@/modules/auth/views/LoginView.vue", () => ({ default: stub("LoginView") }));
vi.mock("@/modules/auth/views/RegisterView.vue", () => ({ default: stub("RegisterView") }));
vi.mock("@/modules/auth/views/RecoverPasswordView.vue", () => ({ default: stub("RecoverPasswordView") }));
vi.mock("@/modules/auth/views/RecoverEmailView.vue", () => ({ default: stub("RecoverEmailView") }));
vi.mock("@/modules/auth/views/SystemBootstrapView.vue", () => ({ default: stub("SystemBootstrapView") }));
vi.mock("@/modules/auth/views/RegistroCorreoView.vue", () => ({ default: stub("RegistroCorreo") }));
vi.mock("@/modules/auth/views/RegistroTelefonoView.vue", () => ({ default: stub("RegistroTelefono") }));

// El guard PREGUNTA al servidor en cada navegacion autenticada. Aqui se controla esa respuesta.
const mockEstadoDeVerificacion = vi.fn();
vi.mock("@/modules/auth/services/VerificacionService", () => ({
  default: {
    estado: (...args) => mockEstadoDeVerificacion(...args),
    primerPasoPendiente: (estado) => {
      if (!estado) return null;
      if (!estado.correo) return "correo";
      if (!estado.telefono) return "telefono";
      return null;
    },
  },
}));
vi.mock("@/modules/home/views/HomeView.vue", () => ({ default: stub("HomeView") }));
vi.mock("@/modules/firmas/views/SignatureCenterView.vue", () => ({ default: stub("SignatureCenterView") }));
vi.mock("@/modules/home/views/DocumentCenterView.vue", () => ({ default: stub("DocumentCenterView") }));
vi.mock("@/modules/home/views/MisPlantillasView.vue", () => ({ default: stub("MisPlantillasView") }));
vi.mock("@/modules/perfil/views/PerfilView.vue", () => ({ default: stub("PerfilView") }));
vi.mock("@/modules/perfil/components/ProfileHomePanel.vue", () => ({ default: stub("ProfileHomePanel") }));
vi.mock("@/modules/perfil/components/sections/TitulosSection.vue", () => ({ default: stub("TitulosSection") }));
vi.mock("@/modules/perfil/components/sections/LaboralSection.vue", () => ({ default: stub("LaboralSection") }));
vi.mock("@/modules/perfil/components/sections/ReferenciasSection.vue", () => ({ default: stub("ReferenciasSection") }));
vi.mock("@/modules/perfil/components/sections/CapacitacionSection.vue", () => ({ default: stub("CapacitacionSection") }));
vi.mock("@/modules/perfil/components/sections/CertificacionSection.vue", () => ({ default: stub("CertificacionSection") }));
vi.mock("@/modules/perfil/components/sections/InvestigacionSection.vue", () => ({ default: stub("InvestigacionSection") }));
vi.mock("@/modules/admin/views/AdminView.vue", () => ({ default: stub("AdminView") }));

// --- Dependencias de decision.
const mockIsTokenValid = vi.fn();
const mockClearAuthData = vi.fn();
vi.mock("@/core/utils/tokenUtils.js", () => ({
  isTokenValid: (...args) => mockIsTokenValid(...args),
  clearAuthData: (...args) => mockClearAuthData(...args)
}));

// Los tres perfiles (F33.P3.T1). Aqui son dobles: lo que se prueba es que el guard los CONSULTA y a
// donde manda; como se deducen de los permisos lo prueba accessControl.test.js.
const mockGestionaElSistema = vi.fn();
const mockGestionaProcesos = vi.fn();
const mockGetDefaultAuthenticatedRoute = vi.fn();
const mockTieneEspacioDeUsuario = vi.fn();
vi.mock("@/core/utils/accessControl.js", () => ({
  gestionaElSistema: (...args) => mockGestionaElSistema(...args),
  gestionaProcesos: (...args) => mockGestionaProcesos(...args),
  tieneEspacioDeUsuario: (...args) => mockTieneEspacioDeUsuario(...args),
  getDefaultAuthenticatedRoute: (...args) => mockGetDefaultAuthenticatedRoute(...args)
}));

const mockGetStatus = vi.fn();
vi.mock("@/modules/auth/services/SystemBootstrapService", () => ({
  default: { getStatus: (...args) => mockGetStatus(...args) }
}));

const mockAxiosPost = vi.fn();
// El router ya no importa `axios` a pelo: usa la instancia de `core/services/httpClient`, que se fabrica
// con `axios.create()` y le engancha su interceptor al CARGARSE el modulo. Por eso el doble necesita las
// dos cosas: `create` y unos `interceptors` con forma. Si falta cualquiera de ellas la suite muere al
// importar, sin ejecutar un solo caso, y Vitest la marca *Failed Suite* con 0 tests (§6 regla 11).
const interceptorStub = () => ({ use: vi.fn(), eject: vi.fn() });
const httpClientStub = {
  post: (...args) => mockAxiosPost(...args),
  interceptors: { request: interceptorStub(), response: interceptorStub() }
};
vi.mock("axios", () => ({
  default: { ...httpClientStub, create: () => httpClientStub }
}));
vi.mock("@/core/config/apiConfig", () => ({ API_ROUTES: { USERS_LOGOUT: "/fake/logout" } }));

const { default: router } = await import("./index.js");

/** Navega y devuelve el nombre de la ruta donde se acaba. Absorbe el rechazo por redireccion. */
const goTo = async (target) => {
  try {
    await router.push(target);
  } catch {
    // vue-router rechaza la promesa en redirecciones/abortos; el estado final es lo que importa.
  }
  await router.isReady();
  return router.currentRoute.value.name;
};

/** Estado por defecto: instalado, sesion valida, usuario normal con todos los permisos. */
const asAuthenticatedUser = () => {
  localStorage.setItem("token", "token-de-prueba");
  mockGetStatus.mockResolvedValue({ installationMode: "normal" });
  mockIsTokenValid.mockImplementation((token) => Boolean(token));
  mockTieneEspacioDeUsuario.mockReturnValue(true);
  mockGestionaElSistema.mockReturnValue(true);
  mockGestionaProcesos.mockReturnValue(true);
  mockGetDefaultAuthenticatedRoute.mockReturnValue("/home");
  // Fiel al original (tokenUtils.js:66): borra el token, y por tanto invalida la sesion. Sin esto el
  // guard seguiria viendo sesion abierta despues de un logout y el test mentiria.
  mockClearAuthData.mockImplementation(() => localStorage.removeItem("token"));
    // Por defecto, cuenta COMPLETA: los tests que ya existian no tienen que saber del registro en
    // tres pasos. Y va aqui y no en `beforeEach` porque `clearAllMocks` no borra implementaciones:
    // sin restaurarlo, el estado del test anterior se filtraria al siguiente.
    mockEstadoDeVerificacion.mockResolvedValue({ correo: true, telefono: true, completo: true });
};

beforeEach(async () => {
  vi.clearAllMocks();
  localStorage.clear();
  asAuthenticatedUser();
  // Se aparca en una ruta publica y sin redirecciones: navegar al mismo sitio no vuelve a disparar el
  // guard (vue-router aborta la navegacion duplicada), asi que el punto de partida no puede ser /home.
  //
  // ⚠️ ERA `/terminos`, que se retiro el 2026-09-03 con la vista que servia. Se eligio
  // `/recover-password` y no otra por descarte MEDIDO: de las publicas que quedan, `/` y `/setup`
  // REDIRIGEN con sesion valida --el guard manda a la ruta por defecto--, y `/register` se navega en
  // el primer `goTo` del test de rutas publicas, que quedaria como navegacion duplicada. A
  // `/recover-password` solo se llega DESPUES de `/register`, asi que nunca es duplicada.
  await goTo("/recover-password");
  vi.clearAllMocks();
  asAuthenticatedUser();
});

describe("tabla de rutas", () => {
  // Congela el contrato de URLs publicas: cualquier enlace externo, marcador o correo depende de el.
  it.each([
    ["/", "login", "LoginView"],
    ["/home", "home", "HomeView"],
    ["/home/documentos", "home-documents", "DocumentCenterView"],
    ["/home/firmas", "home-signatures", "SignatureCenterView"],
    ["/home/plantillas", "home-templates", "MisPlantillasView"],
    ["/perfil", "perfil", "PerfilView"],
    ["/register", "register", "RegisterView"],
    ["/recover-password", "recover-password", "RecoverPasswordView"],
    ["/recover-email", "recover-email", "RecoverEmailView"],
    ["/setup", "system-bootstrap", "SystemBootstrapView"],
    ["/admin", "admin", "AdminView"],
    ["/procesos", "process-management", "AdminView"]
  ])("%s resuelve a la ruta '%s' servida por %s", (path, name, component) => {
    const resolved = router.resolve(path);
    expect(resolved.name).toBe(name);
    expect(resolved.matched[0].components.default.name).toBe(component);
  });

  it("/perfil es un layout con sus 7 hijas (el inicio y las 6 secciones del dossier) como rutas", () => {
    // Este test empezo siendo su contrario ("las 12 rutas son planas: ninguna declara children"), como
    // marcador de la deuda. La fase 3.4 lo cumplio: ahora vigila que las secciones no vuelvan a ser
    // pestanas sin URL.
    //
    // Se mira options.routes, la config cruda, y NO getRoutes(): este ultimo aplana el arbol, asi que
    // deja DOS registros con path "/perfil" --el layout y su hija de path ""-- y un find() coge el hijo.
    const perfil = router.options.routes.find((r) => r.path === "/perfil");
    expect(perfil.children).toHaveLength(7);
  });

  it.each([
    ["/perfil", "perfil", "ProfileHomePanel"],
    ["/perfil/formacion", "perfil-formacion", "TitulosSection"],
    ["/perfil/experiencia", "perfil-experiencia", "LaboralSection"],
    ["/perfil/referencias", "perfil-referencias", "ReferenciasSection"],
    ["/perfil/capacitacion", "perfil-capacitacion", "CapacitacionSection"],
    ["/perfil/certificacion", "perfil-certificacion", "CertificacionSection"],
    ["/perfil/investigacion", "perfil-investigacion", "InvestigacionSection"]
  ])("%s resuelve a '%s' servida por %s", (path, name, component) => {
    // Congela las URLs del dossier: son enlazables desde hoy, asi que cambiarlas rompe marcadores ajenos.
    const resolved = router.resolve(path);
    expect(resolved.name).toBe(name);
    expect(resolved.matched.at(-1).components.default.name).toBe(component);
  });

  it("toda seccion del dossier se monta DENTRO del layout de perfil", () => {
    // matched[0] es el layout: si un dia una seccion dejara de anidarse, perderia el aside y la cabecera.
    const layout = router.resolve("/perfil").matched[0].components.default;
    ["/perfil/formacion", "/perfil/investigacion"].forEach((path) => {
      expect(router.resolve(path).matched[0].components.default).toBe(layout);
    });
  });

  it("/home/firmas ya NO comparte componente con /home", () => {
    // Antes las TRES rutas de /home apuntaban al mismo fichero de 5663 lineas, y este test lo
    // congelaba como marcador. La fase 3.1 saco el centro de firmas a su vista: el marcador cambio de
    // bando y ahora vigila que no vuelva a fusionarse.
    const [home, firmas] = ["/home", "/home/firmas"].map(
      (p) => router.resolve(p).matched[0].components.default
    );
    expect(firmas).not.toBe(home);
    expect(firmas.name).toBe("SignatureCenterView");
  });

  it("las tres rutas de /home tienen ya cada una su componente", () => {
    // Punto de llegada de las fases 3.1 y 3.2. Empezo siendo lo contrario: un test que congelaba que las
    // TRES apuntaban al mismo fichero de 5663 lineas. Ahora vigila que no vuelvan a fusionarse.
    const componentes = ["/home", "/home/documentos", "/home/firmas"].map(
      (p) => router.resolve(p).matched[0].components.default
    );
    expect(new Set(componentes).size).toBe(3);
    expect(componentes.map((c) => c.name)).toEqual(["HomeView", "DocumentCenterView", "SignatureCenterView"]);
  });

  it("las hijas de /perfil HEREDAN requiresUserSpace del layout", () => {
    // Se comprueba sobre el meta RESUELTO --lo que ve el guard-- y no sobre el registro: vue-router
    // fusiona el meta del padre al resolver, pero el registro hijo conserva el suyo a secas. Si esta
    // herencia se rompiera, la cuenta que solo administra entraria en /perfil/*.
    expect(router.resolve("/perfil").meta.requiresUserSpace).toBe(true);
    expect(router.resolve("/perfil/formacion").meta.requiresUserSpace).toBe(true);
  });

  it("/perfil/certificados-firma ya no es una pantalla: lleva a /perfil, donde está su tarjeta", async () => {
    await router.push("/perfil/certificados-firma");
    expect(router.currentRoute.value.name).toBe("perfil");
  });

  it("las pantallas de admin NO declaran requiresUserSpace", () => {
    expect(router.resolve("/admin").meta.requiresUserSpace).toBeUndefined();
    expect(router.resolve("/procesos").meta.requiresUserSpace).toBeUndefined();
  });

  it("solo /admin y /procesos declaran meta de acceso", () => {
    const conMeta = router
      .getRoutes()
      .filter((r) => r.meta?.requiresAdminAccess || r.meta?.requiresProcessManagementAccess)
      .map((r) => r.name)
      .sort();
    expect(conMeta).toEqual(["admin", "process-management"]);
  });
});

describe("guard: modo de instalacion", () => {
  it("si el sistema no esta instalado, cualquier ruta va a parar al bootstrap", async () => {
    mockGetStatus.mockResolvedValue({ installationMode: "bootstrap" });
    expect(await goTo("/perfil")).toBe("system-bootstrap");
  });

  it("al entrar en modo bootstrap con sesion abierta, la sesion se limpia", async () => {
    mockGetStatus.mockResolvedValue({ installationMode: "recovery_required" });
    await goTo("/perfil");
    expect(mockClearAuthData).toHaveBeenCalled();
  });

  it("ya instalado, /setup redirige al destino por defecto del usuario", async () => {
    mockGetDefaultAuthenticatedRoute.mockReturnValue("/home");
    expect(await goTo("/setup")).toBe("home");
  });

  it("ya instalado y sin sesion, /setup redirige al login", async () => {
    localStorage.clear();
    expect(await goTo("/setup")).toBe("login");
  });

  it("si el estado de bootstrap no se puede consultar, la navegacion continua", async () => {
    // El guard traga el error a proposito (console.warn): un backend caido no debe bloquear el enrutado.
    mockGetStatus.mockRejectedValue(new Error("backend caido"));
    expect(await goTo("/perfil")).toBe("perfil");
  });
});

describe("guard: sesion", () => {
  it("sin token, una ruta privada redirige al login", async () => {
    localStorage.clear();
    expect(await goTo("/perfil")).toBe("login");
  });

  it("con token invalido, una ruta privada redirige al login y limpia la sesion", async () => {
    mockIsTokenValid.mockReturnValue(false);
    expect(await goTo("/perfil")).toBe("login");
    expect(mockClearAuthData).toHaveBeenCalled();
  });

  it("las rutas publicas no exigen sesion", async () => {
    localStorage.clear();
    expect(await goTo("/register")).toBe("register");
    expect(await goTo("/recover-password")).toBe("recover-password");
    // «¿Olvidaste tu correo?» del login: sin sesión llegaba a `/`, porque la ruta no era pública.
    expect(await goTo("/recover-email")).toBe("recover-email");
  });

  it("con sesion valida, el login redirige al destino por defecto", async () => {
    mockGetDefaultAuthenticatedRoute.mockReturnValue("/home");
    expect(await goTo("/")).toBe("home");
  });

  it("en una ruta publica con token invalido se limpia la sesion pero se deja pasar", async () => {
    mockIsTokenValid.mockReturnValue(false);
    expect(await goTo("/register")).toBe("register");
    expect(mockClearAuthData).toHaveBeenCalled();
  });
});

describe("contrato de URL de /admin (fase 3.5)", () => {
  // /admin paso de ruta plana a /admin/:section?/:item?/:table? (fase 3.5a-d): la URL refleja
  // seccion/item/tabla (con slugs de seccion y organigrama/mapa para los grafos) para dar deep-link,
  // F5 y boton atras. Estos casos congelan ese contrato: cambiarlos rompe enlaces enviados por correo.
  it("/admin sin params sigue resolviendo a la ruta admin", () => {
    const resolved = router.resolve("/admin");
    expect(resolved.name).toBe("admin");
    expect(resolved.matched[0].components.default.name).toBe("AdminView");
  });

  it.each([
    ["/admin/usuarios", { section: "usuarios" }],
    ["/admin/usuarios/personas/persons", { section: "usuarios", item: "personas", table: "persons" }],
    ["/admin/academia/unidades/organigrama", { section: "academia", item: "unidades", table: "organigrama" }],
    ["/admin/gestiones/procesos/mapa", { section: "gestiones", item: "procesos", table: "mapa" }]
  ])("%s resuelve a 'admin' con los params esperados", (path, params) => {
    const resolved = router.resolve(path);
    expect(resolved.name).toBe("admin");
    expect(resolved.matched[0].components.default.name).toBe("AdminView");
    expect(resolved.params).toMatchObject(params);
  });

  // /admin y /procesos son la misma vista con dos ámbitos (2026-12-01).
  it("/procesos monta AdminView en el ámbito de procesos, y /admin en el de sistema", () => {
    expect(router.resolve("/procesos").matched[0].props.default).toEqual({ ambito: "procesos" });
    expect(router.resolve("/admin").matched[0].props.default).toEqual({ ambito: "sistema" });
  });

  // EL ADMINISTRADOR GESTIONA TODO DESDE /admin (F33.P3.T9): /procesos lo lleva a /admin con la
  // misma sección, y /admin/<sección de procesos> se le sirve.
  it.each([
    ["/procesos", "/admin"],
    ["/procesos/procesos", "/admin/procesos"],
    ["/procesos/procesos/procesos/mapa", "/admin/procesos/procesos/mapa"],
    ["/procesos/tareas/tareas/tasks", "/admin/tareas/tareas/tasks"],
    ["/admin/documentos", "/admin/documentos"]
  ])("quien administra el sistema: %s acaba en %s", async (desde, hasta) => {
    await router.push(desde);
    expect(router.currentRoute.value.fullPath).toBe(hasta);
  });

  // Quien sólo gestiona procesos: su marcador viejo /admin/<sección de procesos> va a /procesos.
  it.each([
    ["/admin/procesos", "/procesos/procesos"],
    ["/admin/procesos/procesos/mapa", "/procesos/procesos/procesos/mapa"],
    ["/admin/tareas/tareas/tasks", "/procesos/tareas/tareas/tasks"],
    ["/admin/documentos", "/procesos/documentos"],
    ["/procesos/documentos", "/procesos/documentos"]
  ])("quien sólo gestiona procesos: %s acaba en %s", async (desde, hasta) => {
    mockGestionaElSistema.mockReturnValue(false);
    await router.push(desde);
    expect(router.currentRoute.value.fullPath).toBe(hasta);
  });

  it("quien sólo gestiona procesos no entra en una sección del sistema de /admin", async () => {
    mockGestionaElSistema.mockReturnValue(false);
    expect(await goTo("/admin/usuarios")).toBe("home");
  });

  it("las secciones que desvía el guard son los grupos del ámbito de procesos", async () => {
    const { SECCIONES_DE_PROCESOS } = await import("./index.js");
    const { AMBITOS_DE_GESTION, TODOS_LOS_GRUPOS, slugifySection } = await import("@/modules/admin/gruposDeGestion.js");
    const slugs = TODOS_LOS_GRUPOS
      .filter((grupo) => AMBITOS_DE_GESTION.procesos.grupos.includes(grupo.key))
      .map((grupo) => slugifySection(grupo.label));
    expect([...SECCIONES_DE_PROCESOS]).toEqual(slugs);
  });

  it("sigue siendo UNA ruta parametrizada, no children (a diferencia de /perfil)", () => {
    // El split en paginas hijas (layout + router-view) se aplazo a proposito: el estado de AdminView
    // no esta desacoplado como las secciones del dossier (ver plan 3.5). Marcador: si /admin gana
    // children, hay que invertir este test como se hizo con /perfil en la fase 3.4.
    const admin = router.options.routes.find((r) => r.path.startsWith("/admin"));
    expect(admin.children).toBeUndefined();
  });
});

describe("guard: sin espacio de usuario no se entra en /home ni en /perfil", () => {
  // meta.requiresUserSpace. Quien no tiene espacio de usuario es la cuenta sin ningun permiso sobre lo
  // propio; lo decide `tieneEspacioDeUsuario`, que aqui es un doble. Va a SU ruta de entrada.
  it.each([
    ["/home"],
    ["/home/documentos"],
    ["/home/firmas"],
    ["/home/plantillas"],
    ["/perfil"],
    // Las hijas del dossier. El guard miraba una lista de NOMBRES, y estas tienen nombre propio
    // (perfil-formacion...), asi que se habrian colado. Por eso pasó a mirar `meta`, que vue-router
    // hereda del padre. Sin estos casos, la fase 3.4 habria abierto un agujero en silencio.
    ["/perfil/formacion"],
    ["/perfil/experiencia"]
  ])("%s lleva a su ruta de entrada a quien no tiene espacio de usuario", async (path) => {
    mockTieneEspacioDeUsuario.mockReturnValue(false);
    mockGestionaElSistema.mockReturnValue(false);
    mockGetDefaultAuthenticatedRoute.mockReturnValue("/procesos");
    expect(await goTo(path)).toBe("process-management");
  });

  it("sin espacio de usuario si se entra en /procesos", async () => {
    mockTieneEspacioDeUsuario.mockReturnValue(false);
    mockGestionaElSistema.mockReturnValue(false);
    expect(await goTo("/procesos")).toBe("process-management");
  });

  it.each([["/home", "home"], ["/perfil/formacion", "perfil-formacion"]])(
    "con espacio de usuario, %s se sirve",
    async (path, name) => {
      expect(await goTo(path)).toBe(name);
    }
  );
});

describe("guard: permisos por meta", () => {
  it("/admin exige gestionaElSistema; si no, va a la ruta de entrada", async () => {
    mockGestionaElSistema.mockReturnValue(false);
    expect(await goTo("/admin")).toBe("home");
  });

  it("/procesos exige gestionaProcesos; si no, va a la ruta de entrada", async () => {
    mockGestionaElSistema.mockReturnValue(false);
    mockGestionaProcesos.mockReturnValue(false);
    expect(await goTo("/procesos")).toBe("home");
  });

  it("la ruta de entrada no es fija: quien no tiene /home y no gestiona el sistema va a /procesos", async () => {
    mockTieneEspacioDeUsuario.mockReturnValue(false);
    mockGestionaElSistema.mockReturnValue(false);
    mockGetDefaultAuthenticatedRoute.mockReturnValue("/procesos");
    expect(await goTo("/admin")).toBe("process-management");
  });

  it("una cuenta sin ningun perfil sale por /logout en vez de quedar en un bucle", async () => {
    mockTieneEspacioDeUsuario.mockReturnValue(false);
    mockGestionaElSistema.mockReturnValue(false);
    mockGestionaProcesos.mockReturnValue(false);
    mockGetDefaultAuthenticatedRoute.mockReturnValue("/logout");
    mockAxiosPost.mockResolvedValue({});
    expect(await goTo("/home")).toBe("login");
  });

  it("con permiso, /admin y /procesos se sirven (/procesos, a quien no administra el sistema)", async () => {
    expect(await goTo("/admin")).toBe("admin");
    mockGestionaElSistema.mockReturnValue(false);
    expect(await goTo("/procesos")).toBe("process-management");
  });

  it("una sub-ruta parametrizada de /admin tambien exige gestionaElSistema", async () => {
    // requiresAdminAccess vive en el unico registro /admin/:section?...; todas las sub-rutas casan
    // ese registro, asi que el guard cubre /admin/usuarios/personas/persons igual que /admin. Sin este
    // caso, un deep-link a una tabla admin podria colarse si el guard mirara solo el path exacto.
    mockGestionaElSistema.mockReturnValue(false);
    expect(await goTo("/admin/usuarios/personas/persons")).toBe("home");
  });
});

describe("logout", () => {
  it("cierra sesion en el servidor, limpia el estado local y vuelve al login", async () => {
    mockAxiosPost.mockResolvedValue({});
    expect(await goTo("/logout")).toBe("login");
    expect(mockAxiosPost).toHaveBeenCalledWith("/fake/logout", {}, { withCredentials: true });
    expect(mockClearAuthData).toHaveBeenCalled();
  });

  it("si el servidor falla, la sesion local se limpia igual", async () => {
    // Importante: un backend caido no puede dejar al usuario atrapado dentro de la aplicacion.
    mockAxiosPost.mockRejectedValue(new Error("500"));
    expect(await goTo("/logout")).toBe("login");
    expect(mockClearAuthData).toHaveBeenCalled();
  });

  // ── EL REGISTRO EN TRES PASOS (C8) ────────────────────────────────────────────────────────────
  //
  // ⚠️ Esto prueba la MITAD AMABLE. La puerta de verdad esta en el backend
  // (`exigeVerificacionCompleta`): quien tenga el token llama a la API y se salta el navegador
  // entero. Lo de aqui es que no se coma un 403 sin saber que hacer.
  describe("el registro en tres pasos", () => {
    it("sin el correo verificado, cualquier ruta lleva al paso del correo", async () => {
      mockEstadoDeVerificacion.mockResolvedValue({ correo: false, telefono: false, completo: false });
      expect(await goTo("/home")).toBe("registro-correo");
      expect(await goTo("/perfil")).toBe("registro-correo");
    });

    it("con el correo hecho pero no el telefono, lleva al del telefono", async () => {
      mockEstadoDeVerificacion.mockResolvedValue({ correo: true, telefono: false, completo: false });
      expect(await goTo("/home")).toBe("registro-telefono");
    });

    // Si no, se quedaria dando vueltas: el guard lo mandaria al paso, y el paso volveria a disparar
    // el guard.
    it("estando YA en el paso que le toca, se le deja", async () => {
      mockEstadoDeVerificacion.mockResolvedValue({ correo: false, telefono: false, completo: false });
      expect(await goTo("/registro/correo")).toBe("registro-correo");
      mockEstadoDeVerificacion.mockResolvedValue({ correo: true, telefono: false, completo: false });
      expect(await goTo("/registro/telefono")).toBe("registro-telefono");
    });

    // Dos pruebas y no una: la segunda navegacion partiria de /home, y redirigir a /home desde
    // /home es una navegacion duplicada que vue-router aborta --el test mediria eso y no la regla.
    it("con todo verificado, la pantalla del correo ya no tiene nada que ofrecer", async () => {
      expect(await goTo("/registro/correo")).toBe("home");
    });

    it("con todo verificado, la del telefono tampoco", async () => {
      expect(await goTo("/registro/telefono")).toBe("home");
    });

    // ⚠️ REPORTADO POR EL DUENO: el boton «Salir» de las pantallas de registro no funcionaba. Este
    // guard corre ANTES del `beforeEnter` de `/logout`, asi que la sesion a medio verificar quedaba
    // ATRAPADA y la maquina inservible para la siguiente persona que quisiera entrar.
    it("salir SIEMPRE se puede, aunque falte verificar", async () => {
      mockEstadoDeVerificacion.mockResolvedValue({ correo: false, telefono: false, completo: false });
      expect(await goTo("/logout")).toBe("login");
    });

    // Si el servidor no contesta, el guard NO encierra a nadie: la puerta de verdad esta en el
    // backend, asi que dejar pasar aqui no abre nada --y bloquear si dejaria a la gente atrapada en
    // una pantalla de verificacion por un fallo de red.
    it("si el servidor no contesta, no encierra a nadie", async () => {
      mockEstadoDeVerificacion.mockRejectedValue(new Error("sin red"));
      expect(await goTo("/home")).toBe("home");
    });
  });
});