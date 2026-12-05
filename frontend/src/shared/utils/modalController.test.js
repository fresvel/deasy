// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import { recordarElFoco, devolverElFoco } from './modalController';

// F25.P12.T9: el foco sale del modal ANTES de que su raíz pase a aria-hidden.
describe('el foco de un modal', () => {
  let opener;
  let modal;
  let cerrar;
  beforeEach(() => {
    document.body.innerHTML = '<button id="abre">Firmar</button><div id="m"><button id="x">Cerrar</button></div>';
    opener = document.getElementById('abre');
    modal = document.getElementById('m');
    cerrar = document.getElementById('x');
  });

  it('vuelve a quien abrió el modal', () => {
    opener.focus();
    recordarElFoco(modal);
    cerrar.focus();
    devolverElFoco(modal);
    expect(document.activeElement).toBe(opener);
  });

  it('se suelta si quien lo abrió ya no está en la página', () => {
    opener.focus();
    recordarElFoco(modal);
    cerrar.focus();
    opener.remove();
    devolverElFoco(modal);
    expect(modal.contains(document.activeElement)).toBe(false);
  });

  it('no toca el foco si ya estaba fuera del modal', () => {
    recordarElFoco(modal);
    opener.focus();
    devolverElFoco(modal);
    expect(document.activeElement).toBe(opener);
  });
});
