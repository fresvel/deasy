<template>
  <AppWorkspaceShell
    :photo="userPhoto"
    :username="userFullName"
    sidebar-subtitle="Centro de firmas"
  >
    <template #header>
      <AppContextHeader title="Centro de firmas" />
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
 * Lo que se trajo consigo: la lista del aside, las anclas y el watcher del hash. La lista y el
 * desplazamiento al ancla subieron al shell el 2026-12-01 (F33.P3.T4); aquí queda la traducción de
 * las anclas viejas.
 *
 * Lo que NO se trajo, a proposito: el handler `@refresh-home` de HomeSignatureEntry. En esta ruta
 * llamaba a `loadUserMenu()` --que no alimenta nada visible aqui-- y a `refreshActiveProcessPanel()`, que refresca un panel de OTRA pagina. Con las
 * paginas separadas, /home se vuelve a montar al volver y su onMounted recarga sus datos: quedan
 * mas frescos que antes, no menos.
 */
import { watch } from "vue";
import AppContextHeader from "@/shared/components/layout/AppContextHeader.vue";
import AppPageHeader from "@/shared/components/layout/AppPageHeader.vue";
import AppBackButton from "@/shared/components/buttons/AppBackButton.vue";
import { ilustracionDe } from "@/shared/components/ilustraciones/index.js";
import { useRoute, useRouter } from "vue-router";
import { IconSignature } from "@tabler/icons-vue";
import AppWorkspaceShell from "@/layouts/workspace/AppWorkspaceShell.vue";
import HomeSignatureEntry from "@/modules/home/components/HomeSignatureEntry.vue";
import { useCurrentUser } from "@/shared/composables/useCurrentUser.js";

const route = useRoute();
const router = useRouter();

const { userPhoto, userFullName } = useCurrentUser();

/* EL ASIDE YA NO ES DE ESTA VISTA (F33.P3.T4): sus tres entradas —«Inicio de firmas», «Solicitar
   firmas», «Turnos por firmar»— son ahora el grupo «Firmas» de la navegación común, con las cinco
   tarjetas como anclas, y el desplazamiento al ancla lo hace el shell. Aquí queda sólo lo que es de
   esta ruta: las anclas viejas.

   «Turnos recibidos» y «Bandeja de pendientes» eran dos tarjetas para el mismo modal y quedaron en
   una (F32.P3.T7); «Buscar en BD» abría el multifirmador con esos mismos turnos y se retiró
   (F32.P3.T9). Las anclas viejas siguen llevando a la que queda. */
const HASH_ANTERIOR = {
  "#signature-launcher-received": "#signature-launcher-pending",
  "#signature-launcher-database": "#signature-launcher-pending"
};

watch(
  () => route.hash,
  (hash) => {
    if (HASH_ANTERIOR[hash]) router.replace({ name: "home-signatures", hash: HASH_ANTERIOR[hash] });
  },
  { immediate: true }
);
</script>
