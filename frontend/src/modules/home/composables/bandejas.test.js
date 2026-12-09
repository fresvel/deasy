import { describe, expect, it } from 'vitest';
import {
  armarBandeja,
  entregablesDeLaBandeja,
  ladoInicial,
  origenDelEncargo,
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

describe('la bandeja de una tarjeta', () => {
  const e = (id, item, processName = 'Proceso general') => ({ key: `k-${id}`, task: { id: 1 }, processName, item: { id, ...item } });
  const estadoDe = (item) => item.estado || 'idle';
  const todos = [
    e(1, { bandeja: 'encargo', lado: 'recibido', encargo_origen: 'libre', espera_por_mi: true, estado: 'start' }),
    e(2, { bandeja: 'encargo', lado: 'recibido', encargo_origen: 'tarea', espera_por_mi: false, estado: 'idle' }, 'Actas'),
    e(3, { bandeja: 'encargo', lado: 'enviado', encargo_origen: 'libre', espera_por_mi: false, estado: 'idle' }),
    e(4, { bandeja: 'encargo', lado: 'enviado', encargo_origen: 'libre', espera_por_mi: false, estado: 'done' }),
    e(5, { bandeja: 'proceso-3', lado: 'enviado', estado: 'sign' }, 'Memorando'),
    e(6, { bandeja: null, estado: 'upload' }, 'Actas'),
  ];

  it('se queda con lo que el servidor marcó para esa bandeja', () => {
    expect(entregablesDeLaBandeja(todos, 'encargo').map((x) => x.item.id)).toEqual([1, 2, 3, 4]);
    expect(entregablesDeLaBandeja(todos, 'proceso-3').map((x) => x.item.id)).toEqual([5]);
    expect(entregablesDeLaBandeja(todos, '')).toEqual([]);
  });

  it('«Recibidos» y «Enviados» se reparten por el lado, cada uno con su estado en columnas', () => {
    const recibidos = armarBandeja(entregablesDeLaBandeja(todos, 'encargo'), { estadoDe, lado: 'recibido' });
    expect(recibidos.total).toBe(2);
    expect(recibidos.porColumna).toMatchObject({ start: 1, idle: 1, done: 0 });
    const enviados = armarBandeja(entregablesDeLaBandeja(todos, 'encargo'), { estadoDe, lado: 'enviado' });
    expect(enviados.total).toBe(2);
    expect(enviados.porColumna).toMatchObject({ idle: 1, done: 1 });
  });

  it('la cifra de «Recibidos» es lo que espera por la persona y la de «Enviados» lo que sigue en curso', () => {
    const bandeja = armarBandeja(entregablesDeLaBandeja(todos, 'encargo'), { estadoDe });
    expect(bandeja.cifras).toEqual({ recibido: 1, enviado: 1 });
    expect(bandeja.totales).toEqual({ recibido: 2, enviado: 2 });
  });

  it('la de «Encargo» lleva el origen a la vista, en carriles: los libres y los de una tarea', () => {
    const bandeja = armarBandeja(entregablesDeLaBandeja(todos, 'encargo'), { estadoDe, lado: 'recibido', porOrigen: true });
    expect(bandeja.carriles.map((c) => [c.nombre, c.total])).toEqual([
      ['De una tarea de «Actas»', 1],
      ['Encargos libres', 1],
    ]);
    expect(origenDelEncargo({ item: { encargo_origen: 'tarea' } })).toBe('De una tarea');
    // Gana el nombre del proceso que trae el entregable sobre el de la configuración del panel.
    expect(origenDelEncargo({ processName: 'Docentes de TI · 1.0.1', item: { encargo_origen: 'tarea', process_name: 'Actas' } }))
      .toBe('De una tarea de «Actas»');
  });

  it('la de un proceso permanente no tiene carriles', () => {
    const bandeja = armarBandeja(entregablesDeLaBandeja(todos, 'proceso-3'), { estadoDe, lado: 'enviado' });
    expect(bandeja.carriles.map((c) => c.nombre)).toEqual(['']);
  });

  it('se abre en «Recibidos», salvo que sólo haya enviados o la URL pida otro lado', () => {
    expect(ladoInicial(undefined, { recibido: 0, enviado: 0 })).toBe('recibido');
    expect(ladoInicial(undefined, { recibido: 2, enviado: 5 })).toBe('recibido');
    expect(ladoInicial(undefined, { recibido: 0, enviado: 3 })).toBe('enviado');
    expect(ladoInicial('enviado', { recibido: 2, enviado: 0 })).toBe('enviado');
    expect(ladoInicial('otro', { recibido: 2, enviado: 0 })).toBe('recibido');
  });
});
