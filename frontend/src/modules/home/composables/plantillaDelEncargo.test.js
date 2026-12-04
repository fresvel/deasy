import { describe, expect, it } from 'vitest';
import {
  ACCEPT_DE_PLANTILLA,
  esArchivoDePlantilla,
  plantillaVacia,
  rotuloDePlantilla,
  tienePlantilla,
} from './plantillaDelEncargo.js';

describe('la plantilla de un encargo libre', () => {
  it('admite los cuatro formatos, por la extensión y sin mirar mayúsculas', () => {
    for (const name of ['a.pdf', 'Informe.DOCX', 'notas.xlsx', 'clase.pptx']) {
      expect(esArchivoDePlantilla({ name })).toBe(true);
    }
    for (const name of ['a.doc', 'payload.sh', 'foto.png', 'sin-extension', '']) {
      expect(esArchivoDePlantilla({ name })).toBe(false);
    }
    expect(esArchivoDePlantilla(null)).toBe(false);
    expect(ACCEPT_DE_PLANTILLA).toBe('.pdf,.docx,.xlsx,.pptx');
  });

  it('nace sin plantilla', () => {
    expect(plantillaVacia()).toEqual({ plantillaModo: 'ninguna', plantillaArchivo: null, plantillaEdicionId: null });
    expect(tienePlantilla(plantillaVacia())).toBe(false);
  });

  it('hay plantilla sólo cuando el camino elegido tiene con qué', () => {
    const archivo = { name: 'a.pdf' };
    expect(tienePlantilla({ plantillaModo: 'subir', plantillaArchivo: archivo })).toBe(true);
    expect(tienePlantilla({ plantillaModo: 'subir', plantillaArchivo: null, plantillaEdicionId: 7 })).toBe(false);
    expect(tienePlantilla({ plantillaModo: 'propia', plantillaEdicionId: 7 })).toBe(true);
    expect(tienePlantilla({ plantillaModo: 'propia', plantillaArchivo: archivo })).toBe(false);
    // Volver a «Sin plantilla» la descarta aunque el archivo siga en el formulario.
    expect(tienePlantilla({ plantillaModo: 'ninguna', plantillaArchivo: archivo, plantillaEdicionId: 7 })).toBe(false);
    expect(tienePlantilla(undefined)).toBe(false);
  });

  it('el rótulo dice nombre, formato y fecha, y calla lo que falte', () => {
    expect(rotuloDePlantilla({ nombre: 'Formato de informe', formatos: ['docx'], creada_en: '2026-12-04T15:00:00' }))
      .toMatch(/^Formato de informe · Word · 4 dic 2026$/);
    expect(rotuloDePlantilla({ nombre: 'Acta', formatos: [], creada_en: null })).toBe('Acta');
    expect(rotuloDePlantilla({ nombre: 'Hoja', formatos: ['xlsx', 'otro'] })).toBe('Hoja · Excel, otro');
  });
});
