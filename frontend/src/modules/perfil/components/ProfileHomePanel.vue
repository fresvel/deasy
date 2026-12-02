<template>
  <div class="flex flex-col">
    
    <AppPageHeader
      size="hero"
      shell-class="mb-8"
      overline="Perfil académico"
      :overline-icon="IconUser"
      :title="displayName"
      description="Gestiona tu dossier académico y tu información profesional."
      avatar-media
      centered
      compact-actions
    >
      <template #media><img class="h-full w-full object-cover" :src="photo" alt="Foto de perfil" /></template>
      <template #actions>
        <AppBackButton @click="goBack" />
      </template>
    </AppPageHeader>

    <!-- Un solo grupo: el panel con pestaña en una columna y centrado (dueño, 2026-12-01).
         Cada tarjeta navega a la ruta de su seccion. Antes emitia la ETIQUETA al padre, que la
         comparaba contra su propio menu: si las dos listas divergian, el clic se tragaba en silencio. -->
    <AppPanelesConPestana :secciones="seccionesDelDossier">
      <template #default="{ item }">
        <!-- Los certificados de firma no son una sección del dossier: su tarjeta abre un modal (la
             misma de /home/firmas). -->
        <TarjetaCertificados v-if="item.certificados" />
        <AppNavCard
          v-else
          simple
          :title="item.label"
          :description="item.meta"
          :icon="ilustracionDe(item.slug)"
          @click="router.push({ name: item.name })"
        />
      </template>
    </AppPanelesConPestana>

    <!-- Los cargos de la persona con su tipo de puesto, de sólo lectura (F32.P4.T5). -->
    <MisCargosPanel id="mis-cargos" class="mt-6 scroll-mt-24" :persona-id="currentUser?.id ?? currentUser?._id ?? null" />
  </div>
</template>

<script setup>
import { IconFolders, IconUser } from "@tabler/icons-vue";
/**
 * Inicio del dossier: es la ruta hija por defecto de /perfil.
 *
 * Ya no recibe props ni emite: como lo monta el <router-view> de PerfilView, el contexto le llega por
 * inject y navega por su cuenta. Su lista propia de secciones tambien desaparecio: era una copia a mano
 * del menu lateral, y el acuerdo entre ambas era una etiqueta con tilde. Ahora las dos leen
 * PROFILE_SECTIONS.
 */
import { computed, inject } from "vue";
import AppPageHeader from '@/shared/components/layout/AppPageHeader.vue';
import AppBackButton from '@/shared/components/buttons/AppBackButton.vue';
import { useRouter } from "vue-router";
import AppNavCard from "@/shared/components/layout/AppNavCard.vue";
import AppPanelesConPestana from "@/shared/components/layout/AppPanelesConPestana.vue";
import { ilustracionDe } from "@/shared/components/ilustraciones/index.js";
import { PROFILE_CONTEXT, PROFILE_SECTIONS } from "@/modules/perfil/profileSections.js";
import TarjetaCertificados from "@/modules/firmas/components/TarjetaCertificados.vue";
import MisCargosPanel from "@/modules/perfil/components/MisCargosPanel.vue";

const router = useRouter();
/* 🪤 `photo` ES UN REF Y EN EL TEMPLATE NO LLEVA `.value`. El markup escribia
   `:src="photo.value"` y la foto NO SE VEIA NUNCA: `PerfilView` provee `photo: userPhoto`, que es
   un `ref`, y Vue **auto-desenvuelve** los refs devueltos por `setup` al usarlos en la plantilla.
   Asi que ahi `photo` YA es la URL y `photo.value` es `undefined` — Vue omite el atributo sin
   avisar y solo queda el texto alternativo. Visible desde siempre, invisible para el build, el
   lint y los 339 tests; lo caza mirar la pantalla, que es la norma de este repo para lo visual.
   (Encontrado el 2026-08-15 al verificar F3.4.) */
const { currentUser, photo, dossierCounts, goBack } = inject(PROFILE_CONTEXT);

const sectionCards = computed(() =>
  PROFILE_SECTIONS.map((section) => {
    const count = Number(dossierCounts.value?.[section.countKey] ?? 0);
    return { ...section, meta: `${count} ${count === 1 ? "registro" : "registros"}` };
  })
);

/* Un solo grupo: las secciones del dossier, en un panel. Su clave es la ruta de la sección. */
const seccionesDelDossier = computed(() => [
  { key: "dossier", titulo: "Secciones del dossier", icono: IconFolders, items: [...sectionCards.value.map((s) => ({ ...s, key: s.slug })), { key: "certificados", certificados: true }] }
]);

const displayName = computed(() => {
  const firstName = currentUser.value?.first_name ?? "";
  const lastName = currentUser.value?.last_name ?? "";
  return `${firstName} ${lastName}`.trim() || "Usuario";
});
</script>
