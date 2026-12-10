<template>
  <!-- LO QUE DICE UNA VERSIÓN QUE YA NO SE EDITA —la vigente o una retirada—: qué entrega y cuándo.
       Cada entregable es una fila con imagen (`.deasy-fila-imagen`, surfaces.css): la imagen, el
       nombre y, debajo, su edición y su modo. Sin cajas dentro de cajas ni datos sueltos. -->
  <div class="flex flex-col gap-6">
    <section class="flex flex-col gap-2">
      <p class="deasy-overline m-0">Qué entrega</p>
      <ul v-if="version.vinculos.length" class="m-0 flex list-none flex-col p-0">
        <li
          v-for="vinculo in version.vinculos"
          :key="vinculo.id"
          class="deasy-elegible deasy-fila-imagen cursor-pointer rounded-xl px-2 py-2"
          role="button"
          tabindex="0"
          :title="`Abrir ${vinculo.display_name}`"
          @click="$emit('abrir-entregable', vinculo, version)"
          @keydown.enter="$emit('abrir-entregable', vinculo, version)"
          @keydown.space.prevent="$emit('abrir-entregable', vinculo, version)"
        >
          <component :is="ilustracionDe('plantillas')" class="deasy-fila-imagen__imagen" aria-hidden="true" />
          <div class="deasy-fila-imagen__texto">
            <span class="deasy-fila-imagen__nombre">{{ vinculo.display_name }}</span>
            <span class="deasy-fila-imagen__detalle">{{ detalleDelEntregable(vinculo) }}</span>
          </div>
        </li>
      </ul>
      <p v-else class="m-0 text-sm text-muted">No entrega nada.</p>
    </section>

    <section class="flex flex-col gap-2">
      <p class="deasy-overline m-0">Cuándo</p>
      <!-- Lo permanente no corre por periodos (D-58): no es «ningún periodo», es que no los tiene. -->
      <p v-if="permanente" class="m-0 text-sm text-body">Proceso permanente: sin periodo, siempre disponible.</p>
      <p v-else class="m-0 text-sm text-body">{{ periodos.length ? periodos.map((t) => t.name).join(" · ") : "En ningún periodo." }}</p>
    </section>

    <section v-if="version.description" class="flex flex-col gap-2">
      <p class="deasy-overline m-0">Nota</p>
      <p class="m-0 text-sm text-body">{{ version.description }}</p>
    </section>
  </div>
</template>

<script setup>
import { computed } from "vue";
import { ilustracionDe } from "@/shared/components/ilustraciones/index.js";
import { detalleDelEntregable } from "./lineaDelGrafo.js";

const props = defineProps({
  version: { type: Object, required: true },
  permanente: { type: Boolean, default: false }
});
defineEmits(["abrir-entregable"]);

const periodos = computed(() => (props.version.tipos_de_periodo || []).filter((t) => Number(t.is_active) === 1));
</script>
