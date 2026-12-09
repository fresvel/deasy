import { describe, expect, it } from 'vitest';
import { errorDeFechas, hoyISO } from './fechasDelEncargo.js';

describe('las fechas del encargo', () => {
  it('hoy sale en la fecha local, con dos cifras', () => {
    expect(hoyISO(new Date(2026, 0, 5, 23, 30))).toBe('2026-01-05');
  });

  it('sin vencimiento no hay nada que validar', () => {
    expect(errorDeFechas({ startDate: '2026-12-10', endDate: '' })).toBe('');
    expect(errorDeFechas({})).toBe('');
  });

  it('el vencimiento puede ser el mismo día del inicio, o posterior', () => {
    expect(errorDeFechas({ startDate: '2026-12-10', endDate: '2026-12-10' })).toBe('');
    expect(errorDeFechas({ startDate: '2026-12-10', endDate: '2027-01-01' })).toBe('');
  });

  it('un vencimiento anterior al inicio se rechaza', () => {
    expect(errorDeFechas({ startDate: '2026-12-10', endDate: '2026-12-09' })).toMatch(/anterior a la de inicio/);
  });

  it('sin inicio, el vencimiento se compara con hoy, que es el inicio por defecto', () => {
    expect(errorDeFechas({ startDate: '', endDate: '2026-12-07' }, '2026-12-08')).toMatch(/anterior/);
    expect(errorDeFechas({ startDate: '', endDate: '2026-12-08' }, '2026-12-08')).toBe('');
  });
});
