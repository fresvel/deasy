// LA NAVEGACIÓN DEL ASIDE: UNA SOLA DEFINICIÓN (F33.P3.T4 y F33.P3.T7, D-26).
//
// Hasta el 2026-12-01 cada pantalla rellenaba su aside: /home y /home/documentos con cuatro accesos
// sueltos (`accesosDelEspacio.js`), /home/firmas con sus tres anclas, /perfil con el dossier y /admin y
// /procesos con sus grupos. Al navegar el menú cambiaba de forma y de contenido. Ahora hay cuatro GRUPOS
// ESTABLES, los mismos en todas las pantallas, y la monta el shell (`AppWorkspaceShell`):
//
//   Mi espacio · Mi perfil · Gestión de procesos · Gestión del sistema
//
// Firmas no es un grupo (ampliación de D-26, F33.P3.T7): es una entrada de Mi espacio que abre la
// página de firmas, /home/firmas. Las cinco anclas que tuvo (una por tarjeta de esa página) repetían
// lo que la página ya enseña.
//
// Cada entrada lleva el permiso que abre su destino (`puede`), y cada grupo el perfil que abre su
// ruta (la misma puerta que el router). Un grupo sin entradas visibles no aparece. Las de gestión
// siguen la regla de la pantalla de gestión (F33.P3.T2): un grupo de tablas sale si la cuenta puede
// escribir en alguna de ellas (`gruposDeGestion.js`, la misma lista que usa `AdminView`); en el
// ámbito del sistema cuenta también la trazabilidad que la cuenta lee (F33.P3.T9).
//
// EL ADMINISTRADOR GESTIONA TODO DESDE /admin (F33.P3.T9): «Gestión del sistema» lleva los siete
// grupos, y «Gestión de procesos» sólo sale a quien configura procesos SIN administrar el sistema. Al
// Administrador, /procesos lo devuelve el router a /admin.
//
// Los nombres son los de hoy, por decisión del dueño (D-26). «Mis datos» irá en Mi perfil cuando
// exista esa pantalla: hoy no hay destino y no se enseña.
//
// Es una función pura de (ruta, usuario, tablas): no lee el router ni el almacén, y así se prueba
// con los permisos de las tres cuentas reales sin montar nada.
import {
  IconChecklist,
  IconFileDescription,
  IconHome,
  IconInbox,
  IconSettings,
  IconSignature,
  IconSitemap,
  IconUser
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
  tablasDelAmbito
} from "@/modules/admin/gruposDeGestion.js";
import { resolveWorkspaceAdminGroupIcon, resolveWorkspaceProfileMenuIcon } from "@/shared/utils/workspaceNavIcons.js";

const esRuta = (route, ...nombres) => nombres.includes(route?.name);

/** Los dos grupos de lo propio. Su ruta exige el espacio de usuario (la misma puerta del router). */
const GRUPOS_DE_LO_PROPIO = [
  {
    key: "mi-espacio",
    title: "Mi espacio",
    icon: IconHome,
    rutas: ["home", "home-processes", "home-bandejas", "home-documents", "home-signatures", "home-templates"],
    perfil: tieneEspacioDeUsuario,
    entradas: [
      // SIN ENTRADA A LA PORTADA (dueño, 2026-12-01, F33.P3.T10): como en los grupos de gestión, el
      // grupo sólo lleva secciones. A /home se llega por el logo de la cabecera.
      // «Mis procesos» tiene ruta propia desde el 2026-12-04 (/home/procesos): antes era
      // `?section=processes` dentro de /home (F32.P3.T6), y esa query sigue llevando allí.
      { key: "mis-procesos", label: "Mis procesos", icon: IconChecklist, permiso: ["mis_tareas", "leer"],
        to: { name: "home-processes" }, activa: (route) => esRuta(route, "home-processes") },
      // «Bandejas» (D-55, F36.P3.T4): lo que se inicia cuando uno quiere —un encargo, lo de un
      // proceso permanente— y lo que llega por esa vía. Junto a «Mis procesos», que queda para lo
      // periódico, y con su mismo permiso: son las dos mitades de lo que la persona tiene entre manos.
      { key: "bandejas", label: "Bandejas", icon: IconInbox, permiso: ["mis_tareas", "leer"],
        to: { name: "home-bandejas" }, activa: (route) => esRuta(route, "home-bandejas") },
      // La página de firmas entera: sus tarjetas (turnos, solicitar, validar…) son su menú (F33.P3.T7).
      { key: "firmas", label: "Firmas", icon: IconSignature, permiso: ["firmas", "leer"],
        to: { name: "home-signatures" }, activa: (route) => esRuta(route, "home-signatures") },
      { key: "centro-documental", label: "Centro documental", icon: IconFileDescription,
        permiso: ["mis_documentos", "leer"], to: { name: "home-documents" },
        activa: (route) => esRuta(route, "home-documents") }
      // «Mis plantillas» (`home-templates`) NO tiene entrada aquí: se llega por su tarjeta de la
      // portada de /home, y el dueño no quiso las dos (2026-12-04). La ruta sí es de este grupo.
    ]
  },
  {
    key: "mi-perfil",
    title: "Mi perfil",
    icon: IconUser,
    rutas: ["perfil", ...PROFILE_SECTIONS.map((section) => section.name)],
    perfil: tieneEspacioDeUsuario,
    entradas: [
      // SIN ENTRADA A LA PORTADA (dueño, 2026-12-01, F33.P3.T10): la portada de /perfil (el dossier y
      // los cargos) se abre desde el menú de la cuenta y desde la tarjeta de perfil del aside. Antes
      // fue «Resumen» (F33.P3.T8), y antes «Mi dossier» y «Mis cargos», que abrían la misma página.
      ...PROFILE_SECTIONS.map((section) => ({
        key: section.slug,
        label: section.label,
        icon: resolveWorkspaceProfileMenuIcon(section.icon, section.label).icon,
        permiso: ["mi_dossier", "leer"],
        to: { name: section.name },
        activa: (route) => esRuta(route, section.name)
      }))
    ]
  }
];

/** Los dos grupos de la gestión: sus entradas son los grupos de tablas del ámbito que se pueden escribir. */
const GRUPOS_DE_GESTION = [
  { key: "gestion-procesos", title: "Gestión de procesos", icon: IconSitemap, ambito: "procesos",
    perfil: (user) => gestionaProcesos(user) && !gestionaElSistema(user) },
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
  const gestion = GRUPOS_DE_GESTION
    .filter((grupo) => grupo.perfil(user))
    .map((grupo) => ({ grupo, entradas: entradasDeGestion(grupo, tablasDelAmbito(grupo.ambito, tablas, user)) }));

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
