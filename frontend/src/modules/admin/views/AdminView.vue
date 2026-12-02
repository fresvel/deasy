<template>
  <AppWorkspaceShell
    :photo="userPhoto"
    :username="userFullName"
    :sidebar-subtitle="AMBITO.subtitulo"
  >

      <template #header>
        <AppContextHeader :title="adminShellHeaderTitle" :subtitle="adminShellHeaderSubtitle" />
      </template>

        <div v-if="!selectedTable && !canalesTabActive && !legalesTabActive">
          <div class="flex flex-col min-h-100">
            <div v-if="loadingMeta" class="flex-1 flex items-center justify-center">
               <div class="inline-flex items-center gap-3">
                 <div class="deasy-spinner deasy-spinner--lg text-info"></div>
                 <span class="text-muted font-medium">Cargando catálogos...</span>
               </div>
            </div>
            <AppAlert class="text-center" v-else-if="metaError">{{ metaError }}</AppAlert>
            <template v-else>
               <AppPageHeader size="hero" shell-class="mb-8" :overline="adminHeroKicker" :overline-icon="AMBITO.icono" :title="adminHeroTitle" :description="adminHeroDescription">
                 <template #media><component :is="adminHeroIlus" /></template>
                 <template #actions>
                   <AppBackButton @click="handleHeroBack" />
                 </template>
               </AppPageHeader>
               
               <!-- LAS TARJETAS DEL MENÚ: CUADRADAS Y TODAS IGUALES (dueño, 2026-11-30).
                    La misma rejilla sirve al menú y a «Trazabilidad y soporte»: mismas columnas,
                    mismo tamaño, de izquierda a derecha, y bajan de fila cuando no caben. Hasta
                    entonces el menú iba a un quinto del ancho, con paginador, y trazabilidad a
                    ancho fijo: dos tamaños en la misma pantalla. -->
               <!-- CON DOS PARTES —el menú de la sección y «Trazabilidad y soporte»—, PANELES CON
                    PESTAÑA uno al lado del otro (dueño, 2026-12-01), como /home › Resumen y
                    /procesos. Trazabilidad era un desplegable cerrado bajo el menú. Cada panel
                    pagina si no le caben las tarjetas en dos filas. -->
               <!-- Con UNA parte —la portada, o una sección sin trazabilidad— va el mismo panel en
                    una sola columna, centrado. -->
               <AppPanelesConPestana :secciones="seccionesDeLaSeccion">
                 <template #default="{ item, seccion }">
                   <AppNavCard
                     v-if="seccion.key === 'menu'"
                     simple
                     :title="item.title"
                     :description="item.description"
                     :icon="item.icon"
                     :dato="item.dato || ''"
                     :aria-label="item.datoQue ? `${item.title}: ${item.datoQue}` : ''"
                     @click="item.abrir()"
                   />
                   <AppNavCard
                     v-else
                     simple
                     :title="item.label"
                     :description="item.description || 'Registro técnico generado por el sistema durante la ejecución.'"
                     :icon="ilustracionDeTabla(item.table)"
                     @click="selectTable(item)"
                   />
                 </template>
               </AppPanelesConPestana>
            </template>
          </div>
        </div>

          <!-- ⚠️ RAMA PROPIA, no un modo de `AdminTableManager`: esta pantalla no habla de ninguna
               tabla, y ese componente ya carga con dos injertos concentrados. -->
          <div v-else-if="canalesTabActive" class="w-full flex-1 overflow-hidden relative flex flex-col min-h-0">
            <div class="deasy-typography w-full h-full relative overflow-y-auto">
              <CanalesPanel @volver="volverDeCanales()" />
            </div>
          </div>

          <!-- Misma rama propia, y por el mismo motivo: los textos legales no son una tabla. Su
               contenido vive en el almacén y su ciclo de vida no lo gobierna ningun CRUD generico. -->
          <div v-else-if="legalesTabActive" class="w-full flex-1 overflow-hidden relative flex flex-col min-h-0">
            <div class="deasy-typography w-full h-full relative overflow-y-auto">
              <DocumentosLegalesPanel @volver="volverDeLegales()" />
            </div>
          </div>

        <div v-else class="w-full flex-1 overflow-hidden relative flex flex-col min-h-0">
          <div class="deasy-typography w-full h-full relative overflow-y-auto">
             <AdminTableManager
               ref="adminManager"
               :table="selectedTable"
               :sibling-tabs="currentSiblingTabs"
               :active-sibling-tab="selectedTable?.table || ''"
               :force-graph="graphTabActive"
               :force-process-graph="processGraphTabActive"
               :all-tables="tables"
               :initial-filters="pendingTableFilters"
               @select-sibling-tab="handleSiblingTabChange"
               @go-back="handleManagerGoBack"
             />
          </div>
        </div>
  </AppWorkspaceShell>
</template>

<script setup>
import { IconHistory,
  IconSettings,
  IconSitemap } from "@tabler/icons-vue";

import { computed, onMounted, ref } from "vue";
import AppPageHeader from "@/shared/components/layout/AppPageHeader.vue";
import AppBackButton from "@/shared/components/buttons/AppBackButton.vue";
import AppPanelesConPestana from "@/shared/components/layout/AppPanelesConPestana.vue";
import { ilustracionDe, ilustracionDeTabla } from "@/shared/components/ilustraciones/index.js";
import AppContextHeader from "@/shared/components/layout/AppContextHeader.vue";
import { useCurrentUser } from "@/shared/composables/useCurrentUser.js";


import axios from "@/core/services/httpClient";
import { useRoute, useRouter } from "vue-router";
import AppNavCard from "@/shared/components/layout/AppNavCard.vue";
import CanalesPanel from "../components/canales/CanalesPanel.vue";
import DocumentosLegalesPanel from "../components/legales/DocumentosLegalesPanel.vue";
import AppWorkspaceShell from "@/layouts/workspace/AppWorkspaceShell.vue";
import AdminTableManager from "@/modules/admin/components/tables/AdminTableManager.vue";
import { API_ROUTES } from "@/core/config/apiConfig";
import { conteosDeOperacion } from "@/modules/procesos/utils/conteosDeOperacion.js";
import { puede } from "@/core/utils/accessControl.js";
import {
  AMBITOS_DE_GESTION,
  TODOS_LOS_GRUPOS,
  cargarCatalogoDeTablas,
  seccionSinContenido,
  slugifySection,
  tablasDelSistema,
  tablasEditables
} from "@/modules/admin/gruposDeGestion.js";
import AppAlert from "@/shared/components/feedback/AppAlert.vue";

/* UNA VISTA, DOS ÁMBITOS (dueño, 2026-12-01). `/admin` y `/procesos` eran dos pantallas sobre las
   mismas tablas y el mismo editor: `AdminView` derivaba su menú de la categoría del backend y
   `ProcessManagementView` lo tenía escrito a mano (le faltaban tres tablas y el mapa). Ahora las dos
   rutas montan esta vista y cada una enseña sólo sus grupos.
   Desde F33.P3.T9 (ampliación de D-26) el Administrador gestiona TODO desde /admin: el ámbito `sistema`
   lleva los siete grupos, y en cada sección, a la izquierda lo que edita una persona y a la derecha lo
   que escribe el sistema. `procesos` (/procesos) es de quien configura procesos sin administrar el
   sistema: lo que se declara, lo que se dispara y lo que se produce, y sólo lo que esa cuenta edita. */
const props = defineProps({
  ambito: { type: String, default: "sistema", validator: (v) => ["sistema", "procesos"].includes(v) }
});

const AMBITOS = {
  sistema: {
    ...AMBITOS_DE_GESTION.sistema,
    subtitulo: "Administración",
    titulo: "Panel de administración",
    rotulo: "Administración",
    icono: IconSettings,
    ilustracion: "panel-de-administracion",
    descripcion: "Todas las tablas del sistema: la institución, los procesos, las tareas, los documentos, las personas, los contratos y la seguridad."
  },
  procesos: {
    ...AMBITOS_DE_GESTION.procesos,
    subtitulo: "Gestión de procesos",
    titulo: "Procesos",
    rotulo: "Procesos",
    icono: IconSitemap,
    ilustracion: "grupo:procesos",
    descripcion: "Lo que se declara, lo que se dispara y lo que se produce: procesos, tareas y documentos."
  }
};
const AMBITO = AMBITOS[props.ambito];

const tables = ref([]);
const loadingMeta = ref(false);
const metaError = ref("");
const pendingTableFilters = ref(null);
// Canales de mensajería: la TERCERA pestaña que no es una tabla, y la primera que no cuelga de
// ninguna. Se pinta AQUÍ y no dentro de `AdminTableManager` --donde viven los dos grafos-- a
// propósito: ese componente ya es un God con dos injertos concentrados, y meterle un tercero que
// además no tiene nada que ver con ninguna tabla es exactamente lo que el CLAUDE.md pide no hacer.
const CANALES_SLUG = "canales";
// Documentos legales: la CUARTA que no es una tabla, y por el mismo motivo que los canales — su
// contenido no esta en una columna, esta en dos buckets del almacén, y publicar no es un UPDATE sino
// un traslado a un archivo que ya no admite escritura.
const LEGALES_SLUG = "documentos-legales";
// selectedTable / selectedSection / los cinco item / los dos grafos NO son refs: se DERIVAN de la
// URL (fase 3.5, cierre). Ver el bloque "Estado derivado de la URL" más abajo.
const adminManager = ref(null);

// La foto deja de ser fija: antes /admin y /procesos pintaban siempre `/images/avatar.png`.
const { currentUser, userPhoto, userFullName } = useCurrentUser({ fallbackName: "Administrador" });
const router = useRouter();
const route = useRoute();

// ── EL MENÚ SE DERIVA DE LA CATEGORÍA DEL BACKEND ────────────────────────────────────────────────
//
// Aquí NO se nombra ni una tabla. Antes había TRES listas de nombres de tabla escritas a mano en
// este mismo fichero —`GROUP_DEFS.main`, `GROUP_DEFS.support` y cinco `*_INDEX_ITEMS`— y el
// `category` que el backend ya enviaba en `/admin/sql/meta` se recibía y se tiraba.
//
// Lo que costó, medido el 2026-08-28: **11 tablas** nuevas cayeron en un cajón «Otros», **19 no eran
// alcanzables navegando** porque ningún ítem las listaba, y el ítem «Documentos» apuntaba a
// `documents`, borrada el 2026-08-23. Una lista a mano se pudre en las dos direcciones.
//
// Ahora la PERTENENCIA la pone el backend (`sqlTables.js`, campo `category`) y aquí sólo queda la
// PRESENTACIÓN: cómo se llama cada categoría en pantalla, con qué icono, y en qué grupo del aside
// cae. Una tabla nueva aparece sola.

// Cómo se enseña cada categoría. La clave es EXACTAMENTE el valor de `category` del backend.
const CATEGORIA_UI = {
  Estructura: { label: "Unidades y cargos", icon: "id-card", description: "Unidades, sus relaciones, cargos, puestos y ocupaciones." },
  Geografia:  { label: "Geografía", icon: "map-marked-alt", description: "Países, provincias, cantones y parroquias." },
  Calendario: { label: "Periodos", icon: "square-check", description: "Tipos de periodo y periodos académicos." },
  Personas:   { label: "Personas", icon: "user", description: "Personas y sus documentos, correos, teléfonos, direcciones y autoidentificación." },
  VocabularioPersona: { label: "Datos personales", icon: "user", description: "Género, estado civil, autoidentificación étnica, discapacidad y parentesco." },
  Procesos:   { label: "Procesos", icon: "check-double", description: "Procesos y sus configuraciones versionadas." },
  Plantillas: { label: "Entregables", icon: "file", description: "Generadores, plantillas, su vínculo con cada configuración y los pasos declarados de su recorrido." },
  Tareas:     { label: "Tareas", icon: "square-check", description: "Corridas, tareas y los entregables instanciados." },
  Documentos: { label: "Documentos", icon: "file", description: "Rondas del documento, sus correcciones y sus firmas." },
  // ⚠️ AQUI HABIA UNA ENTRADA `Entrega` Y SOBRABA, mientras la que hacia falta no estaba. La categoria
  // «Entrega» murio el 2026-10-09 con las cuatro tablas del flujo de llenado, y `GROUP_DEFS` ya no la
  // nombra: era codigo muerto. La que la sustituye, «Recorrido», NO tenia entrada aqui, asi que caia al
  // valor por omision de la linea 445 --icono `circle` y descripcion VACIA-- y se veia como la unica
  // tarjeta de `/admin` sin explicacion. Lo arreglado es la pareja: fuera la muerta, dentro la viva.
  Recorrido:  { label: "Recorrido", icon: "file", description: "El recorrido de cada documento y sus turnos, que escribe el sistema." },
  Firmas:     { label: "Firmas", icon: "certificate", description: "El resultado de firmar y los lotes que se mandan al firmador." },
  Seguridad:  { label: "Roles y permisos", icon: "lock", description: "Roles, permisos, sus asignaciones y la bitácora de accesos a datos sensibles." },
  Contratos:  { label: "Vacantes y contratos", icon: "certificate", description: "Vacantes, su visibilidad y los contratos." }
};

// Los grupos (qué categorías junta cada uno) viven en `gruposDeGestion.js` desde F33.P3.T4: el aside
// común enseña los mismos. «Gestiones» se disolvió el 2026-08-28 siguiendo la frontera que el modelo
// documenta en /modelo/ —«declarar no crea trabajo»—.
// Los grupos de este ámbito, en su orden. Las categorías de TODOS sirven para la red de «Otros».
const GROUP_DEFS = TODOS_LOS_GRUPOS.filter((group) => AMBITO.grupos.includes(group.key));
const CATEGORIAS_CONOCIDAS = new Set(TODOS_LOS_GRUPOS.flatMap((group) => [...group.main, ...group.support]));


// Slugs de URL: el nombre humano en vez de la clave interna (`slugifySection`, de `gruposDeGestion.js`).
const SECTION_SLUG_BY_KEY = Object.fromEntries(GROUP_DEFS.map((group) => [group.key, slugifySection(group.label)]));
const SECTION_KEY_BY_SLUG = Object.fromEntries(GROUP_DEFS.map((group) => [slugifySection(group.label), group.key]));

const TABLE_TAB_LABEL_OVERRIDES = {
  generadores_de_documento: "Generadores",
  ediciones: "Plantillas",
  vinculos: "Procesos asignados"
};

/* QUÉ TABLAS SALEN EN EL MENÚ (F33.P3.T2, regla 2 de D-21): las que la cuenta puede ESCRIBIR y edita
   una persona --las de trazabilidad van aparte, a la derecha (F33.P3.T9)--. El Administrador, todas;
   el rol Procesos, las de procesos, plantillas y lanzamientos. Las que sólo lee (estructura, puestos,
   calendario) no salen como tablas: quien las necesita para configurar --un desplegable de clave
   ajena-- las lee por debajo, con `all-tables`, que va sin filtrar. Un grupo o una tarjeta sin tablas
   visibles desaparece solo, porque todo el menú se deriva de esta lista. */
const visibleTables = computed(() => tablasEditables(tables.value, currentUser.value));

/* LO QUE ESCRIBE EL SISTEMA (F33.P3.T9): la columna derecha de cada sección. Basta con LEERLAS, porque
   no las escribe nadie a mano. Sólo en el ámbito del sistema: quien gestiona procesos sin administrar
   el sistema ve sólo lo que edita. */
const systemTables = computed(() =>
  AMBITO.trazabilidad ? tablasDelSistema(tables.value, currentUser.value) : []);
const categoriasDe = (group) => [...(group?.main || []), ...(group?.support || [])];
const tableMap = computed(() =>
  Object.fromEntries(visibleTables.value.map((table) => [table.table, table]))
);

const tablasDeCategorias = (categorias) =>
  visibleTables.value.filter((table) => categorias.includes(table.category));

const groupedTables = computed(() => {
  const conocidas = new Set();
  const groups = GROUP_DEFS.map((group) => {
    const mainTables = tablasDeCategorias(group.main);
    const supportTables = tablasDeCategorias(group.support);
    [...mainTables, ...supportTables].forEach((table) => conocidas.add(table.table));
    return { ...group, mainTables, supportTables };
  });

  // El cajón «Otros» se conserva como RED, no como destino: si una tabla declara una categoría que
  // ningún grupo recoge, tiene que verse en pantalla en vez de desaparecer. Con la taxonomía al día
  // está vacío, y que aparezca es la señal de que falta declarar algo. Mira los grupos de LOS DOS
  // ámbitos —una tabla de procesos no es huérfana en /admin— y sólo se enseña en el de sistema.
  const huerfanas = visibleTables.value.filter((table) =>
    !conocidas.has(table.table) && !CATEGORIAS_CONOCIDAS.has(table.category));
  if (huerfanas.length && props.ambito === "sistema") {
    groups.push({ key: "otros", label: "Otros", main: [], support: [], mainTables: huerfanas, supportTables: [] });
  }

  return groups;
});

// El nivel ÍTEM de la navegación (`/admin/:seccion/:item/:tabla`) ES la categoría. Antes eran cinco
// arrays escritos a mano; ahora se derivan, así que no pueden quedarse cortos.
const sectionIndexItems = computed(() => {
  const porSeccion = {};
  for (const group of GROUP_DEFS) {
    porSeccion[group.key] = [...group.main, ...group.support]
      .map((categoria) => {
        const ui = CATEGORIA_UI[categoria] || { label: categoria, icon: "circle", description: "" };
        const availableTables = tablasDeCategorias([categoria]);
        return { key: slugifySection(ui.label), categoria, ...ui, tables: availableTables.map((t) => t.table), availableTables, tableCount: availableTables.length };
      })
      // Una tarjeta sin tablas visibles no tiene a dónde navegar: se oculta, como antes.
      .filter((item) => item.tableCount > 0);
  }
  return porSeccion;
});


const homeGroups = computed(() =>
  groupedTables.value.filter((group) => (group.mainTables.length + group.supportTables.length) > 0)
);

// Los ítems de la sección abierta. Antes eran cinco computeds idénticos —uno por sección— y cinco
// bloques de plantilla calcados; el propio fichero ya se quejaba de "repetir el mismo bloque cinco
// veces, una por sección".
const menuItemsDe = (sectionKey) => sectionIndexItems.value[sectionKey] || [];
const currentSectionItems = computed(() => menuItemsDe(selectedSection.value));


// --- Estado derivado de la URL (fase 3.5, cierre) -----------------------------------------------
// /admin/:section?/:item?/:table? ES el estado de navegación: no hay copia local que sincronizar.
// Antes convivían refs locales (selectedTable, selectedSection y los cinco selectedXItem, más los
// dos flags de grafo) con route.params: un watch empujaba de los refs a la URL (syncAdminUrl) y
// hydrateFromRoute empujaba de vuelta al montar. Ese doble origen de verdad es lo que obligaba a
// repetir el mismo bloque de asignaciones cinco veces, una por sección.
// Ahora todo se DERIVA de route.params y navegar es un router.push. App.vue re-monta la vista por
// route.fullPath, así que cada navegación reconstruye la vista desde la URL — igual que un F5.

// El grafo se muestra SOBRE la tabla units/processes (force-graph); en la URL es su propio :table.
const UNIT_GRAPH_SLUG = "organigrama";
const PROCESS_GRAPH_SLUG = "mapa";

const findTableByName = (name) => {
  for (const group of groupedTables.value) {
    const match = [...(group.mainTables || []), ...(group.supportTables || [])]
      .find((candidate) => candidate.table === name);
    if (match) return match;
  }
  // Las de trazabilidad no están en el menú: se abren desde la columna derecha de su sección.
  return systemTables.value.find((candidate) => candidate.table === name) || null;
};

// A qué sección/ítem pertenece una tabla. Es la cadena if/else de la antigua selectTable, sin repetir.
const resolveSectionByTable = (tableName) => {
  for (const [sectionKey, items] of Object.entries(sectionIndexItems.value)) {
    if (items.some((item) => item.tables.includes(tableName))) return sectionKey;
  }
  const group = groupedTables.value.find((candidate) =>
    [...candidate.mainTables, ...candidate.supportTables].some((item) => item.table === tableName)
  );
  if (group) return group.key;
  // Una de trazabilidad cae en la sección que recoge su categoría.
  const categoria = systemTables.value.find((candidate) => candidate.table === tableName)?.category;
  return GROUP_DEFS.find((candidate) => categoriasDe(candidate).includes(categoria))?.key || "";
};

const resolveItemByTable = (tableName) => {
  for (const items of Object.values(sectionIndexItems.value)) {
    const match = items.find((item) => item.tables.includes(tableName));
    if (match) return match.key;
  }
  return "";
};

const routeTableSlug = computed(() => route.params.table || "");
const graphTabActive = computed(() => routeTableSlug.value === UNIT_GRAPH_SLUG);
const processGraphTabActive = computed(() => routeTableSlug.value === PROCESS_GRAPH_SLUG);
const canalesTabActive = computed(() =>
  selectedSection.value === "institucion" && routeTableSlug.value === CANALES_SLUG);
const legalesTabActive = computed(() =>
  selectedSection.value === "institucion" && routeTableSlug.value === LEGALES_SLUG);
// ⚠️ ESTO SOLO DECIDE QUE SE ENSEÑA. Quien manda es el backend (`documentos_legales.*`): esconder la
// tarjeta evita ofrecer una pantalla que devolveria 403, no protege nada por si mismo.
const puedeVerLegales = computed(() => puede("documentos_legales", "leer", currentUser.value));

// La URL ES el estado de navegación, como en el resto del admin: no hay un `ref` que diga «estoy en
// canales». Se entra navegando y se sale navegando, así que un enlace directo funciona y recargar
// deja la pantalla donde estaba.
const abrirCanales = () => navigateAdmin({ section: "institucion", item: CANALES_SLUG, table: CANALES_SLUG });
const volverDeCanales = () => navigateAdmin({ section: "institucion" });

const abrirLegales = () => navigateAdmin({ section: "institucion", item: LEGALES_SLUG, table: LEGALES_SLUG });
const volverDeLegales = () => navigateAdmin({ section: "institucion" });

const selectedTable = computed(() => {
  const tableName = graphTabActive.value
    ? "units"
    : processGraphTabActive.value
      ? "processes"
      : routeTableSlug.value;
  return tableName ? findTableByName(tableName) : null;
});

// Con tabla, la sección y el ítem los manda la tabla (la URL puede traer un slug obsoleto); sin
// tabla, los manda el slug de la URL. El "-" es el marcador posicional de ítem vacío.
const selectedSection = computed(() => {
  const table = selectedTable.value;
  if (table) return resolveSectionByTable(table.table);
  const slug = route.params.section || "";
  // hasOwn y no un acceso a secas: el slug viene de la URL y "constructor"/"toString" darían un valor
  // heredado del prototipo, que aquí pasaría por una sección válida.
  return Object.hasOwn(SECTION_KEY_BY_SLUG, slug) ? SECTION_KEY_BY_SLUG[slug] : "";
});

const currentSiblingSourceItem = computed(() => {
  const tableName = selectedTable.value?.table;
  if (!tableName) {
    return null;
  }

  // Las pestañas hermanas salen del ítem que contiene la tabla abierta, sea del grupo que sea.
  return Object.values(sectionIndexItems.value)
    .flat()
    .find((item) => item.availableTables.some((table) => table.table === tableName)) || null;
});

const currentSiblingTabs = computed(() => {
  if (!selectedTable.value || !currentSiblingSourceItem.value) {
    return [];
  }

  const availableTables = currentSiblingSourceItem.value.availableTables || [];
  if (availableTables.length < 2) {
    return [];
  }

  const tabs = availableTables.map((table) => ({
    key: table.table,
    label: TABLE_TAB_LABEL_OVERRIDES[table.table] || table.label || table.table
  }));
  // AQUI SE AÑADIAN DOS PESTAÑAS QUE NO ERAN TABLAS, «Organigrama» y «Mapa de procesos». Desde el
  // 2026-11-27 cada mapa se abre desde su tarjeta del índice y no lleva pestañas, así que una
  // pestaña que al pulsarla hace desaparecer la fila de pestañas no tiene sitio aquí.
  return tabs;
});

// El índice de sección: la portada de un grupo, con una tarjeta por ítem. Antes eran CINCO
// computeds idénticos y cinco bloques de plantilla calcados, uno por sección.
const showSectionIndex = computed(() => Boolean(selectedSection.value) && !selectedTable.value);
const currentGroup = computed(() => GROUP_DEFS.find((g) => g.key === selectedSection.value) || null);

// Tablas runtime (registros materializados por los flujos): el panel «Trazabilidad y soporte» de la
// sección abierta, con las de SUS categorías (F33.P3.T9). Hasta entonces salían todas las del ámbito
// en cada sección: la bitácora de accesos aparecía en Institución, Usuarios y Contratos.
const traceabilityTables = computed(() => {
  const categorias = categoriasDe(currentGroup.value);
  return systemTables.value.filter((table) => categorias.includes(table.category));
});

const HERO_POR_GRUPO = {
  institucion: { icon: "map-marked-alt", description: "Unidades, cargos, geografía y periodos: cómo se describe la institución." },
  procesos:    { icon: "check-double", description: "Lo que se DECLARA: procesos, sus configuraciones y las plantillas que producen." },
  tareas:      { icon: "square-check", description: "Lo que se DISPARA: corridas, tareas y los entregables instanciados." },
  documentos:  { icon: "file", description: "Lo que se PRODUCE: rondas del documento, su recorrido y sus firmas." },
  usuarios:    { icon: "user", description: "Personas y sus datos: documentos, correos, teléfonos y direcciones." },
  contratos:   { icon: "certificate", description: "Vacantes, su visibilidad y los contratos." },
  seguridad:   { icon: "lock", description: "Roles, permisos y sus asignaciones." }
};

// La cabecera lleva la ilustración de su grupo, la misma que su tarjeta en la portada.
const adminHeroIlus = computed(() =>
  HERO_POR_GRUPO[selectedSection.value]
    ? ilustracionDe(`grupo:${selectedSection.value}`)
    : ilustracionDe(AMBITO.ilustracion)
);

const adminHeroTitle = computed(() => currentGroup.value?.label || AMBITO.titulo);

/* Las partes de la pantalla: el menú (lo que edita una persona) y, en una sección, lo que escribe el
   sistema; cada una en su panel. Sin la segunda, el menú va solo y centrado. La portada no la lleva:
   la trazabilidad es de una sección. (En /procesos iba también en la portada; desde F33.P3.T9 ese
   ámbito no enseña trazabilidad.) */
const seccionesDeLaSeccion = computed(() => [
  { key: "menu", titulo: adminHeroTitle.value, icono: IconSettings, items: tarjetasDelIndice.value },
  { key: "trazabilidad", titulo: "Trazabilidad y soporte", icono: IconHistory,
    items: showSectionIndex.value ? traceabilityTables.value : [] }
]);

const adminHeroDescription = computed(() =>
  HERO_POR_GRUPO[selectedSection.value]?.description
  || AMBITO.descripcion
);

const adminHeroKicker = computed(() =>
  selectedTable.value ? 'Tabla activa' : AMBITO.rotulo
);

const adminShellHeaderTitle = computed(() =>
  selectedTable.value
    ? (selectedTable.value.label || adminHeroTitle.value)
    : adminHeroTitle.value
);

const adminShellHeaderSubtitle = computed(() =>
  selectedTable.value
    ? ""
    : adminHeroDescription.value
);

// Los grafos son un :table propio en la URL, así que cambiar de pestaña hermana es siempre navegar:
// el guard de navigateAdmin sustituye al antiguo "si ya es la tabla activa, no hagas nada" (que con
// los flags de grafo como refs había que combinar a mano).
const handleSiblingTabChange = (tableName) => {
  const targetTable = tableMap.value[tableName];
  if (targetTable) selectTable(targetTable);
};

const handleHeroBack = () => {
  // El índice de sección vuelve al panel principal de administración; desde el home, sale a /home.
  if (selectedSection.value) {
    goAdminHome();
    return;
  }
  router.push('/home');
};



// La descripción de cada grupo en la portada. Se mantiene junto a HERO_POR_GRUPO a propósito: una
// es la tarjeta y otra la cabecera, y decir lo mismo dos veces con palabras distintas confunde.
const groupDescMap = Object.fromEntries(
  Object.entries(HERO_POR_GRUPO).map(([key, hero]) => [key, hero.description])
);
const descriptionForGroup = (group) => groupDescMap[group?.key] || 'Gestión segura de módulos del sistema.';




const openGroupIndex = (group) => {
  if (!group) {
    return;
  }
  if (sectionIndexItems.value[group.key]?.length) {
    navigateAdmin({ section: group.key });
    return;
  }
  // Grupos sin índice de sección propio (p. ej. "Otros"): ir directo a su primera tabla.
  const firstTable = [...(group.mainTables || []), ...(group.supportTables || [])][0];
  if (firstTable) {
    selectTable(firstTable);
  }
};

// --- Navegación: escribir en la URL ---------------------------------------------------------
// Toda acción de navegación acaba aquí. Antes cada opener asignaba los siete refs y un watch
// traducía el resultado a una URL; ahora se construye la URL directamente y el estado se re-deriva.
const buildAdminParams = ({ section = "", item = "", table = "" }) => {
  const params = {};
  if (section) params.section = SECTION_SLUG_BY_KEY[section] || section;
  // El item es posicional: si hay tabla sin item resuelto, se usa "-" como marcador de hueco.
  if (params.section && (item || table)) params.item = item || "-";
  if (table) params.table = table;
  return params;
};

const navigateAdmin = (target = {}) => {
  const params = buildAdminParams(target);
  const current = route.params;
  if ((current.section || "") === (params.section || "")
    && (current.item || "") === (params.item || "")
    && (current.table || "") === (params.table || "")) {
    return;
  }
  // push (no replace): cada accion de navegacion crea UNA entrada de historial para que el boton
  // atras recorra tabla -> indice -> inicio.
  router.push({ name: AMBITO.ruta, params }).catch(() => {});
};

// Navega a una tabla resolviendo su seccion/item. `slug` permite abrir un grafo (organigrama/mapa),
// que en la URL es su propio :table sobre la misma tabla base.
const navigateToTable = (tableName, slug = tableName) => {
  navigateAdmin({
    section: resolveSectionByTable(tableName),
    item: resolveItemByTable(tableName),
    table: slug,
  });
};

const selectTable = (table, filters = null) => {
  if (!table) {
    return;
  }
  pendingTableFilters.value = filters;
  navigateToTable(table.table);
};

// Un item del indice va DIRECTO a las pestanas (sin menu intermedio): abre su primera tabla.
const openSectionItem = (sectionKey, item) => {
  if (!item) {
    return;
  }
  navigateAdmin({
    section: sectionKey,
    item: item.key,
    table: item.availableTables?.[0]?.table || "",
  });
};

// Desde el aside se puede abrir el ítem de un grupo que NO es el abierto, así que el grupo va
// explícito; desde el índice siempre es el de la sección en curso.
const openGroupItem = (group, item) => {
  if (!group || !item) {
    return;
  }
  // AQUI SE DESVIABA «Unidades y cargos» AL ORGANIGRAMA. Desde el 2026-11-27 el organigrama tiene su
  // tarjeta en el índice de Institución, y este ítem abre sus tablas como todos los demás.
  openSectionItem(group.key, item);
};

const openGroupFromHome = (group) => {
  if (!group) {
    return;
  }
  openGroupIndex(group);
};

// LAS TARJETAS DEL MENÚ, EN UNA SOLA LISTA. En el inicio son los grupos; en el índice de una
// sección, sus ítems más las tarjetas que no son una tabla.
// LAS IMÁGENES DE LAS TARJETAS salen del registro común de ilustraciones: los grupos por
// `grupo:<clave>`, las categorías y las tarjetas sueltas por su clave.
const tarjetaDeItem = (group, item) => {
  const conteo = conteos.value[item.key];
  return {
    key: item.key,
    title: item.label,
    description: item.description || "Administra y configura los datos de esta sección.",
    icon: ilustracionDe(item.key),
    dato: conteo?.total || "",
    datoQue: conteo?.que || "",
    abrir: () => openGroupItem(group, item)
  };
};

const tarjetaDelMapaDeProcesos = () => ({
  key: "mapa-de-procesos",
  title: "Mapa de procesos",
  description: "El mapa de los procesos, sus configuraciones y los entregables de cada una.",
  icon: ilustracionDe("mapa-de-procesos"),
  abrir: () => navigateToTable("processes", PROCESS_GRAPH_SLUG)
});

const tarjetasDelIndice = computed(() => {
  // La portada de procesos no enseña sus tres grupos sino lo que hay dentro —como la antigua
  // /procesos—: las categorías de los tres, con su contador, y el mapa.
  if (!showSectionIndex.value && props.ambito === "procesos") {
    const tarjetas = GROUP_DEFS.flatMap((group) => menuItemsDe(group.key).map((item) => tarjetaDeItem(group, item)));
    if (tableMap.value.processes) tarjetas.push(tarjetaDelMapaDeProcesos());
    return tarjetas;
  }
  if (!showSectionIndex.value) {
    return homeGroups.value.map((group) => ({
      key: group.key,
      title: group.label,
      description: descriptionForGroup(group),
      icon: ilustracionDe(`grupo:${group.key}`),
      abrir: () => openGroupFromHome(group)
    }));
  }
  const tarjetas = currentSectionItems.value.map((item) => tarjetaDeItem(currentGroup.value, item));
  // Los dos mapas tienen tarjeta propia: al organigrama se entraba por «Unidades y cargos», que lo
  // abría en lugar de sus tablas, y al mapa de procesos sólo por una pestaña.
  if (selectedSection.value === "institucion" && tableMap.value.units) {
    tarjetas.push({
      key: "organigrama",
      title: "Organigrama",
      description: "El mapa de las unidades y sus órganos: quién depende de quién, con sus puestos.",
      icon: ilustracionDe("organigrama"),
      abrir: () => navigateToTable("units", UNIT_GRAPH_SLUG)
    });
  }
  if (selectedSection.value === "procesos" && tableMap.value.processes) {
    tarjetas.push(tarjetaDelMapaDeProcesos());
  }
  // Los canales y los textos legales tampoco son tablas. La de textos legales se esconde sin
  // permiso de lectura: quien administra unidades no tiene por qué ver el borrador de un texto.
  if (selectedSection.value === "institucion") {
    tarjetas.push({
      key: "canales",
      title: "Canales de mensajería",
      description: "Por dónde puede alguien demostrar que un teléfono es suyo. Estado de Telegram y WhatsApp.",
      icon: ilustracionDe("canales"),
      abrir: () => abrirCanales()
    });
    if (puedeVerLegales.value) {
      tarjetas.push({
        key: "legales",
        title: "Documentos legales",
        description: "Términos de uso y tratamiento de datos: redactar, publicar y retirar. Lo publicado es inmutable.",
        icon: ilustracionDe("legales"),
        abrir: () => abrirLegales()
      });
    }
  }
  return tarjetas;
});

const handleManagerGoBack = () => {
  if (!selectedTable.value) {
    return;
  }
  // Volver de una tabla cae en el indice de seccion (sus items), no en el indice por item (que era
  // identico a las pestanas y se elimino). Sin seccion, cae en el inicio de administracion.
  pendingTableFilters.value = null;
  navigateAdmin({ section: selectedSection.value });
};

/* AQUÍ ESTABA EL ASIDE DE LA GESTIÓN: «Inicio» suelto y un grupo plegable por grupo del ámbito, con
   sus categorías dentro. Desde F33.P3.T4 (D-26) el aside es el común de todas las pantallas, que monta
   el shell (`layouts/menus/navegacion.js`): sus grupos «Gestión de procesos» y «Gestión del sistema»
   enseñan los grupos de este ámbito que la cuenta puede escribir, con la misma regla de aquí. */
const goAdminHome = () => navigateAdmin();


// Los conteos de operación (sólo lectura), en la esquina de su tarjeta: tareas abiertas, documentos,
// entregas y firmas. Donde están esas tarjetas: /procesos y, desde F33.P3.T9, las secciones Procesos,
// Tareas y Documentos de /admin. Si falla, salen sin número.
const operationStats = ref(null);
const conteos = computed(() => conteosDeOperacion(operationStats.value));
const fetchOperationStats = async () => {
  try {
    const response = await axios.get(API_ROUTES.ADMIN_SQL_OPERATION_STATS);
    operationStats.value = response.data || null;
  } catch {
    operationStats.value = null;
  }
};

// El catálogo sale de `cargarCatalogoDeTablas`, que lo pide una vez por sesión: el aside también lo
// necesita, y la vista se vuelve a montar en cada navegación. Registra el recurso de cada tabla ANTES
// de devolverla, así que los `computed` que filtran por permiso lo encuentran al cambiar `tables`.
const fetchMeta = async () => {
  loadingMeta.value = true;
  metaError.value = "";
  try {
    tables.value = await cargarCatalogoDeTablas();
    // Una sección abierta por URL sin ninguna tarjeta para esta cuenta vuelve a la portada del ámbito
    // (`seccionSinContenido`). `replace`: la URL vacía no se queda en el historial.
    if (showSectionIndex.value && seccionSinContenido(seccionesDeLaSeccion.value)) {
      router.replace({ name: AMBITO.ruta }).catch(() => {});
    }
  } catch (error) {
    metaError.value = error?.response?.data?.message || "No se pudo cargar el catalogo.";
  } finally {
    loadingMeta.value = false;
  }
};

onMounted(() => {
  fetchMeta();
  if (GROUP_DEFS.some((group) => ["procesos", "tareas", "documentos"].includes(group.key))) fetchOperationStats();
});

</script>
