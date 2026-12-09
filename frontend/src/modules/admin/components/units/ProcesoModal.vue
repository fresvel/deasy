<template>
  <!-- EL PROCESO, EN UN SOLO MODAL CON PESTAÑAS (2026-11-23). Eran dos sitios: un panel lateral
       con el detalle y, aparte, un modal de edición al que se llegaba por un lápiz flotante sobre
       el nodo o por otro lápiz dentro del panel. Ahora pulsar el nodo abre esto, y editar es una
       pestaña más. Los errores salen DENTRO: antes salían en la página, por detrás del modal. -->
  <AppModalShell
          controlled
    :open="true" :title="proceso.name || 'Proceso'" content-class="deasy-dialog-panel--viewport max-w-3xl" body-class="flex min-h-0 flex-col" footer-class="shrink-0" @close="$emit('close')">
    <!-- EL MODAL NO CRECE MÁS QUE LA PANTALLA, y lo que se desplaza es el contenido de la pestaña:
         las pestañas, el aviso y los botones se quedan siempre a la vista. Sin esto, una pestaña
         larga (diez puestos) empujaba la cabecera fuera de la pantalla y no había forma de volver. -->
    <div class="deasy-inline-tabs shrink-0" role="tablist">
      <button
        v-for="pestana in PESTANAS_DEL_PROCESO"
        :key="pestana.id"
        type="button"
        role="tab"
        class="deasy-inline-tab"
        :class="pestanaActiva === pestana.id ? 'deasy-inline-tab--active' : ''"
        :aria-selected="pestanaActiva === pestana.id"
        @click="pestanaActiva = pestana.id"
      >
        <component :is="pestana.icono" class="h-4 w-4" />
        {{ pestana.rotulo }}
      </button>
    </div>

    <AppAlert v-if="error" variant="danger" class="mt-3 shrink-0">{{ error }}</AppAlert>

    <div class="mt-4 min-h-0 flex-1 overflow-y-auto">
      <!-- Pestaña: Datos — identidad y vigencia -->
      <div v-show="pestanaActiva === 'datos'" class="flex flex-col gap-3">
        <label class="deasy-form-label">
          Nombre
          <input v-model="nombre" type="text" class="deasy-control" placeholder="Nombre del proceso" :disabled="!editable" />
        </label>
        <label class="deasy-form-label">
          Identificador (slug)
          <input v-model="slug" type="text" class="deasy-control" placeholder="identificador" :disabled="!editable" />
        </label>
        <label class="deasy-form-label">
          Proceso padre
          <select v-model="padreId" class="deasy-control deasy-control--select" :disabled="!editable">
            <option value="">— Sin padre (raíz) —</option>
            <option v-for="opt in opcionesDePadre" :key="opt.id" :value="String(opt.id)">{{ opt.name }}{{ opt.estado === 'vigente' ? '' : ` (${etiquetaVigencia(opt.estado).toLowerCase()})` }}</option>
          </select>
        </label>
        <AppAlert v-if="cambioProgramado" variant="info">{{ cambioProgramado }}</AppAlert>
      </div>

      <div v-if="cargando" v-show="pestanaActiva !== 'datos'" class="text-sm text-muted">Cargando…</div>
      <template v-else>
        <!-- Pestaña: Vigencia — las vidas del proceso (frente 27, D-03). La pieza es la misma
             que usa el organigrama. -->
        <NodeVigenciaPanel
          v-show="pestanaActiva === 'vigencia'"
          :vigencia="vigencia"
          :estado="proceso.estado"
          sujeto="Proceso"
          :editable="editable"
          :candidatos="candidatosASuceder"
          @reactivar="$emit('reactivar')"
          @descartar="$emit('descartar-vida')"
        />

  <!-- Pestaña: Líneas — las obligaciones del proceso. Cada una se abre en su modal, que es
           donde se ve su versión vigente y se prepara la siguiente. -->
      <div v-show="pestanaActiva === 'lineas'" class="flex flex-col gap-3">
        <div v-if="editable" class="flex justify-end">
          <AppButton variant="primary-outline" @click="$emit('nueva-linea')">Nueva línea</AppButton>
        </div>
        <AppEmpty v-if="!lineas.length">
          Este proceso no tiene líneas: nadie le debe todavía un documento.
        </AppEmpty>
        <ul v-else class="m-0 flex list-none flex-col gap-2 p-0">
          <li
            v-for="linea in lineas"
            :key="linea.id"
            class="deasy-elegible cursor-pointer rounded-xl px-3 py-2.5"
            role="button"
            tabindex="0"
            title="Abrir la línea"
            @click="$emit('abrir-linea', linea.id)"
            @keydown.enter="$emit('abrir-linea', linea.id)"
            @keydown.space.prevent="$emit('abrir-linea', linea.id)"
          >
            <div class="flex items-center gap-2">
              <span class="min-w-0 truncate text-sm font-semibold text-strong" :title="linea.nombre">{{ linea.nombre }}</span>
              <AppTag v-if="linea.vigente" variant="success" outlined class-name="ml-auto">v{{ linea.vigente.definition_version }} vigente</AppTag>
              <AppTag v-else :variant="lineaRetirada(linea) ? 'neutral' : 'warning'" outlined class-name="ml-auto">{{ lineaRetirada(linea) ? "Retirada" : "Sin versión vigente" }}</AppTag>
              <AppTag v-if="linea.borrador" variant="warning" outlined>v{{ linea.borrador.definition_version }} en preparación</AppTag>
            </div>
            <p v-if="acotacionDeLaLinea(linea)" class="m-0 mt-1 truncate text-theme-xs text-muted">{{ acotacionDeLaLinea(linea) }}</p>
          </li>
        </ul>
      </div>

      <!-- Pestaña: Actos — los papeles que lo pusieron en vigor, lo suprimieron o lo movieron. -->
      <div v-show="pestanaActiva === 'actos'">
        <ActosLista v-if="actos.length" :actos="actos" :editable="editable" @cambio="$emit('cambio-de-acto')" />
        <AppEmpty v-else :icon="false">Ningún acto ordena nada de este proceso: sus fechas no citan ninguno.</AppEmpty>
      </div>

      <!-- Pestaña: Sub-procesos -->
      <div v-show="pestanaActiva === 'subprocesos'">
        <div v-if="editable" class="mb-3 flex justify-end">
          <AppButton variant="primary-outline" @click="$emit('nuevo-subproceso')">Nuevo sub-proceso</AppButton>
        </div>
        <AppEmpty v-if="!subprocesos.length">
          Este proceso no tiene sub-procesos.
        </AppEmpty>
        <ul v-else class="m-0 flex list-none flex-col gap-2 p-0">
          <li v-for="ch in subprocesos" :key="ch.id" class="rounded-xl border border-line px-3 py-2.5">
            <div class="flex items-center gap-2">
              <span class="truncate text-sm font-semibold text-strong">{{ ch.name }}</span>
              <AppTag v-if="ch.estado !== 'vigente'" :variant="tonoVigencia(ch.estado)" outlined>{{ etiquetaVigencia(ch.estado) }}</AppTag>
              <AppTag
                class-name="ml-auto"
                outlined
                :variant="ch.active_count ? 'success' : (ch.definitions_count ? 'warning' : 'neutral')"
                :title="ch.definitions_count ? `${ch.active_count} de sus ${ch.definitions_count} versiones rigen` : 'Ninguna de sus líneas tiene versión'"
              >{{ ch.definitions_count ? `${ch.active_count} ${Number(ch.active_count) === 1 ? "versión vigente" : "versiones vigentes"}` : "Sin versiones" }}</AppTag>
            </div>
            <div class="mt-1.5 flex items-center gap-2 text-xs">
              <span class="truncate text-muted">{{ ch.slug }}</span>
              <div class="ml-auto flex items-center gap-2">
                <AppButton
                  variant="info-soft"
                  icon-only
                  title="Abrir el sub-proceso"
                  aria-label="Abrir el sub-proceso"
                  @click="$emit('abrir-subproceso', ch.id)"
                >
                  <IconEye class="h-5 w-5" />
                </AppButton>
                <AppButton
                  v-if="editable"
                  variant="danger-soft"
                  icon-only
                  title="Desvincular del proceso padre"
                  aria-label="Desvincular del proceso padre"
                  @click="$emit('desvincular-subproceso', ch.id)"
                >
                  <IconUnlink class="h-5 w-5" />
                </AppButton>
              </div>
            </div>
          </li>
        </ul>
      </div>

      <!-- Pestaña: Lanzamientos / corridas -->
      <div v-show="pestanaActiva === 'corridas'">
        <AppEmpty v-if="!lanzamientos.length">
          Este proceso no tiene lanzamientos registrados.
        </AppEmpty>
        <ul v-else class="m-0 flex list-none flex-col gap-2 p-0">
          <li v-for="run in lanzamientos" :key="run.id" class="rounded-xl border border-line px-3 py-2.5">
            <div class="flex items-center gap-2">
              <span class="truncate text-sm font-semibold text-strong">{{ run.term_name || "Sin periodo" }}</span>
              <AppTag :variant="tonoCorrida(run.status)" outlined class-name="ml-auto">{{ etiquetaCorrida(run.status) }}</AppTag>
            </div>
            <div class="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
              <span class="truncate">{{ run.definition_name }}</span>
              <span class="inline-flex items-center rounded-xl bg-surface px-2 py-0.5 font-semibold text-icon ring-1 ring-line">{{ adminPresentationService.formatSelectOptionLabel({ name: "run_mode" }, run.run_mode) }}</span>
              <span v-if="run.source_run_id" class="italic text-muted">relanzamiento</span>
            </div>
          </li>
        </ul>
      </div>
      </template>
    </div>

    <template #footer>
      <template v-if="pestanaActiva === 'datos' && editable">
        <AppButton variant="danger-outline" :disabled="guardando" @click="$emit('close')">Cancelar</AppButton>
        <AppButton variant="primary-outline" :disabled="guardando || !nombre.trim()" @click="$emit('guardar')">{{ guardando ? "Guardando…" : "Guardar" }}</AppButton>
      </template>
      <template v-else-if="pestanaActiva === 'vigencia' && editable && vigencia.vidaModo.value !== 'cerrada'">
        <AppButton variant="danger-outline" :disabled="guardando" @click="$emit('close')">Cancelar</AppButton>
        <AppButton variant="primary-outline" :disabled="guardando || !vigencia.sePuedeGuardar.value" @click="$emit('guardar-vida')">{{ guardando ? "Guardando…" : vigencia.etiquetaDeGuardarVida.value }}</AppButton>
      </template>
      <AppCloseButton v-else label="Cerrar" @click="$emit('close')" />
    </template>
  </AppModalShell>
</template>

<script setup>
/*
 * EL MODAL DEL PROCESO, en su fichero (2026-12-02). Vivía dentro de `ProcessGraphView.vue`, entre
 * las 1600 líneas del mapa, y cada cambio de su distribución obligaba a tocarlas.
 *
 * AQUÍ SÓLO ESTÁ LO QUE SE VE. Cargar el detalle, guardar, las vidas y el cambio de padre siguen
 * en el mapa, que es el dueño del grafo: este modal recibe lo que pinta y avisa de lo que se pulsa.
 * Se sacó así, sin mover la lógica, para que la extracción no cambiara ningún comportamiento.
 */
import { computed } from "vue";
import { IconCalendarEvent, IconEye, IconId, IconRocket, IconSitemap, IconTimeline, IconUnlink, IconVersions } from "@tabler/icons-vue";
import AppModalShell from "@/shared/components/modals/AppModalShell.vue";
import AppAlert from "@/shared/components/feedback/AppAlert.vue";
import AppButton from "@/shared/components/buttons/AppButton.vue";
import AppCloseButton from "@/shared/components/buttons/AppCloseButton.vue";
import AppEmpty from "@/shared/components/feedback/AppEmpty.vue";
import AppTag from "@/shared/components/data/AppTag.vue";
import ActosLista from "@/modules/admin/components/units/ActosLista.vue";
import NodeVigenciaPanel from "./NodeVigenciaPanel.vue";
import { tonoCorrida, etiquetaCorrida, tonoVigencia, etiquetaVigencia } from "@/shared/utils/estadoTono.js";
import { adminPresentationService } from "@/modules/admin/services/AdminPresentationService";
import { acotacionDeLaLinea, lineaRetirada } from "./lineaDelGrafo.js";

defineProps({
  proceso: { type: Object, required: true },
  editable: { type: Boolean, default: true },
  cargando: { type: Boolean, default: false },
  guardando: { type: Boolean, default: false },
  error: { type: String, default: "" },
  // El estado de la pestaña «Vigencia»: lo que devuelve `useNodeVigencia`, tal cual.
  vigencia: { type: Object, required: true },
  candidatosASuceder: { type: Array, default: () => [] },
  opcionesDePadre: { type: Array, default: () => [] },
  cambioProgramado: { type: String, default: "" },
  lineas: { type: Array, default: () => [] },
  actos: { type: Array, default: () => [] },
  subprocesos: { type: Array, default: () => [] },
  lanzamientos: { type: Array, default: () => [] }
});
defineEmits([
  "close", "guardar", "guardar-vida", "reactivar", "descartar-vida",
  "nueva-linea", "abrir-linea", "cambio-de-acto",
  "nuevo-subproceso", "abrir-subproceso", "desvincular-subproceso"
]);

const pestanaActiva = defineModel("pestana", { type: String, default: "datos" });
// Los tres campos de la pestaña «Datos». El formulario es del mapa; aquí cada campo lo devuelve
// entero con su valor nuevo, sin tocar el objeto que recibió.
const formulario = defineModel("formulario", { type: Object, required: true });
const campo = (clave) => computed({
  get: () => formulario.value[clave],
  set: (valor) => { formulario.value = { ...formulario.value, [clave]: valor }; }
});
const nombre = campo("name");
const slug = campo("slug");
const padreId = campo("parent_id");

const PESTANAS_DEL_PROCESO = [
  { id: "datos", rotulo: "Datos", icono: IconId },
  { id: "vigencia", rotulo: "Vigencia", icono: IconCalendarEvent },
  { id: "lineas", rotulo: "Líneas", icono: IconTimeline },
  { id: "actos", rotulo: "Actos", icono: IconVersions },
  { id: "subprocesos", rotulo: "Sub-procesos", icono: IconSitemap },
  { id: "corridas", rotulo: "Lanzamientos", icono: IconRocket }
];
</script>
