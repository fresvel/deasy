<template>
  <!-- MIS CARGOS, DE SÓLO LECTURA (F32.P4.T5). Mismo panel con pestaña que el de las secciones del
       dossier, pero su cuerpo es una lista: no son destinos, son datos de la persona. Cada fila
       enseña el cargo, la unidad y el TIPO DE PUESTO, que antes sólo se veía en «Mis cargos» de
       /home (retirada por decisión del dueño, F32.P4.T1). -->
  <section class="deasy-panel-con-pestana" aria-labelledby="mis-cargos-titulo">
    <div class="deasy-panel-con-pestana__cabecera">
      <h3 id="mis-cargos-titulo" class="deasy-panel-con-pestana__rotulo">
        <IconBriefcase class="deasy-inline-tab__icon" aria-hidden="true" />
        <span class="truncate">Mis cargos</span>
      </h3>
    </div>
    <div class="deasy-panel-con-pestana__cuerpo">
      <p v-if="cargando" class="m-0 text-sm text-muted">Cargando cargos…</p>
      <AppAlert v-else-if="error">{{ error }}</AppAlert>
      <AppEmpty v-else-if="!cargos.length">No tienes puestos vigentes.</AppEmpty>
      <ul v-else class="m-0 grid list-none grid-cols-1 gap-3 p-0 md:grid-cols-2 xl:grid-cols-3">
        <li v-for="fila in cargos" :key="fila.clave" class="deasy-card flex items-start justify-between gap-3 px-4 py-3">
          <div class="min-w-0">
            <div v-if="fila.grupo" class="deasy-overline truncate">{{ fila.grupo }}</div>
            <strong class="block text-sm font-semibold text-strong">{{ fila.cargo }}</strong>
            <span class="block text-sm text-muted">{{ fila.unidad }}</span>
          </div>
          <AppTag v-if="fila.tipo" :variant="fila.tipo.variante" class="shrink-0" title="Tipo de puesto">
            {{ fila.tipo.texto }}
          </AppTag>
        </li>
      </ul>
    </div>
  </section>
</template>

<script setup>
import { onMounted, ref, watch } from "vue";
import { IconBriefcase } from "@tabler/icons-vue";
import AppTag from "@/shared/components/data/AppTag.vue";
import AppEmpty from "@/shared/components/feedback/AppEmpty.vue";
import AppAlert from "@/shared/components/feedback/AppAlert.vue";
import UserMenuService from "@/core/services/UserMenuService.js";
import { cargosDeLaPersona } from "@/modules/perfil/utils/cargosDeLaPersona.js";

const props = defineProps({
  /* El id de la persona; mientras no llega, no se pide nada. */
  personaId: { type: [String, Number], default: null }
});

const cargos = ref([]);
const cargando = ref(false);
const error = ref("");

const cargar = async () => {
  if (!props.personaId) return;
  cargando.value = true;
  error.value = "";
  try {
    const menu = await new UserMenuService().getUserMenu(props.personaId);
    cargos.value = cargosDeLaPersona(menu);
  } catch {
    cargos.value = [];
    error.value = "No se pudieron cargar tus cargos.";
  } finally {
    cargando.value = false;
  }
};

onMounted(cargar);
watch(() => props.personaId, cargar);
</script>
