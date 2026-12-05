import { formatearFecha } from '@/shared/utils/fecha.js';

// «MIS PLANTILLAS» (F25.P3.T17): lo que la pantalla tiene que decidir y que no depende de Vue.
// Cada plantilla llega del servidor como
//   { edicion_id, nombre, formatos, creada_en, estado: 'vigente' | 'retirada', proceso, entregables }.

// El tope de `catalogo_documental.display_name`. Manda el servidor: esto evita el viaje.
export const LARGO_DEL_NOMBRE = 180;

const ROTULO_DE_FORMATO = { pdf: 'PDF', docx: 'Word', xlsx: 'Excel', pptx: 'PowerPoint' };
// La clave de la ilustración de cada formato en el registro (`ilustraciones/index.js`).
const IMAGEN_DE_FORMATO = {
  pdf: 'archivo-pdf',
  docx: 'archivo-word',
  xlsx: 'archivo-excel',
  pptx: 'archivo-powerpoint',
};

/** La imagen de la fila: la de su formato; si no se conoce, la de «mis plantillas». */
export const imagenDePlantilla = (plantilla) => IMAGEN_DE_FORMATO[plantilla?.formatos?.[0]] || 'mis-plantillas';

export const formatoDePlantilla = (plantilla) => (plantilla?.formatos || [])
  .map((formato) => ROTULO_DE_FORMATO[formato] || formato)
  .join(', ');

/** «La usan 2 entregables», «La usa 1 entregable» o «Ningún entregable la usa». */
export const usoDePlantilla = (plantilla) => {
  const cuantos = Number(plantilla?.entregables) || 0;
  if (!cuantos) return 'Ningún entregable la usa';
  return cuantos === 1 ? 'La usa 1 entregable' : `La usan ${cuantos} entregables`;
};

/** La segunda línea de la fila: formato · proceso · fecha · uso. Con `conHora`, la fecha lleva la
    hora: dos plantillas del mismo nombre se distinguen por ella (F25.P9.T31). */
export const detalleDePlantilla = (plantilla, { conHora = false } = {}) => [
  formatoDePlantilla(plantilla),
  plantilla?.proceso,
  formatearFecha(plantilla?.creada_en, conHora ? 'diaMesAnioHora' : 'diaMesAnio', { vacio: '' }),
  usoDePlantilla(plantilla),
].filter(Boolean).join(' · ');

/** Las que se pueden usar en un encargo y las que ya no, cada grupo en el orden en que llegó. */
export const separarPorEstado = (plantillas = []) => ({
  vigentes: plantillas.filter((plantilla) => plantilla.estado !== 'retirada'),
  retiradas: plantillas.filter((plantilla) => plantilla.estado === 'retirada'),
});

/** El nombre como lo guardará el servidor: sin espacios de sobra. */
export const nombreLimpio = (nombre) => String(nombre ?? '').replace(/\s+/g, ' ').trim();

/** Por qué no se puede guardar ese nombre; cadena vacía si se puede. */
export const errorDeNombre = (nombre, actual = '') => {
  const limpio = nombreLimpio(nombre);
  if (!limpio) return 'Escribe un nombre para la plantilla.';
  if (limpio.length > LARGO_DEL_NOMBRE) return `El nombre admite hasta ${LARGO_DEL_NOMBRE} caracteres.`;
  if (limpio === nombreLimpio(actual)) return 'Es el nombre que ya tiene.';
  return '';
};

/** Lo que se le avisa a quien retira, según la use alguien o no. */
/* Lo que pasará al retirarla, dicho antes de confirmar (D-45, F25.P9.T38): sin uso se borra; con
   uso queda retirada y se puede restaurar. */
export const avisoDeRetiro = (plantilla) => {
  const cuantos = Number(plantilla?.entregables) || 0;
  if (!cuantos) return 'Ningún entregable la usa: se borrará con su archivo y no se podrá recuperar.';
  const quien = cuantos === 1
    ? 'El entregable que ya la usa la conserva'
    : `Los ${cuantos} entregables que ya la usan la conservan`;
  return `Dejará de ofrecerse en «Una de las mías» al encargar; podrás restaurarla. ${quien}: su descarga, su recorrido y su firma siguen igual.`;
};

/** El botón del modal: «Borrar» si nadie la usa, «Retirar» si alguno la usa. */
export const accionDeRetiro = (plantilla) => (Number(plantilla?.entregables) || 0) ? 'Retirar' : 'Borrar';
