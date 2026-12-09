<template>
  <AppWorkspaceShell
    :photo="userPhoto"
    :username="userFullName"
  >
    <template #header>
      <AppContextHeader title="Mis plantillas" />
    </template>

    <!-- La misma cabecera de portada que /home/firmas, con el mismo `mb-2` y por el mismo motivo:
         el armazón ya pone 24 px entre bloques. -->
    <AppPageHeader
      size="hero"
      shell-class="mb-2"
      overline="Mi espacio"
      :overline-icon="IconHome"
      title="Mis plantillas"
      description="Las plantillas que creaste al encargar una tarea subiendo un archivo. Descárgalas, cámbiales el nombre o retira las que ya no quieras que se ofrezcan."
    >
      <template #media><component :is="ilustracionDe('mis-plantillas')" /></template>
      <template #actions><AppBackButton @click="router.push({ name: 'home' })" /></template>
    </AppPageHeader>

    <section class="deasy-card flex flex-col gap-4 p-4" aria-label="Mis plantillas">
      <AppAlert v-if="error">{{ error }}</AppAlert>
      <AppAlert v-else-if="aviso" variant="success">{{ aviso }}</AppAlert>

      <p v-if="cargando && !plantillas.length" class="m-0 py-8 text-center text-sm font-medium text-muted">
        Cargando tus plantillas…
      </p>

      <AppEmpty v-else-if="!plantillas.length && !error" :imagen="ilustracionDe('mis-plantillas')" title="Aún no tienes plantillas">
        Se crean al encargar: en «Bandejas», abre «Encargo», pulsa «Encargar» y, en el paso «Documento», elige «Subir un archivo».
      </AppEmpty>

      <template v-else>
        <!-- LA FILA DE UNA PLANTILLA (`.deasy-fila-imagen`, receta de certificados): la imagen de su
             formato, el nombre y su detalle en dos líneas, y las acciones con imagen en su hueco. -->
        <ul v-if="grupos.vigentes.length" class="m-0 flex list-none flex-col gap-3 p-0" data-grupo="vigentes">
          <li v-for="plantilla in grupos.vigentes" :key="plantilla.edicion_id" class="deasy-fila-imagen">
            <component :is="ilustracionDe(imagenDePlantilla(plantilla))" class="deasy-fila-imagen__imagen" aria-hidden="true" />
            <div class="deasy-fila-imagen__texto">
              <span class="deasy-fila-imagen__nombre" :title="plantilla.nombre">{{ plantilla.nombre }}</span>
              <span class="deasy-fila-imagen__detalle" :title="detalleDePlantilla(plantilla, { conHora: repetidas.has(plantilla.edicion_id) })">{{ detalleDePlantilla(plantilla, { conHora: repetidas.has(plantilla.edicion_id) }) }}</span>
            </div>
            <div class="deasy-fila-imagen__acciones">
              <AppBotonImagen :imagen="ilustracionDe('descargar')" label="Descargar" :disabled="ocupada === plantilla.edicion_id" @click="descargar(plantilla)" />
              <AppBotonImagen :imagen="ilustracionDe('renombrar')" label="Renombrar" :disabled="ocupada === plantilla.edicion_id" @click="abrirRenombrar(plantilla)" />
              <AppBotonImagen :imagen="ilustracionDe('retirar')" label="Retirar" tono="peligro" :disabled="ocupada === plantilla.edicion_id" @click="abrirRetiro(plantilla)" />
            </div>
          </li>
        </ul>
        <p v-else class="m-0 text-sm text-muted">Todas tus plantillas están retiradas: ninguna se ofrece al encargar.</p>

        <!-- LAS RETIRADAS VAN APARTE (decisión de esta tarea): se ven, con su uso, pero no se
             pueden retirar otra vez. Siguen pudiéndose descargar y renombrar. -->
        <section v-if="grupos.retiradas.length" class="flex flex-col gap-3 border-t border-line pt-4" aria-labelledby="mis-plantillas-retiradas">
          <div>
            <h3 id="mis-plantillas-retiradas" class="deasy-title deasy-title--block m-0">Retiradas</h3>
            <p class="m-0 mt-1 text-sm text-muted">Ya no se ofrecen al encargar. Los entregables que las usaban las conservan, y puedes restaurarlas.</p>
          </div>
          <ul class="m-0 flex list-none flex-col gap-3 p-0" data-grupo="retiradas">
            <li v-for="plantilla in grupos.retiradas" :key="plantilla.edicion_id" class="deasy-fila-imagen">
              <component :is="ilustracionDe(imagenDePlantilla(plantilla))" class="deasy-fila-imagen__imagen" aria-hidden="true" />
              <div class="deasy-fila-imagen__texto">
                <span class="deasy-fila-imagen__nombre" :title="plantilla.nombre">{{ plantilla.nombre }}</span>
                <span class="deasy-fila-imagen__detalle" :title="detalleDePlantilla(plantilla, { conHora: repetidas.has(plantilla.edicion_id) })">{{ detalleDePlantilla(plantilla, { conHora: repetidas.has(plantilla.edicion_id) }) }}</span>
              </div>
              <div class="deasy-fila-imagen__acciones">
                <AppBotonImagen :imagen="ilustracionDe('descargar')" label="Descargar" :disabled="ocupada === plantilla.edicion_id" @click="descargar(plantilla)" />
                <AppBotonImagen :imagen="ilustracionDe('renombrar')" label="Renombrar" :disabled="ocupada === plantilla.edicion_id" @click="abrirRenombrar(plantilla)" />
                <AppBotonImagen :imagen="ilustracionDe('restaurar')" label="Restaurar" :disabled="ocupada === plantilla.edicion_id" @click="restaurar(plantilla)" />
                <span class="deasy-fila-imagen__marca" role="img" aria-label="Retirada" title="Retirada">
                  <component :is="ilustracionDe('retirada')" class="deasy-fila-imagen__marca-imagen" aria-hidden="true" />
                </span>
              </div>
            </li>
          </ul>
        </section>
      </template>
    </section>

    <!-- Renombrar: un modal pequeño con un solo campo. -->
    <AppModalShell
      controlled
      :open="Boolean(porRenombrar)"
      labelled-by="mis-plantillas-renombrar"
      title="Renombrar plantilla"
      :imagen="ilustracionDe('renombrar')"
      @close="cerrarRenombrar"
    >
      <form id="mis-plantillas-renombrar-form" class="flex flex-col gap-2" @submit.prevent="confirmarRenombrar">
        <label for="mis-plantillas-nombre" class="deasy-form-label">Nombre</label>
        <input
          id="mis-plantillas-nombre"
          ref="campoNombre"
          v-model="nombreNuevo"
          type="text"
          class="deasy-control"
          :maxlength="LARGO_DEL_NOMBRE"
          autocomplete="off"
        />
        <span class="text-theme-xs text-muted">Es el nombre con el que la eliges al encargar y el que ven los entregables que la usan.</span>
      </form>
      <template #footer>
        <AppButton variant="danger-outline" @click="cerrarRenombrar">Cancelar</AppButton>
        <AppButton type="submit" form="mis-plantillas-renombrar-form" variant="primary-outline" :disabled="Boolean(errorDelNombre) || Boolean(ocupada)">Guardar</AppButton>
      </template>
    </AppModalShell>

    <!-- Retirar: se confirma. Sin uso, borra y no se deshace; con uso, retira y se puede restaurar (D-45). -->
    <AppModalShell
      controlled
      :open="Boolean(porRetirar)"
      labelled-by="mis-plantillas-retirar"
      :title="`${accionDeRetiro(porRetirar)} plantilla`"
      :imagen="ilustracionDe('advertencia')"
      @close="cerrarRetiro"
    >
      <p class="mb-2">
        Vas a <strong>{{ accionDeRetiro(porRetirar).toLowerCase() }}</strong> la plantilla <strong>{{ porRetirar?.nombre }}</strong>.
      </p>
      <AppAlert variant="warning">
        {{ avisoDeRetiro(porRetirar) }}
      </AppAlert>
      <template #footer>
        <AppButton variant="danger-outline" @click="cerrarRetiro">Cancelar</AppButton>
        <AppButton variant="danger-outline" :disabled="Boolean(ocupada)" @click="confirmarRetiro">{{ accionDeRetiro(porRetirar) }}</AppButton>
      </template>
    </AppModalShell>
  </AppWorkspaceShell>
</template>

<script setup>
/**
 * Mis plantillas: /home/plantillas (F25.P3.T17).
 *
 * Las plantillas personales nacen al encargar (D-40) y hasta aquí sólo se acumulaban. Ésta es la
 * pantalla donde su dueño las ve todas —de todos sus procesos—, las descarga, les cambia el
 * nombre y retira las que no quiere que se sigan ofreciendo. Retirar una que nadie usa la borra;
 * una que algún entregable usa queda retirada, y se puede restaurar (D-45).
 *
 * Ruta propia, como /home/firmas y /home/documentos, con la misma cabecera de portada.
 */
import { computed, nextTick, onMounted, ref } from "vue";
import { useRouter } from "vue-router";
import { IconHome } from "@tabler/icons-vue";
import AppWorkspaceShell from "@/layouts/workspace/AppWorkspaceShell.vue";
import AppContextHeader from "@/shared/components/layout/AppContextHeader.vue";
import AppPageHeader from "@/shared/components/layout/AppPageHeader.vue";
import AppBackButton from "@/shared/components/buttons/AppBackButton.vue";
import AppBotonImagen from "@/shared/components/buttons/AppBotonImagen.vue";
import AppButton from "@/shared/components/buttons/AppButton.vue";
import AppAlert from "@/shared/components/feedback/AppAlert.vue";
import AppEmpty from "@/shared/components/feedback/AppEmpty.vue";
import AppModalShell from "@/shared/components/modals/AppModalShell.vue";
import { ilustracionDe } from "@/shared/components/ilustraciones/index.js";
import { guardarBlob } from "@/shared/utils/descarga.js";
import { useCurrentUser } from "@/shared/composables/useCurrentUser.js";
import ProcessDefinitionPanelService from "@/core/services/ProcessDefinitionPanelService";
import { useMisPlantillas } from "@/modules/home/composables/useMisPlantillas.js";
import { edicionesConNombreRepetido } from "@/modules/home/composables/plantillaDelEncargo.js";
import {
  LARGO_DEL_NOMBRE,
  accionDeRetiro,
  avisoDeRetiro,
  detalleDePlantilla,
  errorDeNombre,
  imagenDePlantilla
} from "@/modules/home/composables/misPlantillas.js";

const router = useRouter();
const { currentUserId, userPhoto, userFullName } = useCurrentUser();

const { plantillas, grupos, cargando, error, aviso, ocupada, cargar, descargar, renombrar, retirar, restaurar } = useMisPlantillas({
  servicio: new ProcessDefinitionPanelService(),
  userId: currentUserId,
  guardar: guardarBlob
});
// Las del mismo nombre llevan la hora en su detalle (F25.P9.T31).
const repetidas = computed(() => edicionesConNombreRepetido(plantillas.value));

const porRenombrar = ref(null);
const nombreNuevo = ref("");
const campoNombre = ref(null);
const errorDelNombre = computed(() => errorDeNombre(nombreNuevo.value, porRenombrar.value?.nombre));

const abrirRenombrar = async (plantilla) => {
  porRenombrar.value = plantilla;
  nombreNuevo.value = plantilla.nombre;
  await nextTick();
  campoNombre.value?.select();
};
const cerrarRenombrar = () => {
  porRenombrar.value = null;
};
const confirmarRenombrar = async () => {
  if (errorDelNombre.value) return;
  const plantilla = porRenombrar.value;
  porRenombrar.value = null;
  await renombrar(plantilla, nombreNuevo.value);
};

const porRetirar = ref(null);
const abrirRetiro = (plantilla) => {
  porRetirar.value = plantilla;
};
const cerrarRetiro = () => {
  porRetirar.value = null;
};
const confirmarRetiro = async () => {
  const plantilla = porRetirar.value;
  porRetirar.value = null;
  await retirar(plantilla);
};

onMounted(cargar);
</script>
