import { ref, watch } from "vue";
import { processDefinitionAdminService } from "@/modules/admin/services/ProcessDefinitionAdminService";

/* ¿RIGE EL PROCESO DE ESTA VERSIÓN? Un proceso creado con «+ Nuevo» nace en borrador, sin vida: su
   versión se podía activar y lanzar —se emitían los entregables— y quien los recibía no veía las
   tarjetas hasta «Poner en vigor» en el mapa, sin que ninguna pantalla lo dijera (F25.P9.T9).

   Es un aviso y no un requisito: preparar y activar la versión de un proceso que empieza a regir
   más adelante es legítimo. */
export const AVISO_PROCESO_SIN_VIGOR =
  "El proceso no está en vigor: quien reciba sus entregas no las verá hasta que lo pongas en vigor en el mapa de procesos.";

export function useEstadoDelProceso(procesoId) {
  const estado = ref(null);
  let turno = 0;
  watch(procesoId, async (id) => {
    const mio = ++turno;
    estado.value = null;
    if (!id) return;
    try {
      const leido = await processDefinitionAdminService.estadoDelProceso(id);
      if (mio === turno) estado.value = leido;
    } catch {
      // Sin respuesta no hay aviso: no se afirma lo que no se pudo leer.
    }
  }, { immediate: true });
  return { estado };
}
