import { computed, ref } from 'vue';
import { errorDeNombre, nombreLimpio, separarPorEstado } from './misPlantillas.js';

// El estado de la pantalla «Mis plantillas» (F25.P3.T17): la lista, y las tres cosas que su dueño
// hace con cada una. El servicio y el guardado del archivo se inyectan para poder probarlo sin red.
//
//   servicio: { listAllPersonalTemplates, renamePersonalTemplate, retirePersonalTemplate, downloadPersonalTemplate }
//   guardar:  (blob, nombre) => void
export const useMisPlantillas = ({ servicio, userId, guardar }) => {
  const plantillas = ref([]);
  const cargando = ref(false);
  const error = ref('');
  const aviso = ref('');
  const ocupada = ref(null);

  const grupos = computed(() => separarPorEstado(plantillas.value));

  const mensajeDe = (fallo, porDefecto) => fallo?.response?.data?.message || fallo?.message || porDefecto;

  const cargar = async () => {
    cargando.value = true;
    error.value = '';
    try {
      const data = await servicio.listAllPersonalTemplates(userId.value);
      plantillas.value = Array.isArray(data?.plantillas) ? data.plantillas : [];
    } catch (fallo) {
      plantillas.value = [];
      error.value = mensajeDe(fallo, 'No se pudieron cargar tus plantillas.');
    } finally {
      cargando.value = false;
    }
  };

  // Una acción a la vez por plantilla: mientras dura, sus botones se apagan.
  const conLaPlantilla = async (plantilla, porDefecto, trabajo) => {
    error.value = '';
    aviso.value = '';
    ocupada.value = plantilla.edicion_id;
    try {
      await trabajo();
      return true;
    } catch (fallo) {
      error.value = mensajeDe(fallo, porDefecto);
      return false;
    } finally {
      ocupada.value = null;
    }
  };

  const descargar = (plantilla) => conLaPlantilla(plantilla, 'No se pudo descargar la plantilla.', async () => {
    const { blob, fileName } = await servicio.downloadPersonalTemplate(userId.value, plantilla.edicion_id);
    guardar(blob, fileName);
  });

  /** Devuelve `false` sin llamar al servidor si el nombre no vale. */
  const renombrar = async (plantilla, nombre) => {
    if (errorDeNombre(nombre, plantilla.nombre)) return false;
    return conLaPlantilla(plantilla, 'No se pudo renombrar la plantilla.', async () => {
      await servicio.renamePersonalTemplate(userId.value, plantilla.edicion_id, nombreLimpio(nombre));
      await cargar();
      aviso.value = 'Plantilla renombrada.';
    });
  };

  const retirar = (plantilla) => conLaPlantilla(plantilla, 'No se pudo retirar la plantilla.', async () => {
    await servicio.retirePersonalTemplate(userId.value, plantilla.edicion_id);
    await cargar();
    aviso.value = 'Plantilla retirada: ya no se ofrece al encargar.';
  });

  return { plantillas, grupos, cargando, error, aviso, ocupada, cargar, descargar, renombrar, retirar };
};
