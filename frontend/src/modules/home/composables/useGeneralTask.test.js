import { describe, it, expect } from 'vitest';
import { tituloDelFormulario, rotuloDelPuesto } from './useGeneralTask.js';

describe('tituloDelFormulario', () => {
  it('en la bandeja de un proceso permanente de recorrido libre dice lo que el botón: «Nuevo: <plantilla>»', () => {
    expect(tituloDelFormulario({ recorrido: 'libre', templateName: 'Memorando' })).toBe('Nuevo: Memorando');
  });
  it('la otra entrega de una obligación de recorrido fijo es «Nueva entrega»', () => {
    expect(tituloDelFormulario({ recorrido: 'fijo', templateName: 'Requerimiento docente' })).toBe('Nueva entrega');
  });
  it('el encargo, sin vínculo, es «Encargar»', () => {
    expect(tituloDelFormulario({ recorrido: '' })).toBe('Encargar');
    expect(tituloDelFormulario({})).toBe('Encargar');
  });
});


describe('rotuloDelPuesto · desde qué puesto se encarga (D-59)', () => {
  it('dice cargo y unidad, y marca el principal', () => {
    expect(rotuloDelPuesto({ cargo_name: 'Docente', unit_name: 'Tecnologías de la Información', principal: true }))
      .toBe('Docente · Tecnologías de la Información (principal)');
    expect(rotuloDelPuesto({ cargo_name: 'Coordinador', unit_name: 'Sistemas de Información', principal: false }))
      .toBe('Coordinador · Sistemas de Información');
  });
});
