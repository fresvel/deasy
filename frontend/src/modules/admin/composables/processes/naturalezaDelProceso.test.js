import { describe, expect, it } from 'vitest';
import { motivoDeRechazo } from './naturalezaDelProceso.js';

describe('un tipo de periodo sólo cabe en lo periódico (D-58)', () => {
  it('a un proceso periódico le cabe cualquier tipo', () => {
    expect(motivoDeRechazo(false)).toBe('');
  });
  it('a uno permanente, ninguno, con la frase de la base', () => {
    expect(motivoDeRechazo(true)).toBe('El proceso es permanente: no corre por periodos y no admite un tipo de periodo.');
  });
});
