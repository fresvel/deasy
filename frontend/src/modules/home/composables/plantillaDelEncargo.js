import { senaDePlantilla, senasDePlantillas } from './misPlantillas.js';

// LA PLANTILLA DE UN ENCARGO (F25.P3.T10; D-50, D-59). Quien encarga puede no usar ninguna, subir
// un archivo —de él nace una plantilla suya— o elegir una de las que ya subió. Son caminos
// excluyentes y viven en el formulario como `plantillaModo`, `plantillaArchivo` y
// `plantillaEdicionId`. Hasta D-59 había un cuarto, la plantilla de un vínculo de recorrido libre
// del proceso; se fue porque un encargo no tiene vínculo. Aquí está lo que el modal y el envío
// deciden igual.

// Los cuatro formatos que admite una plantilla. Manda el servidor (`artifacts.js`): esto sólo evita
// subir un archivo que va a rechazar.
export const EXTENSIONES_DE_PLANTILLA = ['.pdf', '.docx', '.xlsx', '.pptx'];
export const ACCEPT_DE_PLANTILLA = EXTENSIONES_DE_PLANTILLA.join(',');

export const esArchivoDePlantilla = (archivo) => {
  const nombre = String(archivo?.name || '').toLowerCase();
  return EXTENSIONES_DE_PLANTILLA.some((extension) => nombre.endsWith(extension));
};

export const plantillaVacia = () => ({
  plantillaModo: 'ninguna',
  plantillaArchivo: null,
  plantillaEdicionId: null,
});

/** Si el encargo lleva plantilla: un archivo que se sube ahora o una propia. */
export const tienePlantilla = (form) => {
  if (form?.plantillaModo === 'subir') return Boolean(form.plantillaArchivo);
  if (form?.plantillaModo === 'propia') return Boolean(form.plantillaEdicionId);
  return false;
};

/** «Formato de informe · Word · 4 dic 2026»: lo que se lee al elegir una plantilla propia. */
export const rotuloDePlantilla = (plantilla, sena = senaDePlantilla(plantilla)) => [
  plantilla?.nombre,
  sena.formato,
  sena.fecha,
  sena.ordinal,
].filter(Boolean).join(' · ');

/* Los rótulos de «Una de las mías». Quién lleva la hora y quién un ordinal no se decide aquí: lo
   dice `senasDePlantillas`, la misma función que lee «Mis plantillas» (F25.P9.T31, F36.P6.T8). */
export const rotulosDePlantillas = (plantillas = []) => {
  const senas = senasDePlantillas(plantillas);
  return new Map(plantillas.map((p) => [p.edicion_id, rotuloDePlantilla(p, senas.get(p.edicion_id))]));
};
