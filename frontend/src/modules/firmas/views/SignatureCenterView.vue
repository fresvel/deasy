<template>
  <AppWorkspaceShell
    :menu-open="menuOpen"
    :show-notify="showNotify"
    :photo="userPhoto"
    :username="userFullName"
    sidebar-subtitle="Centro de firmas"
    @menu-toggle="toggleMenu"
    @close-mobile="closeMenu"
    @notify="toggleNotify"
    @notify-close="closeNotify"
    @sign="openSidebarItem()"
    @primary-nav="revealSidebarForNav"
  >
    <template #header>
      <AppContextHeader title="Centro de firmas" />
    </template>

    <template #sidebar>
      <AppNavGroups :groups="gruposDelAside" @select="openSidebarItem" />
    </template>

    <!-- La portada de firmas lleva la misma cabecera que /admin, /procesos y /perfil (dueño,
         2026-12-01): hasta hoy era la única que empezaba directamente por las tarjetas.
         `mb-2` y no el `mb-8` de las otras: aquí el armazón (`deasy-page`) ya pone 24 px entre
         bloques, y 24 + 8 dan los mismos 32 px hasta las tarjetas que en /admin o /perfil. -->
    <AppPageHeader
      size="hero"
      shell-class="mb-2"
      overline="Firmas"
      :overline-icon="IconSignature"
      title="Centro de firmas"
      description="Firma documentos, pide firmas a otras personas, valida un documento firmado y atiende los turnos que te llegan."
    >
      <template #media><component :is="ilustracionDe('centro-de-firmas')" /></template>
      <template #actions><AppBackButton @click="router.push({ name: 'home' })" /></template>
    </AppPageHeader>

    <HomeSignatureEntry />
  </AppWorkspaceShell>
</template>

<script setup>
/**
 * Centro de firmas: /home/firmas.
 *
 * Antes era una rama de HomeView --literalmente dos lineas de plantilla dentro de un componente de
 * 5663--, porque tres rutas (/home, /home/documentos, /home/firmas) apuntaban al mismo fichero. El
 * corte sale barato porque el acoplamiento era CERO: la pantalla ya delegaba el 100% en
 * HomeSignatureEntry, y `homeSignatureItems` (el estado de firmas de HomeView) lo lee el dashboard,
 * no esta ruta.
 *
 * Lo que se trajo consigo: la lista del aside, las anclas y el watcher del hash. Eso era
 * enrutamiento anidado reimplementado a mano con `router.replace` + `scrollIntoView`, y es la mejor
 * prueba de que la pantalla pedia ruta propia: alguien ya necesito deep-link y lo resolvio sin el
 * router. Se conserva tal cual --convertir las anclas en rutas hijas es otro cambio y va aparte--.
 *
 * Lo que NO se trajo, a proposito: el handler `@refresh-home` de HomeSignatureEntry. En esta ruta
 * llamaba a `loadUserMenu()` --que no alimenta nada visible aqui: el aside de firmas es una lista
 * estatica-- y a `refreshActiveProcessPanel()`, que refresca un panel de OTRA pagina. Con las
 * paginas separadas, /home se vuelve a montar al volver y su onMounted recarga sus datos: quedan
 * mas frescos que antes, no menos.
 */
import { computed, nextTick, watch } from "vue";
import AppContextHeader from "@/shared/components/layout/AppContextHeader.vue";
import AppPageHeader from "@/shared/components/layout/AppPageHeader.vue";
import AppBackButton from "@/shared/components/buttons/AppBackButton.vue";
import { ilustracionDe } from "@/shared/components/ilustraciones/index.js";
import { useRoute, useRouter } from "vue-router";
import { IconChecklist, IconMessages, IconSignature } from "@tabler/icons-vue";
import AppWorkspaceShell from "@/layouts/workspace/AppWorkspaceShell.vue";
import HomeSignatureEntry from "@/modules/home/components/HomeSignatureEntry.vue";
import AppNavGroups from "@/layouts/menus/AppNavGroups.vue";
import { useWorkspaceChrome } from "@/shared/composables/useWorkspaceChrome.js";
import { useCurrentUser } from "@/shared/composables/useCurrentUser.js";

const DEFAULT_HASH = "#signature-home";

const route = useRoute();
const router = useRouter();
const { isClient, menuOpen, showNotify, toggleMenu, closeMenu, toggleNotify, closeNotify, revealSidebarForNav } =
  useWorkspaceChrome();

const { userPhoto, userFullName } = useCurrentUser();

const sidebarItems = [
  { key: "home", label: "Inicio de firmas", icon: IconSignature, tone: "sky", hash: DEFAULT_HASH },
  { key: "request", label: "Solicitar firmas", icon: IconMessages, tone: "sky", hash: "#signature-launcher-request" },
  { key: "pending", label: "Turnos por firmar", icon: IconChecklist, tone: "sky", hash: "#signature-launcher-pending" }
];

// «Turnos recibidos» y «Bandeja de pendientes» eran dos tarjetas para el mismo modal y quedaron en
// una (F32.P3.T7); «Buscar en BD» abría el multifirmador con esos mismos turnos y se retiró
// (F32.P3.T9). Las anclas viejas siguen llevando a la que queda.
const HASH_ANTERIOR = {
  "#signature-launcher-received": "#signature-launcher-pending",
  "#signature-launcher-database": "#signature-launcher-pending"
};

// El aside (`AppNavGroups`): un grupo sin título; la entrada activa es la del hash de la ruta.
const isSidebarItemActive = (item) => (route.hash || DEFAULT_HASH) === (item?.hash || DEFAULT_HASH);
const gruposDelAside = computed(() => [{
  key: "firmas",
  items: sidebarItems.map((item) => ({ ...item, title: item.label, active: isSidebarItemActive(item) }))
}]);

const scrollToAnchor = async (hash) => {
  if (!isClient || !hash) return;
  await nextTick();
  requestAnimationFrame(() => {
    document.querySelector(hash)?.scrollIntoView({ behavior: "smooth", block: "start" });
  });
};

const openSidebarItem = async (item) => {
  const targetHash = item?.hash || DEFAULT_HASH;
  if (route.hash !== targetHash) {
    await router.replace({ name: "home-signatures", hash: targetHash });
  }
  await scrollToAnchor(targetHash);
};

watch(
  () => route.hash,
  async (hash) => {
    if (HASH_ANTERIOR[hash]) {
      await router.replace({ name: "home-signatures", hash: HASH_ANTERIOR[hash] });
      return;
    }
    if (hash) await scrollToAnchor(hash);
  },
  { immediate: true }
);
</script>
