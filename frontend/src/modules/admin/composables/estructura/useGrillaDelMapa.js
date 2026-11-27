/* LA GRILLA DE PUNTOS DEL MAPA, que se pone y se quita (dueño, 2026-11-27).
 *
 * El lienzo del organigrama y el del mapa de procesos es gris claro; encima puede llevar una
 * grilla de puntos, que ayuda a alinear y a notar el desplazamiento, o no llevarla. La elección es
 * de quien mira, así que se recuerda en SU navegador y vale para los dos mapas: es la misma
 * preferencia, no una por pantalla.
 */
import { ref } from "vue";

export const CLAVE_DE_LA_GRILLA = "deasy.mapa.grilla";

const leer = () => {
  try {
    return globalThis.localStorage?.getItem(CLAVE_DE_LA_GRILLA) !== "0";
  } catch {
    return true;
  }
};

export const useGrillaDelMapa = () => {
  const conGrilla = ref(leer());
  const alternarGrilla = () => {
    conGrilla.value = !conGrilla.value;
    try {
      globalThis.localStorage?.setItem(CLAVE_DE_LA_GRILLA, conGrilla.value ? "1" : "0");
    } catch {
      // Sin almacenamiento —modo privado estricto— la preferencia dura lo que dure la pantalla.
    }
  };
  return { conGrilla, alternarGrilla };
};
