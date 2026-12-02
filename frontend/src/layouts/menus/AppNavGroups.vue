<template>
  <div :class="marcoActual.raiz">
    <div v-if="cargando" class="deasy-nav-feedback deasy-nav-feedback--info my-2">
      Cargando menú...
    </div>
    <div v-else-if="error" class="deasy-nav-feedback deasy-nav-feedback--info my-2">
      {{ error }}
    </div>
    <Envoltura v-else :clase="marcoActual.interior">
      <div class="deasy-nav-shell">
        <div v-for="grupo in groups" :key="grupo.key" class="deasy-nav-section">
          <button
            v-if="grupo.title"
            class="deasy-nav-group-title"
            :class="{ 'deasy-nav-item--subtle-active': grupo.open }"
            type="button"
            @click="$emit('toggle-group', grupo)"
          >
            <div v-if="grupo.header === 'chevron'" class="flex items-center gap-4">
              <span class="deasy-nav-glyph" :class="workspaceIconToneClass(grupo.tone, 'deasy-nav-glyph')">
                <component :is="grupo.icon" class="h-5 w-5 shrink-0" />
              </span>
              <span>{{ grupo.title }}</span>
            </div>
            <span v-else class="flex items-center gap-4 text-base font-semibold">
              <span class="deasy-nav-glyph" :class="workspaceIconToneClass(grupo.tone, 'deasy-nav-glyph')">
                <component :is="grupo.icon" class="h-5 w-5 shrink-0" />
              </span>
              <span class="truncate">{{ grupo.title }}</span>
            </span>
            <IconChevronDown
              v-if="grupo.header === 'chevron'"
              class="w-4 h-4 transition-transform duration-200"
              :class="{ 'rotate-180': grupo.open }"
            />
          </button>
          <Envoltura :clase="grupo.title ? 'deasy-nav-tree' : ''" :visible="!grupo.title || Boolean(grupo.open)">
            <template v-for="entrada in grupo.items" :key="entrada.key">
              <div v-if="entrada.kind === 'overline'" class="deasy-overline pl-4 pt-2 pb-1">
                {{ entrada.label }}
              </div>
              <component
                :is="entrada.to ? RouterLink : 'button'"
                v-else
                v-bind="atributosDe(entrada)"
                class="deasy-nav-item"
                :class="entrada.active ? 'deasy-nav-item--active' : ''"
                @click="alPulsar(entrada, grupo)"
              >
                <span class="deasy-nav-item__icon" :class="workspaceIconToneClass(entrada.tone)">
                  <component :is="entrada.icon" class="h-4.5 w-4.5 shrink-0" />
                </span>
                <span :class="etiquetaClass || undefined">{{ entrada.label }}</span>
                <!-- Las dos insignias que había. La de conteo trae sus hex de PerfilView, de donde
                   venían: se pasarán a token cuando la insignia se unifique, no en un cambio que
                   promete no mover un píxel. -->
              <template v-if="tieneInsignia(entrada)">
                <span
                  v-if="entrada.badgeTone === 'count'"
                  class="ml-auto inline-flex items-center rounded-2xl border border-[#bfd7ee] bg-[#e2f2fa] px-2 py-0.5 text-theme-xs font-bold text-[#21517a] shrink-0"
                >{{ entrada.badge }}</span>
                <span
                  v-else
                  class="ml-auto inline-flex shrink-0 items-center rounded-full bg-brand-100 px-1.5 py-0.5 text-theme-xs font-bold text-primary"
                >{{ entrada.badge }}</span>
              </template>
              </component>
            </template>
          </Envoltura>
        </div>
      </div>
    </Envoltura>
  </div>
</template>

<script setup>
/* EL MENÚ DEL ASIDE — un solo componente para los cuatro que había a mano (F32.P5.T3,
   2026-12-01): HomeSidebar (de /home y /home/documentos), SignatureSidebar (/home/firmas) y
   los bloques `#sidebar` de PerfilView y AdminView. Los cuatro copiaban el mismo botón
   `deasy-nav-item`; aquí se escribe una vez y cada vista le pasa sus GRUPOS como datos.

   Se sustituyó SIN CAMBIO VISIBLE: el marcado resultante es el mismo nodo a nodo (lo midió
   la huella de estilos en las 18 capturas). Por eso sobreviven las divergencias que venían
   de los cuatro originales y que aquí quedan con nombre, para unificarlas cuando el aside
   se rediseñe (F32.P3.T5): el `marco`, el `header` de un grupo, las dos insignias y `etiquetaClass`.
   Desde F33.P3.T4 (2026-12-01) lo monta UN SOLO sitio, el shell, con la navegación común
   (`navegacion.js`): las vistas ya no le pasan grupos. Las formas de los cuatro originales siguen
   aquí con sus pruebas; las que hoy no usa nadie (los marcos «grupo» y «columna», `select`, las
   insignias, el rótulo) se pueden retirar cuando el aside se rediseñe.
   (Este comentario va aquí y no en la plantilla: un comentario de primer nivel la convierte en
   un fragmento y el `id` que le pasa /home no caería en la raíz.) */
/**
 * Los GRUPOS del aside. Cada vista describe su menú como datos:
 *
 *   groups: [{
 *     key,                        identidad estable (v-for)
 *     title?,                     sin título: las entradas van sueltas en la sección (Inicio, /home,
 *                                 /home/firmas); con título: cabecera que se pliega y árbol debajo
 *     icon?, tone?,               icono y tono de la cabecera (`workspaceIconToneClass`)
 *     open?,                      si el árbol se ve. El estado es de la vista: el componente sólo
 *                                 emite `toggle-group` y la vista decide (Admin además navega)
 *     header?: 'chevron'|'plain', 'chevron' = la cabecera de /admin (con flecha); 'plain' = la de
 *                                 /perfil (sin flecha, título recortado)
 *     items: [{
 *       key, label, icon, tone?,
 *       active?,                  pinta `deasy-nav-item--active`
 *       to?,                      con ruta, la entrada es un <router-link>; sin ella, un <button>
 *                                 que emite `select(entrada, grupo)`
 *       title?,                   el `title` del elemento (lo llevan /home y /home/firmas)
 *       badge?, badgeTone?,       insignia a la derecha si `badge` no es null/undefined:
 *                                 'brand' (pastilla de marca, /home) o 'count' (conteo, /perfil)
 *       kind?: 'overline',        un rótulo entre entradas («Relaciones y soporte» en /admin)
 *       ...                       lo demás viaja tal cual y vuelve en `select` (el hash de firmas)
 *     }]
 *   }]
 *
 * El grupo «Gestión» de la parte común del aside (D-22, F32.P3.T5) es un grupo más con título.
 */
import { computed, h } from "vue";
import { RouterLink } from "vue-router";
import { IconChevronDown } from "@tabler/icons-vue";
import { workspaceIconToneClass } from "@/shared/utils/workspaceNavIcons.js";

/* EL MARCO — lo que envolvía a cada uno de los cuatro, y no era igual en los cuatro:
     grupo        /home, /home/documentos y /home/firmas
     columna      /perfil: el mismo de arriba con `flex flex-col` en la raíz (un solo hijo: no se ve)
     desplazable  /admin y /procesos: la columna con scroll, SIN el nivel `mt-2` de en medio
   Son tres porque eran tres; juntarlos mueve 8 px el menú de admin y eso ya es un cambio visible. */
const MARCOS = {
  grupo: { raiz: "deasy-nav-group scroll-mt-24", interior: "deasy-nav-group mt-2" },
  columna: { raiz: "flex flex-col", interior: "deasy-nav-group mt-2" },
  desplazable: {
    raiz: "flex flex-col gap-2 flex-1 overflow-y-auto pr-1 xl:max-h-[calc(100vh-14rem)] custom-scrollbar custom-scrollbar--dark",
    interior: ""
  }
};


const props = defineProps({
  groups: { type: Array, default: () => [] },
  marco: { type: String, default: "grupo", validator: (v) => ["grupo", "columna", "desplazable"].includes(v) },
  /** Mientras carga o si falla, el aviso ocupa el sitio del menú (lo usa /home). */
  cargando: { type: Boolean, default: false },
  error: { type: String, default: "" },
  /** La clase de la etiqueta. /admin la pinta sin clase (`''`): su texto no se reparte el ancho. */
  etiquetaClass: { type: String, default: "deasy-nav-item__label" }
});

const emit = defineEmits(["select", "toggle-group"]);

/* UNA ENVOLTURA QUE PUEDE NO ESTAR. Con `clase`, un <div> con esa clase; sin ella, el contenido
   suelto, sin nivel de más. Sirve a los dos sitios donde los originales diferían en eso: el nivel
   `mt-2` que el marco «desplazable» no tiene, y el árbol `deasy-nav-tree` que sólo existe bajo
   una cabecera. `visible` hace lo que hacía el `v-show` del árbol (un `display: none` en línea),
   que no se puede poner sobre un componente que a veces no tiene raíz. */
const Envoltura = (p, { slots }) =>
  p.clase
    ? h("div", { class: p.clase, style: p.visible === false ? { display: "none" } : undefined }, slots.default?.())
    : slots.default?.();
Envoltura.props = { clase: { type: String, default: "" }, visible: { type: Boolean, default: true } };

const marcoActual = computed(() => MARCOS[props.marco] || MARCOS.grupo);

const atributosDe = (entrada) => {
  const attrs = {};
  if (entrada.to) attrs.to = entrada.to;
  else attrs.type = "button";
  if (entrada.title) attrs.title = entrada.title;
  // `aria-current` SALE DE `entrada.active`, NO DEL ROUTER (F33.P4.T4). RouterLink lo pone él solo
  // cuando la ruta es exacta, y no compara la query: en /home, «Mis procesos»
  // (`{ name: 'home', query: { section: 'processes' } }`) se anunciaba como página actual en la
  // portada. Como atributo que cae sobre el <a>, gana al que pone RouterLink; `null` lo quita.
  attrs["aria-current"] = entrada.active ? "page" : null;
  // Por lo mismo, sin las clases del router (`router-link-active`, `router-link-exact-active`): con
  // ellas «Mis procesos» se PINTABA seleccionado en la portada de /home, por una regla de nav.css que
  // las miraba. Lo seleccionado lo dice sólo `deasy-nav-item--active`. Con "" el router no pone nada.
  if (entrada.to) {
    attrs.activeClass = "";
    attrs.exactActiveClass = "";
  }
  return attrs;
};

const alPulsar = (entrada, grupo) => {
  if (!entrada.to) emit("select", entrada, grupo);
};

const tieneInsignia = (entrada) => entrada.badge !== null && entrada.badge !== undefined;
</script>
