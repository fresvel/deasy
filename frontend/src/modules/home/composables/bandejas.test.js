import { describe, expect, it } from 'vitest';
import {
  accionesDeCrear,
  bandejaDeClave,
  procesosDeLaBandeja,
  recibidosQueEsperan,
  tarjetasDeBandejas,
  tituloDeLaBandeja,
} from './bandejas.js';

const encargo = { clave: 'encargo', encargo: true, nombre: 'Un proceso cualquiera', recibidos_pendientes: 2,
  definiciones: [{ process_definition_id: 1, nombre: 'A' }, { process_definition_id: 4, nombre: 'B' }], crear: [] };
const memorando = { clave: 'proceso-3', encargo: false, nombre: 'Memorando', recibidos_pendientes: 0,
  definiciones: [{ process_definition_id: 3, nombre: 'Memorando' }],
  crear: [{ source_task_id: 9, unit_id: 5, unit_label: 'TI', vinculo_id: 30, recorrido: 'libre', nombre: 'Memorando' }] };

describe('tarjetasDeBandejas', () => {
  it('la de los encargos se llama «Encargo» diga lo que diga el nombre del proceso que los aloja', () => {
    const [tarjeta] = tarjetasDeBandejas([encargo]);
    expect(tarjeta.titulo).toBe('Encargo');
    expect(tituloDeLaBandeja(encargo)).toBe('Encargo');
    expect(tarjeta.ilustracion).toBe('encargo');
    expect(tarjeta.descripcion).not.toContain('Un proceso cualquiera');
  });

  it('la de un proceso permanente lleva su nombre', () => {
    const [tarjeta] = tarjetasDeBandejas([memorando]);
    expect(tarjeta).toMatchObject({ clave: 'proceso-3', titulo: 'Memorando', ilustracion: 'procesos' });
  });

  it('la cifra es lo recibido que espera por la persona, y sin nada pendiente no sale', () => {
    const [conAviso, sinAviso] = tarjetasDeBandejas([encargo, memorando]);
    expect(conAviso.badge).toBe('2');
    expect(conAviso.descripcion).toContain('2 recibidos esperan por ti');
    expect(sinAviso.badge).toBe('');
    expect(tarjetasDeBandejas([{ ...encargo, recibidos_pendientes: 1 }])[0].descripcion).toContain('1 recibido espera por ti');
  });

  it('sin lista devuelve una lista vacía', () => {
    expect(tarjetasDeBandejas()).toEqual([]);
    expect(tarjetasDeBandejas(null)).toEqual([]);
  });
});

describe('bandejaDeClave y procesosDeLaBandeja', () => {
  it('encuentra la bandeja por su clave y da los procesos que carga', () => {
    expect(bandejaDeClave([encargo, memorando], 'proceso-3')).toBe(memorando);
    expect(bandejaDeClave([encargo, memorando], 'otra')).toBeNull();
    expect(procesosDeLaBandeja(encargo)).toEqual([
      { process_definition_id: 1, name: 'A' },
      { process_definition_id: 4, name: 'B' },
    ]);
    expect(procesosDeLaBandeja(null)).toEqual([]);
  });
});

describe('recibidosQueEsperan', () => {
  it('suma lo de todas las bandejas', () => {
    expect(recibidosQueEsperan([encargo, memorando, { clave: 'x', recibidos_pendientes: 3 }])).toBe(5);
    expect(recibidosQueEsperan()).toBe(0);
  });
});

describe('accionesDeCrear', () => {
  it('la de los encargos abre el alta libre', () => {
    expect(accionesDeCrear(encargo)).toEqual([{ clave: 'encargo', rotulo: 'Encargar', modo: 'free', contexto: {} }]);
  });

  it('la de un proceso ofrece lo que el servidor dice que se puede emitir, colgado de su tarea', () => {
    expect(accionesDeCrear(memorando)).toEqual([{
      clave: '9-30',
      rotulo: 'Nuevo: Memorando',
      modo: 'derived',
      contexto: { sourceTaskId: 9, unitId: 5, recorrido: 'libre', processDefinitionTemplateId: 30, templateName: 'Memorando' },
    }]);
  });

  it('con varias unidades el rótulo dice desde cuál', () => {
    const dos = { ...memorando, crear: [memorando.crear[0], { ...memorando.crear[0], source_task_id: 10, unit_id: 6, unit_label: 'SI' }] };
    expect(accionesDeCrear(dos).map((a) => a.rotulo)).toEqual(['Nuevo: Memorando · TI', 'Nuevo: Memorando · SI']);
  });

  it('sin bandeja o sin nada que emitir no ofrece nada', () => {
    expect(accionesDeCrear(null)).toEqual([]);
    expect(accionesDeCrear({ clave: 'proceso-9', encargo: false, nombre: 'Sesiones' })).toEqual([]);
  });
});
