import { formatearFecha } from '@/shared/utils/fecha.js';

// LA PLANTILLA DE UN ENCARGO LIBRE (F25.P3.T10). Quien encarga puede no usar ninguna, subir un
// archivo —de él nace una plantilla suya— o elegir una de las que ya subió. Son tres caminos
// excluyentes y viven en el formulario como `plantillaModo`, `plantillaArchivo` y
// `plantillaEdicionId`. Aquí está lo que el modal y el envío tienen que decidir igual.

// Los cuatro formatos que admite una plantilla. Manda el servidor (`artifacts.js`): esto sólo evita
// subir un archivo que va a rechazar.
export const EXTENSIONES_DE_PLANTILLA = ['.pdf', '.docx', '.xlsx', '.pptx'];
export const ACCEPT_DE_PLANTILLA = EXTENSIONES_DE_PLANTILLA.join(',');

const ROTULO_DE_FORMATO = { pdf: 'PDF', docx: 'Word', xlsx: 'Excel', pptx: 'PowerPoint' };

export const esArchivoDePlantilla = (archivo) => {
  const nombre = String(archivo?.name || '').toLowerCase();
  return EXTENSIONES_DE_PLANTILLA.some((extension) => nombre.endsWith(extension));
};

export const plantillaVacia = () => ({
  plantillaModo: 'ninguna',
  plantillaArchivo: null,
  plantillaEdicionId: null,
});

/** Si el encargo lleva plantilla: un archivo que se sube ahora o una propia ya elegida. */
export const tienePlantilla = (form) => {
  if (form?.plantillaModo === 'subir') return Boolean(form.plantillaArchivo);
  if (form?.plantillaModo === 'propia') return Boolean(form.plantillaEdicionId);
  return false;
};

/** «Formato de informe · Word · 4 dic 2026»: lo que se lee al elegir una plantilla propia. */
export const rotuloDePlantilla = (plantilla) => [
  plantilla?.nombre,
  (plantilla?.formatos || []).map((formato) => ROTULO_DE_FORMATO[formato] || formato).join(', '),
  formatearFecha(plantilla?.creada_en, 'diaMesAnio', { vacio: '' }),
].filter(Boolean).join(' · ');
