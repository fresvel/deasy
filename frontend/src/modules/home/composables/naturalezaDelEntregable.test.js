// El detalle según la naturaleza del entregable (F36.P5.T8): la serie de una emisión múltiple, el
// origen de un encargo y el envío y el recorrido de lo permanente. Una emisión única, nada.
import { describe, expect, it } from 'vitest';
import { naturalezaDe, naturalezaDelEntregable } from './naturalezaDelEntregable.js';

const YO = 24;
const entrega = (item) => ({ key: `t-${item.id}`, task: {}, item });

const requerimiento = (id, posicion, extra = {}) => ({
  id, task_id: 27, vinculo_id: 2, emision: 'multiple', recorrido: 'fijo', bandeja: null,
  serie_posicion: posicion, serie_total: 3, template_artifact_name: `Entrega ${id}`,
  process_name: 'Requerimiento docente', assigned_person_id: YO, ...extra,
});

describe('naturalezaDe', () => {
  it('reparte con lo que marca el servidor', () => {
    expect(naturalezaDe({ encargo_origen: 'libre', bandeja: 'encargo' })).toBe('encargo');
    expect(naturalezaDe({ bandeja: 'proceso-4', encargo_origen: null, emision: 'multiple' })).toBe('permanente');
    expect(naturalezaDe({ emision: 'multiple', serie_total: 2 })).toBe('multiple');
    expect(naturalezaDe({ emision: 'unica', serie_total: null })).toBeNull();
    // Sin serie (plantilla personal, sin vínculo) no hay «n de m» que decir.
    expect(naturalezaDe({ emision: 'multiple', serie_total: null })).toBeNull();
    // F36.P10.T1: un memorando recibido (múltiple, recorrido libre) no trae serie: no es una de varias.
    expect(naturalezaDe({ emision: 'multiple', recorrido: 'libre', serie_total: null, bandeja: null })).toBeNull();
  });
});

describe('naturalezaDelEntregable · emisión múltiple', () => {
  const propia = requerimiento(12, 2);
  const otras = [requerimiento(15, 3, { assigned_person_id: 31, assigned_person_name: 'Ana' }), requerimiento(11, 1)];
  const ajena = { id: 40, task_id: 27, vinculo_id: 9, emision: 'multiple', serie_total: 1, serie_posicion: 1 };
  const bloque = naturalezaDelEntregable(propia, {
    yo: YO,
    entregables: [entrega(propia), ...otras.map(entrega), entrega(ajena)],
    estadoDe: (item) => (item.id === 11 ? 'done' : 'idle'),
  });

  it('dice «n de m» y lista las hermanas de la misma tarea y vínculo, en orden de serie', () => {
    expect(bloque.clave).toBe('multiple');
    expect(bloque.filas[0].nombre).toBe('Entrega 2 de 3 de la misma obligación');
    expect(bloque.filas.slice(1).map((fila) => fila.abrir.item.id)).toEqual([11, 15]);
  });

  it('cada hermana lleva su estado (la columna y su imagen) y, si no es tuya, de quién', () => {
    expect(bloque.filas[1]).toMatchObject({ nombre: 'Entrega 11', detalle: '1 de 3 · Terminado', ilustracion: 'columna-done' });
    expect(bloque.filas[2]).toMatchObject({ nombre: 'Entrega 15 · Ana', detalle: '3 de 3 · En espera' });
  });
});

describe('naturalezaDelEntregable · encargo', () => {
  const origen = { id: 3, task_id: 26 };
  const encargo = {
    id: 13, encargo_origen: 'tarea', bandeja: 'encargo', process_name: 'Informe de gestión docente',
    created_by_person_id: YO, created_by_person_name: 'Coordinador E055', source_task_item_id: 3,
    workflow: { pasos_entrega: [{ step_order: 1, assigned_person_id: 29, display_label: 'Docente E055 2' }] },
  };

  it('de una tarea: el proceso, de quién y para quién, y la tarjeta de origen si está cargada', () => {
    const bloque = naturalezaDelEntregable(encargo, { yo: YO, entregables: [entrega(origen)] });
    expect(bloque.filas[0]).toMatchObject({
      nombre: 'De una tarea de «Informe de gestión docente»',
      detalle: 'De: Tú · Para: Docente E055 2',
    });
    expect(bloque.filas[0].abrir.item.id).toBe(3);
  });

  it('libre, visto por quien lo recibe: sin enlace, y él es «Tú»', () => {
    const libre = { ...encargo, encargo_origen: 'libre', source_task_item_id: null };
    const bloque = naturalezaDelEntregable(libre, { yo: 29, entregables: [entrega(origen)] });
    expect(bloque.filas[0]).toMatchObject({ nombre: 'Encargo libre', detalle: 'De: Coordinador E055 · Para: Tú', abrir: null });
  });
});

describe('naturalezaDelEntregable · lo permanente', () => {
  const memorando = {
    id: 14, bandeja: 'proceso-4', encargo_origen: null, emision: 'multiple', serie_total: null,
    created_by_person_id: YO, created_by_person_name: 'Coordinador E055',
    workflow: {
      pasos_entrega: [{ step_order: 1, assigned_person_id: 29, display_label: 'Docente E055 2' }],
      pasos_firma: [{ step_order: 1, name: 'Firma 1', firmantes: 'Coordinador E055' }],
    },
  };

  it('de quién y para quién, y el recorrido en una línea', () => {
    const bloque = naturalezaDelEntregable(memorando, { yo: YO });
    expect(bloque.clave).toBe('permanente');
    expect(bloque.filas[0]).toMatchObject({
      nombre: 'De: Tú · Para: Docente E055 2',
      detalle: 'Elabora Docente E055 2 → firma Coordinador E055',
    });
  });

  // F36.P10.T4: el recorrido sembrado empieza por quien envía (elabora el paso 1), y el «Para» decía
  // «Tú, Docente…». Quien envía no está en su propio «Para», lo mire él o quien lo recibe; en la
  // línea del recorrido sí sigue, porque elabora.
  it('quien envía no sale en su propio «Para»', () => {
    const sembrado = { ...memorando, workflow: { ...memorando.workflow, pasos_entrega: [
      { step_order: 1, assigned_person_id: YO, display_label: 'Coordinador E055' },
      { step_order: 2, assigned_person_id: 33, display_label: 'Docente E055 6' },
    ] } };
    expect(naturalezaDelEntregable(sembrado, { yo: YO }).filas[0]).toMatchObject({
      nombre: 'De: Tú · Para: Docente E055 6',
      detalle: 'Elabora Tú, Docente E055 6 → firma Coordinador E055',
    });
    expect(naturalezaDelEntregable(sembrado, { yo: 33 }).filas[0].nombre).toBe('De: Coordinador E055 · Para: Tú');
  });

  it('si sólo elabora quien envía, «Para» son los firmantes', () => {
    const soloYo = { ...memorando, workflow: { ...memorando.workflow, pasos_entrega: [{ step_order: 1, assigned_person_id: YO, display_label: 'Coordinador E055' }],
      pasos_firma: [{ step_order: 1, name: 'Firma 1', firmantes: 'Director E055' }] } };
    expect(naturalezaDelEntregable(soloYo, { yo: YO }).filas[0].nombre).toBe('De: Tú · Para: Director E055');
  });

  it('sin firmante declarado dice el nombre del paso; sin pasos de firma, «sin firma»', () => {
    const conPaso = { ...memorando, workflow: { ...memorando.workflow, pasos_firma: [{ step_order: 1, name: 'Firma del docente', firmantes: null }] } };
    expect(naturalezaDelEntregable(conPaso, { yo: YO }).filas[0].detalle).toBe('Elabora Docente E055 2 → Firma del docente');
    const sinFirma = { ...memorando, workflow: { ...memorando.workflow, pasos_firma: [] } };
    expect(naturalezaDelEntregable(sinFirma, { yo: YO }).filas[0].detalle).toBe('Elabora Docente E055 2 · sin firma');
  });
});

describe('naturalezaDelEntregable · emisión única', () => {
  it('no lleva bloque', () => {
    expect(naturalezaDelEntregable({ id: 3, emision: 'unica', bandeja: null }, { yo: YO })).toBeNull();
  });
});
