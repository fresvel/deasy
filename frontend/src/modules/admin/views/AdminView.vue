<template>
  <AppWorkspaceShell
    :menu-open="vmenu"
    :show-notify="vnotify"
    :current-section="AMBITO.seccionDelMenu"
    :photo="userPhoto"
    :username="userFullName"
    :sidebar-subtitle="AMBITO.subtitulo"
    @menu-toggle="toggleMenu"
    @close-mobile="closeMenu"
    @notify="toggleNotify"
    @notify-close="closeNotify"
    @sign="router.push({ name: 'home-signatures' })"
    @primary-nav="revealSidebarForNav"
  >

      <template #header>
        <AppContextHeader :title="adminShellHeaderTitle" :subtitle="adminShellHeaderSubtitle" />
      </template>

      <template #sidebar>

          <div class="flex flex-col gap-2 flex-1 overflow-y-auto pr-1 xl:max-h-[calc(100vh-14rem)] custom-scrollbar custom-scrollbar--dark">
            <div class="deasy-nav-shell">
              <div class="deasy-nav-section">
                <button 
                  type="button" 
                  @click="goAdminHome" 
                  class="deasy-nav-item"
                  :class="isHomeActive ? 'deasy-nav-item--active' : ''"
                >
                  <span class="deasy-nav-item__icon">
                    <IconHome class="h-4.5 w-4.5 shrink-0" />
                  </span>
                  <span>Inicio</span>
                </button>
              </div>

            <div v-for="group in groupedTables" :key="group.key" class="deasy-nav-section">
              <button
                class="deasy-nav-group-title"
                :class="{ 'deasy-nav-item--subtle-active': openCategories[group.label] }"
                type="button"
                @click="onGroupTitleClick(group)"
              >
                <div class="flex items-center gap-4">
                  <span class="deasy-nav-glyph" :class="workspaceIconToneClass(groupIconMeta(group).tone, 'deasy-nav-glyph')">
                    <component :is="groupIconMeta(group).icon" class="h-5 w-5 shrink-0" />
                  </span>
                  <span>{{ group.label }}</span>
                </div>
                <IconChevronDown class="w-4 h-4 transition-transform duration-200" :class="{ 'rotate-180': openCategories[group.label] }" />
              </button>

              <div v-show="openCategories[group.label]" class="deasy-nav-tree">
                <!-- Una sola rama para los siete grupos: los ítems son las categorías del grupo, que
                     salen del backend. Antes había CINCO ramas calcadas, una por sección. -->
                <template v-if="menuItemsDe(group.key).length">
                  <button
                    v-for="item in menuItemsDe(group.key)"
                    :key="item.key"
                    class="deasy-nav-item"
                    :class="[isSectionItemActive(group.key, item) ? 'deasy-nav-item--active' : '']"
                    type="button"
                    @click="openGroupItem(group, item)"
                  >
                    <span class="deasy-nav-item__icon" :class="workspaceIconToneClass(resolveIconMeta(item.icon, item.label).tone)">
                      <component :is="resolveIconMeta(item.icon, item.label).icon" class="h-4.5 w-4.5 shrink-0" />
                    </span>
                    <span>{{ item.label }}</span>
                  </button>
                </template>
                <template v-else>
                  <button
                    v-for="table in group.mainTables"
                    :key="table.table"
                    class="deasy-nav-item"
                    :class="[selectedTable?.table === table.table ? 'deasy-nav-item--active' : '']"
                    type="button"
                    @click="selectTable(table)"
                  >
                    <span class="deasy-nav-item__icon" :class="workspaceIconToneClass(tableIconMeta(table.table).tone)">
                      <component :is="tableIconMeta(table.table).icon" class="h-4.5 w-4.5 shrink-0" />
                    </span>
                    <span>{{ table.label }}</span>
                  </button>
                  <div v-if="group.supportTables.length" class="deasy-overline pl-4 pt-2 pb-1">
                    Relaciones y soporte
                  </div>
                  <button
                    v-for="table in group.supportTables"
                    :key="table.table"
                    class="deasy-nav-item"
                    :class="[selectedTable?.table === table.table ? 'deasy-nav-item--active' : '']"
                    type="button"
                    @click="selectTable(table)"
                  >
                    <span class="deasy-nav-item__icon" :class="workspaceIconToneClass(tableIconMeta(table.table).tone)">
                      <component :is="tableIconMeta(table.table).icon" class="h-4.5 w-4.5 shrink-0" />
                    </span>
                    <span>{{ table.label }}</span>
                  </button>
                </template>
              </div>
            </div>
            </div>
          </div>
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

  <WorkspaceChatLauncher :current-person-id="currentUser?.id || currentUser?._id || null" />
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
import { useWorkspaceChrome } from "@/shared/composables/useWorkspaceChrome.js";

import {
  IconCircle,
  IconInfoCircle,
  IconPlus,
  IconBell,
  IconChevronDown,
  IconHome,
} from '@tabler/icons-vue'

import axios from "@/core/services/httpClient";
import { useRoute, useRouter } from "vue-router";
import AppNavCard from "@/shared/components/layout/AppNavCard.vue";
import CanalesPanel from "../components/canales/CanalesPanel.vue";
import DocumentosLegalesPanel from "../components/legales/DocumentosLegalesPanel.vue";
import AppWorkspaceShell from "@/layouts/workspace/AppWorkspaceShell.vue";
import WorkspaceChatLauncher from "@/shared/components/widgets/WorkspaceChatLauncher.vue";
import AdminTableManager from "@/modules/admin/components/tables/AdminTableManager.vue";
import { API_ROUTES } from "@/core/config/apiConfig";
import { conteosDeOperacion } from "@/modules/procesos/utils/conteosDeOperacion.js";
import {
  resolveWorkspaceAdminGroupIcon,
  resolveWorkspaceAdminTableIcon,
  resolveWorkspaceProfileMenuIcon,
  workspaceIconToneClass,
} from "@/shared/utils/workspaceNavIcons.js";
import { canAccessResource, canReadAdminTable, isTraceabilityTable, registrarRecursosDeTablas } from "@/core/utils/accessControl.js";
import AppAlert from "@/shared/components/feedback/AppAlert.vue";

/* UNA VISTA, DOS ÁMBITOS (dueño, 2026-12-01). `/admin` y `/procesos` eran dos pantallas sobre las
   mismas tablas y el mismo editor: `AdminView` derivaba su menú de la categoría del backend y
   `ProcessManagementView` lo tenía escrito a mano (le faltaban tres tablas y el mapa). Ahora las dos
   rutas montan esta vista y cada una enseña sólo sus grupos: `sistema` la institución, los usuarios,
   los contratos y la seguridad; `procesos` lo que se declara, lo que se dispara y lo que se produce.
   Dentro, cada tarjeta y cada tabla sigue saliendo sólo si el rol puede leerla. */
const props = defineProps({
  ambito: { type: String, default: "sistema", validator: (v) => ["sistema", "procesos"].includes(v) }
});

const AMBITOS = {
  sistema: {
    ruta: "admin",
    grupos: ["institucion", "usuarios", "contratos", "seguridad"],
    seccionDelMenu: "admin",
    subtitulo: "Administración",
    titulo: "Panel de administración",
    rotulo: "Administración",
    icono: IconSettings,
    ilustracion: "panel-de-administracion",
    descripcion: "Accesos organizados para crear, editar, leer y eliminar datos del sistema."
  },
  procesos: {
    ruta: "process-management",
    grupos: ["procesos", "tareas", "documentos"],
    seccionDelMenu: "processes",
    subtitulo: "Gestión de procesos",
    titulo: "Procesos",
    rotulo: "Procesos",
    icono: IconSitemap,
    ilustracion: "grupo:procesos",
    descripcion: "Lo que se declara, lo que se dispara y lo que se produce: procesos, tareas y documentos."
  }
};
const AMBITO = AMBITOS[props.ambito];

const { menuOpen: vmenu, showNotify: vnotify, toggleMenu, closeMenu, toggleNotify, closeNotify, revealSidebarForNav } =
  useWorkspaceChrome();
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
const openCategories = ref({});
const adminManager = ref(null);

const currentUser = ref(null);
const router = useRouter();
const route = useRoute();
const defaultPhoto = "/images/avatar.png";
const userPhoto = ref(defaultPhoto);
const userFullName = computed(() => {
  if (currentUser.value) {
    const firstName = currentUser.value.first_name ?? "";
    const lastName = currentUser.value.last_name ?? "";
    return `${firstName} ${lastName}`.trim() || "Administrador";
  }
  return "Administrador";
});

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
  Plantillas: { label: "Entregables", icon: "file", description: "Generadores, plantillas y su vínculo con cada configuración." },
  Tareas:     { label: "Tareas", icon: "square-check", description: "Corridas, tareas y los entregables instanciados." },
  Documentos: { label: "Documentos", icon: "file", description: "Rondas del documento, sus correcciones y sus firmas." },
  // ⚠️ AQUI HABIA UNA ENTRADA `Entrega` Y SOBRABA, mientras la que hacia falta no estaba. La categoria
  // «Entrega» murio el 2026-10-09 con las cuatro tablas del flujo de llenado, y `GROUP_DEFS` ya no la
  // nombra: era codigo muerto. La que la sustituye, «Recorrido», NO tenia entrada aqui, asi que caia al
  // valor por omision de la linea 445 --icono `circle` y descripcion VACIA-- y se veia como la unica
  // tarjeta de `/admin` sin explicacion. Lo arreglado es la pareja: fuera la muerta, dentro la viva.
  Recorrido:  { label: "Recorrido", icon: "file", description: "El recorrido del documento: los pasos declarados y el turno de cada uno." },
  Firmas:     { label: "Firmas", icon: "certificate", description: "El resultado de firmar y los lotes que se mandan al firmador." },
  Seguridad:  { label: "Roles y permisos", icon: "lock", description: "Roles, permisos, sus asignaciones y la bitácora de accesos a datos sensibles." },
  Contratos:  { label: "Vacantes y contratos", icon: "certificate", description: "Vacantes, su visibilidad y los contratos." }
};

// Los grupos del aside. `main` y `support` llevan CATEGORÍAS, no tablas: lo de `support` se pinta
// bajo el separador de apoyo, que es donde va la fontanería de los flujos.
//
// «Gestiones» se disolvió el 2026-08-28: eran 25 de las 54 tablas, casi la mitad, en un cajón cuyo
// nombre no decía nada. Se parte siguiendo la frontera que el propio modelo documenta en /modelo/
// —«declarar no crea trabajo»—: Procesos es lo que se DECLARA, Tareas lo que se DISPARA y
// Documentos lo que se PRODUCE y se firma.
const TODOS_LOS_GRUPOS = [
  { key: "institucion", label: "Institución", main: ["Estructura", "Geografia", "Calendario"], support: [] },
  { key: "procesos",    label: "Procesos",    main: ["Procesos", "Plantillas"], support: [] },
  { key: "tareas",      label: "Tareas",      main: ["Tareas"], support: [] },
  // ⚠️ `support` DECIA ["Entrega", "Firmas"], y la primera dejo de existir el 2026-10-09: la categoria
  // «Entrega» era la de las cuatro tablas del flujo de llenado, retiradas con las ocho del recorrido
  // partido en dos. Las cuatro que las sustituyen estan en la categoria «Recorrido» --una para los dos
  // lados-- y, hasta este arreglo, NINGUN grupo la listaba: existian en `sqlTables.js`, el backend las
  // servia, y en `/admin` no aparecian. Un grupo vacio y cuatro tablas invisibles.
  //
  // Se ve en el navegador y en ningun test: esta lista no la cruza nadie con las categorias reales.
  { key: "documentos",  label: "Documentos",  main: ["Documentos"], support: ["Recorrido", "Firmas"] },
  { key: "usuarios",    label: "Usuarios",    main: ["Personas", "VocabularioPersona"], support: [] },
  { key: "contratos",   label: "Contratos",   main: ["Contratos"], support: [] },
  { key: "seguridad",   label: "Seguridad",   main: ["Seguridad"], support: [] }
];

// Los grupos de este ámbito, en su orden. Las categorías de TODOS sirven para la red de «Otros».
const GROUP_DEFS = TODOS_LOS_GRUPOS.filter((group) => AMBITO.grupos.includes(group.key));
const CATEGORIAS_CONOCIDAS = new Set(TODOS_LOS_GRUPOS.flatMap((group) => [...group.main, ...group.support]));
const CATEGORIAS_DEL_AMBITO = new Set(GROUP_DEFS.flatMap((group) => [...group.main, ...group.support]));


// Slugs de URL: la ruta usa el nombre humano en vez de la clave interna. Se derivan de la etiqueta
// para no mantener un mapa a mano — y por eso vale igual para los grupos y para los ítems.
const slugifySection = (value) =>
  String(value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
const SECTION_SLUG_BY_KEY = Object.fromEntries(GROUP_DEFS.map((group) => [group.key, slugifySection(group.label)]));
const SECTION_KEY_BY_SLUG = Object.fromEntries(GROUP_DEFS.map((group) => [slugifySection(group.label), group.key]));

const TABLE_TAB_LABEL_OVERRIDES = {
  generadores_de_documento: "Generadores",
  ediciones: "Plantillas",
  vinculos: "Procesos asignados"
};

const hiddenTables = new Set([]);
const visibleTables = computed(() =>
  tables.value.filter((table) =>
    !hiddenTables.has(table.table) && canReadAdminTable(table.table, currentUser.value)
  )
);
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
  return null;
};

// A qué sección/ítem pertenece una tabla. Es la cadena if/else de la antigua selectTable, sin repetir.
const resolveSectionByTable = (tableName) => {
  for (const [sectionKey, items] of Object.entries(sectionIndexItems.value)) {
    if (items.some((item) => item.tables.includes(tableName))) return sectionKey;
  }
  const group = groupedTables.value.find((candidate) =>
    [...candidate.mainTables, ...candidate.supportTables].some((item) => item.table === tableName)
  );
  return group?.key || "";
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
// ⚠️ ESTO SOLO DECIDE QUE SE ENSEÑA. Quien manda es el backend (`legal_documents.*`): esconder la
// tarjeta evita ofrecer una pantalla que devolveria 403, no protege nada por si mismo.
const puedeVerLegales = computed(() => canAccessResource("legal_documents", "read", currentUser.value));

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

const activeItemKey = computed(() => {
  const table = selectedTable.value;
  if (table) return resolveItemByTable(table.table);
  const itemSlug = route.params.item || "";
  return itemSlug === "-" ? "" : itemSlug;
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

// Tablas runtime (registros materializados por los flujos): el panel «Trazabilidad y soporte», ya
// filtradas por permiso de lectura (visibleTables).
const traceabilityTables = computed(() =>
  visibleTables.value.filter((table) =>
    isTraceabilityTable(table.table) && CATEGORIAS_DEL_AMBITO.has(table.category))
);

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

/* Las partes de la pantalla: el menú y, en una sección, la trazabilidad; cada una en su panel. */
const seccionesDeLaSeccion = computed(() => [
  { key: "menu", titulo: adminHeroTitle.value, icono: IconSettings, items: tarjetasDelIndice.value },
  // En procesos la trazabilidad va también en la portada, como iba en la antigua /procesos.
  { key: "trazabilidad", titulo: "Trazabilidad y soporte", icono: IconHistory,
    items: showSectionIndex.value || props.ambito === "procesos" ? traceabilityTables.value : [] }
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



const resolveIconMeta = (iconName, label = "") => {
  switch (iconName) {
    case 'map-marked-alt':
      return resolveWorkspaceAdminGroupIcon('estructura_academico');
    case 'check-double':
    case 'square-check':
      return resolveWorkspaceAdminGroupIcon('procesos');
    case 'user':
      return resolveWorkspaceAdminGroupIcon('usuarios');
    case 'id-card':
    case 'certificate':
      return resolveWorkspaceAdminGroupIcon('contratacion');
    case 'lock':
      return resolveWorkspaceAdminGroupIcon('seguridad');
    case 'plus':
      return { icon: IconPlus, tone: 'emerald' };
    case 'bell':
      return { icon: IconBell, tone: 'amber' };
    case 'circle':
      return { icon: IconCircle, tone: 'slate' };
    case 'info-circle':
      return { icon: IconInfoCircle, tone: 'slate' };
    default:
      return resolveWorkspaceProfileMenuIcon(iconName, label);
  }
};
const groupIconMeta = (group) => resolveWorkspaceAdminGroupIcon(group?.key || "");
const tableIconMeta = (tableName = "") => resolveWorkspaceAdminTableIcon(tableName);

// La descripción de cada grupo en la portada. Se mantiene junto a HERO_POR_GRUPO a propósito: una
// es la tarjeta y otra la cabecera, y decir lo mismo dos veces con palabras distintas confunde.
const groupDescMap = Object.fromEntries(
  Object.entries(HERO_POR_GRUPO).map(([key, hero]) => [key, hero.description])
);
const descriptionForGroup = (group) => groupDescMap[group?.key] || 'Gestión segura de módulos del sistema.';




// Un ítem del índice está activo si es el de la URL dentro de su sección, o si contiene la tabla
// abierta. Las cinco funciones que el template llama por nombre son ya un alias de esta.
const isSectionItemActive = (sectionKey, item) => {
  if (!item) {
    return false;
  }
  if (selectedSection.value === sectionKey && activeItemKey.value === item.key) {
    return true;
  }
  return item.tables.includes(selectedTable.value?.table || "");
};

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
  openCategories.value[group.label] = true;
  if (firstTable) {
    selectTable(firstTable);
  }
};

const onGroupTitleClick = (group) => {
  if (!group) {
    return;
  }
  const isOpen = Boolean(openCategories.value[group.label]);
  openCategories.value[group.label] = !isOpen;
  if (!isOpen) {
    openGroupIndex(group);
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

// Sin tabla, sin seccion y sin item no hay nada abierto: los cinco showXIndex derivan de la seccion,
// asi que comprobarlos aparte era redundante.
const isHomeActive = computed(() =>
  !selectedTable.value && !selectedSection.value && !activeItemKey.value
);

const goAdminHome = () => {
  Object.keys(openCategories.value).forEach((key) => {
    openCategories.value[key] = false;
  });
  navigateAdmin();
};


// Los conteos de operación (sólo lectura), en la esquina de su tarjeta: tareas abiertas, documentos,
// entregas y firmas. Sólo en procesos, que es donde están esas tarjetas. Si falla, salen sin número.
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

const fetchMeta = async () => {
  loadingMeta.value = true;
  metaError.value = "";
  try {
    const response = await axios.get(API_ROUTES.ADMIN_SQL_META);
    const lista = response.data?.tables || [];
    // ANTES de asignar `tables`: los `computed` que filtran por permiso se recalculan al cambiar
    // `tables`, y tienen que encontrar ya el recurso de cada tabla. Ver `registrarRecursosDeTablas`.
    registrarRecursosDeTablas(lista);
    tables.value = lista;
    groupedTables.value.forEach((group) => {
      if (openCategories.value[group.label] === undefined) {
        openCategories.value[group.label] = false;
      }
    });
    // El acordeon del aside NO vive en la URL (es chrome, no navegacion): se abre la categoria de la
    // seccion activa. Es exactamente el estado en que quedaba tras hydrateFromRoute, que re-ejecutaba
    // los openers en cada remontaje (App.vue re-monta la vista por route.fullPath).
    const activeGroup = groupedTables.value.find((group) => group.key === selectedSection.value);
    if (activeGroup) {
      openCategories.value[activeGroup.label] = true;
    }
  } catch (error) {
    metaError.value = error?.response?.data?.message || "No se pudo cargar el catalogo.";
  } finally {
    loadingMeta.value = false;
  }
};

onMounted(() => {
  const userDataString = localStorage.getItem("user");
  if (userDataString) {
    try {
      currentUser.value = JSON.parse(userDataString);
    } catch {
      // Se ignora a propósito: el `user` de localStorage es un dato del cliente que puede
      // estar corrupto o venir de una versión anterior. Quedarse sin usuario en memoria es
      // la degradación correcta (la vista lo trata como no cargado); no hay nada que
      // diagnosticar en el servidor ni nada que contarle al usuario.
      currentUser.value = null;
    }
  }
  fetchMeta();
  if (props.ambito === "procesos") fetchOperationStats();
});

</script>
