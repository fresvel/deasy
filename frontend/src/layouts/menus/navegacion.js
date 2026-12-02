// LA NAVEGACIÓN DEL ASIDE: UNA SOLA DEFINICIÓN (F33.P3.T4, D-26).
//
// Hasta el 2026-12-01 cada pantalla rellenaba su aside: /home y /home/documentos con cuatro accesos
// sueltos (`accesosDelEspacio.js`), /home/firmas con sus tres anclas, /perfil con el dossier y /admin y
// /procesos con sus grupos. Al navegar el menú cambiaba de forma y de contenido. Ahora hay cinco GRUPOS
// ESTABLES, los mismos en todas las pantallas, y la monta el shell (`AppWorkspaceShell`):
//
//   Mi espacio · Firmas · Mi perfil · Gestión de procesos · Gestión del sistema
//
// Cada entrada lleva el permiso que abre su destino (`puede`), y cada grupo el perfil que abre su
// ruta (la misma puerta que el router). Un grupo sin entradas visibles no aparece. Las de gestión
// siguen la regla de la pantalla de gestión (F33.P3.T2): un grupo de tablas sale si la cuenta puede
// escribir en alguna de ellas (`gruposDeGestion.js`, la misma lista que usa `AdminView`).
//
// Los nombres son los de hoy, por decisión del dueño (D-26). «Mis datos» irá en Mi perfil cuando
// exista esa pantalla: hoy no hay destino y no se enseña.
//
// Es una función pura de (ruta, usuario, tablas): no lee el router ni el almacén, y así se prueba
// con los permisos de las tres cuentas reales sin montar nada.
import {
  IconBriefcase,
  IconCertificate,
  IconChecklist,
  IconFileDescription,
  IconFiles,
  IconHome,
  IconMessages,
  IconSettings,
  IconShieldCheck,
  IconSignature,
  IconSitemap,
  IconUser,
  IconUserCheck
} from "@tabler/icons-vue";
import {
  gestionaElSistema,
  gestionaProcesos,
  puede,
  tieneEspacioDeUsuario
} from "@/core/utils/accessControl.js";
import { PROFILE_SECTIONS } from "@/modules/perfil/profileSections.js";
import {
  AMBITOS_DE_GESTION,
  grupoTieneTablas,
  gruposDelAmbito,
  slugifySection,
  tablasEscribibles
} from "@/modules/admin/gruposDeGestion.js";
import { resolveWorkspaceAdminGroupIcon, resolveWorkspaceProfileMenuIcon } from "@/shared/utils/workspaceNavIcons.js";

const ANCLA_MIS_CARGOS = "#mis-cargos";

const esRuta = (route, ...nombres) => nombres.includes(route?.name);
const hashDe = (route) => route?.hash || "";
const seccionDeHome = (route) => (typeof route?.query?.section === "string" ? route.query.section : "");

// Una entrada de firmas es un ANCLA de /home/firmas (la tarjeta de su lanzador). Se conservan como
// destinos: así eran las del aside de firmas, y el shell se desplaza al ancla al llegar.
const entradaDeFirma = (key, label, icon, ancla, permiso) => ({
  key,
  label,
  icon,
  permiso,
  to: { name: "home-signatures", hash: ancla },
  activa: (route) => esRuta(route, "home-signatures") && hashDe(route) === ancla
});

/** Los tres grupos de lo propio. Su ruta exige el espacio de usuario (la misma puerta del router). */
const GRUPOS_DE_LO_PROPIO = [
  {
    key: "mi-espacio",
    title: "Mi espacio",
    icon: IconHome,
    rutas: ["home", "home-documents"],
    perfil: tieneEspacioDeUsuario,
    entradas: [
      { key: "inicio", label: "Inicio", icon: IconHome, to: { name: "home" },
        activa: (route) => esRuta(route, "home") && !seccionDeHome(route) },
      // «Mis procesos» vive dentro de /home: `?section=processes`, que HomeView lee al montar (F32.P3.T6).
      { key: "mis-procesos", label: "Mis procesos", icon: IconChecklist, permiso: ["mis_tareas", "leer"],
        to: { name: "home", query: { section: "processes" } },
        activa: (route) => esRuta(route, "home") && seccionDeHome(route) === "processes" },
      { key: "centro-documental", label: "Centro documental", icon: IconFileDescription,
        permiso: ["mis_documentos", "leer"], to: { name: "home-documents" },
        activa: (route) => esRuta(route, "home-documents") }
    ]
  },
  {
    key: "firmas",
    title: "Firmas",
    icon: IconSignature,
    rutas: ["home-signatures"],
    perfil: tieneEspacioDeUsuario,
    entradas: [
      entradaDeFirma("turnos", "Turnos por firmar", IconChecklist, "#signature-launcher-pending", ["firmas", "firmar"]),
      entradaDeFirma("solicitar", "Solicitar firmas", IconMessages, "#signature-launcher-request", ["firmas", "pedir"]),
      entradaDeFirma("validar", "Validar documento", IconShieldCheck, "#signature-launcher-validate", ["firmas", "leer"]),
      entradaDeFirma("multifirmador", "Multifirmador", IconFiles, "#signature-launcher-multi", ["firmas", "firmar"]),
      entradaDeFirma("certificados", "Certificados de firma", IconCertificate, "#signature-launcher-certificados", ["firmas", "leer"])
    ]
  },
  {
    key: "mi-perfil",
    title: "Mi perfil",
    icon: IconUser,
    rutas: ["perfil", ...PROFILE_SECTIONS.map((section) => section.name)],
    perfil: tieneEspacioDeUsuario,
    entradas: [
      { key: "mi-dossier", label: "Mi dossier", icon: IconUserCheck, permiso: ["mi_dossier", "leer"],
        to: { name: "perfil" }, activa: (route) => esRuta(route, "perfil") && hashDe(route) !== ANCLA_MIS_CARGOS },
      ...PROFILE_SECTIONS.map((section) => ({
        key: section.slug,
        label: section.label,
        icon: resolveWorkspaceProfileMenuIcon(section.icon, section.label).icon,
        permiso: ["mi_dossier", "leer"],
        to: { name: section.name },
        activa: (route) => esRuta(route, section.name)
      })),
      // El panel de cargos está en la portada de /perfil; lo sirve `/users/:id/menu` (`mi_cuenta.leer`).
      { key: "mis-cargos", label: "Mis cargos", icon: IconBriefcase, permiso: ["mi_cuenta", "leer"],
        to: { name: "perfil", hash: ANCLA_MIS_CARGOS },
        activa: (route) => esRuta(route, "perfil") && hashDe(route) === ANCLA_MIS_CARGOS }
    ]
  }
];

/** Los dos grupos de la gestión: sus entradas son los grupos de tablas del ámbito que se pueden escribir. */
const GRUPOS_DE_GESTION = [
  { key: "gestion-procesos", title: "Gestión de procesos", icon: IconSitemap, ambito: "procesos", perfil: gestionaProcesos },
  { key: "gestion-sistema", title: "Gestión del sistema", icon: IconSettings, ambito: "sistema", perfil: gestionaElSistema }
];
GRUPOS_DE_GESTION.forEach((grupo) => { grupo.rutas = [AMBITOS_DE_GESTION[grupo.ambito].ruta]; });

const entradasDeGestion = (grupo, tablasVisibles) => {
  const ruta = AMBITOS_DE_GESTION[grupo.ambito].ruta;
  return gruposDelAmbito(grupo.ambito)
    .filter((grupoDeTablas) => grupoTieneTablas(grupoDeTablas, tablasVisibles))
    .map((grupoDeTablas) => {
      const slug = slugifySection(grupoDeTablas.label);
      return {
        key: grupoDeTablas.key,
        label: grupoDeTablas.label,
        icon: resolveWorkspaceAdminGroupIcon(grupoDeTablas.key).icon,
        to: { name: ruta, params: { section: slug } },
        activa: (route) => esRuta(route, ruta) && route?.params?.section === slug
      };
    });
};

/** La clave del grupo al que pertenece la pantalla en curso, o "" si ninguno. */
export const grupoDeLaRuta = (route) =>
  [...GRUPOS_DE_LO_PROPIO, ...GRUPOS_DE_GESTION].find((grupo) => grupo.rutas.includes(route?.name))?.key || "";

const aEntrada = (entrada, route) => ({
  key: entrada.key,
  label: entrada.label,
  icon: entrada.icon,
  to: entrada.to,
  title: entrada.label,
  active: Boolean(entrada.activa?.(route))
});

/**
 * Los grupos que ve esta cuenta en esta ruta, en la forma de `AppNavGroups` (sin `open`: lo pone el
 * shell). `tablas` es el catálogo de `/admin/sql/meta`; sin él, los grupos de gestión no tienen
 * entradas y no salen.
 */
export const gruposDeNavegacion = ({ route, user, tablas = [] } = {}) => {
  const propios = GRUPOS_DE_LO_PROPIO
    .filter((grupo) => grupo.perfil(user))
    .map((grupo) => ({
      grupo,
      entradas: grupo.entradas.filter((entrada) => !entrada.permiso || puede(...entrada.permiso, user))
    }));
  const visibles = tablasEscribibles(tablas, user);
  const gestion = GRUPOS_DE_GESTION
    .filter((grupo) => grupo.perfil(user))
    .map((grupo) => ({ grupo, entradas: entradasDeGestion(grupo, visibles) }));

  return [...propios, ...gestion]
    .filter(({ entradas }) => entradas.length > 0)
    .map(({ grupo, entradas }) => ({
      key: grupo.key,
      title: grupo.title,
      icon: grupo.icon,
      header: "chevron",
      items: entradas.map((entrada) => aEntrada(entrada, route))
    }));
};

/** ¿Hace falta el catálogo de tablas? Sólo a quien tiene alguna gestión. */
export const necesitaCatalogo = (user) => gestionaProcesos(user) || gestionaElSistema(user);
