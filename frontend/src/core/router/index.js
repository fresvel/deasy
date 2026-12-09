import { createRouter, createWebHistory } from "vue-router";
import Login from "@/modules/auth/views/LoginView.vue";
import Register from "@/modules/auth/views/RegisterView.vue";
import RecoverPassword from "@/modules/auth/views/RecoverPasswordView.vue";
import RecoverEmail from "@/modules/auth/views/RecoverEmailView.vue";
import SystemBootstrapView from "@/modules/auth/views/SystemBootstrapView.vue";
import RegistroCorreo from "@/modules/auth/views/RegistroCorreoView.vue";
import RegistroTelefono from "@/modules/auth/views/RegistroTelefonoView.vue";
import VerificacionService from "@/modules/auth/services/VerificacionService";
import HomeView from "@/modules/home/views/HomeView.vue";
import SignatureCenterView from "@/modules/firmas/views/SignatureCenterView.vue";
import DocumentCenterView from "@/modules/home/views/DocumentCenterView.vue";
import MisPlantillasView from "@/modules/home/views/MisPlantillasView.vue";
import PerfilView from "@/modules/perfil/views/PerfilView.vue";
import ProfileHomePanel from "@/modules/perfil/components/ProfileHomePanel.vue";
import TitulosSection from "@/modules/perfil/components/sections/TitulosSection.vue";
import LaboralSection from "@/modules/perfil/components/sections/LaboralSection.vue";
import ReferenciasSection from "@/modules/perfil/components/sections/ReferenciasSection.vue";
import CapacitacionSection from "@/modules/perfil/components/sections/CapacitacionSection.vue";
import CertificacionSection from "@/modules/perfil/components/sections/CertificacionSection.vue";
import InvestigacionSection from "@/modules/perfil/components/sections/InvestigacionSection.vue";
import AdminView from "@/modules/admin/views/AdminView.vue";
import { isTokenValid, clearAuthData } from "@/core/utils/tokenUtils.js";
import {
  getDefaultAuthenticatedRoute,
  gestionaElSistema,
  gestionaProcesos,
  tieneEspacioDeUsuario
} from "@/core/utils/accessControl.js";
import axios from "@/core/services/httpClient";
import { API_ROUTES } from "@/core/config/apiConfig";
import SystemBootstrapService from "@/modules/auth/services/SystemBootstrapService";

const routes = [
  { path: "/", name: "login", component: Login },
  { path: "/home", name: "home", component: HomeView, meta: { requiresUserSpace: true } },
  // «Mis procesos» (2026-12-04): el tablero de todo lo de la persona, con ruta propia. Lo pinta
  // HomeView, porque las acciones de cada entregable viven allí.
  { path: "/home/procesos", name: "home-processes", component: HomeView, meta: { requiresUserSpace: true } },
  // «Bandejas» (D-55, F36.P3.T4): lo que la persona inicia cuando quiere. Sin parámetro, las tarjetas
  // de menú; con él, la bandeja de esa tarjeta. La pinta HomeView por lo mismo que el tablero.
  { path: "/home/bandejas/:bandeja?", name: "home-bandejas", component: HomeView, meta: { requiresUserSpace: true } },
  { path: "/home/documentos", name: "home-documents", component: DocumentCenterView, meta: { requiresUserSpace: true } },
  { path: "/home/firmas", name: "home-signatures", component: SignatureCenterView, meta: { requiresUserSpace: true } },
  // «Mis plantillas» (F25.P3.T17): las plantillas que la persona creó al encargar, con ruta propia
  // como sus dos hermanas.
  { path: "/home/plantillas", name: "home-templates", component: MisPlantillasView, meta: { requiresUserSpace: true } },
  // /perfil es un LAYOUT con rutas hijas: cada seccion del dossier tiene URL propia, asi que ya se puede
  // enlazar, recargar con F5 y volver con el boton atras. Antes eran 7 ficheros *View.vue que NO eran
  // rutas: pestanas conmutadas por un string en espanol con tilde.
  {
    path: "/perfil",
    component: PerfilView,
    // El meta se hereda a los hijos, asi que basta declararlo aqui para blindar /perfil/* entero.
    meta: { requiresUserSpace: true },
    children: [
      { path: "", name: "perfil", component: ProfileHomePanel },
      { path: "formacion", name: "perfil-formacion", component: TitulosSection },
      { path: "experiencia", name: "perfil-experiencia", component: LaboralSection },
      { path: "referencias", name: "perfil-referencias", component: ReferenciasSection },
      { path: "capacitacion", name: "perfil-capacitacion", component: CapacitacionSection },
      { path: "certificacion", name: "perfil-certificacion", component: CertificacionSection },
      { path: "investigacion", name: "perfil-investigacion", component: InvestigacionSection }
    ]
  },
  // /perfil/certificados-firma se retiró el 2026-12-01: los certificados son un modal
  // (`TarjetaCertificados`), en /perfil y en /home/firmas. La URL vieja lleva a /perfil, donde está
  // su tarjeta, para que un marcador no acabe en una página en blanco.
  { path: "/perfil/certificados-firma", redirect: { name: "perfil" } },
  { path: "/register", name: "register", component: Register },
  { path: "/recover-password", name: "recover-password", component: RecoverPassword },
  // «Olvidé mi correo», que NO es «olvidé mi contraseña»: pide el documento y la contraseña.
  { path: "/recover-email", name: "recover-email", component: RecoverEmail },
  { path: "/setup", name: "system-bootstrap", component: SystemBootstrapView },
  // /admin y /procesos son la MISMA vista con dos ámbitos (2026-12-01). Desde F33.P3.T9 /admin lleva
  // los siete grupos y /procesos es sólo de quien gestiona procesos sin administrar el sistema: quién
  // va a cuál lo decide el guard (`rutaDeGestion`, abajo), porque depende de la cuenta.
  { path: "/admin/:section?/:item?/:table?", name: "admin", component: AdminView, props: { ambito: "sistema" }, meta: { requiresAdminAccess: true } },
  { path: "/procesos/:section?/:item?/:table?", name: "process-management", component: AdminView, props: { ambito: "procesos" }, meta: { requiresProcessManagementAccess: true } },
  // El registro en TRES PASOS (C8). Son rutas de sesion --hacen falta el token que devuelve el
  // alta-- pero NO exigen la cuenta completa: son justamente lo que la completa.
  { path: '/registro/correo', name: 'registro-correo', component: RegistroCorreo, meta: { pasoDelRegistro: 'correo' } },
  { path: '/registro/telefono', name: 'registro-telefono', component: RegistroTelefono, meta: { pasoDelRegistro: 'telefono' } },
  {
    path: "/logout",
    name: "logout",
    beforeEnter: async () => {
      try {
        await axios.post(API_ROUTES.USERS_LOGOUT, {}, { withCredentials: true });
      } catch (error) {
        console.error('Error al cerrar sesión en el servidor:', error);
      }
      clearAuthData();
      return '/';
    }
  }
];

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes
});

// LAS SECCIONES QUE TIENEN LAS DOS RUTAS DE GESTIÓN: los grupos del ámbito `procesos`
// (`AMBITOS_DE_GESTION` de `gruposDeGestion.js`, por su slug). Van escritas aquí y no importadas
// porque ese módulo arrastra el cliente HTTP; `index.test.js` comprueba que coinciden.
export const SECCIONES_DE_PROCESOS = Object.freeze(["procesos", "tareas", "documentos"]);

// EL ADMINISTRADOR GESTIONA TODO DESDE /admin (F33.P3.T9, ampliación de D-26). Quien administra el
// sistema y pide /procesos va a /admin con la misma sección; quien sólo gestiona procesos y pide una
// sección de procesos en /admin --un marcador de antes del 2026-12-01-- va a /procesos. No hay bucle:
// cada desvío exige lo contrario del otro (`gestionaElSistema` sí / no).
const rutaDeGestion = (to) => {
  const conLoMismo = (name) => ({ name, params: to.params, query: to.query, hash: to.hash });
  if (to.name === "process-management" && gestionaElSistema()) return conLoMismo("admin");
  if (to.name === "admin" && SECCIONES_DE_PROCESOS.includes(to.params?.section)
    && !gestionaElSistema() && gestionaProcesos()) {
    return conLoMismo("process-management");
  }
  return null;
};

router.beforeEach(async (to) => {
  const token = localStorage.getItem('token');
  // `/recover-email` faltó aquí hasta el 2026-12-01: «¿Olvidaste tu correo?» devolvía al login.
  const publicRoutes = ['/', '/register', '/recover-password', '/recover-email', '/setup'];
  let bootstrapStatus = null;

  try {
    bootstrapStatus = await SystemBootstrapService.getStatus();
  } catch (error) {
    console.warn("No se pudo obtener el estado de bootstrap:", error?.message || error);
  }

  if (bootstrapStatus?.installationMode && bootstrapStatus.installationMode !== "normal") {
    if (token) {
      clearAuthData();
    }
    if (to.name !== "system-bootstrap") {
      return { name: "system-bootstrap" };
    }
    return;
  }

  if (bootstrapStatus?.installationMode === "normal" && to.name === "system-bootstrap") {
    if (token && isTokenValid(token)) {
      return getDefaultAuthenticatedRoute();
    }
    return "/";
  }

  if (publicRoutes.includes(to.path)) {
    if (token && isTokenValid(token) && to.path === '/') {
      return getDefaultAuthenticatedRoute();
    }
    if (token && !isTokenValid(token)) {
      clearAuthData();
    }
    return;
  }

  if (!token || !isTokenValid(token)) {
    if (token) clearAuthData();
    return '/';
  }

  // Se mira el meta, no el nombre: con /perfil convertido en layout, sus hijos tienen nombre propio
  // (perfil-formacion...) y una lista de nombres los dejaria pasar. El meta lo heredan del padre.
  // ── EL REGISTRO EN TRES PASOS ───────────────────────────────────────────────────────────────
  //
  // ⚠️ ESTO ES LA MITAD AMABLE, NO LA PUERTA. La puerta esta en el backend
  // (`exigeVerificacionCompleta`), y tiene que estarlo: quien tenga el token llama a la API y se
  // salta el navegador entero. Este repositorio ya tropezo con eso --«El bloqueo era solo visual: la
  // API los servia igual»--. Lo de aqui existe para LLEVAR a la pantalla que falta, en vez de dejar
  // que alguien se coma un 403 sin saber que hacer.
  //
  // Se PREGUNTA al servidor y no se lee la copia guardada al iniciar sesion: el estado cambia por
  // fuera del navegador --el correo se verifica pulsando un enlace, el telefono lo confirma un
  // mensaje que llega a `channels`--, y una copia rancia mandaria a verificar lo ya verificado sin
  // forma de salir del bucle.
  // Con `try/catch` y no con `.catch()`: asi tambien se sostiene si `estado()` devuelve algo que no
  // es una promesa. Un guard que revienta deja la navegacion colgada, y el sintoma --una pantalla
  // en blanco-- no se parece en nada a la causa.
  let estadoDeVerificacion = null;
  try {
    estadoDeVerificacion = await VerificacionService.estado();
  } catch {
    // Si el servidor no contesta NO se encierra a nadie: la puerta de verdad esta en el backend,
    // asi que dejar pasar aqui no abre nada --y bloquear si dejaria a la gente atrapada en una
    // pantalla de verificacion por un fallo de red.
    estadoDeVerificacion = null;
  }
  const pasoPendiente = VerificacionService.primerPasoPendiente(estadoDeVerificacion);
  const RUTA_DEL_PASO = { correo: '/registro/correo', telefono: '/registro/telefono' };

  // ⚠️ SALIR NUNCA SE BLOQUEA. Este guard corre ANTES del `beforeEnter` de `/logout`, asi que sin
  // esta linea la sesion a medio verificar quedaba ATRAPADA: el boton «Salir» redirigia al paso
  // pendiente y nunca llegaba a cerrarse. Y no es un incordio menor --deja la maquina inservible
  // para la siguiente persona que quiera entrar, que es justo lo que reporto el dueno.
  //
  // Cualquier puerta que no se pueda abrir desde dentro esta mal, por buenas que sean sus razones.
  if (pasoPendiente && to.path !== '/logout') {
    // Si ya esta en el paso que le toca se le deja; si no, se le lleva.
    return to.meta?.pasoDelRegistro === pasoPendiente ? undefined : RUTA_DEL_PASO[pasoPendiente];
  }
  // Y al reves: con todo hecho, estas pantallas no tienen nada que ofrecer.
  if (to.meta?.pasoDelRegistro) {
    return getDefaultAuthenticatedRoute();
  }

  // LAS TRES PUERTAS SON LOS TRES PERFILES de `accessControl`, deducidos de los permisos (F33.P3.T1):
  // ninguna pregunta por un rol. Quien llama a una puerta que no le toca va a SU ruta de entrada
  // --no a una fija: hasta el 2026-12-01 se caia a `/home` o a `/admin` sin mirar si se podia entrar--,
  // y esa ruta nunca es una puerta cerrada para el (en el peor caso, `/logout`).
  const desvio = rutaDeGestion(to);
  if (desvio) {
    return desvio;
  }
  const negado =
    (to.meta?.requiresUserSpace && !tieneEspacioDeUsuario()) ||
    (to.meta?.requiresProcessManagementAccess && !gestionaProcesos()) ||
    (to.meta?.requiresAdminAccess && !gestionaElSistema());
  if (negado) {
    return getDefaultAuthenticatedRoute();
  }
});

export default router;
