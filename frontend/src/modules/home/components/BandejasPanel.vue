<script setup>
import { computed } from 'vue';
import { IconInbox, IconPlus, IconSend } from '@tabler/icons-vue';
import AppAlert from '@/shared/components/feedback/AppAlert.vue';
import AppBackButton from '@/shared/components/buttons/AppBackButton.vue';
import AppButton from '@/shared/components/buttons/AppButton.vue';
import AppEmpty from '@/shared/components/feedback/AppEmpty.vue';
import AppNavCard from '@/shared/components/layout/AppNavCard.vue';
import AppPanelesConPestana from '@/shared/components/layout/AppPanelesConPestana.vue';
import { ilustracionDe } from '@/shared/components/ilustraciones/index.js';

/* «BANDEJAS» (/home/bandejas, D-55): lo que la persona inicia cuando quiere.
 *
 * Sin bandeja elegida pinta las tarjetas de menú, como las de Inicio: «Encargo» y una por cada
 * proceso permanente, con la cifra de lo recibido que espera por la persona. Con una elegida pinta
 * sus dos pestañas —«Recibidos» y «Enviados»—, su barra —crear y volver— y, debajo, lo que el padre
 * ponga en el slot: el tablero con los entregables de ese lado, cada uno en la columna de su estado.
 *
 * Es presentacional: qué bandejas hay y qué se puede crear en cada una lo dice el servidor
 * (bandejas.js), y los modales de crear y del entregable viven en HomeView.
 *
 * Tiene VARIAS RAÍCES a propósito: sus bloques son hijos directos de `.deasy-page`, como los del
 * tablero, y de eso depende que la barra no se encoja y que sólo desplace el contenido. */
const props = defineProps({
  // [{ clave, titulo, descripcion, ilustracion, badge }]
  tarjetas: { type: Array, default: () => [] },
  // La bandeja abierta, o null en la página de tarjetas.
  bandeja: { type: Object, default: null },
  // [{ clave, titulo, descripcion, cifra }] — «Recibidos» y «Enviados», con la cifra de cada uno.
  lados: { type: Array, default: () => [] },
  lado: { type: String, default: '' },
  // [{ clave, rotulo, modo, contexto }]
  acciones: { type: Array, default: () => [] },
  cargando: { type: Boolean, default: false },
  // La bandeja que pide la URL no está entre las de la persona.
  desconocida: { type: Boolean, default: false },
  // { text, type } — el resultado de la última acción.
  mensaje: { type: Object, default: null },
});

defineEmits(['abrir', 'crear', 'lado', 'volver']);

// Icono de trazo, como las pestañas del tablero: la bandeja para lo que llega y el avión de papel
// para lo que se mandó.
const ICONOS_DE_LADO = { recibido: IconInbox, enviado: IconSend };

const secciones = computed(() => [
  { key: 'bandejas', titulo: 'Bandejas', icono: IconInbox, items: props.tarjetas },
]);
</script>

<template>
  <template v-if="bandeja">
    <div class="deasy-inline-tabs" role="tablist" aria-label="Recibidos o enviados">
      <button
        v-for="pestana in lados"
        :key="pestana.clave"
        type="button"
        role="tab"
        class="deasy-inline-tab"
        :class="lado === pestana.clave ? 'deasy-inline-tab--active' : ''"
        :aria-selected="lado === pestana.clave"
        :title="pestana.descripcion"
        @click="$emit('lado', pestana.clave)"
      >
        <component :is="ICONOS_DE_LADO[pestana.clave]" class="deasy-inline-tab__icon" />
        {{ pestana.titulo }}
        <span
          class="deasy-inline-tab__badge"
          :class="lado === pestana.clave ? 'deasy-inline-tab__badge--active' : ''"
        >{{ pestana.cifra }}</span>
      </button>
    </div>
    <div class="deasy-filter-shell deasy-filter-shell--fija">
      <div class="deasy-filter-actions">
        <AppButton
          v-for="accion in acciones"
          :key="accion.clave"
          variant="primary-outline"
          @click="$emit('crear', accion)"
        >
          <IconPlus class="h-4 w-4" />
          <span>{{ accion.rotulo }}</span>
        </AppButton>
        <AppBackButton @click="$emit('volver')" />
      </div>
    </div>
    <AppAlert v-if="mensaje" :variant="mensaje.type === 'error' ? 'danger' : 'success'">
      {{ mensaje.text }}
    </AppAlert>
    <slot />
  </template>

  <section v-else-if="cargando" class="bg-blue-light-50 border border-blue-light-100 text-info rounded-2xl p-5 font-semibold text-sm animate-pulse">
    Cargando tus bandejas...
  </section>
  <template v-else>
    <AppAlert v-if="desconocida" variant="warning">
      Esa bandeja no está entre las tuyas. Elige una de las de abajo.
    </AppAlert>
    <AppEmpty v-if="!tarjetas.length" class="deasy-empty--lg" title="No tienes bandejas por ahora." />
    <AppPanelesConPestana v-else :secciones="secciones">
      <template #default="{ item }">
        <AppNavCard
          simple
          :title="item.titulo"
          :description="item.descripcion"
          :icon="ilustracionDe(item.ilustracion)"
          :badge="item.badge"
          @click="$emit('abrir', item.clave)"
        />
      </template>
    </AppPanelesConPestana>
  </template>
</template>
