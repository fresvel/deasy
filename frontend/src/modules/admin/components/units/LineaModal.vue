<template>
  <!-- LA LÍNEA, EN UN SOLO MODAL (frente 25, P5). Lo que se abría desde el mapa eran tres sitios
       —la «configuración» con sus dos pestañas, el asistente de cuatro pasos y el gestor de
       plantillas— y ninguno decía de quién era la obligación. Las pestañas van en el orden en que
       se entiende: quién debe y dónde (la línea), qué entrega y en qué periodos (la versión
       vigente), cómo se prepara la siguiente sin tocar la vigente (el borrador) y lo que quedó
       atrás (las retiradas). -->
  <AppModalShell
    controlled
    :open="true"
    :title="linea?.nombre || 'Línea'"
    :rotulo="linea?.process_name ? `Línea de ${linea.process_name}` : 'Línea'"
    content-class="deasy-dialog-panel--viewport max-w-3xl"
    body-class="flex min-h-0 flex-col"
    footer-class="shrink-0"
    @close="$emit('close')"
  >
    <div class="deasy-inline-tabs shrink-0" role="tablist">
      <button
        v-for="pestana in pestanas"
        :key="pestana.id"
        type="button"
        role="tab"
        class="deasy-inline-tab"
        :class="tab === pestana.id ? 'deasy-inline-tab--active' : ''"
        :aria-selected="tab === pestana.id"
        @click="tab = pestana.id"
      >
        <component :is="pestana.icono" class="h-4 w-4" />
        {{ pestana.rotulo }}<span v-if="pestana.marca" class="ml-1 font-semibold">· {{ pestana.marca }}</span>
      </button>
    </div>

    <AppAlert v-if="error" variant="danger" class="mt-3 shrink-0">{{ error }}</AppAlert>

    <div class="mt-4 min-h-0 flex-1 overflow-y-auto">
      <div v-if="cargando && !linea" class="text-sm text-muted">Cargando…</div>

      <template v-else-if="linea">
        <!-- ── 1 · LA LÍNEA: quién debe y dónde ─────────────────────────────────────────── -->
        <div v-show="tab === 'linea'" class="flex flex-col gap-6">
          <section class="flex flex-col gap-3">
            <p class="deasy-overline m-0">Quién debe y dónde</p>
            <div class="grid gap-3 md:grid-cols-2">
              <label class="deasy-form-label md:col-span-2">
                Nombre de la línea
                <input v-model="nombre" type="text" class="deasy-control" :disabled="!editable" />
              </label>
              <label class="deasy-form-label">
                Quién debe
                <input :value="quien" type="text" class="deasy-control" disabled />
              </label>
              <label class="deasy-form-label">
                Dónde
                <input :value="donde" type="text" class="deasy-control" disabled />
              </label>
            </div>
            <p class="m-0 text-theme-xs text-muted">
              Quién debe y dónde no se cambian: si la obligación pasa a otras manos, se retira esta línea y otra la sucede.
            </p>
          </section>

          <section class="flex flex-col gap-3">
            <p class="deasy-overline m-0">Vigencia y sucesión</p>
            <div class="grid gap-3 md:grid-cols-2">
              <label class="deasy-form-label">
                Obliga desde
                <input :value="fecha(linea.effective_from)" type="text" class="deasy-control" disabled />
              </label>
              <label class="deasy-form-label">
                Obliga hasta
                <input :value="linea.effective_to ? fecha(linea.effective_to) : 'Sin fecha de fin'" type="text" class="deasy-control" disabled />
              </label>
            </div>
            <ul v-if="linea.linea_anterior_id || detalle.sucesoras.length" class="m-0 flex list-none flex-col gap-2 p-0">
              <li v-if="linea.linea_anterior_id" class="flex items-center gap-2 rounded-xl border border-line px-3 py-2.5">
                <span class="shrink-0 text-theme-xs text-muted">Sucede a</span>
                <span class="min-w-0 flex-1 truncate text-sm font-semibold text-strong">{{ linea.linea_anterior_nombre }}</span>
                <span class="hidden shrink-0 text-theme-xs text-muted sm:inline">{{ linea.linea_anterior_proceso }}</span>
                <button type="button" class="deasy-inline-action deasy-inline-action--primary" @click="$emit('abrir-linea', linea.linea_anterior_id)">Abrir</button>
              </li>
              <li v-for="sucesora in detalle.sucesoras" :key="sucesora.id" class="flex items-center gap-2 rounded-xl border border-line px-3 py-2.5">
                <span class="shrink-0 text-theme-xs text-muted">La sucede</span>
                <span class="min-w-0 flex-1 truncate text-sm font-semibold text-strong">{{ sucesora.nombre }}</span>
                <span class="hidden shrink-0 text-theme-xs text-muted sm:inline">{{ sucesora.process_name }}</span>
                <button type="button" class="deasy-inline-action deasy-inline-action--primary" @click="$emit('abrir-linea', sucesora.id)">Abrir</button>
              </li>
            </ul>
            <p v-else class="m-0 text-sm text-muted">No sucede a ninguna línea, y ninguna la sucede.</p>
          </section>
        </div>

        <!-- ── 2 · LA VERSIÓN VIGENTE: qué entrega y en qué periodos ────────────────────── -->
        <div v-show="tab === 'vigente'" class="flex flex-col gap-6">
          <AppEmpty v-if="!partes.vigente" :icon="false">
            Esta línea no tiene una versión vigente{{ retirada ? ": está retirada." : ". Prepárala en «Versión siguiente»." }}
          </AppEmpty>
          <template v-else>
            <LineaVersionResumen :version="partes.vigente" @abrir-entregable="abrirEntregable" />
          </template>
        </div>

        <!-- ── 3 · LA VERSIÓN SIGUIENTE: el borrador, que no toca la vigente ────────────── -->
        <div v-show="tab === 'siguiente'" class="flex flex-col gap-6">
          <template v-if="!partes.borrador">
            <AppEmpty :icon="false">
              <template v-if="retirada">Una línea retirada no admite versiones nuevas.</template>
              <template v-else-if="partes.vigente">
                No hay ninguna versión en preparación. La siguiente nace como copia de la v{{ partes.vigente.definition_version }},
                y la vigente sigue rigiendo hasta que la actives.
              </template>
              <template v-else>Esta línea todavía no tiene ninguna versión. Prepara la primera.</template>
            </AppEmpty>
          </template>

          <template v-else>
            <section class="flex flex-col gap-3">
              <div class="flex items-center justify-between gap-2">
                <p class="deasy-overline m-0">Qué entregará</p>
                <AppTag variant="warning" outlined>Borrador v{{ partes.borrador.definition_version }}</AppTag>
              </div>
              <ul v-if="partes.borrador.vinculos.length" class="m-0 flex list-none flex-col gap-2 p-0">
                <li v-for="vinculo in partes.borrador.vinculos" :key="vinculo.id" class="grid items-center gap-3 rounded-xl border border-line px-3 py-2.5 md:grid-cols-12">
                  <button type="button" class="deasy-inline-action deasy-inline-action--primary min-w-0 truncate text-left md:col-span-5" :title="`Abrir ${vinculo.display_name}`" @click="abrirEntregable(vinculo, partes.borrador)">
                    {{ vinculo.display_name }}
                  </button>
                  <span class="flex items-center gap-2 text-theme-xs text-muted md:col-span-2">
                    v{{ vinculo.storage_version }}
                    <AppTag v-if="vinculo.lifecycle_state !== 'published'" :variant="tonoCicloVida(vinculo.lifecycle_state)" outlined>{{ etiquetaCicloVida(vinculo.lifecycle_state) }}</AppTag>
                  </span>
                  <select
                    class="deasy-control deasy-control--select md:col-span-4"
                    :aria-label="`Modo de ${vinculo.display_name}`"
                    :value="vinculo.item_mode || 'single'"
                    :disabled="!editable || ocupado"
                    @change="cambiarModo(vinculo, $event.target.value)"
                  >
                    <option v-for="modo in MODOS_DE_ENTREGA" :key="modo.value" :value="modo.value">{{ modo.label }} — {{ modo.detalle }}</option>
                  </select>
                  <div class="flex justify-end md:col-span-1">
                    <AppDeleteButton v-if="editable" label="Quitar del borrador" :disabled="ocupado" @click="quitarEntregable(vinculo)" />
                  </div>
                </li>
              </ul>
              <p v-else class="m-0 text-sm text-muted">Todavía no entrega nada.</p>
              <div v-if="editable" ref="zonaDeAgregar" class="grid items-end gap-3 md:grid-cols-12">
                <label class="deasy-form-label md:col-span-9">
                  Agregar una plantilla publicada
                  <AdminLookupField
                    :model-value="''"
                    placeholder="Escribe para buscar una plantilla"
                    :show-search="false"
                    :show-clear="false"
                    :disabled="ocupado"
                    :suggest-provider="buscarPlantillas"
                    @select="agregarEntregable"
                  />
                </label>
                <AppButton class="md:col-span-3" variant="neutral-outline" :disabled="ocupado" @click="$emit('crear-plantilla', { definitionId: partes.borrador.id, lineaId: linea.id })">
                  Crear una plantilla
                </AppButton>
              </div>
            </section>

            <section class="flex flex-col gap-3">
              <p class="deasy-overline m-0">En qué periodos correrá</p>
              <div class="grid gap-2 sm:grid-cols-2 md:grid-cols-3">
                <label v-for="tipo in detalle.tipos_de_periodo" :key="tipo.id" class="deasy-check-menu__item border border-line">
                  <input type="checkbox" :checked="periodoMarcado(tipo)" :disabled="!editable || ocupado" @change="alternarPeriodo(tipo)" />
                  <span>{{ tipo.name }}</span>
                </label>
              </div>
            </section>

            <section class="flex flex-col gap-3">
              <p class="deasy-overline m-0">Para activarla</p>
              <label class="deasy-form-label">
                Nota de la versión
                <input v-model="descripcion" type="text" class="deasy-control" placeholder="Qué cambia en esta versión" :disabled="!editable || ocupado" @change="guardarDescripcion" />
              </label>
              <ul class="m-0 flex list-none flex-wrap gap-2 p-0">
                <li v-for="paso in pasos" :key="paso.clave">
                  <AppTag :variant="tonoActividad(paso.listo)" outlined>{{ paso.texto }}</AppTag>
                </li>
              </ul>
            </section>
          </template>
        </div>

        <!-- ── 4 · LAS VERSIONES ANTERIORES: no son nodos del mapa, se consultan aquí ───── -->
        <div v-show="tab === 'anteriores'" class="flex flex-col gap-3">
          <AppEmpty v-if="!partes.retiradas.length" :icon="false">Esta línea no tiene versiones retiradas.</AppEmpty>
          <ul v-else class="m-0 flex list-none flex-col gap-2 p-0">
            <li v-for="version in partes.retiradas" :key="version.id" class="rounded-xl border border-line px-3 py-2.5">
              <!-- Se despliega con el elemento nativo: abre con ratón y con teclado sin escribir nada. -->
              <details class="group">
                <summary class="flex cursor-pointer list-none items-center gap-2">
                  <IconChevronRight class="h-4 w-4 shrink-0 text-muted transition-transform group-open:rotate-90" />
                  <span class="text-sm font-bold text-strong">v{{ version.definition_version }}</span>
                  <AppTag variant="neutral" outlined>Retirada</AppTag>
                  <span class="ml-auto text-theme-xs text-muted">{{ fecha(version.effective_from) }} → {{ fecha(version.effective_to) }}</span>
                </summary>
                <div class="mt-3 border-t border-line pt-3">
                  <LineaVersionResumen :version="version" @abrir-entregable="abrirEntregable" />
                </div>
              </details>
            </li>
          </ul>
        </div>
      </template>
    </div>

    <template #footer>
      <AppCloseButton label="Cerrar" @click="$emit('close')" />
      <template v-if="editable && linea">
        <AppButton v-if="tab === 'linea'" variant="primary-outline" :disabled="ocupado || !nombreCambiado" @click="guardarNombre">
          {{ ocupado ? "Guardando…" : "Guardar" }}
        </AppButton>
        <AppButton v-else-if="tab === 'vigente' && partes.vigente" variant="primary-outline" @click="$emit('lanzar', { linea, version: partes.vigente })">
          Lanzar
        </AppButton>
        <template v-else-if="tab === 'siguiente' && !retirada">
          <AppButton v-if="!partes.borrador" variant="primary-outline" :disabled="ocupado" @click="prepararSiguiente">
            {{ ocupado ? "Preparando…" : `Preparar la versión ${detalle.siguiente_version}` }}
          </AppButton>
          <template v-else>
            <AppButton variant="danger-outline" :disabled="ocupado" @click="descartarBorrador">Descartar el borrador</AppButton>
            <AppButton variant="primary-outline" :disabled="ocupado || !activable" :title="activable ? '' : 'Le falta un entregable o un tipo de periodo'" @click="confirmando = true">
              Activar la versión {{ partes.borrador.definition_version }}
            </AppButton>
          </template>
        </template>
      </template>
    </template>
  </AppModalShell>

  <!-- Activar es lo único de esta pantalla que cambia lo que rige: se pregunta antes. -->
  <AppModalShell
    v-if="confirmando && partes.borrador"
    controlled
    :open="true"
    :title="`Activar la versión ${partes.borrador.definition_version}`" :imagen="ilustracionDe('advertencia')"
    content-class="max-w-md"
    @close="confirmando = false"
  >
    <p class="m-0 text-sm text-icon">
      <template v-if="partes.vigente">
        La <strong>v{{ partes.borrador.definition_version }}</strong> pasa a regir y la
        <strong>v{{ partes.vigente.definition_version }}</strong> queda retirada. Lo que ya se lanzó con la anterior sigue con ella.
      </template>
      <template v-else>
        La <strong>v{{ partes.borrador.definition_version }}</strong> pasa a ser la versión vigente de esta línea.
      </template>
      Las plantillas que sigan en borrador se publican con ella.
    </p>
    <!-- La misma pieza que enseña la activación desde la tabla: qué entra, qué sale y qué cambia. -->
    <AdminConfigActivationDiff :definition-id="partes.borrador.id" class="mt-3" />
    <template #footer>
      <AppButton variant="danger-outline" :disabled="ocupado" @click="confirmando = false">Cancelar</AppButton>
      <AppButton variant="primary-outline" :disabled="ocupado" @click="activar">{{ ocupado ? "Activando…" : "Activar" }}</AppButton>
    </template>
  </AppModalShell>
</template>

<script setup>
import { ilustracionDe } from "@/shared/components/ilustraciones/index.js";
import { computed, nextTick, ref, watch } from "vue";
import { IconChevronRight, IconFileCheck, IconHistory, IconPencilPlus, IconUserCheck } from "@tabler/icons-vue";
import AppModalShell from "@/shared/components/modals/AppModalShell.vue";
import AppAlert from "@/shared/components/feedback/AppAlert.vue";
import AppEmpty from "@/shared/components/feedback/AppEmpty.vue";
import AppTag from "@/shared/components/data/AppTag.vue";
import AppButton from "@/shared/components/buttons/AppButton.vue";
import AppCloseButton from "@/shared/components/buttons/AppCloseButton.vue";
import AppDeleteButton from "@/shared/components/buttons/AppDeleteButton.vue";
import AdminLookupField from "@/modules/admin/components/forms/AdminLookupField.vue";
import LineaVersionResumen from "./LineaVersionResumen.vue";
import AdminConfigActivationDiff from "@/modules/admin/components/modals/AdminConfigActivationDiff.vue";
import { adminSqlService } from "@/modules/admin/services/AdminSqlService";
import { tonoActividad, tonoCicloVida, etiquetaCicloVida } from "@/shared/utils/estadoTono.js";
import {
  MODOS_DE_ENTREGA,
  fechaDelDia,
  lineaRetirada,
  pasosParaActivar,
  repartirVersiones,
  rotuloDeDonde,
  rotuloDeQuien,
  sePuedeActivar
} from "./lineaDelGrafo.js";

const props = defineProps({
  lineaId: { type: Number, required: true },
  // En qué pestaña se abre: «linea», «vigente», «siguiente» o «anteriores».
  pestanaInicial: { type: String, default: "linea" },
  // Se abrió con el «+» del nodo, para agregar un entregable: prepara el borrador si no lo hay y
  // deja el cursor en el buscador de plantillas.
  agregar: { type: Boolean, default: false },
  editable: { type: Boolean, default: true }
});
// `cambio` avisa al mapa de que hay que volver a leerlo. Lo demás son salidas a otra pantalla: se
// cierra este modal y el padre abre la suya (un modal a la vez).
const emit = defineEmits(["close", "cambio", "notify", "lanzar", "abrir-linea", "abrir-entregable", "crear-plantilla"]);

const tab = ref(props.pestanaInicial);
const detalle = ref({ linea: null, sucesoras: [], versiones: [], tipos_de_periodo: [], siguiente_version: "1.0.0" });
const cargando = ref(false);
const ocupado = ref(false);
const error = ref("");
const nombre = ref("");
const descripcion = ref("");
const confirmando = ref(false);

const linea = computed(() => detalle.value.linea);
const partes = computed(() => repartirVersiones(detalle.value.versiones));
const retirada = computed(() => lineaRetirada(linea.value));
const quien = computed(() => rotuloDeQuien(linea.value));
const donde = computed(() => rotuloDeDonde(linea.value));
const nombreCambiado = computed(() => Boolean(nombre.value.trim()) && nombre.value.trim() !== linea.value?.nombre);
const pasos = computed(() => pasosParaActivar(partes.value.borrador));
const activable = computed(() => sePuedeActivar(partes.value.borrador));

const pestanas = computed(() => [
  { id: "linea", rotulo: "Línea", icono: IconUserCheck, marca: "" },
  { id: "vigente", rotulo: "Versión vigente", icono: IconFileCheck, marca: partes.value.vigente ? `v${partes.value.vigente.definition_version}` : "" },
  { id: "siguiente", rotulo: "Versión siguiente", icono: IconPencilPlus, marca: partes.value.borrador ? `v${partes.value.borrador.definition_version}` : "" },
  { id: "anteriores", rotulo: "Anteriores", icono: IconHistory, marca: partes.value.retiradas.length || "" }
]);

const fecha = fechaDelDia;
const mensajeDe = (e, porDefecto) => e?.response?.data?.message || e?.message || porDefecto;

const cargar = async () => {
  cargando.value = true;
  try {
    const { data } = await adminSqlService.getLineaDetail(props.lineaId);
    detalle.value = data;
    nombre.value = data.linea?.nombre || "";
    descripcion.value = repartirVersiones(data.versiones).borrador?.description || "";
  } catch (e) {
    error.value = mensajeDe(e, "No se pudo cargar la línea.");
  } finally {
    cargando.value = false;
  }
};

// Toda escritura de este modal pasa por aquí: se hace, se vuelve a leer la línea y se avisa al
// mapa. Lo que la base rechace se dice dentro del modal, no detrás de él.
const escribir = async (accion, porDefecto) => {
  if (ocupado.value) return false;
  ocupado.value = true;
  error.value = "";
  try {
    const respuesta = await accion();
    await cargar();
    emit("cambio");
    return respuesta ?? true;
  } catch (e) {
    error.value = mensajeDe(e, porDefecto);
    return false;
  } finally {
    ocupado.value = false;
  }
};

const guardarNombre = () => escribir(
  () => adminSqlService.update("lineas", { id: linea.value.id }, { nombre: nombre.value.trim() }),
  "No se pudo guardar el nombre de la línea."
);

// LA VERSIÓN SIGUIENTE NACE COMO COPIA de la que rige —o, si no rige ninguna, de la más reciente—,
// con sus entregables y sus tipos de periodo. La vigente no se toca: sigue rigiendo.
const prepararSiguiente = () => {
  const base = partes.value.vigente || detalle.value.versiones[0] || null;
  return escribir(
    () => adminSqlService.create("process_definition_versions", {
      linea_id: linea.value.id,
      definition_version: detalle.value.siguiente_version,
      // La nota dice qué cambió en ESTA versión: nace vacía, no copiada de la anterior.
      description: "",
      effective_from: new Date().toISOString().slice(0, 10),
      ...(base ? { source_process_definition_id: base.id } : {})
    }),
    "No se pudo preparar la versión siguiente."
  );
};

const buscarPlantillas = async (texto) => {
  const { data } = await adminSqlService.list("ediciones", { q: texto || "", limit: 12, orderBy: "created_at", order: "desc" });
  const filas = Array.isArray(data) ? data : data?.rows || data?.data || [];
  const yaEstan = new Set((partes.value.borrador?.vinculos || []).map((v) => String(v.template_code)));
  // Sólo lo que se puede entregar: publicada, y que no esté ya en el borrador. Cambiar de edición
  // una plantilla que ya está se hace desde el entregable, no agregándola otra vez.
  return filas
    .filter((fila) => fila.lifecycle_state === "published" && !yaEstan.has(String(fila.template_code)))
    .map((fila) => ({ id: fila.id, label: fila.display_name || fila.template_code, sublabel: `v${fila.storage_version}`, row: fila }));
};

const agregarEntregable = (opcion) => {
  if (!opcion?.id || !partes.value.borrador) return null;
  return escribir(
    () => adminSqlService.create("vinculos", { process_definition_id: partes.value.borrador.id, edicion_id: opcion.id }),
    "No se pudo agregar el entregable."
  );
};
const quitarEntregable = (vinculo) => escribir(
  () => adminSqlService.remove("vinculos", { id: vinculo.id }),
  "No se pudo quitar el entregable."
);
const cambiarModo = (vinculo, modo) => escribir(
  () => adminSqlService.update("vinculos", { id: vinculo.id }, { item_mode: modo }),
  "No se pudo cambiar el modo del entregable."
);

const filaDelPeriodo = (tipo) =>
  (partes.value.borrador?.tipos_de_periodo || []).find((t) => Number(t.term_type_id) === Number(tipo.id)) || null;
const periodoMarcado = (tipo) => Number(filaDelPeriodo(tipo)?.is_active) === 1;
const alternarPeriodo = (tipo) => {
  const fila = filaDelPeriodo(tipo);
  return escribir(
    () => (fila
      ? adminSqlService.remove("process_definition_period_types", { id: fila.id })
      : adminSqlService.create("process_definition_period_types", { process_definition_id: partes.value.borrador.id, term_type_id: tipo.id, is_active: 1 })),
    "No se pudo cambiar el tipo de periodo."
  );
};

const guardarDescripcion = () => {
  const borrador = partes.value.borrador;
  if (!borrador || descripcion.value === (borrador.description || "")) return null;
  return escribir(
    () => adminSqlService.update("process_definition_versions", { id: borrador.id }, { description: descripcion.value }),
    "No se pudo guardar la nota de la versión."
  );
};

const descartarBorrador = () => escribir(
  () => adminSqlService.remove("process_definition_versions", { id: partes.value.borrador.id }),
  "No se pudo descartar el borrador."
);

const activar = async () => {
  const version = partes.value.borrador?.definition_version;
  const hecho = await escribir(
    () => adminSqlService.update("process_definition_versions", { id: partes.value.borrador.id }, { status: "active" }),
    "No se pudo activar la versión."
  );
  confirmando.value = false;
  if (!hecho) return;
  tab.value = "vigente";
  emit("notify", { kind: "success", title: "Versión activada", message: `La versión ${version} ya rige en esta línea.` });
};

// El entregable se abre en su propio modal: éste se cierra y el mapa lo reabre al volver.
const abrirEntregable = (vinculo, version) =>
  emit("abrir-entregable", { vinculo, version, linea: linea.value, pestana: tab.value });

// LLEGAR PARA AGREGAR UN ENTREGABLE. Lo que una línea entrega sólo cambia en su versión siguiente,
// así que agregar empieza por tener borrador: si no lo hay se prepara —se puede descartar— y el
// cursor queda en el buscador de plantillas.
const zonaDeAgregar = ref(null);
const llegarParaAgregar = async () => {
  if (!props.agregar || !props.editable || !linea.value) return;
  tab.value = "siguiente";
  if (!partes.value.borrador) await prepararSiguiente();
  await nextTick();
  zonaDeAgregar.value?.querySelector("input")?.focus();
};

watch(() => props.lineaId, async () => {
  tab.value = props.pestanaInicial;
  error.value = "";
  await cargar();
  await llegarParaAgregar();
}, { immediate: true });
</script>
