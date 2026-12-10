<template>
  <!-- LA LÍNEA, EN UNA SOLA VISTA (2026-12-02). Eran cuatro pestañas —línea, versión vigente,
       versión siguiente y anteriores— y había que saber qué es una «versión» para encontrar
       cualquier cosa. Quien gestiona no piensa «voy a preparar la versión siguiente»: piensa
       «quiero cambiar lo que entrega esta línea». Así que el modal enseña qué entrega hoy, y un
       botón lo vuelve editable. La versión sigue existiendo, como etiqueta y no como navegación:
       lo que se cambia no rige hasta que se activa. -->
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
    <div v-if="cargando && !linea" class="text-sm text-muted">Cargando…</div>

    <template v-else-if="linea">
      <!-- QUIÉN DEBE Y DÓNDE, en una línea. Era una pestaña entera de campos que no se editan. -->
      <div class="flex shrink-0 flex-wrap items-start gap-3">
        <form v-if="renombrando" class="flex min-w-0 flex-1 items-end gap-3" @submit.prevent="guardarNombre">
          <label class="deasy-form-label min-w-0 flex-1">
            Nombre de la línea
            <input ref="campoDelNombre" v-model="nombre" type="text" class="deasy-control" :disabled="ocupado" />
          </label>
          <AppButton variant="neutral-outline" :disabled="ocupado" @click="dejarDeRenombrar">Cancelar</AppButton>
          <AppButton type="submit" variant="primary-outline" :disabled="ocupado || !nombreCambiado">Guardar</AppButton>
        </form>
        <template v-else>
          <div class="min-w-0 flex-1" title="Quién debe y dónde no se cambian: si la obligación pasa a otras manos, se retira esta línea y otra la sucede.">
            <p class="m-0 text-sm font-semibold text-strong">{{ quien }} · {{ donde }}</p>
            <p class="m-0 mt-0.5 text-theme-xs text-muted">
              Obliga desde el {{ fecha(linea.effective_from) }}<template v-if="linea.effective_to"> hasta el {{ fecha(linea.effective_to) }}</template>
              <template v-if="linea.linea_anterior_id">
                · sucede a
                <button type="button" class="deasy-inline-action deasy-inline-action--primary" @click="$emit('abrir-linea', linea.linea_anterior_id)">{{ linea.linea_anterior_nombre }}</button>
              </template>
              <template v-for="sucesora in detalle.sucesoras" :key="sucesora.id">
                · la sucede
                <button type="button" class="deasy-inline-action deasy-inline-action--primary" @click="$emit('abrir-linea', sucesora.id)">{{ sucesora.nombre }}</button>
              </template>
            </p>
          </div>
          <AppTag v-if="retirada" variant="warning" outlined>Retirada</AppTag>
          <AppTag v-else-if="partes.vigente && modo === 'ver'" variant="success" outlined :title="`Versión ${partes.vigente.version}, la que rige`">v{{ partes.vigente.version }}</AppTag>
          <button v-if="editable" type="button" class="deasy-inline-action deasy-inline-action--primary" @click="renombrar">Renombrar</button>
          <button v-if="editable && !retirada && detalle.retiro" type="button" class="deasy-inline-action deasy-inline-action--danger" :disabled="ocupado" @click="abrirRetiro">Retirar línea</button>
        </template>
      </div>

      <!-- DOS PESTAÑAS, y no más: lo que la línea entrega —que es a lo que se viene— y su
           historial, que casi nunca se consulta y por eso no va mezclado con lo primero. -->
      <div class="deasy-inline-tabs mt-3 shrink-0" role="tablist">
        <button
          v-for="opcion in pestanas"
          :key="opcion.id"
          type="button"
          role="tab"
          class="deasy-inline-tab"
          :class="pestana === opcion.id ? 'deasy-inline-tab--active' : ''"
          :aria-selected="pestana === opcion.id"
          @click="pestana = opcion.id"
        >
          <component :is="opcion.icono" class="h-4 w-4" />
          {{ opcion.rotulo }}<span v-if="opcion.marca" class="ml-1 font-semibold">· {{ opcion.marca }}</span>
        </button>
      </div>

      <AppAlert v-if="error" variant="danger" class="mt-3 shrink-0">{{ error }}</AppAlert>

      <!-- LA FRANJA: dice en cuál de los dos estados está el modal, que es lo único que hay que saber. -->
      <AppAlert v-if="pestana === 'entrega' && modo === 'cambiar' && partes.borrador" variant="warning" class="mt-3 shrink-0">
        Estás preparando la <strong>v{{ partes.borrador.version }}</strong>.
        <template v-if="partes.vigente">Lo que rige hoy (v{{ partes.vigente.version }}) no cambia hasta que la actives.</template>
        <template v-else>La línea no entrega nada hasta que la actives.</template>
      </AppAlert>
      <AppAlert v-else-if="pestana === 'entrega' && partes.borrador" variant="warning" class="mt-3 shrink-0">
        Hay cambios en preparación (v{{ partes.borrador.version }}) que todavía no rigen.
        <button v-if="editable" type="button" class="deasy-inline-action deasy-inline-action--primary" @click="modo = 'cambiar'">Seguir con ellos</button>
      </AppAlert>

      <div class="mt-4 min-h-0 flex-1 overflow-y-auto">
        <!-- ── EL HISTORIAL: las versiones que ya no rigen, cada una con lo que entregaba ── -->
        <div v-if="pestana === 'historial'">
          <AppEmpty v-if="!partes.retiradas.length" :icon="false">Esta línea no tiene versiones anteriores.</AppEmpty>
          <ul v-else class="m-0 flex list-none flex-col gap-2 p-0">
            <li v-for="version in partes.retiradas" :key="version.id" class="px-2 py-2">
              <!-- Se despliega con el elemento nativo: abre con ratón y con teclado sin escribir nada. -->
              <details class="group">
                <summary class="flex cursor-pointer list-none items-center gap-2">
                  <IconChevronRight class="h-4 w-4 shrink-0 text-muted transition-transform group-open:rotate-90" />
                  <span class="text-sm font-bold text-strong">v{{ version.version }}</span>
                  <AppTag variant="neutral" outlined>Retirada</AppTag>
                  <span class="ml-auto text-theme-xs text-muted">{{ fecha(version.effective_from) }} → {{ fecha(version.effective_to) }}</span>
                </summary>
                <div class="mt-3 border-t border-line pt-3">
                  <LineaVersionResumen :version="version" :permanente="procesoPermanente" @abrir-entregable="abrirEntregable" />
                </div>
              </details>
            </li>
          </ul>
        </div>

        <!-- ── LO QUE ENTREGA HOY ───────────────────────────────────────────────────────── -->
        <div v-else-if="modo === 'ver'" class="flex flex-col gap-6">
          <LineaVersionResumen v-if="partes.vigente" :version="partes.vigente" :permanente="procesoPermanente" @abrir-entregable="abrirEntregable" />
          <AppEmpty v-else :icon="false">
            <template v-if="retirada">Esta línea está retirada y ya no entrega nada.</template>
            <template v-else>Esta línea todavía no entrega nada: nadie recibe una tarea por ella.</template>
          </AppEmpty>
        </div>

        <!-- ── LO QUE ENTREGARÁ: el borrador, que no toca lo que rige ───────────────────── -->
        <div v-else-if="partes.borrador" class="flex flex-col gap-6">
          <section class="flex flex-col gap-2">
            <p class="deasy-overline m-0">Qué entregará</p>
            <!-- La misma fila que al ver, con el modo y el quitar a la derecha. -->
            <ul v-if="partes.borrador.vinculos.length" class="m-0 flex list-none flex-col p-0">
              <li v-for="vinculo in partes.borrador.vinculos" :key="vinculo.id" class="deasy-fila-imagen px-2 py-2">
                <component :is="ilustracionDe('plantillas')" class="deasy-fila-imagen__imagen" aria-hidden="true" />
                <button type="button" class="deasy-fila-imagen__texto text-left" :title="`Abrir ${vinculo.display_name}`" @click="abrirEntregable(vinculo, partes.borrador)">
                  <span class="deasy-fila-imagen__nombre">{{ vinculo.display_name }}</span>
                  <span class="deasy-fila-imagen__detalle">{{ detalleDelEntregable(vinculo, { conModo: false }) }}</span>
                </button>
                <select
                  class="deasy-control deasy-control--select w-28 shrink-0"
                  :aria-label="`Emisión de ${vinculo.display_name}`"
                  title="Emisión"
                  :value="emisionDe(vinculo)"
                  :disabled="!editable || ocupado"
                  @change="cambiarEjes(vinculo, { emision: $event.target.value })"
                >
                  <option v-for="opcion in emisiones" :key="opcion.value" :value="opcion.value" :disabled="opcion.disabled">{{ opcion.label }}</option>
                </select>
                <select
                  class="deasy-control deasy-control--select w-28 shrink-0"
                  :aria-label="`Recorrido de ${vinculo.display_name}`"
                  title="Recorrido"
                  :value="recorridoDe(vinculo)"
                  :disabled="!editable || ocupado"
                  @change="cambiarEjes(vinculo, { recorrido: $event.target.value })"
                >
                  <option v-for="opcion in recorridos" :key="opcion.value" :value="opcion.value" :disabled="opcion.disabled">{{ opcion.label }}</option>
                </select>
                <AppBotonImagen v-if="editable" :imagen="ilustracionDe('eliminar')" :label="`Quitar ${vinculo.display_name}`" tono="peligro" :disabled="ocupado" @click="quitarEntregable(vinculo)" />
              </li>
            </ul>
            <p v-else class="m-0 text-sm text-muted">Todavía no entrega nada.</p>
            <p v-if="partes.borrador.vinculos.length" class="m-0 px-2 text-theme-xs text-muted">{{ motivoDeLosEjes(procesoPermanente) }}</p>
            <div v-if="editable" ref="zonaDeAgregar" class="mt-1 px-2">
              <AdminLookupField
                :model-value="''"
                placeholder="Agregar una plantilla: escribe para buscarla"
                aria-label="Agregar una plantilla publicada"
                :show-search="false"
                :show-clear="false"
                :disabled="ocupado"
                :suggest-provider="buscarPlantillas"
                @select="agregarEntregable"
              />
              <p class="m-0 mt-1 text-theme-xs text-muted">
                ¿No existe todavía?
                <button type="button" class="deasy-inline-action deasy-inline-action--primary" :disabled="ocupado" @click="$emit('crear-plantilla', { definitionId: partes.borrador.id, lineaId: linea.id })">Crear una plantilla</button>
              </p>
            </div>
          </section>

          <section class="flex flex-col gap-2">
            <p class="deasy-overline m-0">Cuándo</p>
            <!-- Lo permanente no corre por periodos (D-58): lo declara el proceso al crearse. -->
            <p v-if="procesoPermanente" class="m-0 text-sm text-muted">Proceso permanente: sin periodo, siempre disponible.</p>
            <div v-else class="flex flex-wrap gap-x-4 gap-y-2">
              <label v-for="tipo in detalle.tipos_de_periodo" :key="tipo.id" class="deasy-check-menu__item">
                <input type="checkbox" :checked="periodoMarcado(tipo)" :disabled="!editable || ocupado" @change="alternarPeriodo(tipo)" />
                <span>{{ tipo.name }}</span>
              </label>
            </div>
          </section>

          <label class="deasy-form-label">
            Nota <span class="font-normal text-muted">(opcional)</span>
            <input v-model="descripcion" type="text" class="deasy-control" placeholder="Qué cambia con esto" :disabled="!editable || ocupado" @change="guardarDescripcion" />
          </label>
        </div>
      </div>
    </template>

    <template #footer>
      <AppCloseButton v-if="pestana === 'historial'" label="Cerrar" @click="$emit('close')" />
      <template v-else-if="modo === 'cambiar' && partes.borrador">
        <AppButton variant="neutral-outline" :disabled="ocupado" title="Lo que llevas se conserva" @click="modo = 'ver'">Volver</AppButton>
        <AppButton v-if="editable" variant="danger-outline" :disabled="ocupado" @click="descartarBorrador">Descartar los cambios</AppButton>
        <AppButton v-if="editable" variant="primary-outline" :disabled="ocupado || !activable" :title="activable ? '' : 'Le falta un entregable o un tipo de periodo'" @click="confirmando = true">
          Activar
        </AppButton>
      </template>
      <template v-else>
        <AppCloseButton label="Cerrar" @click="$emit('close')" />
        <template v-if="editable && linea && !retirada">
          <AppButton v-if="partes.vigente" variant="neutral-outline" @click="$emit('lanzar', { linea, version: partes.vigente })">Lanzar</AppButton>
          <AppButton variant="primary-outline" :disabled="ocupado" @click="cambiarLoQueEntrega">
            {{ ocupado ? "Preparando…" : (partes.vigente || partes.borrador ? "Cambiar lo que entrega" : "Definir lo que entrega") }}
          </AppButton>
        </template>
      </template>
    </template>
  </AppModalShell>

  <!-- Activar es lo único de esta pantalla que cambia lo que rige: se pregunta antes. -->
  <AppModalShell
    v-if="confirmando && partes.borrador"
    controlled
    :open="true"
    :title="`Activar la versión ${partes.borrador.version}`" :imagen="ilustracionDe('advertencia')"
    content-class="max-w-md"
    @close="confirmando = false"
  >
    <p class="m-0 text-sm text-icon">
      <template v-if="partes.vigente">
        La <strong>v{{ partes.borrador.version }}</strong> pasa a regir y la
        <strong>v{{ partes.vigente.version }}</strong> queda retirada. Lo que ya se lanzó con la anterior sigue con ella.
      </template>
      <template v-else>
        La <strong>v{{ partes.borrador.version }}</strong> pasa a ser la versión vigente de esta línea.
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

  <!-- Retirar la línea: otro modal encima, en pasos. -->
  <LineaRetirarModal
    v-if="retirando && linea && detalle.retiro"
    :linea="linea"
    :vigente="partes.vigente"
    :borrador="partes.borrador"
    :retiro="detalle.retiro"
    :ocupado="ocupado"
    :error="errorDelRetiro"
    @close="retirando = false"
    @retirar="retirarLinea"
  />
</template>

<script setup>
import { resolveApiErrorMessage } from "@/shared/utils/apiError.js";
import { ilustracionDe } from "@/shared/components/ilustraciones/index.js";
import { computed, nextTick, ref, watch } from "vue";
import { IconChevronRight, IconFileCheck, IconHistory } from "@tabler/icons-vue";
import AppModalShell from "@/shared/components/modals/AppModalShell.vue";
import AppAlert from "@/shared/components/feedback/AppAlert.vue";
import AppEmpty from "@/shared/components/feedback/AppEmpty.vue";
import AppTag from "@/shared/components/data/AppTag.vue";
import AppButton from "@/shared/components/buttons/AppButton.vue";
import AppCloseButton from "@/shared/components/buttons/AppCloseButton.vue";
import AppBotonImagen from "@/shared/components/buttons/AppBotonImagen.vue";
import AdminLookupField from "@/modules/admin/components/forms/AdminLookupField.vue";
import LineaVersionResumen from "./LineaVersionResumen.vue";
import LineaRetirarModal from "./LineaRetirarModal.vue";
import AdminConfigActivationDiff from "@/modules/admin/components/modals/AdminConfigActivationDiff.vue";
import { adminSqlService } from "@/modules/admin/services/AdminSqlService";
import {
  motivoDeLosEjes,
  recorridosPara,
  emisionDe,
  emisionInicial,
  emisionesPara,
  esProcesoPermanente,
  recorridoDe
} from "@/modules/admin/services/ejesDelVinculo";
import {
  detalleDelEntregable,
  fechaDelDia,
  lineaRetirada,
  repartirVersiones,
  rotuloDeDonde,
  rotuloDeQuien,
  sePuedeActivar
} from "./lineaDelGrafo.js";

const props = defineProps({
  lineaId: { type: Number, required: true },
  // Con «siguiente» se abre ya en los cambios en preparación, si los hay. Los demás valores abren lo
  // que la línea entrega hoy. El nombre viene de cuando el modal tenía pestañas.
  pestanaInicial: { type: String, default: "linea" },
  // Se abrió con el «+» del nodo, para agregar un entregable: prepara el borrador si no lo hay y
  // deja el cursor en el buscador de plantillas.
  agregar: { type: Boolean, default: false },
  editable: { type: Boolean, default: true }
});
// `cambio` avisa al mapa de que hay que volver a leerlo. Lo demás son salidas a otra pantalla: se
// cierra este modal y el padre abre la suya (un modal a la vez).
const emit = defineEmits(["close", "cambio", "notify", "lanzar", "abrir-linea", "abrir-entregable", "crear-plantilla"]);

// Los dos estados del modal: «ver» lo que entrega hoy o «cambiar» lo que entregará.
const modo = ref("ver");
const renombrando = ref(false);
const pestana = ref("entrega");
const campoDelNombre = ref(null);
const detalle = ref({ linea: null, sucesoras: [], versiones: [], tipos_de_periodo: [], siguiente_version: "1.0.0" });
const cargando = ref(false);
const ocupado = ref(false);
const error = ref("");
const nombre = ref("");
const descripcion = ref("");
const confirmando = ref(false);
const retirando = ref(false);
const errorDelRetiro = ref("");

const linea = computed(() => detalle.value.linea);
const partes = computed(() => repartirVersiones(detalle.value.versiones));
// Con su versión vigente: el último día de un retiro puesto a futuro la línea todavía obliga.
const retirada = computed(() => lineaRetirada({ ...linea.value, vigente: partes.value.vigente }));
const quien = computed(() => rotuloDeQuien(linea.value));
const donde = computed(() => rotuloDeDonde(linea.value));
const nombreCambiado = computed(() => Boolean(nombre.value.trim()) && nombre.value.trim() !== linea.value?.nombre);
// En un proceso permanente «Única» sale deshabilitada y lo que se agrega nace múltiple (F36.P8.T7), y
// no se le pide tipo de periodo. Lo dice el servidor en la línea, con lo que el proceso declara (D-58).
const procesoPermanente = computed(() => esProcesoPermanente(linea.value));
const activable = computed(() => sePuedeActivar(partes.value.borrador, { permanente: procesoPermanente.value }));
const emisiones = computed(() => emisionesPara(procesoPermanente.value));
const recorridos = computed(() => recorridosPara(procesoPermanente.value));

const pestanas = computed(() => [
  { id: "entrega", rotulo: "Qué entrega", icono: IconFileCheck, marca: "" },
  { id: "historial", rotulo: "Historial", icono: IconHistory, marca: partes.value.retiradas.length || "" }
]);

const fecha = fechaDelDia;
const mensajeDe = (e, porDefecto) => resolveApiErrorMessage(e, porDefecto);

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

// RETIRAR LA LÍNEA. El rechazo se dice en el modal de encima, que es el que está a la vista; el
// de la línea queda detrás y su aviso no se vería.
const abrirRetiro = () => {
  errorDelRetiro.value = "";
  retirando.value = true;
};
const retirarLinea = async (hasta) => {
  errorDelRetiro.value = "";
  const hecho = await escribir(() => adminSqlService.retirarLinea(props.lineaId, hasta), "No se pudo retirar la línea.");
  if (!hecho) {
    errorDelRetiro.value = error.value;
    error.value = "";
    return;
  }
  retirando.value = false;
  modo.value = "ver";
  // Con un día futuro la línea no queda retirada al pulsar: sigue rigiendo hasta ese día.
  const titulo = retirada.value ? "Línea retirada" : "Línea con fecha de retiro";
  emit("notify", { kind: "success", title: titulo, message: `«${linea.value?.nombre}» obliga hasta el ${fecha(hasta)}.` });
};

const renombrar = async () => {
  renombrando.value = true;
  await nextTick();
  campoDelNombre.value?.focus();
};
const dejarDeRenombrar = () => {
  renombrando.value = false;
  nombre.value = linea.value?.nombre || "";
};
const guardarNombre = async () => {
  if (!nombreCambiado.value) return;
  const hecho = await escribir(
    () => adminSqlService.update("lineas", { id: linea.value.id }, { nombre: nombre.value.trim() }),
    "No se pudo guardar el nombre de la línea."
  );
  if (hecho) renombrando.value = false;
};

// LA VERSIÓN SIGUIENTE NACE COMO COPIA de la que rige —o, si no rige ninguna, de la más reciente—,
// con sus entregables y sus tipos de periodo. La vigente no se toca: sigue rigiendo.
const prepararSiguiente = () => {
  const base = partes.value.vigente || detalle.value.versiones[0] || null;
  return escribir(
    () => adminSqlService.create("ediciones_de_proceso", {
      linea_id: linea.value.id,
      version: detalle.value.siguiente_version,
      // La nota dice qué cambió en ESTA versión: nace vacía, no copiada de la anterior.
      description: "",
      // Sin fecha: la pone la base al nacer y la vuelve a poner al activar (F25.P9.T21).
      ...(base ? { source_edicion_de_proceso_id: base.id } : {})
    }),
    "No se pudo preparar la versión siguiente."
  );
};

const buscarPlantillas = async (texto) => {
  const { data } = await adminSqlService.list("ediciones_de_formato", { q: texto || "", limit: 12, orderBy: "created_at", order: "desc" });
  const filas = Array.isArray(data) ? data : data?.rows || data?.data || [];
  const yaEstan = new Set((partes.value.borrador?.vinculos || []).map((v) => String(v.template_code)));
  // Sólo lo que se puede entregar: publicada, y que no esté ya en el borrador. Cambiar de edición
  // una plantilla que ya está se hace desde el entregable, no agregándola otra vez.
  return filas
    .filter((fila) => fila.lifecycle_state === "published" && !yaEstan.has(String(fila.template_code)))
    .map((fila) => ({ id: fila.id, label: fila.display_name || fila.template_code, sublabel: `v${fila.version}`, row: fila }));
};

const agregarEntregable = (opcion) => {
  if (!opcion?.id || !partes.value.borrador) return null;
  return escribir(
    () => adminSqlService.create("vinculos", {
      edicion_de_proceso_id: partes.value.borrador.id,
      edicion_id: opcion.id,
      emision: emisionInicial(procesoPermanente.value)
    }),
    "No se pudo agregar el entregable."
  );
};
const quitarEntregable = (vinculo) => escribir(
  () => adminSqlService.remove("vinculos", { id: vinculo.id }),
  "No se pudo quitar el entregable."
);
// `ejes` trae sólo el que cambió (emisión o recorrido, D-54); el otro no se toca.
const cambiarEjes = (vinculo, ejes) => escribir(
  () => adminSqlService.update("vinculos", { id: vinculo.id }, ejes),
  "No se pudo cambiar el entregable."
);

const filaDelPeriodo = (tipo) =>
  (partes.value.borrador?.tipos_de_periodo || []).find((t) => Number(t.term_type_id) === Number(tipo.id)) || null;
const periodoMarcado = (tipo) => Number(filaDelPeriodo(tipo)?.is_active) === 1;
const alternarPeriodo = (tipo) => {
  const fila = filaDelPeriodo(tipo);
  return escribir(
    () => (fila
      ? adminSqlService.remove("periodos_de_edicion", { id: fila.id })
      : adminSqlService.create("periodos_de_edicion", { edicion_de_proceso_id: partes.value.borrador.id, term_type_id: tipo.id, is_active: 1 })),
    "No se pudo cambiar el tipo de periodo."
  );
};

const guardarDescripcion = () => {
  const borrador = partes.value.borrador;
  if (!borrador || descripcion.value === (borrador.description || "")) return null;
  return escribir(
    () => adminSqlService.update("ediciones_de_proceso", { id: borrador.id }, { description: descripcion.value }),
    "No se pudo guardar la nota de la versión."
  );
};

// «CAMBIAR LO QUE ENTREGA»: lo que una línea entrega sólo cambia en su versión siguiente. Si ya
// hay cambios en preparación se sigue con ellos; si no, se preparan —copia de lo que rige—.
const cambiarLoQueEntrega = async () => {
  pestana.value = "entrega";
  if (!partes.value.borrador && !(await prepararSiguiente())) return;
  modo.value = "cambiar";
};

const descartarBorrador = async () => {
  const hecho = await escribir(
    () => adminSqlService.remove("ediciones_de_proceso", { id: partes.value.borrador.id }),
    "No se pudo descartar el borrador."
  );
  if (hecho) modo.value = "ver";
};

const activar = async () => {
  const version = partes.value.borrador?.version;
  const hecho = await escribir(
    () => adminSqlService.update("ediciones_de_proceso", { id: partes.value.borrador.id }, { status: "active" }),
    "No se pudo activar la versión."
  );
  confirmando.value = false;
  if (!hecho) return;
  modo.value = "ver";
  emit("notify", { kind: "success", title: "Versión activada", message: `La versión ${version} ya rige en esta línea.` });
};

// El entregable se abre en su propio modal: éste se cierra y el mapa lo reabre al volver.
const abrirEntregable = (vinculo, version) =>
  emit("abrir-entregable", { vinculo, version, linea: linea.value, pestana: modo.value === "cambiar" ? "siguiente" : "vigente" });

// LLEGAR PARA AGREGAR UN ENTREGABLE. Lo que una línea entrega sólo cambia en su versión siguiente,
// así que agregar empieza por tener borrador: si no lo hay se prepara —se puede descartar— y el
// cursor queda en el buscador de plantillas.
const zonaDeAgregar = ref(null);
const llegarParaAgregar = async () => {
  if (!props.agregar || !props.editable || !linea.value) return;
  await cambiarLoQueEntrega();
  await nextTick();
  zonaDeAgregar.value?.querySelector("input")?.focus();
};

watch(() => props.lineaId, async () => {
  modo.value = "ver";
  pestana.value = props.pestanaInicial === "anteriores" ? "historial" : "entrega";
  renombrando.value = false;
  error.value = "";
  await cargar();
  if (props.pestanaInicial === "siguiente" && partes.value.borrador) modo.value = "cambiar";
  await llegarParaAgregar();
}, { immediate: true });
</script>
