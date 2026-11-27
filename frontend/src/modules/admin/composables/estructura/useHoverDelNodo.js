/* EL RATÓN SOBRE UN NODO DEL MAPA, CON UN RESPIRO AL SALIR.
 *
 * Los botones de un nodo aparecen al pasar el ratón y van FUERA de su caja: colgando del borde de
 * abajo, a los costados, encima de la franja. Entre la caja y el botón queda un hueco de unos
 * píxeles —es el que deja a la vista el conector del que se arrastra una línea—, y al cruzarlo el
 * ratón «sale» del nodo: sin respiro, el botón desaparecía justo antes de alcanzarlo.
 *
 * Por eso salir no apaga al instante: espera `retardo` ms, y volver a entrar lo cancela.
 */
import { getCurrentInstance, onBeforeUnmount, ref } from "vue";

export const RETARDO_AL_SALIR = 220;

export const useHoverDelNodo = (retardo = RETARDO_AL_SALIR) => {
  const hover = ref(false);
  let espera = null;
  const entra = () => {
    clearTimeout(espera);
    hover.value = true;
  };
  const sale = () => {
    clearTimeout(espera);
    espera = setTimeout(() => { hover.value = false; }, retardo);
  };
  if (getCurrentInstance()) onBeforeUnmount(() => clearTimeout(espera));
  return { hover, entra, sale };
};
