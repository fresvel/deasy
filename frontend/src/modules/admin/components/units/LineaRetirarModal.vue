<template>
  <!-- RETIRAR LA LÍNEA: un modal sobre el de la línea, en tres pasos. Retirar no se deshace y
       arrastra a sus versiones, así que se dice primero qué pasa, después desde cuándo, y sólo al
       final se confirma. La operación entera la hace el servidor de una vez. -->
  <AppModalShell
    controlled
    :open="true"
    :title="`Retirar la línea «${linea.nombre}»`"
    :imagen="ilustracionDe('advertencia')"
    content-class="max-w-xl"
    @close="$emit('close')"
  >
    <div class="flex flex-col gap-4">
      <AppPasos v-model="paso" :pasos="pasos" />
      <AppAlert v-if="error" variant="danger">{{ error }}</AppAlert>

      <!-- 1 · Qué pasa -->
      <div v-show="paso === 'efecto'" class="flex flex-col gap-3">
        <p class="m-0 text-sm text-body">
          La línea deja de obligar: no se lanza más trabajo con ella y no admite versiones nuevas.
          Si la obligación pasa a otras manos, después se crea otra línea que la suceda.
        </p>
        <ul class="m-0 flex list-none flex-col gap-2 p-0 text-sm text-body">
          <li v-if="vigente" class="flex items-start gap-2">
            <AppTag variant="success" outlined>v{{ vigente.definition_version }}</AppTag>
            <span>La versión que rige queda <strong>retirada</strong> con la misma fecha.</span>
          </li>
          <li v-if="borrador" class="flex items-start gap-2">
            <AppTag variant="warning" outlined>v{{ borrador.definition_version }}</AppTag>
            <span>
              La versión en preparación se <strong>descarta</strong>, con
              {{ borrador.vinculos?.length || 0 }} {{ (borrador.vinculos?.length || 0) === 1 ? "entregable" : "entregables" }} que tenía apuntados.
            </span>
          </li>
          <li v-if="!vigente && !borrador" class="text-muted">Esta línea no tiene versión vigente ni en preparación.</li>
        </ul>
        <AppAlert variant="info">Lo que ya se lanzó no se toca: sus tareas y entregables siguen con la versión con la que nacieron.</AppAlert>
      </div>

      <!-- 2 · Desde cuándo -->
      <div v-show="paso === 'fecha'" class="flex flex-col gap-3">
        <label class="deasy-form-label">
          Último día en que obliga *
          <input v-model="hasta" type="date" class="deasy-control" :min="retiro.minimo" :disabled="ocupado" />
        </label>
        <p class="m-0 text-theme-xs text-muted">
          Ese día todavía obliga; desde el siguiente, ya no. Puede ser desde el {{ fechaDelDia(retiro.minimo) }}.
          Con un día futuro, la línea rige hasta ese día y se retira sola.
        </p>
        <p v-if="hasta && !fechaValida" class="m-0 text-theme-xs text-danger-ink">La fecha no puede ser anterior al {{ fechaDelDia(retiro.minimo) }}.</p>
      </div>

      <!-- 3 · Confirmar -->
      <div v-show="paso === 'confirmar'" class="flex flex-col gap-3">
        <p class="m-0 text-sm text-body">
          «{{ linea.nombre }}» obliga hasta el <strong>{{ fechaValida ? fechaDelDia(hasta) : "—" }}</strong>.
          <template v-if="vigente">La v{{ vigente.definition_version }} queda retirada.</template>
          <template v-if="borrador"> La v{{ borrador.definition_version }} en preparación se descarta.</template>
        </p>
        <label class="flex items-start gap-2 text-sm text-body">
          <input v-model="entendido" type="checkbox" class="mt-0.5" :disabled="ocupado" />
          <span>Entiendo que no se puede deshacer: una línea retirada no vuelve a regir.</span>
        </label>
      </div>
    </div>

    <template #footer>
      <AppButton variant="danger-outline" :disabled="ocupado" @click="$emit('close')">Cancelar</AppButton>
      <AppButton v-if="indice > 0" variant="neutral-outline" :disabled="ocupado" @click="ir(-1)">← Anterior</AppButton>
      <AppButton v-if="!esUltimo" variant="primary-outline" :disabled="paso === 'fecha' && !fechaValida" @click="ir(1)">Siguiente →</AppButton>
      <AppButton v-else variant="danger-soft" :disabled="ocupado || !fechaValida || !entendido" @click="$emit('retirar', hasta)">
        {{ ocupado ? "Retirando…" : "Retirar línea" }}
      </AppButton>
    </template>
  </AppModalShell>
</template>

<script setup>
import { computed, ref } from "vue";
import { ilustracionDe } from "@/shared/components/ilustraciones/index.js";
import AppModalShell from "@/shared/components/modals/AppModalShell.vue";
import AppAlert from "@/shared/components/feedback/AppAlert.vue";
import AppButton from "@/shared/components/buttons/AppButton.vue";
import AppTag from "@/shared/components/data/AppTag.vue";
import AppPasos from "@/shared/components/layout/AppPasos.vue";
import { fechaDelDia, fechaDeRetiroPropuesta, fechaDeRetiroValida } from "./lineaDelGrafo.js";

const props = defineProps({
  linea: { type: Object, required: true },
  vigente: { type: Object, default: null },
  borrador: { type: Object, default: null },
  // Desde qué día puede dejar de obligar (`minimo`) y el hoy del servidor, que es quien aplica la regla.
  retiro: { type: Object, required: true },
  ocupado: { type: Boolean, default: false },
  error: { type: String, default: "" }
});
defineEmits(["close", "retirar"]);

const paso = ref("efecto");
// Por defecto, hoy: es el caso corriente. También vale un día futuro (D-46).
const hasta = ref(fechaDeRetiroPropuesta(props.retiro));
const entendido = ref(false);

const fechaValida = computed(() => fechaDeRetiroValida(hasta.value, props.retiro));
const pasos = computed(() => [
  { key: "efecto", label: "Qué pasa", completo: paso.value !== "efecto" },
  { key: "fecha", label: "Desde cuándo", completo: paso.value === "confirmar" && fechaValida.value },
  { key: "confirmar", label: "Confirmar", completo: fechaValida.value && entendido.value }
]);
const indice = computed(() => pasos.value.findIndex((p) => p.key === paso.value));
const esUltimo = computed(() => indice.value === pasos.value.length - 1);
const ir = (delta) => {
  const destino = pasos.value[indice.value + delta];
  if (destino) paso.value = destino.key;
};
</script>
