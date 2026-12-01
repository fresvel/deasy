// Las entradas del aside de /home y /home/documentos: ACCESOS DIRECTOS a las secciones del
// espacio de trabajo. Las pinta `AppNavGroups`; vivían en `HomeSidebar.vue`, que se borró al
// unificar los cuatro asides (F32.P5.T3, 2026-12-01).
//
// Rediseño (decisión de producto): el aside dejó de navegar unidad → cargo → proceso. Esa
// navegación la hace mejor la página consolidada «Mis procesos» (pestañas por unidad +
// multi-selección de procesos); el aside lleva a la sección y la página navega dentro de ella.
// Son espejo de las tarjetas del dashboard: mismas secciones, mismo orden.
import {
  IconChecklist,
  IconSignature,
  IconSend,
  IconFileDescription,
  IconUserCheck,
  IconBriefcase,
  IconBuildingMonument,
} from '@tabler/icons-vue';

const ACCESOS = [
  { key: 'processes', label: 'Mis procesos', icon: IconChecklist, tone: 'sky' },
  { key: 'signatures', label: 'Centro de firmas', icon: IconSignature, tone: 'sky' },
  { key: 'sends', label: 'Mis envíos', icon: IconSend, tone: 'indigo' },
  { key: 'documents', label: 'Centro documental', icon: IconFileDescription, tone: 'sky' },
  { key: 'dossier', label: 'Mi dossier', icon: IconUserCheck, tone: 'emerald' },
  { key: 'cargos', label: 'Mis cargos', icon: IconBriefcase, tone: 'amber' },
  { key: 'units', label: 'Mis unidades', icon: IconBuildingMonument, tone: 'amber' },
];

/** Un solo grupo sin título. `sendsCount` es la insignia de «Mis envíos»; con 0 no se pinta. */
export const gruposDelEspacio = ({ sendsCount = 0 } = {}) => [
  {
    key: 'accesos',
    items: ACCESOS.map((acceso) => ({
      ...acceso,
      title: acceso.label,
      ...(acceso.key === 'sends' && sendsCount ? { badge: sendsCount, badgeTone: 'brand' } : {}),
    })),
  },
];
