<template>
  <div class="flex flex-col gap-2">
    <input
      :id="id"
      v-model="texto"
      type="search"
      autocomplete="off"
      class="deasy-control"
      placeholder="Nombre o correo (al menos dos letras)"
      @input="programarBusqueda"
    />
    <div v-if="resultados.length" class="deasy-card flex max-h-60 flex-col gap-2 overflow-y-auto p-1">
      <button
        v-for="persona in resultados"
        :key="persona.id"
        type="button"
        class="deasy-picker deasy-picker--flat w-full flex-col items-start"
        @click="elegir(persona)"
      >
        <span class="text-sm font-semibold text-strong">{{ nombreDePersona(persona) }}</span>
        <span class="text-xs text-muted">{{ detalleDePersona(persona) }}</span>
      </button>
    </div>
    <p v-else-if="aviso" class="mb-0 text-xs text-muted">{{ aviso }}</p>
  </div>
</template>

<script setup>
/* EL BUSCADOR MÍNIMO DE PERSONAS (F33.P2.T5, decisión 5 de D-25). Elige a una persona por su nombre
   o su correo con `GET /sign/signer-candidates`, que devuelve sólo nombre, correo, cargo y unidad.
   Sustituye a las listas que cargaban el directorio entero (1000 filas de `persons`) para elegir a
   una persona: quien elige no lee fichas. El criterio (dos letras o un filtro, 50 como mucho) vive
   en el backend; aquí sólo se espera a que se deje de teclear. */
import { onBeforeUnmount, ref, watch } from "vue";
import axios from "@/core/services/httpClient";
import { API_ROUTES } from "@/core/config/apiConfig";

const props = defineProps({
  id: { type: String, required: true },
  modelValue: { type: Number, default: null },
  // El nombre de la persona ya elegida, que el padre conoce; se pinta en el campo.
  nombre: { type: String, default: "" }
});
const emit = defineEmits(["update:modelValue", "elegida"]);

const texto = ref(props.nombre);
const resultados = ref([]);
const aviso = ref("");
let temporizador = null;

const nombreDePersona = (persona) =>
  `${persona?.first_name || ""} ${persona?.last_name || ""}`.trim() || persona?.email || `Persona ${persona?.id}`;
const detalleDePersona = (persona) => [persona.email, persona.cargo_name, persona.unit_name].filter(Boolean).join(" · ");

watch(() => props.nombre, (nombre) => { if (nombre) texto.value = nombre; });

const buscar = async () => {
  try {
    const { data } = await axios.get(API_ROUTES.SIGN_SIGNER_CANDIDATES, { params: { search: texto.value.trim() } });
    resultados.value = Array.isArray(data) ? data : [];
    aviso.value = resultados.value.length ? "" : "Sin resultados. Escribe al menos dos letras del nombre o del correo.";
  } catch {
    resultados.value = [];
    aviso.value = "No se pudo buscar personas.";
  }
};

const programarBusqueda = () => {
  clearTimeout(temporizador);
  if (props.modelValue) emit("update:modelValue", null);
  temporizador = setTimeout(buscar, 300);
};

const elegir = (persona) => {
  texto.value = nombreDePersona(persona);
  resultados.value = [];
  aviso.value = "";
  emit("elegida", { id: persona.id, name: nombreDePersona(persona) });
  emit("update:modelValue", persona.id);
};

onBeforeUnmount(() => clearTimeout(temporizador));
</script>
