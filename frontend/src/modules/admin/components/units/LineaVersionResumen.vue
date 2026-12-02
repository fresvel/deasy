<template>
  <!-- LO QUE DICE UNA VERSIÓN QUE YA NO SE EDITA —la vigente o una retirada—: qué entrega y en qué
       periodos corre. Es la misma pieza en las dos pestañas, para que se lean igual. -->
  <div class="flex flex-col gap-6">
    <section class="flex flex-col gap-3">
      <div class="flex items-center justify-between gap-2">
        <p class="deasy-overline m-0">Qué entrega</p>
        <span class="text-theme-xs text-muted">
          <template v-if="version.effective_to">Rigió del {{ fecha(version.effective_from) }} al {{ fecha(version.effective_to) }}</template>
          <template v-else>Rige desde el {{ fecha(version.effective_from) }}</template>
          · {{ corridas }}
        </span>
      </div>
      <ul v-if="version.vinculos.length" class="m-0 flex list-none flex-col gap-2 p-0">
        <li v-for="vinculo in version.vinculos" :key="vinculo.id" class="grid items-center gap-3 rounded-xl border border-line px-3 py-2.5 md:grid-cols-12">
          <button
            type="button"
            class="deasy-inline-action deasy-inline-action--primary min-w-0 truncate text-left md:col-span-6"
            :title="`Abrir ${vinculo.display_name}`"
            @click="$emit('abrir-entregable', vinculo, version)"
          >
            {{ vinculo.display_name }}
          </button>
          <span class="flex items-center gap-2 text-theme-xs text-muted md:col-span-3">
            v{{ vinculo.storage_version }}
            <AppTag v-if="vinculo.lifecycle_state !== 'published'" :variant="tonoCicloVida(vinculo.lifecycle_state)" outlined>{{ etiquetaCicloVida(vinculo.lifecycle_state) }}</AppTag>
          </span>
          <span class="text-theme-xs font-semibold text-icon md:col-span-3 md:text-right" :title="detalleDelModo(vinculo.item_mode)">{{ rotuloDelModo(vinculo.item_mode) }}</span>
        </li>
      </ul>
      <p v-else class="m-0 text-sm text-muted">No entrega nada.</p>
    </section>

    <section class="flex flex-col gap-3">
      <p class="deasy-overline m-0">En qué periodos corre</p>
      <ul v-if="periodos.length" class="m-0 flex list-none flex-wrap gap-2 p-0">
        <li v-for="tipo in periodos" :key="tipo.id"><AppTag variant="info" outlined>{{ tipo.name }}</AppTag></li>
      </ul>
      <p v-else class="m-0 text-sm text-muted">En ninguno.</p>
    </section>

    <section v-if="version.description" class="flex flex-col gap-3">
      <p class="deasy-overline m-0">Nota de la versión</p>
      <p class="m-0 text-sm text-icon">{{ version.description }}</p>
    </section>
  </div>
</template>

<script setup>
import { computed } from "vue";
import AppTag from "@/shared/components/data/AppTag.vue";
import { tonoCicloVida, etiquetaCicloVida } from "@/shared/utils/estadoTono.js";
import { MODOS_DE_ENTREGA, fechaDelDia, rotuloDelModo } from "./lineaDelGrafo.js";

const props = defineProps({
  version: { type: Object, required: true }
});
defineEmits(["abrir-entregable"]);

const fecha = fechaDelDia;
const periodos = computed(() => (props.version.tipos_de_periodo || []).filter((t) => Number(t.is_active) === 1));
const corridas = computed(() => {
  const n = Number(props.version.corridas) || 0;
  return n === 1 ? "1 lanzamiento" : `${n} lanzamientos`;
});
const detalleDelModo = (modo) => MODOS_DE_ENTREGA.find((m) => m.value === String(modo || "single"))?.detalle || "";
</script>
