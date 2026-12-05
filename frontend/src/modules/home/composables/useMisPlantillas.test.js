import { describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';
import { useMisPlantillas } from './useMisPlantillas.js';

const VIGENTE = { edicion_id: 41, nombre: 'Acta', formatos: ['pdf'], estado: 'vigente', entregables: 1 };
const RETIRADA = { edicion_id: 40, nombre: 'Vieja', formatos: ['docx'], estado: 'retirada', entregables: 0 };

const montar = (servicio = {}) => {
  const completo = {
    listAllPersonalTemplates: vi.fn().mockResolvedValue({ plantillas: [VIGENTE, RETIRADA] }),
    renamePersonalTemplate: vi.fn().mockResolvedValue({}),
    retirePersonalTemplate: vi.fn().mockResolvedValue({ borrada: false }),
    restorePersonalTemplate: vi.fn().mockResolvedValue({}),
    downloadPersonalTemplate: vi.fn().mockResolvedValue({ blob: 'BLOB', fileName: 'Acta.pdf' }),
    ...servicio,
  };
  const guardar = vi.fn();
  return { servicio: completo, guardar, estado: useMisPlantillas({ servicio: completo, userId: ref(3), guardar }) };
};

const falloDelServidor = (message) => Object.assign(new Error('Request failed'), { response: { data: { message } } });

describe('useMisPlantillas', () => {
  it('carga las propias y las separa en vigentes y retiradas', async () => {
    const { servicio, estado } = montar();
    await estado.cargar();
    expect(servicio.listAllPersonalTemplates).toHaveBeenCalledWith(3);
    expect(estado.grupos.value.vigentes).toEqual([VIGENTE]);
    expect(estado.grupos.value.retiradas).toEqual([RETIRADA]);
    expect(estado.cargando.value).toBe(false);
    expect(estado.error.value).toBe('');
  });

  it('si la lectura falla enseña el mensaje del servidor y deja la lista vacía', async () => {
    const { estado } = montar({
      listAllPersonalTemplates: vi.fn().mockRejectedValue(falloDelServidor('No autorizado para ver estas plantillas.')),
    });
    await estado.cargar();
    expect(estado.plantillas.value).toEqual([]);
    expect(estado.error.value).toBe('No autorizado para ver estas plantillas.');
  });

  it('una respuesta sin lista no rompe', async () => {
    const { estado } = montar({ listAllPersonalTemplates: vi.fn().mockResolvedValue({}) });
    await estado.cargar();
    expect(estado.plantillas.value).toEqual([]);
  });

  it('descargar guarda el archivo con el nombre que manda el servidor', async () => {
    const { servicio, guardar, estado } = montar();
    expect(await estado.descargar(VIGENTE)).toBe(true);
    expect(servicio.downloadPersonalTemplate).toHaveBeenCalledWith(3, 41);
    expect(guardar).toHaveBeenCalledWith('BLOB', 'Acta.pdf');
  });

  it('renombrar manda el nombre limpio, recarga y avisa', async () => {
    const { servicio, estado } = montar();
    expect(await estado.renombrar(VIGENTE, '  Acta   nueva ')).toBe(true);
    expect(servicio.renamePersonalTemplate).toHaveBeenCalledWith(3, 41, 'Acta nueva');
    expect(servicio.listAllPersonalTemplates).toHaveBeenCalledTimes(1);
    expect(estado.aviso.value).toBe('Plantilla renombrada.');
    expect(estado.ocupada.value).toBe(null);
  });

  it('un nombre que no vale no llega al servidor', async () => {
    const { servicio, estado } = montar();
    expect(await estado.renombrar(VIGENTE, '   ')).toBe(false);
    expect(await estado.renombrar(VIGENTE, 'Acta')).toBe(false);
    expect(servicio.renamePersonalTemplate).not.toHaveBeenCalled();
  });

  it('retirar llama al servidor, recarga y avisa', async () => {
    const { servicio, estado } = montar();
    expect(await estado.retirar(VIGENTE)).toBe(true);
    expect(servicio.retirePersonalTemplate).toHaveBeenCalledWith(3, 41);
    expect(servicio.listAllPersonalTemplates).toHaveBeenCalledTimes(1);
    expect(estado.aviso.value).toMatch(/ya no se ofrece al encargar\. Puedes restaurarla/);
  });

  it('si el servidor la borró porque nadie la usaba, el aviso lo dice (D-45)', async () => {
    const { estado } = montar({ retirePersonalTemplate: vi.fn().mockResolvedValue({ borrada: true }) });
    expect(await estado.retirar(RETIRADA)).toBe(true);
    expect(estado.aviso.value).toMatch(/^Plantilla borrada/);
  });

  it('restaurar llama al servidor, recarga y avisa', async () => {
    const { servicio, estado } = montar();
    expect(await estado.restaurar(RETIRADA)).toBe(true);
    expect(servicio.restorePersonalTemplate).toHaveBeenCalledWith(3, 40);
    expect(estado.aviso.value).toMatch(/vuelve a ofrecerse al encargar/);
  });

  it('si retirar falla, enseña el motivo, no avisa de éxito y suelta la fila', async () => {
    const { servicio, estado } = montar({
      retirePersonalTemplate: vi.fn().mockRejectedValue(falloDelServidor('La plantilla ya estaba retirada.')),
    });
    expect(await estado.retirar(VIGENTE)).toBe(false);
    expect(estado.error.value).toBe('La plantilla ya estaba retirada.');
    expect(estado.aviso.value).toBe('');
    expect(estado.ocupada.value).toBe(null);
    expect(servicio.listAllPersonalTemplates).not.toHaveBeenCalled();
  });

  it('mientras dura una acción, la fila queda marcada como ocupada', async () => {
    let soltar;
    const { estado } = montar({
      retirePersonalTemplate: vi.fn(() => new Promise((resolve) => { soltar = resolve; })),
    });
    const enCurso = estado.retirar(VIGENTE);
    expect(estado.ocupada.value).toBe(41);
    soltar({});
    await enCurso;
    expect(estado.ocupada.value).toBe(null);
  });
});
