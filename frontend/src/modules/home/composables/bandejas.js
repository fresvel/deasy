/* «BANDEJAS» (/home/bandejas, D-55) — funciones puras, sin Vue.
 *
 * La página reúne lo que una persona inicia cuando quiere: una tarjeta «Encargo» y una por cada
 * proceso permanente. Cada tarjeta abre su bandeja, con lo recibido y lo enviado.
 *
 * AQUÍ NO SE DECIDE NADA DEL REPARTO. Qué bandejas tiene la persona, cuál es la de los encargos, qué
 * procesos carga cada una y cuánto de lo recibido espera por ella lo dice el menú del servidor
 * (`bandejas`, backend/services/users/UserMenuService.js). El cliente no conoce el nombre ni el slug
 * de ningún proceso: la bandeja de los encargos llega marcada con `encargo`. */

/* La imagen de cada tarjeta: la de los encargos y la de un proceso (claves de `ilustraciones/index.js`). */
const ILUSTRACION_DE_ENCARGO = 'encargo';
const ILUSTRACION_DE_PROCESO = 'procesos';

const TITULO_DE_ENCARGO = 'Encargo';

export const tituloDeLaBandeja = (bandeja = {}) => (bandeja.encargo ? TITULO_DE_ENCARGO : String(bandeja.nombre || ''));

/* Las tarjetas de menú de la página. La cifra de la esquina es lo recibido que espera por la persona:
   pide atención, así que va como `badge` (ámbar), y sin nada pendiente no sale. */
export const tarjetasDeBandejas = (bandejas = []) =>
  (Array.isArray(bandejas) ? bandejas : []).map((bandeja) => {
    const esperan = Number(bandeja.recibidos_pendientes || 0);
    const titulo = tituloDeLaBandeja(bandeja);
    const queEs = bandeja.encargo
      ? 'Lo que encargas a otra persona y lo que te encargan.'
      : `Lo que envías y lo que recibes de «${titulo}».`;
    const aviso = esperan === 1 ? ' 1 recibido espera por ti.' : (esperan > 1 ? ` ${esperan} recibidos esperan por ti.` : '');
    return {
      clave: String(bandeja.clave),
      titulo,
      descripcion: `${queEs}${aviso}`,
      ilustracion: bandeja.encargo ? ILUSTRACION_DE_ENCARGO : ILUSTRACION_DE_PROCESO,
      badge: esperan > 0 ? String(esperan) : '',
    };
  });

export const bandejaDeClave = (bandejas = [], clave = '') =>
  (Array.isArray(bandejas) ? bandejas : []).find((bandeja) => String(bandeja.clave) === String(clave)) || null;

/* Los procesos cuyo panel carga una bandeja, en la forma que espera `useProcessPanels`. */
export const procesosDeLaBandeja = (bandeja) =>
  (bandeja?.definiciones || []).map((definicion) => ({
    process_definition_id: Number(definicion.process_definition_id),
    name: definicion.nombre || '',
  }));

/* Lo recibido que espera por la persona, sumado: el aviso de la portada de Inicio. */
export const recibidosQueEsperan = (bandejas = []) =>
  (Array.isArray(bandejas) ? bandejas : []).reduce((total, bandeja) => total + Number(bandeja.recibidos_pendientes || 0), 0);

/* CREAR DESDE UNA BANDEJA. La de los encargos abre el alta libre, que traza su recorrido al enviar.
   La de un proceso permanente ofrece lo que el servidor dice que la persona puede emitir ahí
   (`crear`): cada opción es un vínculo de emisión múltiple en la tarea de una de sus unidades. Con
   varias unidades el rótulo dice desde cuál. */
export const accionesDeCrear = (bandeja) => {
  if (!bandeja) return [];
  if (bandeja.encargo) return [{ clave: 'encargo', rotulo: 'Encargar', modo: 'free', contexto: {} }];
  const opciones = Array.isArray(bandeja.crear) ? bandeja.crear : [];
  const variasUnidades = new Set(opciones.map((opcion) => String(opcion.unit_id))).size > 1;
  return opciones.map((opcion) => ({
    clave: `${opcion.source_task_id}-${opcion.vinculo_id}`,
    rotulo: `Nuevo: ${opcion.nombre}${variasUnidades && opcion.unit_label ? ` · ${opcion.unit_label}` : ''}`,
    modo: 'derived',
    contexto: {
      sourceTaskId: opcion.source_task_id,
      unitId: opcion.unit_id,
      recorrido: opcion.recorrido,
      processDefinitionTemplateId: opcion.vinculo_id,
      templateName: opcion.nombre,
    },
  }));
};
