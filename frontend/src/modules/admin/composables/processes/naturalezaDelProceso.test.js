import { describe, expect, it } from 'vitest';
import { motivoDeRechazo, naturalezaDe } from './naturalezaDelProceso.js';

describe('permanente o periódico (D-47)', () => {
  it('la naturaleza sale de los tipos que ya tiene', () => {
    expect(naturalezaDe([])).toBe(null);
    expect(naturalezaDe(['PERM'])).toBe('permanente');
    expect(naturalezaDe(['SEM', 'TRI'])).toBe('periodico');
  });
  it('sólo admite los del mismo lado', () => {
    expect(motivoDeRechazo(null, 'PERM')).toBe('');
    expect(motivoDeRechazo('periodico', 'SEM')).toBe('');
    expect(motivoDeRechazo('periodico', 'PERM')).toMatch(/periódico/);
    expect(motivoDeRechazo('permanente', 'CUS')).toMatch(/permanente/);
  });
});
