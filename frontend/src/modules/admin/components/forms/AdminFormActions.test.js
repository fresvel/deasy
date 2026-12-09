// @vitest-environment jsdom

import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';

import AdminFormActions from './AdminFormActions.vue';

/* F36.P6.T11: el botón primario pedía `outlinePrimary`, un nombre que `AppButton` dejó de conocer el
   2026-08-16. El valor por defecto de una prop no es un literal de plantilla, así que
   `check:variants` no lo ve: lo que sí lo ve es montarlo y escuchar el aviso de `AppButton`. */
describe('AdminFormActions', () => {
  afterEach(() => vi.restoreAllMocks());

  it('sin `primary-variant`, el botón primario lleva una variante que AppButton conoce', () => {
    const aviso = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const acciones = mount(AdminFormActions, { props: { primaryLabel: 'Agregar periodo', showCancel: true } });
    const [primario, cancelar] = acciones.findAll('button');
    expect(primario.text()).toBe('Agregar periodo');
    expect(primario.classes()).toContain('deasy-btn--primary-outline');
    expect(cancelar.classes()).toContain('deasy-btn--danger-outline');
    expect(aviso).not.toHaveBeenCalled();
  });

  it('una variante que no existe sigue avisando: el aviso es la red', () => {
    const aviso = vi.spyOn(console, 'warn').mockImplementation(() => {});
    mount(AdminFormActions, { props: { primaryLabel: 'Guardar', primaryVariant: 'outlinePrimary' } });
    expect(aviso).toHaveBeenCalledWith(expect.stringContaining('outlinePrimary'));
  });
});
