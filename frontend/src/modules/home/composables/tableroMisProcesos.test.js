import { describe, expect, it } from 'vitest';
import { armarTablero, origenDe, relacionDe, relacionInicial } from './tableroMisProcesos.js';

const entregable = (id, item) => ({ key: `t-${id}`, task: { id: 1 }, item: { id, ...item } });

const ti = (id, extra = {}) => entregable(id, {
  relacion: 'obligacion',
  responsible_unit_id: 8,
  responsible_unit_label: 'Carrera de TI',
  responsible_cargo_name: 'Docente',
  estado: 'upload',
  ...extra,
});

const estadoDe = (item) => item.estado;

describe('relacionDe y origenDe', () => {
  it('una relación desconocida o ausente es una obligación', () => {
    expect(relacionDe({})).toBe('obligacion');
    expect(relacionDe({ relacion: 'otra' })).toBe('obligacion');
    expect(relacionDe({ relacion: 'encargo_enviado' })).toBe('encargo_enviado');
  });

  it('sin puesto responsable, el origen cae a la unidad de origen y a «Sin cargo»', () => {
    expect(origenDe({ origin_unit_id: 9, origin_unit_label: 'Carrera de SI' }))
      .toEqual({ unidadId: '9', unidad: 'Carrera de SI', cargo: 'Sin cargo' });
  });
});

describe('armarTablero', () => {
  const datos = [
    ti(1),
    ti(2, { responsible_unit_label: 'Carrera de SI', responsible_unit_id: 9, estado: 'sign' }),
    ti(3, { responsible_cargo_name: 'Coordinador', estado: 'done' }),
    ti(4, { relacion: 'encargo_recibido', estado: 'start' }),
    ti(5, { relacion: 'encargo_enviado', estado: 'idle' }),
    ti(6, { estado: 'raro' }),
  ];

  it('cuenta lo pendiente por relación, sin lo terminado', () => {
    const t = armarTablero(datos, { estadoDe });
    expect(t.pendientesPorRelacion).toEqual({ obligacion: 3, encargo_recibido: 1, encargo_enviado: 1 });
  });

  it('enseña sólo la relación elegida y reparte por columnas; un estado desconocido va a «En espera»', () => {
    const t = armarTablero(datos, { estadoDe, carriles: 'ninguno' });
    expect(t.total).toBe(4);
    expect(t.porColumna).toEqual({ start: 0, upload: 1, sign: 1, idle: 1, done: 1 });
    expect(t.carriles).toHaveLength(1);
    expect(t.carriles[0].columnas.map((c) => c.items.map((e) => e.item.id))).toEqual([[], [1], [2], [6], [3]]);
  });

  it('unidad y cargo son filtros independientes, no uno dentro del otro', () => {
    expect(armarTablero(datos, { estadoDe, unidades: ['Carrera de TI'] }).total).toBe(3);
    expect(armarTablero(datos, { estadoDe, cargos: ['Coordinador'] }).total).toBe(1);
    expect(armarTablero(datos, { estadoDe, unidades: ['Carrera de SI'], cargos: ['Coordinador'] }).total).toBe(0);
  });

  it('las opciones de filtro salen de la relación elegida, con su cuenta', () => {
    const t = armarTablero(datos, { estadoDe });
    expect(t.opcionesUnidad).toEqual([
      { valor: 'Carrera de SI', nombre: 'Carrera de SI', total: 1 },
      { valor: 'Carrera de TI', nombre: 'Carrera de TI', total: 3 },
    ]);
    expect(t.opcionesCargo.map((o) => o.nombre)).toEqual(['Coordinador', 'Docente']);
  });

  it('los carriles agrupan por unidad o por cargo, ordenados por nombre', () => {
    expect(armarTablero(datos, { estadoDe, carriles: 'unidad' }).carriles.map((c) => [c.nombre, c.total]))
      .toEqual([['Carrera de SI', 1], ['Carrera de TI', 3]]);
    expect(armarTablero(datos, { estadoDe, carriles: 'cargo' }).carriles.map((c) => [c.nombre, c.total]))
      .toEqual([['Coordinador', 1], ['Docente', 3]]);
  });

  it('sin entregables, un tablero vacío y sin carriles', () => {
    const t = armarTablero([], { estadoDe });
    expect(t.total).toBe(0);
    expect(t.carriles).toEqual([]);
  });
});

describe('relacionInicial', () => {
  it('gana la pedida por la URL si existe', () => {
    expect(relacionInicial('encargo_enviado', { obligacion: 4 })).toBe('encargo_enviado');
  });
  it('si no, la primera con pendientes', () => {
    expect(relacionInicial(undefined, { obligacion: 0, encargo_recibido: 2 })).toBe('encargo_recibido');
  });
  it('si nada pide nada, la primera con entregables; y si no hay ninguno, obligaciones', () => {
    expect(relacionInicial('', { obligacion: 0 }, (c) => c === 'encargo_enviado')).toBe('encargo_enviado');
    expect(relacionInicial('', {})).toBe('obligacion');
  });
});
