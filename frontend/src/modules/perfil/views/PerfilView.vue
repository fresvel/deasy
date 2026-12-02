<template>  
  <AppWorkspaceShell
    :photo="userPhoto"
    :username="userFullName"
    sidebar-subtitle="Dossier profesional"
    :signature-marker="signatureMarker"
    editable
    @photo-selected="handlePhotoSelected"
  >
    <template #header>
      <AppContextHeader :title="profileContextTitle" :subtitle="profileContextSubtitle" />
    </template>

        <!-- Aqui habia una cadena de 8 v-else-if sobre `process`, un string en espanol con tilde. Cada
             seccion tiene ya su ruta: el router decide, y una URL que no casa falla ruidosamente. -->
        <div id="validar">
            <router-view />
        </div>
  </AppWorkspaceShell>
</template>
          
    <script setup>  
    
    
import { ref, computed, onMounted, onBeforeUnmount, provide } from 'vue';
import AppContextHeader from "@/shared/components/layout/AppContextHeader.vue";
import { useRoute, useRouter } from 'vue-router';
import axios from '@/core/services/httpClient';
    import AppWorkspaceShell from '@/layouts/workspace/AppWorkspaceShell.vue';
// Las secciones ya no se importan aqui: cada una es una ruta hija y las monta el <router-view>.
import { PROFILE_SECTIONS, PROFILE_CONTEXT } from '@/modules/perfil/profileSections.js';

    import { API_PREFIX } from '@/core/config/apiConfig';
// El usuario, su foto, su nombre y su marcador; se guarda sin `datos_personales` (`storeUser`).
import { useCurrentUser } from '@/shared/composables/useCurrentUser.js';

const router = useRouter();
    const route = useRoute();

const goBackFromProfileHome = () => {
  if (typeof window !== 'undefined' && window.history.length > 1) {
    router.back();
    return;
  }
  router.push('/home');
};

    const { currentUser, userPhoto, userFullName, signatureMarker, refresh: refreshCurrentUser, replacePhoto } =
        useCurrentUser();

    const dossierCounts = ref({
        formacion: 0,
        experiencia: 0,
        referencias: 0,
        capacitacion: 0,
        certificacion: 0,
        investigacion: 0
    });


    
    
    const loadDossierCounts = async () => {
        if (!currentUser.value?.cedula) {
            return;
        }

        try {
            const url = `${API_PREFIX}/dossier/${currentUser.value.cedula}`;
            const { data } = await axios.get(url);
            if (data?.success && data?.data) {
                const dossier = data.data;
                dossierCounts.value.formacion = dossier.titulos?.length ?? 0;
                dossierCounts.value.experiencia = dossier.experiencia?.length ?? 0;
                dossierCounts.value.referencias = dossier.referencias?.length ?? 0;
                dossierCounts.value.capacitacion = dossier.formacion?.length ?? 0;
                dossierCounts.value.certificacion = dossier.certificaciones?.length ?? 0;
                dossierCounts.value.investigacion = (dossier.investigacion?.articulos?.length ?? 0)
                    + (dossier.investigacion?.libros?.length ?? 0)
                    + (dossier.investigacion?.ponencias?.length ?? 0)
                    + (dossier.investigacion?.tesis?.length ?? 0)
                    + (dossier.investigacion?.proyectos?.length ?? 0);
            }
        } catch (error) {
            console.error('Error al cargar conteos del dossier:', error);
        }
    };

    onMounted(async () => {
        if (currentUser.value) {
            refreshCurrentUser();
            if (currentUser.value.cedula) {
                loadDossierCounts();
            }
        }

        window.addEventListener('dossier-updated', loadDossierCounts);
    });

// El aside es del shell desde F33.P3.T4 (la navegación común, grupo «Mi perfil»): aquí estaba el
// grupo «Dossier profesional» con un conteo por sección. Los conteos siguen en las tarjetas de la
// portada (`dossierCounts`, abajo); el menú común no los lleva.

// ProfileHomePanel pasa a ser ruta hija, asi que ya no puede recibir props del padre. El contexto va por
// provide/inject: es lo idiomatico para que un layout comparta datos con lo que monta el <router-view>,
// y evita colar props a todas las secciones --que no los quieren-- solo para que llegue a una.
provide(PROFILE_CONTEXT, {
  currentUser,
  photo: userPhoto,
  dossierCounts,
  goBack: goBackFromProfileHome
});

// La cabecera sale de la ruta activa, no de un string de estado.
const activeSection = computed(() => PROFILE_SECTIONS.find((s) => s.name === route.name) || null);
const profileContextTitle = computed(() => activeSection.value?.label || 'Dossier profesional');
const profileContextSubtitle = computed(() =>
  activeSection.value ? '' : 'Vista general de tu perfil académico y profesional'
);


    const handlePhotoSelected = async (file) => {
        if (!file || !currentUser.value?.cedula) {
            return;
        }

        try {
            const formData = new FormData();
            formData.append('photo', file);

            const { data } = await axios.put(
                `${API_PREFIX}/users/${currentUser.value.id ?? currentUser.value._id}/photo`,
                formData,
                {
                    headers: {
                        'Content-Type': 'multipart/form-data'
                    }
                }
            );

            // La foto anterior sigue cacheada bajo la misma persona: `replacePhoto` la tira y guarda al usuario.
            if (data?.user?.photoUrl) {
                await replacePhoto(data.user.photoUrl);
            }
        } catch (error) {
            console.error('Error al actualizar la foto de perfil:', error);
        }
    };

    onBeforeUnmount(() => {
        window.removeEventListener('dossier-updated', loadDossierCounts);
    });

    // Aqui vivia el conmutador de pestanas: `process`/`area`, `onmenuClick` --que recorria el menu
    // comparando ETIQUETAS en espanol con tilde-- y el par openSigningWorkspace/syncViewFromRoute del
    // deep-link `?view=firmar`. Ese ultimo era doblemente muerto: apuntaba a un modulo desactivado ("en
    // migracion") y su unico emisor, openSigningWorkspace, no se llamaba desde ningun sitio. Ahora la
    // seccion la decide la URL y el router valida el destino.


      
      
    </script>
          
