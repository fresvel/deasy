/* EL LIENZO DEL MAPA LLEGA HASTA EL PIE DE LA VENTANA (dueño, 2026-11-27).
 *
 * Medía el 70 % del alto de la ventana, fijo, estuviera donde estuviera: con las pestañas encima
 * empezaba más abajo y aun así dejaba un tercio de la pantalla vacío por debajo. Ahora ocupa lo que
 * queda desde donde empieza hasta el pie, menos un margen, así que crece solo si se quita lo que
 * tiene encima —las pestañas, un aviso— y nunca baja de un mínimo que lo deje usable.
 *
 * Se mide, no se calcula con CSS: lo que hay encima del lienzo no tiene alto fijo.
 */
import { nextTick, onBeforeUnmount, onMounted, ref } from "vue";

export const MARGEN_AL_PIE = 24;
export const ALTO_MINIMO = 448;

export const altoDisponible = (altoDeLaVentana, arribaDelLienzo, margen = MARGEN_AL_PIE, minimo = ALTO_MINIMO) =>
  Math.max(minimo, Math.floor(altoDeLaVentana - arribaDelLienzo - margen));

/* El antepasado que desplaza su contenido, si lo hay: es ÉL quien enseña la barra si el lienzo se
   pasa, así que el pie contra el que se mide es el suyo y no el de la ventana. */
const contenedorQueDesplaza = (elemento) => {
  for (let e = elemento.parentElement; e && e !== document.documentElement; e = e.parentElement) {
    if (/(auto|scroll)/.test(getComputedStyle(e).overflowY)) return e;
  }
  return null;
};

export const useAltoDelLienzo = (lienzo) => {
  const alto = ref(null);
  const medir = async () => {
    const elemento = lienzo.value;
    if (!elemento) return;
    const arriba = elemento.getBoundingClientRect().top;
    const contenedor = contenedorQueDesplaza(elemento);
    // SIN BARRA DE DESPLAZAMIENTO (dueño, 2026-11-27). La primera versión medía contra el pie de
    // la VENTANA, y el mapa vive dentro de un contenedor que desplaza y termina 40 px antes: el
    // lienzo se pasaba 16 px y aparecía una barra para desplazar esos 16 px. Se mide contra el
    // pie de ese contenedor, sin margen —el hueco de abajo ya lo ponen sus antepasados—.
    alto.value = contenedor
      ? altoDisponible(contenedor.getBoundingClientRect().bottom - parseFloat(getComputedStyle(contenedor).paddingBottom || 0), arriba, 0)
      : altoDisponible(window.innerHeight, arriba);
    // Y SE COMPRUEBA: si aun así el contenedor desborda —algo ocupa sitio debajo del lienzo—, se
    // le quita justo lo que sobra. Una vez; el mínimo sigue mandando.
    await nextTick();
    const sobra = contenedor ? contenedor.scrollHeight - contenedor.clientHeight : 0;
    if (sobra > 0) alto.value = Math.max(ALTO_MINIMO, alto.value - sobra);
  };
  let observador = null;
  onMounted(async () => {
    await nextTick();
    medir();
    window.addEventListener("resize", medir);
    // Lo de encima puede cambiar de alto sin que cambie la ventana: un aviso que aparece, las
    // pestañas que llegan después. Se vuelve a medir cuando el padre cambia de tamaño.
    if (typeof ResizeObserver !== "undefined" && lienzo.value?.parentElement) {
      observador = new ResizeObserver(medir);
      observador.observe(lienzo.value.parentElement);
    }
  });
  onBeforeUnmount(() => {
    window.removeEventListener("resize", medir);
    observador?.disconnect();
  });
  return { alto, medir };
};
