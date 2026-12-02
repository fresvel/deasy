<template>
  <div
    class="graph-node graph-node--proceso graph-node--franja relative rounded-xl rounded-t-none px-3 py-2.5 transition-all"
    :class="[
      `graph-node--estado-${tonoVigencia(data.estado)}`,
      data.estado === 'vigente' ? 'graph-node--activo bg-white' : 'graph-node--inactivo bg-white',
      data.highlighted ? 'graph-node--resaltado' : '',
      data.dimmed ? 'graph-node--apagado' : ''
    ]"
    @mouseenter="entra"
    @mouseleave="sale"
  >
    <Handle type="target" :position="Position.Top" class="graph-node__handle" />

    <!-- EL AVISO DE LA ESQUINA, como en la unidad: cuántas observaciones tiene el proceso. Hoy sólo
         hay una clase —actos que ordenaron algo de él y siguen sin documento—; al pulsarlo se abren
         y llevan a donde se resuelven. -->
    <button
      v-if="data.observaciones && data.observaciones.length"
      type="button"
      class="nodrag graph-node__aviso"
      :title="data.observaciones.map((o) => o.titulo).join(' · ')"
      :aria-label="`${data.observaciones.length} ${data.observaciones.length === 1 ? 'observación' : 'observaciones'} en ${data.name}`"
      @click.stop="data.onOpenIssues?.(data.id)"
    >
      <IconAlertTriangle class="h-3 w-3" />{{ data.observaciones.length }}
    </button>

    <!-- LA PESTAÑA DICE QUÉ CLASE DE NODO ES. En este mapa conviven tres —proceso, línea y
         entregable— y hasta ahora se distinguían sólo por tamaño y color. Es la misma pestaña de
         carpeta que lleva la unidad con su tipo. -->
    <span class="graph-node__tipo graph-node__tipo--franja"><span class="graph-node__tipo-texto">Proceso</span></span>

    <!-- La vuelta de una vista enfocada: como en el organigrama, a la izquierda y siempre a la vista. -->
    <div v-if="data.focused" class="nodrag nopan graph-node__toolbar graph-node__toolbar--izquierda">
      <button type="button" class="graph-node__btn graph-node__btn--accent" title="Volver a la vista anterior" @click.stop="data.onUnfocus?.()">
        <IconArrowBackUp class="h-4 w-4" />
      </button>
      <button v-if="data.focusDepth > 1" type="button" class="graph-node__btn" title="Volver al mapa completo" @click.stop="data.onUnfocusAll?.()">
        <IconSitemap class="h-4 w-4" />
      </button>
    </div>

    <!-- LAS ACCIONES, EN EL PUNTO POR DONDE SALDRÁ SU LÍNEA (dueño, 2026-11-27): el «+» de la mitad
         izquierda del pie agrega un sub-proceso y el de la derecha una línea, cada uno bajo
         el conector de su clase. «Ver sólo esta rama» va en la esquina, cuadrado. -->
    <div v-if="hover" class="nodrag nopan">
      <template v-if="data.editable">
        <button type="button" class="graph-node__punto graph-node__punto--abajo graph-node__punto--mitad-izq" title="Agregar sub-proceso" aria-label="Agregar sub-proceso" @click.stop="data.onAddChild?.(data.id)">
          <IconPlus class="h-3.5 w-3.5" />
        </button>
        <button type="button" class="graph-node__punto graph-node__punto--abajo graph-node__punto--mitad-der" title="Agregar línea" aria-label="Agregar línea" @click.stop="data.onAddLinea?.(data.id)">
          <IconPlus class="h-3.5 w-3.5" />
        </button>
      </template>
      <button
        v-if="data.hasChildren && !data.focused"
        type="button"
        class="graph-node__punto graph-node__punto--cuadrado graph-node__punto--derecha"
        title="Ver sólo este proceso y lo que depende de él"
        aria-label="Ver sólo este proceso y lo que depende de él"
        @click.stop="data.onFocus?.(data.id)"
      >
        <IconFocusCentered class="h-3.5 w-3.5" />
      </button>
    </div>

    <!-- El nombre tiene la fila entera; el estado va SIEMPRE, también cuando rige, y es lo primero
         de la fila de abajo, igual que en la unidad. Así se lee qué rige sin deducirlo de una ausencia. -->
    <p class="m-0 flex items-center gap-2">
      <span class="min-w-0 flex-1 truncate text-sm font-bold text-strong" :title="data.name">{{ data.name }}</span>
    </p>
    <!-- El estado, sin caja: como en la unidad. Lo que cuelga del proceso se cuenta en el pie. -->
    <p class="graph-node__fila m-0 mt-1.5 flex flex-wrap items-center gap-3">
      <span v-if="data.estado !== 'vigente'" class="graph-node__dato graph-node__dato--destaca" :class="`graph-node__dato--${tonoVigencia(data.estado)}`">
        {{ etiquetaVigencia(data.estado) }}
      </span>
    </p>

    <!-- LO QUE CUELGA DEL PROCESO SALE DE SU PIE (2026-11-24). Un proceso tiene dos clases de hijos
         —subprocesos y líneas— y las dos salían del mismo punto. Ahora el nodo acaba en
         una franja partida en dos mitades, DENTRO de su contorno: cada mitad lleva un ICONO y la
         cifra —el nombre va en `title`—, dice cuántos son, se
         pulsa para desplegarlos o recogerlos, y de su centro parten sus líneas. Las dos están
         siempre —aunque una diga que no hay—, así el nodo no cambia de forma y cada clase tiene
         su lado fijo. Tintada cuando hay algo recogido; gris suave cuando ya está a la vista.
         (La primera versión eran pestañas colgando por fuera, y parecían bultos.) -->
    <div class="nodrag graph-node__pie">
      <div class="graph-node__pie-parte">
        <button
          v-if="data.childrenCount"
          type="button"
          class="graph-node__pie-boton"
          :class="data.collapsed ? 'graph-node__pie-boton--cerrado' : ''"
          :title="`${data.childrenCount} ${data.childrenCount === 1 ? 'subproceso' : 'subprocesos'} · pulsa para ${data.collapsed ? 'mostrarlos' : 'ocultarlos'}`"
          @click.stop="data.onToggleCollapse?.(data.id)"
        >
          <IconChevronRight class="h-3 w-3 transition-transform" :class="data.collapsed ? '' : 'rotate-90'" />
          <IconHierarchy2 class="h-3.5 w-3.5" />{{ data.childrenCount }}
        </button>
        <span v-else class="graph-node__pie-vacio" title="Sin subprocesos"><IconHierarchy2 class="h-3.5 w-3.5" />0</span>
        <!-- El conector está siempre: de él se arrastra para crear el primer subproceso. -->
        <Handle id="sub" type="source" :position="Position.Bottom" class="graph-node__handle" />
      </div>
      <div class="graph-node__pie-parte">
        <!-- Las líneas: cuántas de las que obligan tienen versión vigente. -->
        <button
          v-if="lineas.total || lineas.retiradas"
          type="button"
          class="graph-node__pie-boton"
          :class="[data.lineasExpanded ? '' : 'graph-node__pie-boton--cerrado', lineas.conVigente === lineas.total ? '' : 'graph-node__pie-boton--aviso']"
          :title="`${rotuloDeLineas} · pulsa para ${data.lineasExpanded ? 'ocultarlas' : 'mostrarlas'}`"
          @click.stop="data.onToggleLineas?.(data.id)"
        >
          <IconChevronRight class="h-3 w-3 transition-transform" :class="data.lineasExpanded ? 'rotate-90' : ''" />
          <IconTimeline class="h-3.5 w-3.5" />{{ lineas.conVigente }}/{{ lineas.total }}
        </button>
        <span v-else class="graph-node__pie-vacio" title="Sin líneas"><IconTimeline class="h-3.5 w-3.5" />0</span>
        <Handle
          id="lin"
          type="source"
          :position="Position.Bottom"
          class="graph-node__handle graph-node__handle--sm"
          :class="lineas.total || lineas.retiradas ? '' : 'graph-node__handle--hidden'"
          :connectable="false"
        />
      </div>
    </div>
  </div>
</template>

<script setup>
import { tonoVigencia, etiquetaVigencia } from "@/shared/utils/estadoTono.js";
import { computed } from "vue";
import { Handle, Position } from "@vue-flow/core";
import { useHoverDelNodo } from "@/modules/admin/composables/estructura/useHoverDelNodo.js";
import { IconAlertTriangle, IconChevronRight, IconPlus, IconFocusCentered, IconArrowBackUp, IconSitemap, IconHierarchy2, IconTimeline } from "@tabler/icons-vue";

const props = defineProps({
  data: { type: Object, required: true }
});

const { hover, entra, sale } = useHoverDelNodo();
// LA COBERTURA DE LÍNEAS: de las que obligan, cuántas tienen versión vigente. Una línea que obliga
// y no tiene versión no reparte nada, y por eso la cuenta avisa; las retiradas no cuentan.
const lineas = computed(() => props.data.lineas || { total: 0, conVigente: 0, retiradas: 0 });
const rotuloDeLineas = computed(() => {
  const { total, conVigente, retiradas } = lineas.value;
  const base = total === 1
    ? `1 línea, ${conVigente ? "con" : "sin"} versión vigente`
    : `${conVigente} de ${total} líneas con versión vigente`;
  return retiradas ? `${base} · ${retiradas} ${retiradas === 1 ? "retirada" : "retiradas"}` : base;
});
</script>

