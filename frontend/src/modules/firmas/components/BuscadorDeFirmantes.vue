<template>
  <div class="flex flex-col gap-3">
    <div class="flex items-end gap-2">
      <div class="flex min-w-0 flex-1 flex-col">
        <label :for="`${uid}-termino`" class="deasy-form-label">{{ rotulo }}</label>
        <input
          :id="`${uid}-termino`"
          ref="campoTermino"
          v-model="termino"
          type="text"
          class="deasy-control"
          placeholder="Nombre o correo"
          autocomplete="off"
        />
      </div>
      <AppButton
        variant="neutral-outline"
        :aria-expanded="String(verFiltros)"
        :aria-controls="`${uid}-filtros`"
        @click="verFiltros = !verFiltros"
      >
        {{ hayFiltro ? `Filtros (${cuantosFiltros})` : "Filtrar" }}
      </AppButton>
    </div>

    <!-- Los filtros van detrás de un botón: lo habitual es escribir un nombre (divulgación
         progresiva, receta de certificados). -->
    <div v-if="verFiltros" :id="`${uid}-filtros`" class="grid grid-cols-1 gap-3">
      <div class="flex flex-col">
        <label :for="`${uid}-tipo`" class="deasy-form-label">Tipo de unidad</label>
        <select :id="`${uid}-tipo`" v-model="tipoDeUnidad" class="deasy-control deasy-control--select" :disabled="cargandoFiltros">
          <option value="">Todos</option>
          <option v-for="opcion in tiposDeUnidad" :key="opcion.id" :value="String(opcion.id)">{{ opcion.label || opcion.name }}</option>
        </select>
      </div>
      <div class="flex flex-col">
        <label :for="`${uid}-unidad`" class="deasy-form-label">Unidad</label>
        <select :id="`${uid}-unidad`" v-model="unidad" class="deasy-control deasy-control--select" :disabled="!tipoDeUnidad || cargandoFiltros">
          <option value="">Todas</option>
          <option v-for="opcion in unidades" :key="opcion.id" :value="String(opcion.id)">{{ opcion.label || opcion.name }}</option>
        </select>
      </div>
      <div class="flex flex-col">
        <label :for="`${uid}-cargo`" class="deasy-form-label">Cargo</label>
        <select :id="`${uid}-cargo`" v-model="cargo" class="deasy-control deasy-control--select" :disabled="cargandoFiltros">
          <option value="">Todos</option>
          <option v-for="opcion in cargos" :key="opcion.id" :value="String(opcion.id)">{{ opcion.label || opcion.name }}</option>
        </select>
      </div>
      <AppButton variant="neutral-outline" :disabled="!hayFiltro" @click="limpiarFiltros">Quitar filtros</AppButton>
    </div>

    <p v-if="buscando" class="m-0 py-6 text-center text-sm font-medium text-muted">Buscando…</p>
    <!-- Resultados de un buscador mientras se escribe: el vacío va sin imagen (criterio de `AppEmpty`). -->
    <AppEmpty v-else-if="!resultados.length" :icon="false">
      {{ hayCriterio ? "Nadie coincide con la búsqueda." : "Escribe al menos dos letras del nombre o del correo, o elige un filtro." }}
    </AppEmpty>
    <ul v-else class="m-0 flex list-none flex-col gap-2 p-0" :aria-label="`Personas que coinciden (${resultados.length})`">
      <li v-for="persona in resultados" :key="persona.id">
        <button
          type="button"
          class="deasy-elegible deasy-fila-imagen rounded-xl p-2 text-left"
          :title="`Elegir a ${nombreDe(persona)}`"
          @click="emit('elegir', persona)"
        >
          <component :is="ilustracionDe('personas')" class="deasy-fila-imagen__imagen" aria-hidden="true" />
          <span class="deasy-fila-imagen__texto">
            <span class="deasy-fila-imagen__nombre">{{ nombreDe(persona) }}</span>
            <span class="deasy-fila-imagen__detalle">{{ detalleDe(persona) }}</span>
          </span>
        </button>
      </li>
    </ul>
    <p v-if="error" class="m-0 text-sm font-medium text-danger">{{ error }}</p>
  </div>
</template>

<script setup>
/* A QUIÉN SE LE PIDE UNA FIRMA. Era el modal «Asignar firmante» de `FirmarPdf`, que se abría encima
 * del modal de la solicitud; desde 2026-12-02 vive dentro de la columna de firmantes de
 * `ModalSolicitarFirmas`. El buscador del backend es el mínimo de F33.P2.T5: nombre, correo, cargo y
 * unidad; sin dos letras ni un filtro responde una lista vacía.
 *
 * Elegir a alguien es un clic en su fila: ya no hay «Guardar y Asignar» después de elegir. */
import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from "vue";
import axios from "@/core/services/httpClient";
import { API_ROUTES } from "@/core/config/apiConfig";
import AppButton from "@/shared/components/buttons/AppButton.vue";
import AppEmpty from "@/shared/components/feedback/AppEmpty.vue";
import { ilustracionDe } from "@/shared/components/ilustraciones/index.js";

defineProps({
  rotulo: { type: String, default: "¿Quién firma aquí?" }
});

const emit = defineEmits(["elegir"]);

const uid = useId();
const campoTermino = ref(null);
const termino = ref("");
const verFiltros = ref(false);
const tipoDeUnidad = ref("");
const unidad = ref("");
const cargo = ref("");
const tiposDeUnidad = ref([]);
const unidades = ref([]);
const cargos = ref([]);
const cargandoFiltros = ref(false);
const resultados = ref([]);
const buscando = ref(false);
const error = ref("");
let espera = null;

const cuantosFiltros = computed(() => [tipoDeUnidad.value, unidad.value, cargo.value].filter(Boolean).length);
const hayFiltro = computed(() => cuantosFiltros.value > 0);
const hayCriterio = computed(() => termino.value.trim().length >= 2 || hayFiltro.value);

const nombreDe = (persona) => `${persona.first_name || ""} ${persona.last_name || ""}`.trim() || persona.email;
const detalleDe = (persona) => [persona.email, persona.unit_name, persona.cargo_name].filter(Boolean).join(" · ");

const buscar = async () => {
  buscando.value = true;
  error.value = "";
  try {
    const params = { search: termino.value || "", limit: "20" };
    if (tipoDeUnidad.value) params.unit_type_id = tipoDeUnidad.value;
    if (unidad.value) params.unit_id = unidad.value;
    if (cargo.value) params.cargo_id = cargo.value;
    const { data } = await axios.get(API_ROUTES.SIGN_SIGNER_CANDIDATES, { params });
    resultados.value = Array.isArray(data) ? data : [];
  } catch {
    error.value = "No se pudo buscar firmantes.";
    resultados.value = [];
  } finally {
    buscando.value = false;
  }
};

const cargarFiltros = async () => {
  cargandoFiltros.value = true;
  try {
    const { data } = await axios.get(API_ROUTES.SIGN_SIGNER_FILTERS);
    tiposDeUnidad.value = data?.unitTypes || [];
    cargos.value = data?.cargos || [];
  } catch (fallo) {
    // Vacíos se ven igual que «no hay tipos de unidad ni cargos»: sin traza no se distinguiría el fallo.
    console.error("No se pudieron cargar los filtros de firmantes:", fallo);
    tiposDeUnidad.value = [];
    cargos.value = [];
  } finally {
    cargandoFiltros.value = false;
  }
};

const cargarUnidades = async () => {
  if (!tipoDeUnidad.value) {
    unidades.value = [];
    return;
  }
  cargandoFiltros.value = true;
  try {
    const { data } = await axios.get(API_ROUTES.SIGN_SIGNER_FILTER_UNITS, { params: { unit_type_id: tipoDeUnidad.value } });
    unidades.value = data || [];
  } catch (fallo) {
    console.error("No se pudieron cargar las unidades del filtro de firmantes:", fallo);
    unidades.value = [];
  } finally {
    cargandoFiltros.value = false;
  }
};

const limpiarFiltros = () => {
  tipoDeUnidad.value = "";
  unidad.value = "";
  cargo.value = "";
};

watch(termino, () => {
  clearTimeout(espera);
  espera = setTimeout(buscar, 300);
});
watch([unidad, cargo], buscar);
watch(tipoDeUnidad, async () => {
  unidad.value = "";
  await cargarUnidades();
  buscar();
});
watch(verFiltros, (abiertos) => {
  if (abiertos && !tiposDeUnidad.value.length && !cargos.value.length) cargarFiltros();
});

onMounted(() => {
  campoTermino.value?.focus();
  buscar();
});
onBeforeUnmount(() => clearTimeout(espera));
</script>
