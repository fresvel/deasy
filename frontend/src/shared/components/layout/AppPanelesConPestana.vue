<template>
  <div class="flex flex-col gap-4">
    <div v-if="paginas > 1" class="flex justify-end">
      <AppCounterNavigator
        label="Bloques"
        :current="pagina"
        :total="paginas"
        :previous-disabled="pagina <= 1"
        :next-disabled="pagina >= paginas"
        previous-title="Bloques anteriores"
        next-title="Bloques siguientes"
        @previous="anterior"
        @next="siguiente"
      />
    </div>
    <div class="grid grid-cols-1 gap-6" :class="visibles.length > 1 ? 'lg:grid-cols-2' : ''">
      <AppPanelConPestana
        v-for="seccion in visibles"
        :key="seccion.key"
        :titulo="seccion.titulo"
        :icono="seccion.icono"
        :items="seccion.items"
        :filas="filas"
        :centrado="visibles.length === 1"
      >
        <template #default="{ item }">
          <slot :item="item" :seccion="seccion" />
        </template>
      </AppPanelConPestana>
    </div>
  </div>
</template>

<script setup>
/* LAS PARTES DE UNA PANTALLA DE MENÚ, EN COLUMNAS (dueño, 2026-12-01).
 *
 * Cada parte es un `AppPanelConPestana`. Van de dos en dos, una al lado de la otra en pantalla
 * ancha y apiladas en la estrecha. Si hay más de dos, las demás pasan a la página siguiente con
 * el contador encima: nunca hay una tercera columna. Una parte sin tarjetas no se pinta. Con
 * una sola parte, una sola columna a todo el ancho y las tarjetas centradas.
 *
 *   secciones: [{ key, titulo, icono, items }]
 *   slot por defecto: { item, seccion } — la tarjeta, que decide quien llama.
 */
import { computed, ref, watch } from "vue";
import AppCounterNavigator from "@/shared/components/widgets/AppCounterNavigator.vue";
import AppPanelConPestana from "@/shared/components/layout/AppPanelConPestana.vue";

const POR_PAGINA = 2;

const props = defineProps({
  secciones: { type: Array, default: () => [] },
  filas: { type: Number, default: 2 }
});

const conTarjetas = computed(() => props.secciones.filter((s) => s.items?.length));
const pagina = ref(1);
const paginas = computed(() => Math.max(1, Math.ceil(conTarjetas.value.length / POR_PAGINA)));
const visibles = computed(() => conTarjetas.value.slice((pagina.value - 1) * POR_PAGINA, pagina.value * POR_PAGINA));

watch(paginas, (total) => {
  if (pagina.value > total) pagina.value = total;
});

const anterior = () => {
  if (pagina.value > 1) pagina.value -= 1;
};
const siguiente = () => {
  if (pagina.value < paginas.value) pagina.value += 1;
};
</script>
