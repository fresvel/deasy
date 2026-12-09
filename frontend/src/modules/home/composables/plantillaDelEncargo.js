import { formatearFecha } from '@/shared/utils/fecha.js';

// LA PLANTILLA DE UN ENCARGO (F25.P3.T10; D-50, F36.P4.T1). Quien encarga puede no usar ninguna,
// subir un archivo —de él nace una plantilla suya—, elegir una de las que ya subió o, si el proceso
// de la tarea de la que cuelga tiene alguna de recorrido libre, la del proceso. Son caminos
// excluyentes y viven en el formulario como `plantillaModo`, `plantillaArchivo`,
// `plantillaEdicionId` y `plantillaVinculoId`. Aquí está lo que el modal y el envío deciden igual.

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
  plantillaVinculoId: null,
});

/** Si el encargo lleva plantilla: un archivo que se sube ahora, una propia o la del proceso. */
export const tienePlantilla = (form) => {
  if (form?.plantillaModo === 'subir') return Boolean(form.plantillaArchivo);
  if (form?.plantillaModo === 'propia') return Boolean(form.plantillaEdicionId);
  if (form?.plantillaModo === 'proceso') return Boolean(form.plantillaVinculoId);
  return false;
};

/** Las ediciones cuyo nombre lleva también otra plantilla de la lista, sin mirar mayúsculas. */
export const edicionesConNombreRepetido = (plantillas = []) => {
  const veces = new Map();
  const clave = (p) => String(p?.nombre || '').trim().toLowerCase();
  for (const p of plantillas) veces.set(clave(p), (veces.get(clave(p)) || 0) + 1);
  return new Set(plantillas.filter((p) => veces.get(clave(p)) > 1).map((p) => p.edicion_id));
};

/** «Formato de informe · Word · 4 dic 2026»: lo que se lee al elegir una plantilla propia.
    Con `conHora`, la fecha lleva la hora: es lo que distingue dos del mismo nombre. */
export const rotuloDePlantilla = (plantilla, { conHora = false } = {}) => [
  plantilla?.nombre,
  (plantilla?.formatos || []).map((formato) => ROTULO_DE_FORMATO[formato] || formato).join(', '),
  formatearFecha(plantilla?.creada_en, conHora ? 'diaMesAnioHora' : 'diaMesAnio', { vacio: '' }),
].filter(Boolean).join(' · ');

/* DOS PLANTILLAS DEL MISMO NOMBRE NO SE DISTINGUÍAN (F25.P9.T31): dos `Acta.pdf` subidos el mismo
   día daban «Acta · PDF · 4 dic 2026» dos veces en «Una de las mías». A las repetidas se les pone la
   hora; si aun así coinciden (subidas en el mismo minuto), un ordinal. Las demás no cambian. */
export const rotulosDePlantillas = (plantillas = []) => {
  const repetidas = edicionesConNombreRepetido(plantillas);
  const rotulos = new Map(plantillas.map((p) => [p.edicion_id, rotuloDePlantilla(p, { conHora: repetidas.has(p.edicion_id) })]));
  const vistos = new Map();
  for (const p of plantillas) {
    const r = rotulos.get(p.edicion_id);
    vistos.set(r, [...(vistos.get(r) || []), p.edicion_id]);
  }
  for (const [r, ids] of vistos) {
    if (ids.length > 1) ids.forEach((id, i) => rotulos.set(id, `${r} · n.º ${i + 1}`));
  }
  return rotulos;
};
