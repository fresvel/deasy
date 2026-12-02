import {
  IconAddressBook,
  IconBook,
  IconBuildingMonument,
  IconCertificate,
  IconChecklist,
  IconFileDescription,
  IconHome,
  IconInbox,
  IconInfoCircle,
  IconLock,
  IconMicroscope,
  IconSchool,
  IconSignature,
  IconUser,
} from '@tabler/icons-vue';

const createIconMeta = (icon, tone = 'sky') => ({ icon, tone });

/* Los tonos que TIENEN una clase en `nav.css`. Hasta el 2026-08-13 esta funcion componia
   `${prefix}--${tone}` a ciegas y el CSS declaraba doce variantes con el MISMO cuerpo, asi que:
   (a) once de las doce clases eran ruido, y (b) un tono que no estuviera declarado salia con
   fondo transparente sin que se enterara nadie — le paso a `indigo`, que dejo «Mis envios» sin
   color con el build, el lint y los tests en verde.

   Hoy el aspecto normal es el POR DEFECTO de `.deasy-nav-item__icon`, y solo `slate` (el estado
   apagado) tiene clase propia. Un tono desconocido no emite clase y cae al aspecto correcto. */
const TONE_CLASSES = new Set(['slate']);

export const workspaceIconToneClass = (tone = 'sky', prefix = 'deasy-nav-item__icon') =>
  (TONE_CLASSES.has(tone) ? `${prefix}--${tone}` : '');

export const resolveWorkspaceProfileMenuIcon = (iconName = '', label = '') => {
  const normalizedIcon = String(iconName).toLowerCase();
  const normalizedLabel = String(label).toLowerCase();
  if (normalizedIcon === 'user' || normalizedLabel.includes('inicio')) return createIconMeta(IconHome, 'sky');
  if (normalizedLabel.includes('forma')) return createIconMeta(IconSchool, 'sky');
  if (normalizedLabel.includes('exper')) return createIconMeta(IconChecklist, 'sky');
  if (normalizedLabel.includes('refer')) return createIconMeta(IconAddressBook, 'sky');
  if (normalizedLabel.includes('capac')) return createIconMeta(IconBook, 'sky');
  if (normalizedLabel.includes('certificaci') && !normalizedLabel.includes('firma')) return createIconMeta(IconCertificate, 'sky');
  if (normalizedLabel.includes('invest')) return createIconMeta(IconMicroscope, 'sky');
  if (normalizedLabel.includes('firma')) return createIconMeta(IconSignature, 'sky');
  if (normalizedIcon === 'info-circle') return createIconMeta(IconInfoCircle, 'slate');
  return createIconMeta(IconChecklist, 'sky');
};

export const resolveWorkspaceAdminGroupIcon = (groupKey = '') => {
  const normalized = String(groupKey).toLowerCase();
  // Los siete grupos del panel, cada uno con icono propio. `institucion` sustituye a `academ` y
  // `tareas`/`documentos` entraron el 2026-08-28 al disolver «Gestiones»; sin su rama caían las tres
  // al icono por defecto y el aside enseñaba el mismo dibujo tres veces.
  if (normalized.includes('institucion') || normalized.includes('academ')) return createIconMeta(IconSchool, 'sky');
  if (normalized.includes('documento')) return createIconMeta(IconSignature, 'sky');
  if (normalized.includes('tarea')) return createIconMeta(IconChecklist, 'sky');
  if (normalized.includes('proceso')) return createIconMeta(IconBuildingMonument, 'sky');
  if (normalized.includes('usuario') || normalized.includes('persona')) return createIconMeta(IconUser, 'sky');
  if (normalized.includes('contrat')) return createIconMeta(IconFileDescription, 'sky');
  if (normalized.includes('seguridad')) return createIconMeta(IconLock, 'slate');
  return createIconMeta(IconInbox, 'sky');
};

