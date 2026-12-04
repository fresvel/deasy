<template>
  <!-- EL NODO ES LA LÍNEA (frente 25, P5). Aquí había un nodo por cada VERSIÓN —«Proceso por defecto
       · 1.0.0», «… · 1.1.0»—, y la línea, que es lo que una persona reconoce, no aparecía. Ahora
       el nodo dice quién debe y dónde, y lleva DENTRO su versión: la que rige y, si la hay, la que
       se prepara. Las versiones retiradas no son nodos: se consultan en el modal de la línea. -->
  <div
    class="graph-node graph-node--linea graph-node--franja relative rounded-2xl rounded-t-none px-2.5 py-2 transition-all"
    :class="[
      `graph-node--estado-${version.principal.tono}`,
      estado === 'vigente' ? 'graph-node--activo' : 'graph-node--inactivo',
      data.highlighted ? 'graph-node--resaltado' : ''
    ]"
    :title="`${data.nombre} · ${quien} · ${donde}`"
    @mouseenter="entra"
    @mouseleave="sale"
  >
    <Handle type="target" :position="Position.Top" class="graph-node__handle graph-node__handle--sm" />
    <!-- LOS DOS CONECTORES DE LA SUCESIÓN van ABAJO, en las esquinas: entra por la izquierda y sale
         por la derecha, y la flecha pasa por debajo de la fila. De lado a lado se metía por detrás
         de las líneas que hubiera en medio y parecía salir de otra. No se arrastran: suceder a una
         línea se declara en la línea, no dibujando. -->
    <div class="absolute bottom-0 left-0 w-8">
      <Handle id="ant" type="target" :position="Position.Bottom" class="graph-node__handle graph-node__handle--sm graph-node__handle--hidden" :connectable="false" />
    </div>
    <div class="absolute bottom-0 right-0 w-8">
      <Handle id="suc" type="source" :position="Position.Bottom" class="graph-node__handle graph-node__handle--sm graph-node__handle--hidden" :connectable="false" />
    </div>
    <span class="graph-node__tipo graph-node__tipo--sm graph-node__tipo--franja"><span class="graph-node__tipo-texto">Línea</span></span>

    <!-- La vuelta de una vista enfocada en esta línea: como en el proceso y la unidad. -->
    <div v-if="data.focused" class="nodrag nopan graph-node__toolbar graph-node__toolbar--sm graph-node__toolbar--izquierda">
      <button type="button" class="graph-node__btn graph-node__btn--sm graph-node__btn--accent" title="Volver a la vista anterior" @click.stop="data.onUnfocus?.()">
        <IconArrowBackUp class="h-4 w-4" />
      </button>
      <button v-if="data.focusDepth > 1" type="button" class="graph-node__btn graph-node__btn--sm" title="Volver al mapa completo" @click.stop="data.onUnfocusAll?.()">
        <IconSitemap class="h-4 w-4" />
      </button>
    </div>

    <!-- LA VERSIÓN EN PREPARACIÓN, en la esquina, como las observaciones de una unidad del
         organigrama. Era una segunda etiqueta dentro del nodo, que lo hacía más alto que los demás
         cuando no cabía en la fila. Pulsarla abre el borrador. -->
    <button
      v-if="data.borrador"
      type="button"
      class="nodrag graph-node__aviso"
      :title="`Versión ${data.borrador.definition_version} en preparación · pulsa para abrirla`"
      :aria-label="`Versión ${data.borrador.definition_version} en preparación en ${data.nombre}`"
      @click.stop="data.onBorrador?.(data.id)"
    >
      <IconPencil class="h-3 w-3" />v{{ data.borrador.definition_version }}
    </button>

    <!-- EL «+» AGREGA UN ENTREGABLE, que es lo que cuelga de la línea. Lo que una línea entrega
         sólo cambia en su versión siguiente, así que lleva ahí: prepara el borrador si no lo hay
         y deja el cursor en el buscador de plantillas. -->
    <div v-if="hover" class="nodrag nopan">
      <button
        v-if="data.editable && !retirada"
        type="button"
        class="graph-node__punto graph-node__punto--abajo"
        title="Agregar un entregable"
        aria-label="Agregar un entregable"
        @click.stop="data.onAgregarEntregable?.(data.id)"
      >
        <IconPlus class="h-3.5 w-3.5" />
      </button>
      <button
        v-if="data.entregablesCount && !data.focused"
        type="button"
        class="graph-node__punto graph-node__punto--cuadrado graph-node__punto--esquina"
        title="Ver sólo esta línea y sus entregables"
        aria-label="Ver sólo esta línea y sus entregables"
        @click.stop="data.onFocus?.(`l-${data.id}`)"
      >
        <IconFocusCentered class="h-3.5 w-3.5" />
      </button>
    </div>

    <p class="m-0 truncate text-theme-xs font-semibold text-body">{{ data.nombre }}</p>
    <!-- Sólo si la línea acota algo: «cualquier cargo · todas las unidades» no dice nada. -->
    <p v-if="acotacion" class="m-0 mt-0.5 truncate text-theme-xs text-muted">{{ acotacion }}</p>
    <!-- Los entregables cuelgan del pie, como en el proceso. -->
    <div class="nodrag graph-node__pie">
      <div class="graph-node__pie-parte">
        <button
          v-if="data.entregablesCount"
          type="button"
          class="graph-node__pie-boton"
          :class="data.entregablesExpanded ? '' : 'graph-node__pie-boton--cerrado'"
          :title="`${data.entregablesCount} ${data.entregablesCount === 1 ? 'entregable' : 'entregables'} · pulsa para ${data.entregablesExpanded ? 'ocultarlos' : 'mostrarlos'}`"
          @click.stop="data.onToggleEntregables?.(data.id)"
        >
          <IconChevronRight class="h-3 w-3 transition-transform" :class="data.entregablesExpanded ? 'rotate-90' : ''" />
          <IconFileText class="h-3.5 w-3.5" />{{ data.entregablesCount }}
        </button>
        <span v-else class="graph-node__pie-vacio" title="Sin entregables"><IconFileText class="h-3.5 w-3.5" />0</span>
        <Handle id="ent" type="source" :position="Position.Bottom" class="graph-node__handle graph-node__handle--sm" :class="data.entregablesCount ? '' : 'graph-node__handle--hidden'" :connectable="false" />
      </div>
      <!-- LA VERSIÓN QUE RIGE, en la otra mitad del pie. Era una fila propia y hacía este nodo más
           alto que el del proceso; la que se prepara va en la pastilla de la esquina. -->
      <div class="graph-node__pie-parte">
        <span
          class="graph-node__pie-vacio graph-node__dato"
          :class="[`graph-node__dato--${version.principal.tono}`, version.principal.tono === 'success' ? '' : 'graph-node__dato--destaca']"
          :title="version.principal.detalle ? `Versión ${version.principal.texto.slice(1)} ${version.principal.detalle}` : version.principal.texto"
        >{{ version.principal.texto }}</span>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed } from "vue";
import { Handle, Position } from "@vue-flow/core";
import { useHoverDelNodo } from "@/modules/admin/composables/estructura/useHoverDelNodo.js";
import { IconArrowBackUp, IconChevronRight, IconFileText, IconFocusCentered, IconPencil, IconPlus, IconSitemap } from "@tabler/icons-vue";
import { acotacionDeLaLinea, estadoDeLaLinea, lineaRetirada, rotuloDeDonde, rotuloDeQuien, versionDelNodo } from "./lineaDelGrafo.js";

const props = defineProps({
  data: { type: Object, required: true }
});
const { hover, entra, sale } = useHoverDelNodo();

const quien = computed(() => rotuloDeQuien(props.data));
const donde = computed(() => rotuloDeDonde(props.data));
const acotacion = computed(() => acotacionDeLaLinea(props.data));
const retirada = computed(() => lineaRetirada(props.data));
// Como el proceso: contorno firme si rige, atenuado si es borrador o está retirada.
const estado = computed(() => estadoDeLaLinea(props.data));
// El tono de la franja y de la versión sale de un solo sitio y es el de un proceso en ese estado:
// verde si hay una versión que rige, ámbar si la línea está retirada, gris si aún no tiene ninguna.
const version = computed(() => versionDelNodo(props.data));
</script>
