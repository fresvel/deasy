import { describe, expect, it } from 'vitest';
import { armarTablero, entregablesDelTableroPeriodico, origenDe, procesosDelTablero, tareasDeLosPaneles } from './tableroMisProcesos.js';
import { buildDeliverableSubject } from '@/shared/utils/deliverableSubject.js';

const entregable = (id, item) => ({ key: `t-${id}`, task: { id: 1 }, item: { id, ...item } });

const ti = (id, extra = {}) => entregable(id, {
  responsible_unit_id: 8,
  responsible_unit_label: 'Carrera de TI',
  responsible_cargo_name: 'Docente',
  estado: 'upload',
  ...extra,
});

const estadoDe = (item) => item.estado;

describe('entregablesDelTableroPeriodico y origenDe', () => {
  // D-55, F36.P3.T3: el tablero es de lo periódico. El destino lo marca el servidor en `bandeja`.
  it('lo que el servidor mandó a una bandeja no es del tablero: ni lo permanente ni ningún encargo', () => {
    const todos = [
      ti(1, { bandeja: null }),
      ti(2),
      ti(3, { bandeja: 'encargo', relacion: 'encargo_recibido' }),
      ti(4, { bandeja: 'encargo', relacion: 'encargo_enviado' }),
      ti(5, { bandeja: 'proceso-3' }),
    ];
    expect(entregablesDelTableroPeriodico(todos).map((e) => e.item.id)).toEqual([1, 2]);
    expect(entregablesDelTableroPeriodico()).toEqual([]);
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
    ti(6, { estado: 'raro' }),
  ];

  it('ya no reparte por relación: no hay pestañas de encargos ni su cuenta', () => {
    expect(armarTablero(datos, { estadoDe })).not.toHaveProperty('pendientesPorRelacion');
  });

  it('reparte por columnas; un estado desconocido va a «En espera»', () => {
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

  it('las opciones de filtro salen de lo que hay en el tablero, con su cuenta', () => {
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

describe('tareasDeLosPaneles', () => {
  // Los ids NO coinciden a propósito (configuración 7 → proceso 4, configuración 9 → proceso 6): con
  // los datos de ejemplo proceso y configuración valen lo mismo y la confusión no se ve.
  const paneles = [
    {
      definitionId: 7,
      process: { name: 'Actas' },
      panel: {
        definition: { name: 'Actas · 1.0.0', process_name: 'Actas', access_source: 'flow', process_id: 4, chat_context: { process_id: 4, accessible_scope_unit_ids: [8] } },
        tasks: [],
      },
    },
    {
      definitionId: 9,
      process: { name: 'Proceso por defecto' },
      panel: {
        definition: { name: 'Proceso por defecto · 1.0.0', process_name: 'Proceso por defecto', access_source: 'process', process_id: 6, chat_context: { process_id: 6, accessible_scope_unit_ids: [] } },
        tasks: [{ id: 14, scope_unit_id: 12, items: [{ id: 1, title: 'Informe' }, { id: 2, title: 'Guía', process_name: 'Verificación' }] }],
      },
    },
  ];

  it('cada entregable lleva la configuración, el proceso y la unidad de SU panel y de SU tarea', () => {
    const [tarea] = tareasDeLosPaneles(paneles);
    expect(tarea.__processDefinitionId).toBe(9);
    expect(tarea.__processName).toBe('Proceso por defecto · 1.0.0');
    expect(tarea.items[0]).toMatchObject({ id: 1, process_definition_id: 9, process_id: 6, scope_unit_id: 12 });
  });

  it('el chat de la tarjeta pide el proceso del entregable, no el del primer panel (F36.P1.T2)', () => {
    const [tarea] = tareasDeLosPaneles(paneles);
    const sujeto = buildDeliverableSubject(tarea.items[0]);
    expect(sujeto.processId).toBe(6);
    expect(sujeto.scopeUnitId).toBe(12);
    // Sin el dato escrito en el entregable no hay proceso: antes ganaba el del primer panel (4).
    expect(buildDeliverableSubject({ id: 1 }).processId).toBeNull();
  });

  it('el nombre del proceso es el que manda el servidor en el entregable; si no, el de SU panel (F36.P6.T9)', () => {
    const [tarea] = tareasDeLosPaneles(paneles);
    expect(tarea.items.map((item) => item.process_label)).toEqual(['Proceso por defecto', 'Verificación']);
    expect(buildDeliverableSubject(tarea.items[1]).processLabel).toBe('Verificación');
  });

  it('por dónde le llega el proceso a la persona es lo de SU panel, no lo del primero (F36.P6.T9)', () => {
    const [tarea] = tareasDeLosPaneles(paneles);
    expect(tarea.items.map((item) => item.access_source)).toEqual(['process', 'process']);
  });

  it('lo que el entregable ya trae no se pisa', () => {
    const [tarea] = tareasDeLosPaneles([{
      definitionId: 9,
      panel: { definition: { process_id: 6 }, tasks: [{ id: 1, scope_unit_id: 12, items: [{ id: 2, process_definition_id: 3, process_id: 5, scope_unit_id: 20 }] }] },
    }]);
    expect(tarea.items[0]).toMatchObject({ process_definition_id: 3, process_id: 5, scope_unit_id: 20 });
    expect(tarea.items[0].process_label).toBe('');
  });

  it('sin paneles o sin tareas, nada', () => {
    expect(tareasDeLosPaneles()).toEqual([]);
    expect(tareasDeLosPaneles([{ definitionId: 1, panel: null }])).toEqual([]);
  });
});

describe('procesosDelTablero', () => {
  const informe = { id: 2, process_definition_id: 20, name: 'Informe', permanente: false };
  const memorando = { id: 3, process_definition_id: 30, name: 'Memorando', permanente: true };
  const actas = { process_id: 4, process_definition_id: 40, name: 'Actas' };

  it('lo que el servidor marca como permanente no se carga en el tablero', () => {
    expect(procesosDelTablero([informe, memorando], [actas])).toEqual([informe, actas]);
  });

  it('una configuración que llega por el menú y por sus entregables se carga una vez', () => {
    expect(procesosDelTablero([informe, informe], [{ ...informe, name: 'otra copia' }])).toEqual([informe]);
  });

  it('sin nada que cargar devuelve una lista vacía', () => {
    expect(procesosDelTablero()).toEqual([]);
    expect(procesosDelTablero([memorando], [])).toEqual([]);
  });
});
