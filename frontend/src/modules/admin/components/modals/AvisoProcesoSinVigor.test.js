// @vitest-environment jsdom

import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';

import AvisoProcesoSinVigor from './AvisoProcesoSinVigor.vue';
import { AVISO_PROCESO_SIN_VIGOR } from '@/modules/admin/composables/processes/useEstadoDelProceso.js';

describe('AvisoProcesoSinVigor', () => {
  it('avisa cuando el servidor dice que el proceso no rige', () => {
    const aviso = mount(AvisoProcesoSinVigor, { props: { rige: false } });
    expect(aviso.text()).toBe(AVISO_PROCESO_SIN_VIGOR);
    expect(aviso.find('[role="alert"]').exists()).toBe(true);
  });

  it('en una fila es una línea de texto y no una alerta', () => {
    const aviso = mount(AvisoProcesoSinVigor, { props: { rige: false, compacto: true } });
    expect(aviso.text()).toBe(AVISO_PROCESO_SIN_VIGOR);
    expect(aviso.find('[role="alert"]').exists()).toBe(false);
  });

  it('calla si el proceso rige, y también si el dato no se pudo leer', () => {
    for (const rige of [true, null, undefined]) {
      expect(mount(AvisoProcesoSinVigor, { props: { rige } }).text()).toBe('');
    }
  });
});

/* Los dos modales de lanzar hacen lo mismo y sólo uno avisaba (F36.P6.T7). Se afirma sobre el
   fuente porque montarlos pide el servicio de administración entero: lo que se protege es que
   ninguno vuelva a escribir su propia condición. */
describe('quién pinta el aviso', () => {
  const fuentes = import.meta.glob('./*.vue', { query: '?raw', import: 'default', eager: true });

  it.each([
    'ProcessLaunchModal.vue',
    'ProcessDefinitionLaunchModal.vue',
    'ProcessActivationPanel.vue',
  ])('%s monta el componente compartido', (fichero) => {
    const fuente = fuentes[`./${fichero}`];
    expect(fuente).toContain('<AvisoProcesoSinVigor');
    expect(fuente).not.toContain('AVISO_PROCESO_SIN_VIGOR');
  });
});
