<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { IconCheck, IconChevronDown } from '@tabler/icons-vue';

/* Un filtro de selección múltiple con el desplegable de la barra de filtros: el mismo que tenía el
   selector de procesos de «Mis procesos» (`deasy-option`, `deasy-check`). Sin nada marcado no filtra:
   el rótulo dice «Todas las …». */
const props = defineProps({
  // [{ valor, nombre, total? }]
  opciones: { type: Array, default: () => [] },
  modelValue: { type: Array, default: () => [] },
  // «Unidad», «Cargo»: va en el rótulo y en el lector de pantalla.
  etiqueta: { type: String, required: true },
  // «Todas las unidades», «Todos los cargos»
  todas: { type: String, required: true },
});

const emit = defineEmits(['update:modelValue']);

const abierto = ref(false);
const raiz = ref(null);

const rotulo = computed(() => {
  const elegidas = props.modelValue;
  if (!elegidas.length) return props.todas;
  if (elegidas.length === 1) return elegidas[0];
  return `${props.etiqueta}: ${elegidas.length}`;
});

const alternar = (valor) => {
  const actual = new Set(props.modelValue);
  if (actual.has(valor)) actual.delete(valor);
  else actual.add(valor);
  emit('update:modelValue', props.opciones.map((o) => o.valor).filter((v) => actual.has(v)));
};

const limpiar = () => emit('update:modelValue', []);

const alPulsarFuera = (evento) => {
  if (abierto.value && raiz.value && !raiz.value.contains(evento.target)) abierto.value = false;
};

onMounted(() => document.addEventListener('click', alPulsarFuera));
onBeforeUnmount(() => document.removeEventListener('click', alPulsarFuera));
</script>

<template>
  <div ref="raiz" class="deasy-filter-field relative">
    <span class="sr-only">{{ etiqueta }}</span>
    <button
      type="button"
      class="deasy-control deasy-control--trigger w-full"
      :disabled="!opciones.length"
      :aria-expanded="abierto"
      :aria-label="`${etiqueta}: ${rotulo}`"
      @click="abierto = !abierto"
    >
      <span class="truncate">{{ rotulo }}</span>
      <IconChevronDown class="h-4 w-4 shrink-0 transition-transform" :class="abierto ? 'rotate-180' : ''" />
    </button>
    <div
      v-if="abierto && opciones.length"
      class="deasy-card absolute left-0 top-full z-(--z-capa-elemento) mt-1 w-full min-w-[16rem] p-1.5 shadow-theme-lg shadow-line/60"
    >
      <button type="button" class="deasy-option deasy-option--strong" @click="limpiar">
        <span class="deasy-check" :class="!modelValue.length ? 'deasy-check--marcada' : ''">
          <IconCheck v-if="!modelValue.length" class="h-3 w-3" />
        </span>
        {{ todas }}
      </button>
      <div class="my-1 h-px bg-surface"></div>
      <button
        v-for="opcion in opciones"
        :key="opcion.valor"
        type="button"
        class="deasy-option"
        @click="alternar(opcion.valor)"
      >
        <span class="deasy-check" :class="modelValue.includes(opcion.valor) ? 'deasy-check--marcada' : ''">
          <IconCheck v-if="modelValue.includes(opcion.valor)" class="h-3 w-3" />
        </span>
        <span class="truncate">{{ opcion.nombre }}</span>
        <span v-if="opcion.total" class="ml-auto shrink-0 text-theme-xs font-semibold text-muted">{{ opcion.total }}</span>
      </button>
    </div>
  </div>
</template>
