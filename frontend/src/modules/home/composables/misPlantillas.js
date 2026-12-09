import { formatearFecha } from '@/shared/utils/fecha.js';
import { procesoQueSeLee } from './encargoLibre.js';

// «MIS PLANTILLAS» (F25.P3.T17): lo que la pantalla tiene que decidir y que no depende de Vue.
// Cada plantilla llega del servidor como
//   { edicion_id, nombre, formatos, creada_en, estado: 'vigente' | 'retirada', proceso, encargo_libre,
//     entregables }.
// `encargo_libre` lo marca el servidor: la plantilla es del proceso que aloja los encargos libres.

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

/** Las ediciones cuyo nombre lleva también otra plantilla de la lista, sin mirar mayúsculas. */
export const edicionesConNombreRepetido = (plantillas = []) => {
  const veces = new Map();
  const clave = (p) => String(p?.nombre || '').trim().toLowerCase();
  for (const p of plantillas) veces.set(clave(p), (veces.get(clave(p)) || 0) + 1);
  return new Set(plantillas.filter((p) => veces.get(clave(p)) > 1).map((p) => p.edicion_id));
};

/** Las señas de una plantilla sola: su formato y su fecha. Sin lista no hay con quién confundirla. */
export const senaDePlantilla = (plantilla, { conHora = false } = {}) => ({
  formato: formatoDePlantilla(plantilla),
  fecha: formatearFecha(plantilla?.creada_en, conHora ? 'diaMesAnioHora' : 'diaMesAnio', { vacio: '' }),
  ordinal: '',
});

/* LO QUE DISTINGUE A CADA PLANTILLA DE LAS DEMÁS DE SU LISTA, EN UN SOLO SITIO.

   Dos plantillas del mismo nombre no se distinguían (F25.P9.T31): a las repetidas se les pone la
   hora y, si aun así coinciden (subidas en el mismo minuto), un ordinal. Esa regla se escribió en
   el selector «Una de las mías» del encargo y en «Mis plantillas» sólo se copió la mitad —la hora—,
   así que dos del mismo minuto salían idénticas en la pantalla donde se renombran y se retiran
   (F36.P6.T8). Las dos pantallas leen de aquí: el selector arma su rótulo y la fila su detalle, pero
   ninguna decide por su cuenta quién lleva hora ni quién lleva ordinal.

   El ordinal sigue el orden en que se crearon (`edicion_id`), no el de la lista: las dos pantallas
   ordenan distinto y el n.º 1 tiene que ser la misma plantilla en ambas. Es un desempate DENTRO de
   una lista: si la otra pantalla no enseña a su gemela (el selector no ofrece las retiradas ni las
   de otro proceso), allí no hay con quién confundirla y no lo lleva. */
export const senasDePlantillas = (plantillas = []) => {
  const repetidas = edicionesConNombreRepetido(plantillas);
  const senas = new Map(plantillas.map((p) => [p.edicion_id, senaDePlantilla(p, { conHora: repetidas.has(p.edicion_id) })]));
  const iguales = new Map();
  for (const p of plantillas) {
    const sena = senas.get(p.edicion_id);
    const clave = [p?.nombre, sena.formato, sena.fecha].join(' · ');
    iguales.set(clave, [...(iguales.get(clave) || []), p.edicion_id]);
  }
  for (const ids of iguales.values()) {
    if (ids.length < 2) continue;
    [...ids].sort((a, b) => a - b).forEach((id, i) => { senas.get(id).ordinal = `n.º ${i + 1}`; });
  }
  return senas;
};

/** De dónde es: «Encargo libre» si es del proceso que aloja los encargos libres —como dice la
    tarjeta del encargo (F36.P10.T2)—; si no, el nombre de su proceso. Lo decide el servidor. */
export const origenDePlantilla = (plantilla) => procesoQueSeLee(plantilla, plantilla?.proceso);

/** La segunda línea de la fila: formato · origen · fecha · ordinal · uso. Las señas (la hora y el
    ordinal de las homónimas) las da `senasDePlantillas` con la lista entera. */
export const detalleDePlantilla = (plantilla, sena = senaDePlantilla(plantilla)) => [
  sena.formato,
  origenDePlantilla(plantilla),
  sena.fecha,
  sena.ordinal,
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
