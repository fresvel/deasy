import { computed, getCurrentScope, onScopeDispose, ref } from "vue";

/** Umbral de escritorio: el `xl` de Tailwind, el mismo que usa la rejilla del shell. */
const DESKTOP_BREAKPOINT = 1280;
const CONSULTA_ESCRITORIO = `(min-width: ${DESKTOP_BREAKPOINT}px)`;

/**
 * Estado del chrome del workspace: el menu lateral y el panel de notificaciones.
 *
 * Las vistas que montan AppWorkspaceShell (admin, perfil, procesos, home, documentos, firmas) repetian
 * este estado y sus handlers a mano, con tres nombres distintos para lo mismo (`vmenu` / `menuOpen` /
 * `showMenu`) y el numero magico 1280 escrito diez veces en tres ficheros. Este composable los junto, y
 * desde F32.P5.T8 (2026-12-01) lo usa UN SOLO sitio: el propio shell. Las vistas ya no le llevan el
 * estado ni le atienden los eventos. La reaccion al menu superior (`revealSidebarForNav`) se fue con
 * el menu (F33.P3.T6, 2026-12-01).
 *
 * Lo que NO entra aqui: la identidad del usuario (`useCurrentUser.js`), que la vista sigue pasando al
 * shell porque /perfil la cambia al subir la foto.
 */
export function useWorkspaceChrome() {
  const isClient = typeof window !== "undefined";

  /* EN ESCRITORIO EL ASIDE NO SE PLIEGA (F33.P3.T15, ampliación de D-26): siempre abierto, sin el
     botón de tres rayas. `menuOpen` es sólo lo que pide ese botón en móvil, y `asideAbierto` lo que
     se pinta. Se vigila el umbral con `matchMedia`: al cruzarlo, en cualquier sentido, la petición
     del móvil se olvida, así que al volver a estrecho el aside arranca cerrado.
     (Retirados aquí: el rail plegado de 88 px, el vistazo y el plegado por clic fuera.) */
  const consulta = isClient && typeof window.matchMedia === "function"
    ? window.matchMedia(CONSULTA_ESCRITORIO)
    : null;
  const esEscritorio = ref(
    consulta ? consulta.matches : !isClient || window.innerWidth >= DESKTOP_BREAKPOINT
  );
  const menuOpen = ref(false);
  const showNotify = ref(false);
  const asideAbierto = computed(() => esEscritorio.value || menuOpen.value);

  const alCruzarElUmbral = (evento) => {
    esEscritorio.value = evento.matches;
    menuOpen.value = false;
  };
  if (consulta && getCurrentScope()) {
    consulta.addEventListener("change", alCruzarElUmbral);
    onScopeDispose(() => consulta.removeEventListener("change", alCruzarElUmbral));
  }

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

  return {
    isClient,
    esEscritorio,
    menuOpen,
    asideAbierto,
    showNotify,
    toggleMenu,
    closeMenu,
    toggleNotify,
    closeNotify
  };
}
