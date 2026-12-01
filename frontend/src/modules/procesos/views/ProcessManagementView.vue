<template>
  <AppWorkspaceShell
    :menu-open="menuOpen"
    :show-notify="showNotify"
    current-section="processes"
    :photo="userPhoto"
    :username="userFullName"
    sidebar-subtitle="Gestión de procesos"
    @menu-toggle="toggleMenu"
    @close-mobile="closeMenu"
    @notify="toggleNotify"
    @notify-close="closeNotify"
    @sign="router.push({ name: 'home-signatures' })"
    @primary-nav="revealSidebarForNav"
  >
    <template #header>
      <AppContextHeader :title="shellHeaderTitle" :subtitle="shellHeaderSubtitle" />
    </template>

    <template #sidebar>
      <div class="flex flex-col gap-2 flex-1 overflow-y-auto pr-1 xl:max-h-[calc(100vh-14rem)] custom-scrollbar custom-scrollbar--dark">
        <div class="deasy-nav-shell">
          <div class="deasy-nav-section">
            <button
              type="button"
              class="deasy-nav-item"
              :class="isHomeActive ? 'deasy-nav-item--active' : ''"
              @click="goProcessHome"
            >
              <span class="deasy-nav-item__icon">
                <IconHome class="h-4.5 w-4.5 shrink-0" />
              </span>
              <span>Inicio</span>
            </button>
          </div>

          <div class="deasy-nav-section">
            <button
              v-for="item in processMenuItems"
              :key="item.key"
              type="button"
              class="deasy-nav-item"
              :class="isProcessItemActive(item) ? 'deasy-nav-item--active' : ''"
              @click="openProcessItem(item)"
            >
              <span
                class="deasy-nav-item__icon"
                :class="workspaceIconToneClass(resolveIconMeta(item.icon, item.label).tone)"
              >
                <component :is="resolveIconMeta(item.icon, item.label).icon" class="h-4.5 w-4.5 shrink-0" />
              </span>
              <span>{{ item.label }}</span>
            </button>

            <div v-if="!loadingMeta && !processMenuItems.length" class="deasy-nav-feedback deasy-nav-feedback--muted my-2">
              No hay gestiones disponibles.
            </div>
          </div>
        </div>
      </div>
    </template>

    <div v-if="!selectedTable">
      <div class="flex flex-col min-h-100">
        <div v-if="loadingMeta" class="flex-1 flex items-center justify-center">
          <div class="inline-flex items-center gap-3">
            <div class="deasy-spinner deasy-spinner--lg text-info"></div>
            <span class="text-muted font-medium">Cargando catálogos...</span>
          </div>
        </div>

        <AppAlert class="text-center" v-else-if="metaError">
          {{ metaError }}
        </AppAlert>

        <template v-else>
          <AppPageHeader size="hero" shell-class="mb-8" :overline="heroKicker" :overline-icon="IconSitemap" :title="heroTitle" :description="heroDescription">
            <template #media><component :is="heroIlus" /></template>
            <template #actions>
              <AppBackButton @click="handleHeroBack" />
            </template>
          </AppPageHeader>

          <div class="deasy-tile-grid--simple">
            <!-- EL ÍNDICE DE UN SUBGRUPO: un solo grupo, el mismo panel en una columna y centrado
                 (dueño, 2026-12-01). «Nueva plantilla» va como una tarjeta más del panel. -->
            <template v-if="showProcessCrudIndex">
              <AppPanelesConPestana class="col-span-full" :secciones="seccionesDelSubgrupo">
                <template #default="{ item }">
                  <AppNavCard
                    v-if="item.nueva"
                    simple
                    title="Nueva plantilla de documento"
                    description="Crear desde un generador o archivos"
                    :icon="ilustracionDe('nueva-plantilla')"
                    @click="openTemplateArtifactDraftFromHome"
                  />
                  <AppNavCard
                    v-else
                    simple
                    :title="item.label"
                    :description="item.description || 'Configura la estructura, relaciones y permisos propios de este submódulo.'"
                    :icon="ilustracionDeTabla(item.table)"
                    @click="selectTable(item)"
                  />
                </template>
              </AppPanelesConPestana>
              <AppEmpty class="col-span-full" v-if="!processCrudTables.length">
                No hay tablas disponibles para este subgrupo.
              </AppEmpty>
            </template>

            <!-- LAS DOS PARTES, EN PANELES CON PESTAÑA (dueño, 2026-12-01): el menú y
                 «Trazabilidad y soporte», una al lado de la otra, como /home › Resumen. Trazabilidad
                 era un desplegable cerrado bajo el menú. Cada panel pagina si no le caben las
                 tarjetas en dos filas. -->
            <template v-else>
              <AppPanelesConPestana class="col-span-full" :secciones="seccionesDePortada">
                <template #default="{ item, seccion }">
                  <AppNavCard
                    v-if="seccion.key === 'menu'"
                    simple
                    :title="item.label"
                    :description="item.description || 'Administra y configura los datos de esta sección.'"
                    :icon="ilustracionDe(item.key)"
                    :dato="conteos[item.key]?.total || ''"
                    :aria-label="conteos[item.key] ? `${item.label}: ${conteos[item.key].que}` : ''"
                    @click="openProcessItem(item)"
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
              <AppEmpty class="col-span-full" v-if="!processMenuItems.length && !traceabilityTables.length">
                No tienes permisos para gestionar procesos.
              </AppEmpty>
            </template>
          </div>
        </template>
      </div>
    </div>

    <div v-else class="w-full flex-1 overflow-hidden relative flex flex-col min-h-0">
      <div class="deasy-typography w-full h-full relative overflow-y-auto">
        <AdminTableManager
          ref="adminManager"
          :table="selectedTable"
          :sibling-tabs="currentSiblingTabs"
          :active-sibling-tab="selectedTable?.table || ''"
          :all-tables="tables"
          :initial-filters="pendingTableFilters"
          @select-sibling-tab="handleSiblingTabChange"
          @go-back="handleManagerGoBack"
        />
      </div>
    </div>

    <WorkspaceChatLauncher :current-person-id="currentUser?.id || currentUser?._id || null" />
  </AppWorkspaceShell>
</template>

<script setup>
import AppEmpty from "@/shared/components/feedback/AppEmpty.vue";
import { computed, nextTick, onMounted, ref } from "vue";
import AppPageHeader from "@/shared/components/layout/AppPageHeader.vue";
import AppBackButton from "@/shared/components/buttons/AppBackButton.vue";
import AppPanelesConPestana from "@/shared/components/layout/AppPanelesConPestana.vue";
import AppContextHeader from "@/shared/components/layout/AppContextHeader.vue";
import { useWorkspaceChrome } from "@/shared/composables/useWorkspaceChrome.js";
import { useRouter } from "vue-router";
import axios from "@/core/services/httpClient";
import {
  IconCircle,
  IconHome,
  IconHistory,
  IconSitemap
} from "@tabler/icons-vue";
import AppWorkspaceShell from "@/layouts/workspace/AppWorkspaceShell.vue";
import AppNavCard from "@/shared/components/layout/AppNavCard.vue";
import { ilustracionDe, ilustracionDeTabla } from "@/shared/components/ilustraciones/index.js";
import WorkspaceChatLauncher from "@/shared/components/widgets/WorkspaceChatLauncher.vue";
import AdminTableManager from "@/modules/admin/components/tables/AdminTableManager.vue";
import { conteosDeOperacion } from "@/modules/procesos/utils/conteosDeOperacion.js";
import { API_ROUTES } from "@/core/config/apiConfig";
import { DEFAULT_USER_PHOTO, resolveUserPhotoUrl } from "@/core/services/userPhotoService.js";
import AppAlert from "@/shared/components/feedback/AppAlert.vue";
import {
  canCreateAdminTable,
  canReadAdminTable,
  getStoredUser,
  isTraceabilityTable,
  registrarRecursosDeTablas
} from "@/core/utils/accessControl.js";
import {
  resolveWorkspaceAdminGroupIcon,
  resolveWorkspaceAdminTableIcon,
  workspaceIconToneClass
} from "@/shared/utils/workspaceNavIcons.js";

const PROCESS_INDEX_ITEMS = [
  {
    key: "procesos",
    label: "Procesos",
    icon: "check-double",
    description: "Gestiona procesos base, configuraciones y reglas de alcance.",
    tables: ["processes", "lineas", "process_definition_versions", "process_definition_period_types", "process_target_rules"]
  },
  {
    key: "plantillas",
    label: "Modelos",
    icon: "certificate",
    description: "Gestiona generadores, plantillas y su asignación a procesos.",
    tables: ["generadores_de_documento", "ediciones", "vinculos"]
  },
  {
    key: "tareas",
    label: "Tareas",
    icon: "square-check",
    description: "Administra corridas y tareas del proceso.",
    tables: ["process_runs", "tasks"]
  },
  // ⚠️ TRES PESTAÑAS PEDIAN TABLAS QUE NO EXISTEN, y eso es lo que el paso 4 de la fase 4 del
  // frente 24 destapa al mirar aqui:
  //   · «Documentos» listaba `documents`, retirada el 2026-08-23 --una cascara 1:1 sobre el
  //     entregable, sin ni una columna propia--. Las versiones cuelgan del entregable.
  //   · «Firmas» listaba `signature_request_statuses`, un catalogo que murio en la FASE 3 de este
  //     mismo frente. La pestaña pedia una tabla inexistente y el editor respondia con un error que
  //     nadie miraba.
  //   · y «Entrega» y «Firmas» eran DOS cajones para el mismo mecanismo.
  {
    key: "documentos",
    label: "Documentos",
    icon: "info-circle",
    description: "Consulta las versiones documentales producidas.",
    tables: ["document_versions", "document_version_uploads"]
  },
  // UN SOLO CAJON PARA EL RECORRIDO: la receta (`pasos_declarados` + `participantes_declarados`) y
  // su ejecucion (`recorridos` + `turnos`), con una columna `accion` que vale `entrega` o `firma`.
  {
    key: "recorrido",
    label: "Recorrido",
    icon: "check-double",
    description: "Configura los pasos del recorrido documental y consulta su ejecución.",
    tables: ["pasos_declarados", "participantes_declarados", "recorridos", "turnos"]
  },
  {
    key: "firmas",
    label: "Firmas",
    icon: "check",
    description: "Consulta las firmas registradas y su catálogo de resultados.",
    tables: ["document_signatures", "signature_statuses"]
  }
];

const TABLE_TAB_LABEL_OVERRIDES = {
  generadores_de_documento: "Generadores",
  ediciones: "Plantillas",
  vinculos: "Procesos asignados"
};

const router = useRouter();
// Procesos es la unica vista cuyo menu arranca siempre cerrado; las otras tres lo abren en
// escritorio. Se conserva tal cual: unificarlo es decision de producto, no de este refactor.
const { menuOpen, showNotify, toggleMenu, closeMenu, toggleNotify, closeNotify, revealSidebarForNav } =
  useWorkspaceChrome();
const loadingMeta = ref(false);
const metaError = ref("");
const tables = ref([]);
const selectedTable = ref(null);
const operationStats = ref(null);
const conteos = computed(() => conteosDeOperacion(operationStats.value));
const pendingTableFilters = ref(null);
const selectedProcessItemKey = ref("");
const adminManager = ref(null);
const currentUser = ref(getStoredUser());

// La foto se descarga del endpoint autenticado, asi que deja de ser un computed
// sincrono: se resuelve al montar la vista y cae al avatar por defecto si falla.
const userPhoto = ref(DEFAULT_USER_PHOTO);

const userFullName = computed(() => {
  const firstName = currentUser.value?.first_name ?? "";
  const lastName = currentUser.value?.last_name ?? "";
  return `${firstName} ${lastName}`.trim() || currentUser.value?.email || "Usuario";
});

const visibleTables = computed(() =>
  tables.value.filter((table) => canReadAdminTable(table.table, currentUser.value))
);

const tableMap = computed(() =>
  Object.fromEntries(visibleTables.value.map((table) => [table.table, table]))
);

const processMenuItems = computed(() =>
  PROCESS_INDEX_ITEMS.map((item) => {
    const availableTables = item.tables.map((tableName) => tableMap.value[tableName]).filter(Boolean);
    return {
      ...item,
      availableTables,
      tableCount: availableTables.length
    };
  }).filter((item) => item.availableTables.length)
);

const selectedProcessItem = computed(() =>
  processMenuItems.value.find((item) => item.key === selectedProcessItemKey.value) || null
);

const processCrudTables = computed(() => selectedProcessItem.value?.availableTables || []);

// El panel «Trazabilidad y soporte»: tablas runtime ya filtradas por permiso de lectura.
const traceabilityTables = computed(() =>
  visibleTables.value.filter((table) => isTraceabilityTable(table.table))
);

/* El índice de un subgrupo: sus tablas y, en Modelos, la tarjeta de nueva plantilla. */
const seccionesDelSubgrupo = computed(() => {
  const item = selectedProcessItem.value;
  const tarjetas = [...processCrudTables.value];
  if (item?.key === "plantillas" && canCreateAdminTable("ediciones", currentUser.value)) {
    tarjetas.push({ key: "nueva-plantilla", nueva: true });
  }
  return [{ key: "subgrupo", titulo: item?.label || "Procesos", icono: IconSitemap, items: tarjetas }];
});

/* Las dos partes de la portada: el menú de procesos y la trazabilidad. */
const seccionesDePortada = computed(() => [
  { key: "menu", titulo: "Procesos", icono: IconSitemap, items: processMenuItems.value },
  { key: "trazabilidad", titulo: "Trazabilidad y soporte", icono: IconHistory, items: traceabilityTables.value }
]);

const showProcessCrudIndex = computed(() =>
  Boolean(selectedProcessItemKey.value) && !selectedTable.value
);

const currentSiblingSourceItem = computed(() => {
  const tableName = selectedTable.value?.table;
  if (!tableName) return null;
  return processMenuItems.value.find((item) =>
    item.availableTables.some((table) => table.table === tableName)
  ) || null;
});

const currentSiblingTabs = computed(() => {
  if (!selectedTable.value || !currentSiblingSourceItem.value) return [];
  const availableTables = currentSiblingSourceItem.value.availableTables || [];
  if (availableTables.length < 2) return [];
  return availableTables.map((table) => ({
    key: table.table,
    label: TABLE_TAB_LABEL_OVERRIDES[table.table] || table.label || table.table
  }));
});

const isHomeActive = computed(() =>
  !selectedTable.value && !selectedProcessItemKey.value
);

// La cabecera lleva la ilustración de la tarjeta que se abrió, o la del grupo en la portada.
const heroIlus = computed(() =>
  showProcessCrudIndex.value && selectedProcessItem.value
    ? ilustracionDe(selectedProcessItem.value.key)
    : ilustracionDe("grupo:procesos")
);

const heroTitle = computed(() =>
  showProcessCrudIndex.value
    ? selectedProcessItem.value?.label || "Procesos"
    : "Procesos"
);

const heroDescription = computed(() =>
  showProcessCrudIndex.value
    ? selectedProcessItem.value?.description || "Gestiona tablas relacionadas al subgrupo."
    : "Accesos por subgrupo para administrar procesos, tareas, plantillas, documentos, entrega y firmas."
);

const heroKicker = computed(() =>
  showProcessCrudIndex.value ? "Índice de gestión" : "Gestión de procesos"
);

const shellHeaderTitle = computed(() =>
  selectedTable.value ? selectedTable.value.label || heroTitle.value : heroTitle.value
);

const shellHeaderSubtitle = computed(() =>
  selectedTable.value ? "" : heroDescription.value
);

const resolveIconMeta = (iconName, label = "") => {
  switch (iconName) {
    case "check-double":
    case "square-check":
    case "check":
      return resolveWorkspaceAdminGroupIcon("procesos");
    case "certificate":
      return resolveWorkspaceAdminGroupIcon("contratacion");
    case "info-circle":
      return resolveWorkspaceAdminTableIcon(label || "documents");
    case "circle":
      return { icon: IconCircle, tone: "slate" };
    default:
      return resolveWorkspaceAdminGroupIcon("procesos");
  }
};

const openProcessItem = (item) => {
  if (!item?.availableTables?.length) return;
  selectedProcessItemKey.value = item.key;
  selectedTable.value = null;
};

const isProcessItemActive = (item) => {
  if (selectedProcessItemKey.value === item.key && !selectedTable.value) return true;
  return item.tables.includes(selectedTable.value?.table || "");
};

const goProcessHome = () => {
  selectedTable.value = null;
  selectedProcessItemKey.value = "";
};

const selectTable = (table, filters = null) => {
  if (!table) return;
  pendingTableFilters.value = filters;
  selectedTable.value = table;
};

const handleSiblingTabChange = (tableName) => {
  const targetTable = tableMap.value[tableName];
  if (!targetTable || targetTable.table === selectedTable.value?.table) return;
  selectTable(targetTable);
};

const handleManagerGoBack = () => {
  selectedTable.value = null;
  pendingTableFilters.value = null;
};

const handleHeroBack = () => {
  // Subir un nivel: si hay un subgrupo abierto (índice CRUD), volver al índice de procesos; si ya
  // estamos en el índice, ir al home global.
  if (selectedProcessItemKey.value) {
    goProcessHome();
    return;
  }
  router.push("/home");
};

const openTemplateArtifactDraftFromHome = async () => {
  const templateArtifactsTable = tableMap.value.ediciones;
  if (!templateArtifactsTable) return;
  selectTable(templateArtifactsTable);
  await nextTick();
  await nextTick();
  adminManager.value?.openDraftArtifactModal?.();
};

const fetchMeta = async () => {
  loadingMeta.value = true;
  metaError.value = "";
  try {
    const response = await axios.get(API_ROUTES.ADMIN_SQL_META);
    const lista = response.data?.tables || [];
    // ANTES de asignar `tables`: el filtro por permiso tiene que encontrar ya el recurso de cada
    // tabla. Ver `registrarRecursosDeTablas`.
    registrarRecursosDeTablas(lista);
    tables.value = lista;
  } catch (error) {
    metaError.value = error?.response?.data?.message || "No se pudo cargar el catálogo.";
  } finally {
    loadingMeta.value = false;
  }
};

// Conteos de operación (solo lectura), en la esquina de su tarjeta. Si falla, las tarjetas salen sin número.
const fetchOperationStats = async () => {
  try {
    const response = await axios.get(API_ROUTES.ADMIN_SQL_OPERATION_STATS);
    operationStats.value = response.data || null;
  } catch {
    operationStats.value = null;
  }
};

onMounted(async () => {
  fetchMeta();
  fetchOperationStats();
  userPhoto.value = await resolveUserPhotoUrl(currentUser.value);
});
</script>
