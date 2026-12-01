// Las entradas del aside de /home y /home/documentos: ACCESOS DIRECTOS a las secciones del
// espacio de trabajo. Las pinta `AppNavGroups`; vivían en `HomeSidebar.vue`, que se borró al
// unificar los cuatro asides (F32.P5.T3, 2026-12-01).
//
// Rediseño (decisión de producto): el aside dejó de navegar unidad → cargo → proceso. Esa
// navegación la hace mejor la página consolidada «Mis procesos» (pestañas por unidad +
// multi-selección de procesos); el aside lleva a la sección y la página navega dentro de ella.
// Son espejo de las tarjetas del dashboard: mismas secciones, mismo orden.
//
// Mis envíos, Mis cargos y Mis unidades salieron el 2026-12-01 (F32.P4.T5, decisión del dueño en
// F32.P4.T1): repetían lo que ya está en Mis procesos o dentro de cada proceso. Lo único propio de
// Mis cargos, el tipo de puesto, se ve ahora en /perfil (`MisCargosPanel`).
import {
  IconChecklist,
  IconSignature,
  IconFileDescription,
  IconUserCheck,
} from '@tabler/icons-vue';

const ACCESOS = [
  { key: 'processes', label: 'Mis procesos', icon: IconChecklist, tone: 'sky' },
  { key: 'signatures', label: 'Centro de firmas', icon: IconSignature, tone: 'sky' },
  { key: 'documents', label: 'Centro documental', icon: IconFileDescription, tone: 'sky' },
  { key: 'dossier', label: 'Mi dossier', icon: IconUserCheck, tone: 'emerald' },
];

/** Un solo grupo sin título. */
export const gruposDelEspacio = () => [
  {
    key: 'accesos',
    items: ACCESOS.map((acceso) => ({ ...acceso, title: acceso.label })),
  },
];
