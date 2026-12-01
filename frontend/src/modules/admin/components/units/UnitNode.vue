<template>
  <div
    class="graph-node graph-node--unidad graph-node--franja relative rounded-xl rounded-t-none px-3 py-2.5 transition-all"
    :class="[
      `graph-node--estado-${tonoVigencia(data.estado)}`,
      data.estado === 'vigente' ? 'graph-node--activo bg-white' : 'graph-node--inactivo bg-white',
      data.highlighted ? 'graph-node--resaltado' : '',
      data.dimmed ? 'graph-node--apagado' : '',
      esOrgano ? 'graph-node--organo' : ''
    ]"
    @mouseenter="entra"
    @mouseleave="sale"
  >
    <Handle type="target" :position="Position.Top" class="graph-node__handle" />

    <!-- EL TIPO DE UNIDAD VA EN UNA FRANJA SOBRE EL NODO, de borde a borde (2026-11-27; antes era una
         pestaña de carpeta, que cortaba el rótulo de los órganos). Dice qué clase de cosa es el nodo
         y casi nunca cambia; abajo queda lo que sí cambia —vigencia y puestos—. Azul en una unidad,
         verde marino en un órgano colegiado.
         Si aun así no cabe, se corta con puntos suspensivos: el nombre entero va en `title`. Las dos
         esquinas de arriba del nodo van rectas (`rounded-t-none`) porque ahí sigue la franja. -->
    <span class="graph-node__tipo graph-node__tipo--franja" :title="rotuloDelTipo">
      <span class="graph-node__tipo-texto">{{ rotuloDelTipo }}</span>
    </span>

    <!-- CUANDO EL MAPA SE VE DESDE ESTA UNIDAD, ella es la raíz y lleva la vuelta: a la vista de la que
         se vino y, si se llegó enfocando dos veces, al mapa entero. Va a la izquierda y siempre a la
         vista —no sólo al pasar el ratón—: es la única salida de esa vista, y no puede esconderse. -->
    <div v-if="data.focused" class="nodrag nopan graph-node__toolbar graph-node__toolbar--izquierda">
      <button type="button" class="graph-node__btn graph-node__btn--accent" title="Volver a la vista anterior" @click.stop="data.onUnfocus?.()">
        <IconArrowBackUp class="h-4 w-4" />
      </button>
      <button v-if="data.focusDepth > 1" type="button" class="graph-node__btn" title="Volver al mapa completo" @click.stop="data.onUnfocusAll?.()">
        <IconSitemap class="h-4 w-4" />
      </button>
    </div>

    <!-- LAS ACCIONES DEL NODO, CADA UNA EN EL PUNTO POR DONDE SALDRÁ SU LÍNEA (dueño, 2026-11-27).
         Eran dos botones grises apilados a la derecha, y nada decía qué clase de cosa agregaba cada
         uno. Ahora el «+» de arriba agrega un órgano de gobierno —que se dibuja encima—, el de la
         derecha uno de asesoría, el de la izquierda uno de control, y el de abajo una unidad hija.
         Los de órgano salen siempre (dueño, 2026-12-01): antes sólo si existía un tipo de unidad con
         esa función, y una base recién sembrada los escondía todos. Si falta el tipo, lo dice el diálogo.
         «Ver sólo esta rama» no agrega nada: va en la esquina de abajo, cuadrado. -->
    <div v-if="hover" class="nodrag nopan">
      <template v-if="data.editable && !esOrgano">
        <button type="button" class="graph-node__punto graph-node__punto--arriba" title="Agregar órgano de gobierno" aria-label="Agregar órgano de gobierno" @click.stop="data.onAddChild?.(data.id, 'gobierno')">
          <IconPlus class="h-3.5 w-3.5" />
        </button>
        <button type="button" class="graph-node__punto graph-node__punto--derecha" title="Agregar órgano de asesoría" aria-label="Agregar órgano de asesoría" @click.stop="data.onAddChild?.(data.id, 'asesoria')">
          <IconPlus class="h-3.5 w-3.5" />
        </button>
        <button type="button" class="graph-node__punto graph-node__punto--izquierda" title="Agregar órgano de control" aria-label="Agregar órgano de control" @click.stop="data.onAddChild?.(data.id, 'control')">
          <IconPlus class="h-3.5 w-3.5" />
        </button>
      </template>
      <button
        v-if="data.editable"
        type="button"
        class="graph-node__punto graph-node__punto--abajo"
        :title="esOrgano ? 'Agregar un órgano o una unidad a este órgano' : 'Agregar unidad hija'"
        :aria-label="esOrgano ? 'Agregar un órgano o una unidad a este órgano' : 'Agregar unidad hija'"
        @click.stop="data.onAddChild?.(data.id, esOrgano ? '' : 'hija')"
      >
        <IconPlus class="h-3.5 w-3.5" />
      </button>
      <button
        v-if="data.hasChildren && !data.focused"
        type="button"
        class="graph-node__punto graph-node__punto--cuadrado graph-node__punto--esquina"
        title="Ver sólo esta unidad y lo que depende de ella"
        aria-label="Ver sólo esta unidad y lo que depende de ella"
        @click.stop="data.onFocus?.(data.id)"
      >
        <IconFocusCentered class="h-3.5 w-3.5" />
      </button>
    </div>

    <!-- LAS OBSERVACIONES DEL NODO: un aviso en la esquina, con cuántas son. Pulsarlo las enseña una
         por una, con qué hacer en cada caso. Antes eran un triángulo junto al nombre —que sólo
         hablaba al pasar el ratón— y una pastilla por cada cosa; con un solo sitio, la siguiente
         observación que haga falta no ocupa más nodo. -->
    <button
      v-if="data.healthIssues && data.healthIssues.length"
      type="button"
      class="nodrag graph-node__aviso"
      :title="data.healthIssues.map((o) => o.titulo).join(' · ')"
      :aria-label="`${data.healthIssues.length} ${data.healthIssues.length === 1 ? 'observación' : 'observaciones'} en ${data.name}`"
      @click.stop="data.onOpenIssues?.(data.id)"
    >
      <IconAlertTriangle class="h-3 w-3" />{{ data.healthIssues.length }}
    </button>

    <p class="m-0 flex items-center gap-2">
      <span class="min-w-0 flex-1 truncate text-sm font-bold text-strong" :title="data.name">{{ data.name }}</span>
      <IconCrown v-if="Number(data.head_count) > 0" class="h-3.5 w-3.5 shrink-0 text-warning" title="Tiene jefatura" />
    </p>
    <!-- EL ESTADO Y LOS PUESTOS VAN SIN CAJA (decisión del dueño, 2026-11-24). Un punto con el tono
         del estado y su nombre en gris; la cuenta de puestos, con su icono, sólo toma color cuando
         falta gente. Así la única caja del nodo es el nodo, y lo que no es normal es lo único que
         tiñe. El tono del estado va también en la franja de la izquierda, como en la configuración. -->
    <!-- EL ESTADO LO DICE LA FRANJA DE LA IZQUIERDA, y aquí sólo se ESCRIBE cuando no es el normal:
         si no dice nada, rige; si no rige, lo dice. Hubo un círculo con icono junto al nombre
         (2026-11-24) y se quitó el mismo día: repetía lo que ya dicen la franja y la pestaña, y le
         quitaba 26 px al nombre —tres unidades más con el nombre cortado—. Quien no distinga los
         colores lo lee igual, porque la excepción va con su palabra. -->
    <p class="graph-node__fila m-0 mt-1.5 flex flex-wrap items-center gap-3">
      <span v-if="data.estado !== 'vigente'" class="graph-node__dato graph-node__dato--destaca" :class="`graph-node__dato--${tonoVigencia(data.estado)}`">
        {{ etiquetaVigencia(data.estado, { femenino: true }) }}
      </span>
      <span
        v-if="Number(data.positions_count) > 0"
        class="graph-node__dato ml-auto"
        :class="[`graph-node__dato--${tonoPuestos}`, tonoPuestos === 'success' ? '' : 'graph-node__dato--destaca']"
        :title="`${data.occupied_count || 0} ocupados de ${data.positions_count} puestos`"
      >
        <IconUsers class="h-3.5 w-3.5" />{{ data.occupied_count || 0 }}/{{ data.positions_count }}
      </span>
    </p>
    <!-- EL PIE: LAS UNIDADES QUE DEPENDEN DE ÉSTA, como en el proceso (2026-11-24). Una sola pieza,
         porque la unidad sólo tiene una clase de hijos: dice cuántas son, se pulsa para recogerlas o
         desplegarlas —lo que antes hacía un botón de la barra flotante—, y de su centro salen las
         líneas. Está siempre, aunque diga cero, para que todas las unidades midan lo mismo. -->
    <div class="nodrag graph-node__pie">
      <div class="graph-node__pie-parte">
        <button
          v-if="data.childrenCount"
          type="button"
          class="graph-node__pie-boton"
          :class="data.collapsed ? 'graph-node__pie-boton--cerrado' : ''"
          :title="`${data.childrenCount} ${data.childrenCount === 1 ? 'unidad depende' : 'unidades dependen'} de ésta · pulsa para ${data.collapsed ? 'mostrarlas' : 'ocultarlas'}`"
          @click.stop="data.onToggleCollapse?.(data.id)"
        >
          <IconChevronRight class="h-3 w-3 transition-transform" :class="data.collapsed ? '' : 'rotate-90'" />
          <IconHierarchy2 class="h-3.5 w-3.5" />{{ data.childrenCount }}
        </button>
        <span v-else class="graph-node__pie-vacio" title="Ninguna unidad depende de ésta"><IconHierarchy2 class="h-3.5 w-3.5" />0</span>
        <Handle type="source" :position="Position.Bottom" class="graph-node__handle" />
      </div>
    </div>

    <!-- LOS CONECTORES DE LOS ÓRGANOS (frente 28). Un órgano no cuelga por debajo: va ENCIMA de su
         unidad si la gobierna y A UN COSTADO si la asesora o la controla, así que su línea sale de
         otro lado del nodo. Van al final a propósito —el conector sin nombre de cada clase es el
         primero del DOM, y es el que usan las líneas de la relación orgánica— y no se arrastran:
         un órgano se une a su unidad desde su ficha, no tirando una línea. -->
    <Handle id="organo-arriba" type="source" :position="Position.Top" class="graph-node__handle graph-node__handle--hidden" :connectable="false" />
    <Handle id="organo-derecha" type="source" :position="Position.Right" class="graph-node__handle graph-node__handle--hidden" :connectable="false" />
    <Handle id="organo-izquierda" type="source" :position="Position.Left" class="graph-node__handle graph-node__handle--hidden" :connectable="false" />
    <Handle id="de-abajo" type="target" :position="Position.Bottom" class="graph-node__handle graph-node__handle--hidden" :connectable="false" />
    <Handle id="de-izquierda" type="target" :position="Position.Left" class="graph-node__handle graph-node__handle--hidden" :connectable="false" />
    <Handle id="de-derecha" type="target" :position="Position.Right" class="graph-node__handle graph-node__handle--hidden" :connectable="false" />
  </div>
</template>

<script setup>
import { coberturaEstado, tonoCobertura, tonoVigencia, etiquetaVigencia } from "@/shared/utils/estadoTono.js";
import { computed } from "vue";
import { Handle, Position } from "@vue-flow/core";
import { useHoverDelNodo } from "@/modules/admin/composables/estructura/useHoverDelNodo.js";
import {
  IconCrown, IconFocusCentered, IconPlus, IconArrowBackUp, IconSitemap,
  IconAlertTriangle, IconChevronRight, IconHierarchy2, IconUsers
} from "@tabler/icons-vue";

const props = defineProps({
  data: { type: Object, required: true }
});

// UN ÓRGANO COLEGIADO se distingue de una unidad jerárquica por el contorno, y su pestaña dice
// además qué hace respecto de su unidad: gobierna, asesora o controla.
const FUNCIONES = { gobierno: "gobierna", asesoria: "asesora", control: "controla" };
const esOrgano = computed(() => props.data.unit_naturaleza === "colegiado");
const rotuloDelTipo = computed(() => {
  const tipo = props.data.unit_type_name || "Sin tipo";
  const funcion = FUNCIONES[props.data.unit_funcion];
  return esOrgano.value && funcion ? `${tipo} · ${funcion}` : tipo;
});


const { hover, entra, sale } = useHoverDelNodo();
/* Devuelve el NOMBRE DEL TONO, no una clase. Hasta el 2026-08-20 devolvia
   `graph-node__badge--${tono}` —clase ya retirada— y la plantilla escribia la geometria a mano; ahora es
   `AppTag` y esto vuelve a ser lo que el contrato de `estadoTono.js` pide: un nombre de tono. */
const tonoPuestos = computed(() => {
  /* Aqui SI aplica la rampa entera: una unidad con puestos y nadie dentro es la alarma, y por eso
     `vacio` conserva el rojo. `coberturaEstado` decide el grado; el diccionario, el tono. */
  const estado = coberturaEstado(Number(props.data.occupied_count) || 0, Number(props.data.positions_count) || 0);
  return tonoCobertura(estado);
});
</script>

