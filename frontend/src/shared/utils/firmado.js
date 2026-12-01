import httpClient from "@/core/services/httpClient";
import { API_ROUTES } from "@/core/config/apiConfig";

/**
 * Un documento firmado se pide por su ruta en el almacen: `SIGN/download?path=`. La URL estaba
 * montada a mano en cuatro sitios (FirmarPdf tres veces, HomeView una), cada uno con su fetch y su
 * cabecera de sesion. La cabecera la pone ahora `httpClient`, como en el resto de la aplicacion.
 */
export const urlDeFirmado = (ruta) => `${API_ROUTES.SIGN}/download?path=${encodeURIComponent(ruta)}`;

/**
 * El blob del documento firmado. Si el servidor no lo da, lanza un Error con `mensajeDeError`:
 * es el texto que cada pantalla ensena («No se pudo visualizar…», «No se pudo descargar…»), y
 * el de axios («Request failed with status code 404») no le dice nada a nadie.
 */
export const pedirFirmado = async (ruta, mensajeDeError = "No se pudo descargar el documento firmado.") => {
  try {
    const { data } = await httpClient.get(urlDeFirmado(ruta), { responseType: "blob" });
    return data;
  } catch {
    throw new Error(mensajeDeError);
  }
};
