<template>
  <!-- SÓLO PARA QUIEN GESTIONA (F32.P4.T6). Reglas, periodos y paquetes son la configuración del
       proceso: a quien sólo trabaja en él no le dicen qué hacer. Hasta el 2026-12-01 se pintaban a
       cualquiera que abriera un proceso en /home (docs/planes/perfiles-y-pantallas-2026-12.md §6). -->
  <article v-if="visible" class="deasy-card lg:col-span-12 p-5 md:p-6 flex flex-col gap-6">
    <header class="flex flex-col gap-2">
      <h2 class="deasy-title deasy-title--panel leading-tight">Dependencias de la configuración</h2>
      <p class="text-muted text-sm m-0 font-medium">Resumen de reglas, disparadores y plantillas de proceso que hacen operativa esta configuración.</p>
    </header>
    <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
      <section class="deasy-card p-5">
        <h3 class="deasy-title deasy-title--section mb-4 flex items-center gap-2"><IconSquareCheck class="w-4 h-4 text-muted"/> Reglas</h3>
        <div v-if="!reglas.length" class="text-sm text-muted font-medium italic">
          Sin reglas activas para tu alcance.
        </div>
        <ul v-else class="flex flex-col gap-3 m-0 p-0 list-none">
          <li v-for="rule in reglas" :key="rule.id" class="text-sm font-medium text-icon flex items-start gap-2">
            <span class="w-1.5 h-1.5 rounded-full bg-blue-light-400 mt-1.5 shrink-0"></span> {{ rule.display_label }}
          </li>
        </ul>
      </section>
      <section class="deasy-card p-5">
        <h3 class="deasy-title deasy-title--section mb-4 flex items-center gap-2"><IconGlobe class="w-4 h-4 text-muted"/> Periodos del proceso</h3>
        <div v-if="!periodos.length" class="text-sm text-muted font-medium italic">
          Sin tipos de periodo activos.
        </div>
        <ul v-else class="flex flex-col gap-3 m-0 p-0 list-none">
          <li v-for="periodType in periodos" :key="periodType.id" class="text-sm font-medium text-icon flex items-start gap-2">
            <span class="w-1.5 h-1.5 rounded-full bg-blue-light-400 mt-1.5 shrink-0"></span> {{ formatTriggerLabel(periodType) }}
          </li>
        </ul>
      </section>
      <section class="deasy-card p-5">
        <h3 class="deasy-title deasy-title--section mb-4 flex items-center gap-2"><IconBuildingMonument class="w-4 h-4 text-muted"/> Paquetes</h3>
        <div v-if="!paquetes.length" class="text-sm text-muted font-medium italic">
          Sin plantillas vinculadas.
        </div>
        <ul v-else class="flex flex-col gap-3 m-0 p-0 list-none">
          <li v-for="template in paquetes" :key="template.id" class="deasy-card text-sm font-bold text-body flex flex-col gap-2 p-3">
            <span>{{ template.template_artifact_name }}</span>
          </li>
        </ul>
      </section>
    </div>
  </article>
</template>

<script setup>
import { computed } from "vue";
import { IconBuildingMonument, IconGlobe, IconSquareCheck } from "@tabler/icons-vue";
import { gestionaElSistema, gestionaProcesos, getStoredUser } from "@/core/utils/accessControl.js";
import { formatTriggerLabel } from "@/modules/home/views/homeView.helpers.js";

const props = defineProps({
  // `{ rules, period_types, templates }` del panel del proceso.
  dependencies: { type: Object, default: () => ({}) },
  // La cuenta; por defecto, la de la sesión. Las pruebas la pasan.
  user: { type: Object, default: undefined }
});

const cuenta = computed(() => (props.user === undefined ? getStoredUser() : props.user));
// Gestiona quien puede escribir en la configuración de procesos o en la del sistema (D-21).
const visible = computed(() => gestionaProcesos(cuenta.value) || gestionaElSistema(cuenta.value));

const reglas = computed(() => props.dependencies?.rules ?? []);
const periodos = computed(() => props.dependencies?.period_types ?? []);
const paquetes = computed(() => props.dependencies?.templates ?? []);
</script>
