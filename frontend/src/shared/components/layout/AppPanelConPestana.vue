<template>
  <section class="deasy-panel-con-pestana" :class="centrado ? 'deasy-panel-con-pestana--centrado' : ''">
    <div class="deasy-panel-con-pestana__cabecera">
      <h3 class="deasy-panel-con-pestana__rotulo">
        <component :is="icono" v-if="icono" class="deasy-inline-tab__icon" aria-hidden="true" />
        <span class="truncate">{{ titulo }}</span>
      </h3>
      <AppCounterNavigator
        v-if="paginas > 1"
        size="sm"
        :current="pagina"
        :total="paginas"
        :previous-disabled="pagina <= 1"
        :next-disabled="pagina >= paginas"
        previous-title="Página anterior"
        next-title="Página siguiente"
        @previous="anterior"
        @next="siguiente"
      />
    </div>
    <div ref="cuerpo" class="deasy-panel-con-pestana__cuerpo deasy-tile-grid--simple">
      <template v-for="(item, indice) in visibles" :key="claveDe(item, desde + indice)">
        <slot :item="item" />
      </template>
    </div>
  </section>
</template>

<script setup>
/* UN PANEL CON PESTAÑA — una parte de una pantalla de menú (dueño, 2026-12-01).
 *
 * Nació en /home › Resumen: cada columna, un panel blanco con su rótulo dibujado como la pestaña
 * activa de la página (fondo azul claro a todo el ancho, raya y texto azules, icono). Aquí se
 * vuelve pieza para las pantallas que tienen DOS O MÁS PARTES —el menú y «Trazabilidad y soporte»
 * en /procesos y en las secciones de /admin—, que se reparten en columnas con
 * `AppPanelesConPestana`.
 *
 * PAGINA CUANDO NO CABE. Las tarjetas son las cuadradas de siempre (`deasy-tile-grid--simple`,
 * mínimo 10rem). El panel mide su ancho, calcula cuántas columnas entran y enseña `filas` filas;
 * lo que sobra pasa a la página siguiente, con el contador en la pestaña. Las columnas que caben
 * se recalculan al cambiar el ancho.
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import AppCounterNavigator from "@/shared/components/widgets/AppCounterNavigator.vue";

const props = defineProps({
  titulo: { type: String, required: true },
  icono: { type: [Object, Function], default: null },
  items: { type: Array, default: () => [] },
  /* Filas de tarjetas por página. */
  filas: { type: Number, default: 2 },
  claveDe: { type: Function, default: (item, i) => item?.key ?? item?.table ?? item?.label ?? i },
  /* Una sola parte en la pantalla: el panel a todo el ancho con las tarjetas centradas. */
  centrado: { type: Boolean, default: false }
});

/* El ancho de una tarjeta —el mínimo, 10rem; centrado, su máximo, 11rem— y el hueco de la
   rejilla (gap-4), en píxeles. */
const TARJETA_MINIMA = 160;
const TARJETA_CENTRADA = 176;
const HUECO = 16;
/* Sin medida —en los tests, o antes de montar— se supone el ancho de media pantalla de escritorio. */
const COLUMNAS_SIN_MEDIDA = 4;

const cuerpo = ref(null);
const columnas = ref(COLUMNAS_SIN_MEDIDA);
const pagina = ref(1);

const porPagina = computed(() => Math.max(1, columnas.value * props.filas));
const paginas = computed(() => Math.max(1, Math.ceil(props.items.length / porPagina.value)));
const desde = computed(() => (pagina.value - 1) * porPagina.value);
const visibles = computed(() => props.items.slice(desde.value, desde.value + porPagina.value));

/* Si el ancho crece o la lista mengua, la página actual puede dejar de existir. */
watch(paginas, (total) => {
  if (pagina.value > total) pagina.value = total;
});

const anterior = () => {
  if (pagina.value > 1) pagina.value -= 1;
};
const siguiente = () => {
  if (pagina.value < paginas.value) pagina.value += 1;
};

const medir = () => {
  const el = cuerpo.value;
  if (!el) return;
  const estilo = getComputedStyle(el);
  const ancho = el.clientWidth - parseFloat(estilo.paddingLeft) - parseFloat(estilo.paddingRight);
  const tarjeta = props.centrado ? TARJETA_CENTRADA : TARJETA_MINIMA;
  if (ancho > 0) columnas.value = Math.max(1, Math.floor((ancho + HUECO) / (tarjeta + HUECO)));
};

/* Si el panel pasa a ir solo (o deja de ir solo), cambia el ancho de tarjeta con que se cuenta. */
watch(() => props.centrado, medir);

let observador = null;
onMounted(() => {
  medir();
  if (typeof ResizeObserver === "function" && cuerpo.value) {
    observador = new ResizeObserver(medir);
    observador.observe(cuerpo.value);
  }
});
onBeforeUnmount(() => observador?.disconnect());
</script>
