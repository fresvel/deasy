<template>
  <div class="deasy-workspace">
    <SHeader :menu-open="menuOpen" @onclick="toggleMenu">
      <div class="deasy-workspace-header">
        <div class="deasy-workspace-header__context">
          <slot name="header" />
        </div>

        <!-- LA NAVEGACION PRIMARIA — subio aqui desde el rail de la barra lateral el 2026-08-16
             (F4.C·B, decision del dueño). Aqui gana etiqueta: en el rail era solo icono porque
             cabian 80 px, y en horizontal hay sitio para decir el nombre. -->
        <nav class="deasy-primary-nav" aria-label="Navegacion principal">
          <router-link
            v-for="item in primaryNavItems"
            :key="item.key"
            :to="item.to"
            class="deasy-primary-nav__item"
            :class="{ 'deasy-primary-nav__item--active': isNavActive(item) }"
            :title="item.label"
            @click="alPulsarNavPrimaria(item)"
          >
            <component :is="item.icon" class="h-5 w-5 shrink-0 lg:hidden" />
            <span class="deasy-primary-nav__label">{{ item.label }}</span>
          </router-link>
        </nav>

        <div class="deasy-workspace-header__actions">
          <button
            v-if="showSignatureAction"
            class="deasy-nav-action"
            type="button"
            title="Firmas"
            aria-label="Firmas"
            @click="irAFirmas"
          >
            <IconSignature class="h-5 w-5" />
          </button>
          <button
            class="deasy-nav-action"
            type="button"
            title="Notificaciones"
            aria-label="Notificaciones"
            @click="toggleNotify"
          >
            <IconBell class="h-5 w-5" />
          </button>
          <!-- ⚠️ AQUI ESTABA EL BOTON DE CERRAR SESION, y se fue al menu de perfil el 2026-08-16.
               Es lo que hace la receta §3.5, y ademas libera un hueco en una barra que desde hoy
               lleva tambien la navegacion primaria. -->
          <AppUserMenu
            :nombre="username"
            :subtitulo="sidebarSubtitle"
            :foto="photo"
            :puede-ver-perfil="tieneEspacioDeUsuario() && puede('mi_dossier', 'leer')"
          />
        </div>
      </div>
    </SHeader>

    <div class="deasy-workspace-layout">
      <AppWorkspaceSidebar
        :show="menuOpen"
        :photo="photo"
        :username="username"
        :signature-marker="signatureMarker"
        :editable="editable"
        container-class="flex h-full flex-col gap-0"
        @close-mobile="closeMenu"
        @photo-selected="emit('photo-selected', $event)"
      >
        <!-- EL ASIDE ES DEL SHELL (F33.P3.T4, D-26): la misma definición en todas las pantallas
             (`layouts/menus/navegacion.js`). Hasta el 2026-12-01 cada vista lo rellenaba con un
             slot `#sidebar`, y había cuatro menús distintos. -->
        <div v-if="gruposDelAside.length" class="deasy-secondary-nav">
          <AppNavGroups
            marco="desplazable"
            :groups="gruposDelAside"
            @toggle-group="alternarGrupo"
          />
        </div>
      </AppWorkspaceSidebar>

      <!-- ⚠️ AQUI HABIA UN COMPONENTE, `SBody`, Y SE DISOLVIO EN F13 (2026-08-21).
           Su plantilla entera eran estos dos elementos, no tenia ni una expresion, y tras quitarle
           en F13.1 las tres props que nadie leia (`showmenu`, `shownotify`, `shownavmenu`) se quedo
           en once lineas con UN SOLO consumidor: este. Un componente que envuelve a un unico
           llamador no encapsula nada — solo parte el marco en dos ficheros y obliga a abrir el
           segundo para saber donde vive el padding. Es el mismo hallazgo que F1.3c hizo con los
           tres `AdminDefinition*`.
           El marco sigue centralizado, pero donde toca: `layout.css`. -->
      <main class="deasy-workspace-content">
        <div class="deasy-page">
          <slot />
        </div>
      </main>

      <SMessage :show="showNotify" @close="closeNotify" />
    </div>
  </div>

  <!-- EL CHAT LO MONTA EL SHELL (F32.P5.T8): antes lo montaban /home, /perfil y /admin, cada una
       al lado del shell, y /home/firmas y /home/documentos no lo tenían. Va FUERA de
       `.deasy-workspace`, donde estaba: dentro heredaría su `color` y el botón cambiaría de tinta. -->
  <WorkspaceChatLauncher v-if="puedeChatear" :current-person-id="idDePersona" />
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import {
  IconBell,
  IconFileText,
  IconHome,
  IconSettings,
  IconSignature,
  IconSitemap,
} from "@tabler/icons-vue";
import SHeader from "@/layouts/headers/SHeader.vue";
import SMessage from "@/layouts/core/SNotify.vue";
import AppWorkspaceSidebar from "@/layouts/menus/AppWorkspaceSidebar.vue";
import AppNavGroups from "@/layouts/menus/AppNavGroups.vue";
import AppUserMenu from "@/shared/components/widgets/AppUserMenu.vue";
import WorkspaceChatLauncher from "@/shared/components/widgets/WorkspaceChatLauncher.vue";
import { useWorkspaceChrome } from "@/shared/composables/useWorkspaceChrome.js";
import {
  gestionaElSistema,
  gestionaProcesos,
  getStoredUser,
  puede,
  tieneEspacioDeUsuario
} from "@/core/utils/accessControl.js";
import { grupoDeLaRuta, gruposDeNavegacion, necesitaCatalogo } from "@/layouts/menus/navegacion.js";
import { cargarCatalogoDeTablas } from "@/modules/admin/gruposDeGestion.js";

defineProps({
  photo: {
    type: String,
    default: "/images/avatar.png"
  },
  username: {
    type: String,
    default: "Usuario"
  },
  sidebarSubtitle: {
    type: String,
    default: "Cuenta institucional"
  },
  signatureMarker: {
    type: String,
    default: ""
  },
  editable: {
    type: Boolean,
    default: false
  }
});

/* `primary-nav` lleva un evento que la vista puede CONSUMIR (`evento.consumida = true`): /home lo
   hace para cerrar antes el proceso o el panel que tenga abierto. Si nadie lo consume, el shell hace
   lo de siempre con la barra. */
const emit = defineEmits(["photo-selected", "primary-nav"]);

const route = useRoute();
const router = useRouter();

/* EL CABLEADO QUE REPETÍAN LAS VISTAS (F32.P5.T8). Las seis pasaban al shell el estado de la barra y
   de las notificaciones y le atendían seis eventos (`menu-toggle`, `close-mobile`, `notify`,
   `notify-close`, `sign`, `primary-nav`), casi siempre con las mismas cuatro líneas. Ahora el estado
   es del shell, y el umbral de escritorio con él: /home y /perfil lo vigilaban cada una por su lado. */
const { isClient, menuOpen, showNotify, toggleMenu, closeMenu, toggleNotify, closeNotify, revealSidebarForNav } =
  useWorkspaceChrome();

const ESCRITORIO = 1280;
let eraEscritorio = isClient ? window.innerWidth >= ESCRITORIO : true;
const alCambiarDeTamano = () => {
  const esEscritorio = window.innerWidth >= ESCRITORIO;
  if (esEscritorio !== eraEscritorio) {
    eraEscritorio = esEscritorio;
    menuOpen.value = esEscritorio;
  }
};

const alPulsarNavPrimaria = (item) => {
  const evento = { key: item.key, active: isNavActive(item), consumida: false };
  emit("primary-nav", evento);
  if (!evento.consumida) revealSidebarForNav(evento);
};

// La firma de la barra lleva al centro de firmas; si ya estás en él, a su cabecera.
const irAFirmas = () => {
  if (route.name === "home-signatures") {
    desplazarA("#signature-home");
    return;
  }
  router.push({ name: "home-signatures" });
};

// El chat, a quien puede leerlo (`chat.leer`, lo propio de D-25).
const usuario = getStoredUser();
const puedeChatear = computed(() => puede("chat", "leer", usuario));
const idDePersona = computed(() => usuario?.id ?? usuario?._id ?? null);

/* EL ASIDE. Los grupos los da `navegacion.js`; aquí sólo se decide cuál está abierto: el de la
   pantalla, y los que el usuario abra. La vista se vuelve a montar en cada navegación (`App.vue`), así
   que al cambiar de pantalla vuelve a quedar abierto sólo el suyo. */
const tablas = ref([]);
const abiertos = ref({ [grupoDeLaRuta(route)]: true });
const gruposDelAside = computed(() =>
  gruposDeNavegacion({ route, user: usuario, tablas: tablas.value }).map((grupo) => ({
    ...grupo,
    open: Boolean(abiertos.value[grupo.key])
  }))
);
const alternarGrupo = (grupo) => {
  abiertos.value = { ...abiertos.value, [grupo.key]: !abiertos.value[grupo.key] };
};

// Las anclas del aside (hoy «Mis cargos», `#mis-cargos` de /perfil) se resuelven aquí: al llegar con un `#`, el
// shell se desplaza a él. Lo que se pinta tarde (paneles que cargan) se espera un poco.
const desplazarA = async (hash, intentos = 10) => {
  if (!isClient || !hash || hash.length < 2) return;
  await nextTick();
  const destino = document.getElementById(hash.slice(1));
  if (destino) {
    requestAnimationFrame(() => destino.scrollIntoView({ behavior: "smooth", block: "start" }));
    return;
  }
  if (intentos > 0) setTimeout(() => desplazarA(hash, intentos - 1), 100);
};
watch(() => route.hash, (hash) => desplazarA(hash), { immediate: true });

onMounted(() => {
  if (!isClient) return;
  window.addEventListener("resize", alCambiarDeTamano);
  if (necesitaCatalogo(usuario)) {
    cargarCatalogoDeTablas()
      .then((lista) => { tablas.value = lista; })
      .catch(() => { tablas.value = []; });
  }
});

onBeforeUnmount(() => {
  if (isClient) window.removeEventListener("resize", alCambiarDeTamano);
});

/** /home cierra la barra en pantalla estrecha al abrir un proceso. */
defineExpose({ closeMenu });

/* Lo que enseña la barra sale de los tres perfiles de `accessControl` (F33.P3.T1): ninguna entrada
   pregunta por un rol. Aquí estaban `isAuditorView` y `hideForAuditor` (de un rol que ya no existe) y
   `canShowAdminNav`, que repetía la puerta de /admin. */
const showSignatureAction = computed(() =>
  tieneEspacioDeUsuario() && puede("firmas", "leer")
);

const primaryNavItems = computed(() => {
  const sinEspacioDeUsuario = !tieneEspacioDeUsuario();
  const items = [
    {
      key: "home",
      label: "Inicio",
      to: { name: "home" },
      icon: IconHome,
      requiresUserSpace: true,
      exactRouteNames: ["home"]
    },
    {
      key: "processes",
      label: "Procesos",
      to: { name: "process-management" },
      icon: IconSitemap,
      requiresProcessManagement: true,
      exactRouteNames: ["process-management"]
    },
    {
      key: "documents",
      label: "Documentos",
      to: { name: "home-documents" },
      icon: IconFileText,
      requiresUserSpace: true,
      requiresResource: "mis_documentos",
      exactRouteNames: ["home-documents"]
    },
    {
      key: "signatures",
      label: "Firmas",
      to: { name: "home-signatures" },
      icon: IconSignature,
      requiresUserSpace: true,
      requiresResource: "firmas",
      exactRouteNames: ["home-signatures"]
    },
    /* ⚠️ AQUI ESTABA EL ITEM «Perfil» — se fue al menu de la esquina el 2026-08-16.
       Al montar `AppUserMenu` quedaba DUPLICADO: el mismo destino en la navegacion primaria y en
       el menu del avatar, a dos centimetros uno de otro. La receta §3.5 lo pone en el menu, y es
       donde lo busca cualquiera: el perfil se abre desde tu propia cara, no desde el menu de
       secciones. Su condicion de visibilidad viaja con el —`requiresResource: "mi_dossier"` y oculto
       para la cuenta que solo administra, que no tiene espacio de usuario—. */
    {
      key: "admin",
      label: "Sistema",
      to: { name: "admin" },
      icon: IconSettings,
      requiresAdminAccess: true,
      exactRouteNames: ["admin"]
    }
  ];

  return items.filter((item) => {
    if (sinEspacioDeUsuario && item.requiresUserSpace) return false;
    if (item.requiresProcessManagement && !gestionaProcesos()) return false;
    if (item.requiresResource && !puede(item.requiresResource, "leer")) return false;
    if (item.requiresAdminAccess && !gestionaElSistema()) return false;
    return true;
  });
});

const isNavActive = (item) => {
  return Boolean(item.exactRouteNames?.includes(route.name));
};
</script>
