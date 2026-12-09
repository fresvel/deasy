import { describe, expect, it } from 'vitest';
import { fechaCorta, filasDeObligaciones, obligacionesSinEntregas, plazoDe } from './obligacionesMultiples.js';

const emision = (extra = {}) => ({
  source_task_id: 26, vinculo_id: 2, nombre: 'Requerimiento docente',
  process_id: 2, process_name: 'Requerimiento docente', edicion_de_proceso_id: 2,
  unit_id: 8, unit_label: 'Carrera de TI', term_name: 'Semestre 2026-2 (ejemplo)',
  start_date: '2026-09-01', end_date: '2027-02-28', entregas: 0, ...extra,
});

describe('obligaciones de emisión múltiple del tablero', () => {
  it('con cero entregas la obligación tiene fila: nombre, proceso, unidad y plazo', () => {
    const [fila] = filasDeObligaciones([emision()]);
    expect(fila).toMatchObject({
      clave: '26-2',
      ilustracion: 'una-de-varias',
      nombre: 'Requerimiento docente',
      detalle: 'Requerimiento docente · Carrera de TI · Semestre 2026-2 (ejemplo) · hasta el 28/02/2027',
      cuenta: 'Sin entregas',
      sinEntregas: true,
    });
  });

  it('la acción abre el formulario sin elegir plantilla ni recorrido: tarea, vínculo y recorrido fijo', () => {
    const [fila] = filasDeObligaciones([emision()]);
    expect(fila.contexto).toEqual({
      sourceTaskId: 26, unitId: 8, recorrido: 'fijo', processDefinitionTemplateId: 2, templateName: 'Requerimiento docente',
    });
  });

  it('con n entregas la fila sigue, con su cuenta', () => {
    expect(filasDeObligaciones([emision({ entregas: 1 })])[0]).toMatchObject({ cuenta: '1 entrega', sinEntregas: false });
    expect(filasDeObligaciones([emision({ entregas: 3 })])[0]).toMatchObject({ cuenta: '3 entregas', sinEntregas: false });
  });

  it('sin plazo lo dice, y sin lista no revienta', () => {
    expect(plazoDe(emision({ end_date: null }))).toBe('Semestre 2026-2 (ejemplo) · sin fecha de fin');
    expect(filasDeObligaciones(null)).toEqual([]);
    expect(fechaCorta('')).toBe('');
  });

  it('la portada cuenta sólo las que no tienen ninguna entrega', () => {
    expect(obligacionesSinEntregas([emision(), emision({ entregas: 2 }), emision({ source_task_id: 40 })])).toBe(2);
    expect(obligacionesSinEntregas(undefined)).toBe(0);
  });
});
