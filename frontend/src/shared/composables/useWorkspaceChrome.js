import { ref } from "vue";

/** Umbral de escritorio: el `xl` de Tailwind, el mismo que usa la rejilla del shell. */
const DESKTOP_BREAKPOINT = 1280;

/**
 * Estado del chrome del workspace: el menu lateral y el panel de notificaciones.
 *
 * Las vistas que montan AppWorkspaceShell (admin, perfil, procesos, home, documentos, firmas) repetian
 * este estado y sus handlers a mano, con tres nombres distintos para lo mismo (`vmenu` / `menuOpen` /
 * `showMenu`) y el numero magico 1280 escrito diez veces en tres ficheros. Este composable los junto, y
 * desde F32.P5.T8 (2026-12-01) lo usa UN SOLO sitio: el propio shell. Las vistas ya no le llevan el
 * estado ni le atienden los eventos; /home, que antepone su propio escalado al rail de navegacion
 * primaria, lo hace consumiendo el evento `primary-nav` del shell.
 *
 * Lo que NO entra aqui: la identidad del usuario (`useCurrentUser.js`), que la vista sigue pasando al
 * shell porque /perfil la cambia al subir la foto.
 */
export function useWorkspaceChrome() {
  const isClient = typeof window !== "undefined";
  // La barra viene abierta en escritorio y cerrada en movil. UNA regla para las seis pantallas.
  //
  // ⚠️ AQUI HABIA UN PARAMETRO `menuOpenByDefault`, Y CON EL LA EXCEPCION DE PROCESOS.
  // Este mismo comentario decia: «procesos es el unico que arranca siempre cerrado… la discrepancia es
  // 3 contra 1 y probablemente sea un descuido, pero unificarla es una decision de producto». El dueño
  // la tomo el 2026-08-22: **se unifica**. Con `/procesos` sin la excepcion, el parametro se queda sin
  // consumidor, y un parametro sin consumidor no es una API sino una puerta abierta a que la
  // discrepancia vuelva. Se retira con ella.
  //
  // 🪤 De donde salio la confusion: la barra plegada mide 88 px (`xl:w-22`) y la abierta 282
  // (`--ancho-barra-lateral`), asi que medir el ancho hacia pensar que habia DOS asides. Es uno solo,
  // en `SMenu.vue`, montado por `AppWorkspaceShell` en un unico sitio; lo que cambiaba era su ESTADO.
  const menuOpen = ref(isClient ? window.innerWidth >= DESKTOP_BREAKPOINT : true);
  const showNotify = ref(false);

  const toggleMenu = () => {
    menuOpen.value = !menuOpen.value;
  };
  const closeMenu = () => {
    menuOpen.value = false;
  };
  const toggleNotify = () => {
    showNotify.value = !showNotify.value;
  };
  const closeNotify = () => {
    showNotify.value = false;
  };

  /**
   * Reaccion del rail de navegacion primaria: en escritorio alterna la barra (y la abre si se venia de
   * otra seccion); en movil siempre la abre, porque ahi el rail es el unico modo de sacarla.
   */
  const revealSidebarForNav = ({ active } = {}) => {
    if (!isClient) return;
    if (window.innerWidth >= DESKTOP_BREAKPOINT) {
      menuOpen.value = active ? !menuOpen.value : true;
      return;
    }
    menuOpen.value = true;
  };

  return { isClient, menuOpen, showNotify, toggleMenu, closeMenu, toggleNotify, closeNotify, revealSidebarForNav };
}
