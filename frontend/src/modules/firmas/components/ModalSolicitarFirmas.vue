<template>
  <!-- SOLICITAR FIRMAS (rediseño, 2026-12-02, receta de certificados de `deasy-ilustraciones` §6).
       Antes era `FirmarPdf` en modo solicitud dentro de un modal: barra con «Eliminar» y «Enviar»,
       los campos sólo visibles en otros dos modales («Campos de firma», «Eliminar campos») y el
       firmante elegido en un modal encima del modal. Ahora son dos zonas: el documento, donde se
       pulsa para poner una firma, y la columna de firmantes, que es a la vez la lista y el buscador.

       ENVIAR ESTÁ DESHABILITADO A PROPÓSITO: el backend aún no recibe solicitudes de firma sobre un
       PDF suelto (las que existen nacen de un paso de proceso). Antes el botón estaba activo y sólo
       escribía en la consola. El dueño confirmó el 2026-12-02 que el envío se hará, pero no ahora. -->
  <AppModalShell
    controlled
    :open="open"
    :labelled-by="`${uid}-titulo`"
    :imagen="ilustracionDe('solicitar-firmas')"
    rotulo="Solicitar firmas"
    size="xl"
    dialog-class="max-w-[108rem]"
    content-class="flex max-h-[calc(100vh-4rem)] flex-col"
    body-class="flex-1 min-h-0 overflow-y-auto p-0"
    @close="cerrar"
  >
    <template #title>
      <span class="block truncate" :title="archivo?.name">{{ archivo?.name || "Solicitar firmas" }}</span>
    </template>

    <div class="grid min-h-0 grid-cols-1 gap-4 p-4 xl:grid-cols-[minmax(0,1fr)_24rem]">
      <section class="deasy-card flex min-h-[60vh] flex-col overflow-hidden" aria-label="Documento">
        <div class="grow overflow-auto bg-surface p-4 custom-scrollbar">
          <div ref="contenedor" class="flex w-full justify-center">
            <div
              ref="visor"
              class="relative cursor-crosshair border border-line-strong bg-white"
              @click="colocar"
              @mousemove="alMover"
              @mouseleave="alSalir"
            >
              <canvas ref="lienzo" class="block h-auto w-full"></canvas>

              <SignatureBox
                v-if="punteroDentro && !sobreUnCampo && !campoEnEleccion"
                is-preview
                :left="parseFloat(vistaPrevia.left)"
                :top="parseFloat(vistaPrevia.top)"
                :width="parseFloat(vistaPrevia.width)"
                :height="parseFloat(vistaPrevia.height)"
                label="Nueva firma"
              />

              <SignatureBox
                v-for="campo in camposDeLaPagina"
                :key="campo.id"
                :data-field-id="campo.id"
                :field="campo"
                :is-active="campo.id === campoElegido"
                :pdf-scale="escalaPdf"
                :display-scale="escalaPantalla"
                :page-height-pdf="altoPaginaPdf"
                :page-width-pdf="anchoPaginaPdf"
                :label="campo.firmante ? nombreDe(campo.firmante) : '¿Quién firma?'"
                @select="campoElegido = campo.id"
                @delete="quitar(campo.id)"
                @update:position="moverCampo"
                @drag-start="arrastrando = true"
                @drag-end="soltarArrastre"
                @hover-enter="sobreUnCampo = true"
                @hover-leave="sobreUnCampo = false"
              >
                <template #actions>
                  <button
                    type="button"
                    class="deasy-pdf-action"
                    title="Cambiar quién firma aquí"
                    aria-label="Cambiar quién firma aquí"
                    @click.stop="elegirFirmantePara(campo.id)"
                  >
                    <IconUserEdit class="h-3.5 w-3.5" />
                  </button>
                </template>
              </SignatureBox>
            </div>
          </div>
        </div>

        <div v-if="totalPaginas > 1" class="flex justify-center border-t border-line px-4 py-3">
          <AppCounterNavigator
            label="Página"
            editable
            v-model="paginaEscrita"
            :min="1"
            :current="paginaActual"
            :total="totalPaginas"
            :previous-disabled="!puedeRetroceder"
            :next-disabled="!puedeAvanzar"
            previous-title="Página anterior"
            next-title="Página siguiente"
            @previous="paginaAnterior"
            @next="paginaSiguiente"
            @submit="irAPagina()"
          />
        </div>
      </section>

      <aside class="deasy-card flex flex-col gap-4 p-4" aria-label="Firmantes">
        <AppAlert v-if="error">{{ error }}</AppAlert>

        <!-- Recién puesta una firma, o al pulsar «Cambiar quién firma aquí»: el buscador ocupa la
             columna. Cancelar una firma recién puesta la quita: sin firmante no sirve. -->
        <template v-if="campoEnEleccion">
          <h6 class="deasy-title deasy-title--block m-0">
            {{ campoEnEleccion.nombre }} · página {{ campoEnEleccion.page }}
          </h6>
          <BuscadorDeFirmantes
            :key="campoEnEleccion.id"
            :rotulo="campoEnEleccion.firmante ? 'Cambiar quién firma aquí' : '¿Quién firma aquí?'"
            @elegir="asignar"
          />
          <AppButton variant="neutral-outline" @click="cancelarEleccion">
            {{ campoEnEleccion.firmante ? "Dejar a " + nombreDe(campoEnEleccion.firmante) : "Quitar esta firma" }}
          </AppButton>
        </template>

        <template v-else>
          <h6 class="deasy-title deasy-title--block m-0">Firmantes ({{ campos.length }})</h6>
          <AppEmpty v-if="!campos.length" :imagen="ilustracionDe('personas')" title="Nadie firma todavía">
            Haz clic en el documento donde debe firmar alguien.
          </AppEmpty>
          <template v-else>
            <ul class="deasy-card m-0 list-none divide-y divide-line p-0">
              <li
                v-for="campo in campos"
                :key="campo.id"
                class="px-3 py-2"
                :class="{ 'deasy-elegible--activa': campo.id === campoElegido }"
              >
                <div class="deasy-fila-imagen">
                  <component :is="ilustracionDe('personas')" class="deasy-fila-imagen__imagen" aria-hidden="true" />
                  <div class="deasy-fila-imagen__texto">
                    <span class="deasy-fila-imagen__nombre" :title="nombreDe(campo.firmante)">{{ nombreDe(campo.firmante) }}</span>
                    <span class="deasy-fila-imagen__detalle">Página {{ campo.page }} · {{ campo.firmante?.email }}</span>
                  </div>
                  <div class="deasy-fila-imagen__acciones">
                    <AppBotonImagen
                      :imagen="ilustracionDe('ver-en-documento')"
                      :label="`Ver dónde firma ${nombreDe(campo.firmante)}`"
                      @click="verEnDocumento(campo)"
                    />
                    <AppBotonImagen
                      :imagen="ilustracionDe('eliminar')"
                      tono="peligro"
                      :label="`Quitar la firma de ${nombreDe(campo.firmante)}`"
                      @click="quitar(campo.id)"
                    />
                  </div>
                </div>
              </li>
            </ul>
            <p class="m-0 text-xs text-muted">Haz clic en el documento para pedir otra firma.</p>
          </template>
        </template>
      </aside>
    </div>

    <template #footer>
      <p class="m-0 mr-auto text-xs text-muted">Enviar los turnos de firma llegará en una próxima versión.</p>
      <AppButton variant="neutral-outline" @click="cerrar">Cancelar</AppButton>
      <AppButton variant="primary-outline" disabled title="Aún no se pueden enviar los turnos de firma">
        Enviar turnos{{ conFirmante.length ? ` (${conFirmante.length})` : "" }}
      </AppButton>
    </template>
  </AppModalShell>
</template>

<script setup>
/* EL MODAL DE SOLICITAR FIRMAS. Lo abre `HomeSignatureEntry` con el PDF que se soltó en la tarjeta
 * «Solicitar firmas». Un campo es { id, nombre, page, x1, y1, x2, y2, firmante }, con las
 * coordenadas en puntos del PDF (origen abajo a la izquierda), la misma forma que los campos del
 * firmador: cuando exista el envío, viajarán tal cual. */
import { computed, nextTick, ref, useId, watch } from "vue";
import { IconUserEdit } from "@tabler/icons-vue";
import AppModalShell from "@/shared/components/modals/AppModalShell.vue";
import AppAlert from "@/shared/components/feedback/AppAlert.vue";
import AppEmpty from "@/shared/components/feedback/AppEmpty.vue";
import AppButton from "@/shared/components/buttons/AppButton.vue";
import AppBotonImagen from "@/shared/components/buttons/AppBotonImagen.vue";
import AppCounterNavigator from "@/shared/components/widgets/AppCounterNavigator.vue";
import { ilustracionDe } from "@/shared/components/ilustraciones/index.js";
import SignatureBox from "@/modules/firmas/components/SignatureBox.vue";
import BuscadorDeFirmantes from "@/modules/firmas/components/BuscadorDeFirmantes.vue";
import { useVisorPdf } from "@/modules/firmas/composables/useVisorPdf.js";

const props = defineProps({
  open: { type: Boolean, default: false },
  archivo: { type: [File, Blob], default: null }
});

const emit = defineEmits(["close"]);

const uid = useId();
const contenedor = ref(null);
const visor = ref(null);
const lienzo = ref(null);
const {
  paginaActual, paginaEscrita, totalPaginas, altoPaginaPdf, anchoPaginaPdf, escalaPdf, escalaPantalla,
  error: errorDelVisor, puedeRetroceder, puedeAvanzar, cargar, vaciar, pintarPagina, paginaAnterior,
  paginaSiguiente, irAPagina, vistaPrevia, punteroDentro, alMover, alSalir, seleccionEn
} = useVisorPdf({ contenedor, visor, lienzo });

const campos = ref([]);
const campoElegido = ref(null);
const eligiendoPara = ref(null);
const sobreUnCampo = ref(false);
/* Al soltar una caja arrastrada fuera de ella, el `click` cae en el visor (el antepasado común de
   donde se pulsó y donde se soltó) y pondría una firma nueva. Se ignora ese clic. */
const arrastrando = ref(false);
const errorDeCarga = ref("");
let secuencia = 0;

const error = computed(() => errorDeCarga.value || errorDelVisor.value);
const camposDeLaPagina = computed(() => campos.value.filter((campo) => campo.page === paginaActual.value));
const conFirmante = computed(() => campos.value.filter((campo) => campo.firmante));
const campoEnEleccion = computed(() => campos.value.find((campo) => campo.id === eligiendoPara.value) || null);

const nombreDe = (persona) => `${persona?.first_name || ""} ${persona?.last_name || ""}`.trim() || persona?.email || "";

const reiniciar = () => {
  campos.value = [];
  campoElegido.value = null;
  eligiendoPara.value = null;
  sobreUnCampo.value = false;
  errorDeCarga.value = "";
  secuencia = 0;
};

watch(
  () => [props.open, props.archivo],
  async ([abierto, archivo]) => {
    reiniciar();
    if (!abierto || !archivo) {
      vaciar();
      return;
    }
    await nextTick();
    try {
      await cargar(archivo);
    } catch (fallo) {
      console.error("Error al cargar el PDF de la solicitud:", fallo);
      errorDeCarga.value = "No se pudo cargar el PDF seleccionado.";
    }
  },
  { immediate: true }
);

/* Sólo puede haber una firma sin firmante: la que se está eligiendo. Poner otra la sustituye. */
const descartarSinFirmante = () => {
  campos.value = campos.value.filter((campo) => campo.firmante);
};

const soltarArrastre = () => setTimeout(() => { arrastrando.value = false; }, 0);

const colocar = (evento) => {
  if (sobreUnCampo.value || arrastrando.value) return;
  const seleccion = seleccionEn(evento);
  if (!seleccion) return;
  descartarSinFirmante();
  secuencia += 1;
  const campo = { id: `solicitud-${secuencia}`, nombre: `Firma ${secuencia}`, ...seleccion, firmante: null };
  campos.value = [...campos.value, campo];
  campoElegido.value = campo.id;
  eligiendoPara.value = campo.id;
};

const elegirFirmantePara = (id) => {
  descartarSinFirmante();
  campoElegido.value = id;
  eligiendoPara.value = id;
};

const asignar = (persona) => {
  const firmante = { id: persona.id, first_name: persona.first_name, last_name: persona.last_name, email: persona.email };
  campos.value = campos.value.map((campo) => (campo.id === eligiendoPara.value ? { ...campo, firmante } : campo));
  eligiendoPara.value = null;
};

const cancelarEleccion = () => {
  descartarSinFirmante();
  eligiendoPara.value = null;
};

const quitar = (id) => {
  campos.value = campos.value.filter((campo) => campo.id !== id);
  if (campoElegido.value === id) campoElegido.value = null;
  if (eligiendoPara.value === id) eligiendoPara.value = null;
  sobreUnCampo.value = false;
};

const moverCampo = (movido) => {
  campos.value = campos.value.map((campo) => (campo.id === movido.id ? { ...campo, ...movido } : campo));
};

const verEnDocumento = async (campo) => {
  if (campo.page !== paginaActual.value) await pintarPagina(campo.page);
  campoElegido.value = campo.id;
  await nextTick();
  visor.value?.querySelector(`[data-field-id="${campo.id}"]`)?.scrollIntoView({ behavior: "smooth", block: "center" });
};

const cerrar = () => emit("close");
</script>
