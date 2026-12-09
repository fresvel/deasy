import { describe, expect, it } from 'vitest';
import {
  ACCEPT_DE_PLANTILLA,
  esArchivoDePlantilla,
  plantillaVacia,
  rotuloDePlantilla,
  rotulosDePlantillas,
  tienePlantilla,
} from './plantillaDelEncargo.js';
import { senasDePlantillas } from './misPlantillas.js';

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
    expect(plantillaVacia()).toEqual({ plantillaModo: 'ninguna', plantillaArchivo: null, plantillaEdicionId: null, plantillaVinculoId: null });
    expect(tienePlantilla(plantillaVacia())).toBe(false);
  });

  it('hay plantilla sólo cuando el camino elegido tiene con qué', () => {
    const archivo = { name: 'a.pdf' };
    expect(tienePlantilla({ plantillaModo: 'subir', plantillaArchivo: archivo })).toBe(true);
    expect(tienePlantilla({ plantillaModo: 'subir', plantillaArchivo: null, plantillaEdicionId: 7 })).toBe(false);
    expect(tienePlantilla({ plantillaModo: 'propia', plantillaEdicionId: 7 })).toBe(true);
    expect(tienePlantilla({ plantillaModo: 'propia', plantillaArchivo: archivo })).toBe(false);
    expect(tienePlantilla({ plantillaModo: 'proceso', plantillaVinculoId: 30 })).toBe(true);
    expect(tienePlantilla({ plantillaModo: 'proceso', plantillaEdicionId: 7 })).toBe(false);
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

describe('dos plantillas del mismo nombre (F25.P9.T31)', () => {
  const acta = (edicion_id, creada_en) => ({ edicion_id, nombre: 'Acta', formatos: ['pdf'], creada_en });
  it('llevan la hora, y las demás no cambian', () => {
    const rotulos = rotulosDePlantillas([acta(1, '2026-12-04T15:05:00Z'), acta(2, '2026-12-04T17:40:00Z'), { edicion_id: 3, nombre: 'Informe', formatos: ['docx'], creada_en: '2026-12-04T15:05:00Z' }]);
    expect(rotulos.get(1)).not.toBe(rotulos.get(2));
    expect(rotulos.get(1)).toMatch(/:/);
    expect(rotulos.get(3)).toBe(rotuloDePlantilla({ nombre: 'Informe', formatos: ['docx'], creada_en: '2026-12-04T15:05:00Z' }));
  });
  it('subidas en el mismo minuto se distinguen por un ordinal', () => {
    const rotulos = rotulosDePlantillas([acta(1, '2026-12-04T15:05:01Z'), acta(2, '2026-12-04T15:05:02Z')]);
    expect(rotulos.get(1)).toMatch(/n\.º 1$/);
    expect(rotulos.get(2)).toMatch(/n\.º 2$/);
  });
  it('el ordinal es el de «Mis plantillas»: sale de las mismas señas', () => {
    const lista = [acta(2, '2026-12-04T15:05:02Z'), acta(1, '2026-12-04T15:05:01Z')];
    const rotulos = rotulosDePlantillas(lista);
    const senas = senasDePlantillas(lista);
    for (const p of lista) {
      expect(rotulos.get(p.edicion_id)).toBe(['Acta', senas.get(p.edicion_id).formato, senas.get(p.edicion_id).fecha, senas.get(p.edicion_id).ordinal].join(' · '));
    }
  });
});
