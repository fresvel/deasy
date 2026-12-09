import { describe, expect, it } from 'vitest';
import { ENCARGO_LIBRE, esEncargoLibre, procesoQueSeLee } from './encargoLibre.js';

describe('encargo libre: cómo se lee el proceso', () => {
  it('lo marca el servidor, con cualquiera de sus dos marcas', () => {
    expect(esEncargoLibre({ encargo_libre: true })).toBe(true);
    expect(esEncargoLibre({ encargo_origen: 'libre' })).toBe(true);
    expect(esEncargoLibre({ encargo_origen: 'tarea' })).toBe(false);
    expect(esEncargoLibre({ encargo_libre: false, process_name: 'Proceso por defecto' })).toBe(false);
    expect(esEncargoLibre(null)).toBe(false);
  });

  it('un encargo libre dice «Encargo libre», no el nombre del proceso que lo aloja', () => {
    expect(procesoQueSeLee({ encargo_libre: true, process_name: 'Proceso por defecto' })).toBe(ENCARGO_LIBRE);
  });

  it('lo que sale de una tarea de otro proceso sigue nombrando su proceso', () => {
    expect(procesoQueSeLee({ encargo_origen: 'tarea', process_name: 'Informe de gestión docente' }))
      .toBe('Informe de gestión docente');
    expect(procesoQueSeLee({ encargo_libre: false, process_name: 'Informe de gestión docente' }))
      .toBe('Informe de gestión docente');
  });

  it('acepta el nombre de otra clave y no devuelve undefined', () => {
    expect(procesoQueSeLee({ proceso: 'Memorando' }, 'Memorando')).toBe('Memorando');
    expect(procesoQueSeLee({})).toBe('');
  });
});
