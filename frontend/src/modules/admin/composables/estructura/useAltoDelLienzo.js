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

export const useAltoDelLienzo = (lienzo) => {
  const alto = ref(null);
  const medir = () => {
    const elemento = lienzo.value;
    if (!elemento) return;
    alto.value = altoDisponible(window.innerHeight, elemento.getBoundingClientRect().top);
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
