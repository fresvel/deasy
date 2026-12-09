import { describe, expect, it } from 'vitest';
import {
  LARGO_DEL_NOMBRE,
  accionDeRetiro,
  avisoDeRetiro,
  detalleDePlantilla,
  edicionesConNombreRepetido,
  errorDeNombre,
  formatoDePlantilla,
  imagenDePlantilla,
  nombreLimpio,
  senasDePlantillas,
  separarPorEstado,
  usoDePlantilla,
} from './misPlantillas.js';

const plantilla = (extra = {}) => ({
  edicion_id: 41,
  nombre: 'Acta',
  formatos: ['docx'],
  creada_en: '2026-12-04T15:00:00.000Z',
  estado: 'vigente',
  proceso: 'Proceso por defecto',
  entregables: 2,
  ...extra,
});

describe('mis plantillas: lo que la fila enseña', () => {
  it('la imagen es la de su formato, y la de «mis plantillas» si no se conoce', () => {
    expect(['pdf', 'docx', 'xlsx', 'pptx'].map((formato) => imagenDePlantilla({ formatos: [formato] })))
      .toEqual(['archivo-pdf', 'archivo-word', 'archivo-excel', 'archivo-powerpoint']);
    expect(imagenDePlantilla({ formatos: ['latex'] })).toBe('mis-plantillas');
    expect(imagenDePlantilla({ formatos: [] })).toBe('mis-plantillas');
    expect(imagenDePlantilla(null)).toBe('mis-plantillas');
  });

  it('el formato se lee con su nombre', () => {
    expect(formatoDePlantilla(plantilla())).toBe('Word');
    expect(formatoDePlantilla({ formatos: ['pdf', 'raro'] })).toBe('PDF, raro');
    expect(formatoDePlantilla({})).toBe('');
  });

  it('el uso se dice en singular, en plural y cuando no hay', () => {
    expect(usoDePlantilla({ entregables: 0 })).toBe('Ningún entregable la usa');
    expect(usoDePlantilla({ entregables: 1 })).toBe('La usa 1 entregable');
    expect(usoDePlantilla({ entregables: 7 })).toBe('La usan 7 entregables');
    expect(usoDePlantilla({})).toBe('Ningún entregable la usa');
  });

  it('el detalle junta formato, proceso, fecha y uso, y se salta lo que falte', () => {
    const partes = detalleDePlantilla(plantilla()).split(' · ');
    expect(partes).toHaveLength(4);
    expect(partes[0]).toBe('Word');
    expect(partes[1]).toBe('Proceso por defecto');
    expect(partes[2]).toMatch(/2026/);
    expect(partes[3]).toBe('La usan 2 entregables');
    expect(detalleDePlantilla({ formatos: [], entregables: 0 })).toBe('Ningún entregable la usa');
  });

  // F36.P10.T2: la del proceso que aloja los encargos libres dice «Encargo libre», como la tarjeta.
  it('la de un encargo libre dice «Encargo libre», no el nombre de su proceso', () => {
    const partes = detalleDePlantilla(plantilla({ encargo_libre: true })).split(' · ');
    expect(partes[1]).toBe('Encargo libre');
    expect(detalleDePlantilla(plantilla({ encargo_libre: true }))).not.toContain('Proceso por defecto');
  });
});

describe('mis plantillas: vigentes y retiradas', () => {
  it('se separan sin reordenar', () => {
    const lista = [
      plantilla({ edicion_id: 3 }),
      plantilla({ edicion_id: 2, estado: 'retirada' }),
      plantilla({ edicion_id: 1 }),
    ];
    const { vigentes, retiradas } = separarPorEstado(lista);
    expect(vigentes.map((p) => p.edicion_id)).toEqual([3, 1]);
    expect(retiradas.map((p) => p.edicion_id)).toEqual([2]);
    expect(separarPorEstado()).toEqual({ vigentes: [], retiradas: [] });
  });

  // D-45 (F25.P9.T38): sin uso se borra; con uso queda retirada y se puede restaurar.
  it('el aviso de retiro dice si se borra o queda retirada, y qué pasa con los que la usan', () => {
    expect(avisoDeRetiro({ entregables: 0 })).toMatch(/se borrará con su archivo y no se podrá recuperar/);
    expect(avisoDeRetiro({ entregables: 1 })).toMatch(/podrás restaurarla\. El entregable que ya la usa la conserva/);
    expect(avisoDeRetiro({ entregables: 3 })).toMatch(/Los 3 entregables que ya la usan la conservan/);
    expect(accionDeRetiro({ entregables: 0 })).toBe('Borrar');
    expect(accionDeRetiro({ entregables: 2 })).toBe('Retirar');
  });
});

describe('mis plantillas: el nombre al renombrar', () => {
  it('se limpia como lo hará el servidor', () => {
    expect(nombreLimpio('  Acta   de \n reunión ')).toBe('Acta de reunión');
    expect(nombreLimpio(null)).toBe('');
  });

  it('no vale vacío, ni más largo que la columna, ni igual al que ya tiene', () => {
    expect(errorDeNombre('   ', 'Acta')).toBe('Escribe un nombre para la plantilla.');
    expect(errorDeNombre('x'.repeat(LARGO_DEL_NOMBRE + 1), 'Acta')).toBe('El nombre admite hasta 180 caracteres.');
    expect(errorDeNombre(' Acta ', 'Acta')).toBe('Es el nombre que ya tiene.');
    expect(errorDeNombre('x'.repeat(LARGO_DEL_NOMBRE), 'Acta')).toBe('');
    expect(errorDeNombre('Acta nueva', 'Acta')).toBe('');
  });
});

describe('dos plantillas del mismo nombre (F25.P9.T31, F36.P6.T8)', () => {
  const acta = (edicion_id, creada_en, extra = {}) => plantilla({ edicion_id, formatos: ['pdf'], creada_en, ...extra });
  const detalles = (lista) => {
    const senas = senasDePlantillas(lista);
    return lista.map((p) => detalleDePlantilla(p, senas.get(p.edicion_id)));
  };

  it('el nombre se compara sin mayúsculas', () => {
    expect([...edicionesConNombreRepetido([{ edicion_id: 1, nombre: 'Acta' }, { edicion_id: 2, nombre: 'acta ' }])]).toEqual([1, 2]);
  });

  it('las de distinta hora llevan la hora y ningún ordinal; las demás no cambian', () => {
    const otra = plantilla({ edicion_id: 3, nombre: 'Informe' });
    const [una, dos, tres] = detalles([acta(1, '2026-12-04T15:05:00Z'), acta(2, '2026-12-04T17:40:00Z'), otra]);
    expect(una).not.toBe(dos);
    expect(una).toMatch(/:/);
    expect(`${una}${dos}`).not.toMatch(/n\.º/);
    expect(tres).toBe(detalleDePlantilla(otra));
  });

  it('las del mismo minuto salían idénticas: ahora llevan un ordinal, antes del uso', () => {
    const [una, dos] = detalles([acta(1, '2026-12-04T15:05:01Z'), acta(2, '2026-12-04T15:05:40Z')]);
    expect(una).not.toBe(dos);
    expect(una).toMatch(/ · n\.º 1 · La usan 2 entregables$/);
    expect(dos).toMatch(/ · n\.º 2 · La usan 2 entregables$/);
  });

  it('el n.º 1 es la que se creó primero, venga la lista en el orden que venga', () => {
    const ida = senasDePlantillas([acta(7, '2026-12-04T15:05:01Z'), acta(9, '2026-12-04T15:05:40Z')]);
    const vuelta = senasDePlantillas([acta(9, '2026-12-04T15:05:40Z'), acta(7, '2026-12-04T15:05:01Z')]);
    expect([ida.get(7).ordinal, ida.get(9).ordinal]).toEqual(['n.º 1', 'n.º 2']);
    expect([vuelta.get(7).ordinal, vuelta.get(9).ordinal]).toEqual(['n.º 1', 'n.º 2']);
  });

  it('una vigente y una retirada del mismo minuto también se distinguen', () => {
    const [vigente, retirada] = detalles([acta(1, '2026-12-04T15:05:01Z'), acta(2, '2026-12-04T15:05:40Z', { estado: 'retirada' })]);
    expect(vigente).toMatch(/n\.º 1/);
    expect(retirada).toMatch(/n\.º 2/);
  });
});
