<template>
  <!-- CON QUÉ CERTIFICADO SE FIRMA (2026-12-02). Estaba dentro de `FirmarPdf`, y el multifirmador
       lo usaba a través de él. Ahora es una pieza que piden los dos: el firmador de un paso de
       proceso y el lote. Receta de certificados (`deasy-ilustraciones` §6): cada certificado es una
       fila con su imagen, el predeterminado lleva su marca de imagen y no una pastilla, y el vacío
       dice qué hacer. Lo que se firma (el lote, el token) lo cuenta quien lo abre, en el slot. -->
  <AppModalShell
    controlled
    :open="open"
    :labelled-by="`${uid}-titulo`"
    :title="titulo"
    :imagen="ilustracionDe('certificados-firma')"
    size="lg"
    body-class="flex flex-col gap-4"
    @close="cerrar"
  >
    <slot />

    <section class="flex flex-col gap-3" :aria-labelledby="`${uid}-lista`">
      <div class="flex items-center justify-between gap-3">
        <h6 :id="`${uid}-lista`" class="deasy-title deasy-title--block m-0">Tus certificados</h6>
        <AppButton variant="neutral-outline" @click="gestionAbierta = true">Gestionar certificados</AppButton>
      </div>

      <p v-if="cargando" class="m-0 py-3 text-sm font-medium text-muted">Cargando certificados…</p>
      <AppEmpty v-else-if="!certificados.length" :imagen="ilustracionDe('certificados-firma')" title="No tienes certificados">
        Agrega tu .p12 con «Gestionar certificados».
      </AppEmpty>
      <ul v-else class="m-0 flex max-h-56 list-none flex-col gap-2 overflow-y-auto p-0 pr-1 custom-scrollbar">
        <li v-for="certificado in certificados" :key="certificado.id">
          <button
            type="button"
            class="deasy-elegible deasy-fila-imagen rounded-xl p-2 text-left"
            :class="{ 'deasy-elegible--activa': elegido === certificado.id }"
            :aria-pressed="String(elegido === certificado.id)"
            @click="elegido = certificado.id"
          >
            <component :is="ilustracionDe('archivo-certificado')" class="deasy-fila-imagen__imagen" aria-hidden="true" />
            <span class="deasy-fila-imagen__texto">
              <span class="deasy-fila-imagen__nombre">{{ certificado.label }}</span>
              <span class="deasy-fila-imagen__detalle">{{ certificado.original_filename }}</span>
            </span>
            <span
              v-if="certificado.is_default"
              class="deasy-fila-imagen__marca"
              role="img"
              aria-label="Predeterminado"
              title="Predeterminado"
            >
              <component :is="ilustracionDe('predeterminado')" class="deasy-fila-imagen__marca-imagen" aria-hidden="true" />
            </span>
          </button>
        </li>
      </ul>
    </section>

    <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
      <div class="flex flex-col">
        <label :for="`${uid}-clave`" class="deasy-form-label">Contraseña del certificado</label>
        <input :id="`${uid}-clave`" v-model="clave" type="password" class="deasy-control" placeholder="Contraseña del .p12" autocomplete="current-password" />
      </div>
      <div class="flex flex-col">
        <label :for="`${uid}-sello`" class="deasy-form-label">Texto del sello</label>
        <input :id="`${uid}-sello`" v-model="sello" type="text" class="deasy-control" placeholder="Ej: Dr. Juan Pérez" />
      </div>
    </div>

    <AppAlert variant="warning">
      <SToggle v-model="permitirNoValidados" label-position="end">
        <span class="text-sm text-warning">
          Permitir certificados no validados
          <span class="block text-xs text-warning">
            Solo para pruebas. Si la cadena de confianza no puede validarse, la firma continuará y se devolverá como advertencia.
          </span>
        </span>
      </SToggle>
    </AppAlert>

    <p v-if="mensaje" class="m-0 text-sm font-medium text-danger">{{ mensaje }}</p>

    <template #footer>
      <AppButton variant="neutral-outline" :disabled="ocupado" @click="cerrar">Cancelar</AppButton>
      <AppButton variant="primary-outline" :disabled="ocupado" @click="confirmar">
        {{ ocupado ? "Firmando…" : "Confirmar firma" }}
      </AppButton>
    </template>
  </AppModalShell>

  <AppModalShell
    controlled
    :open="gestionAbierta"
    :labelled-by="`${uid}-gestion`"
    title="Gestionar certificados"
    :imagen="ilustracionDe('certificados-firma')"
    size="xl"
    @close="gestionAbierta = false"
  >
    <UserCertificatesPanel
      v-if="gestionAbierta"
      title=""
      description=""
      selectable
      :selected-id="elegido"
      @select="elegido = $event?.id || null"
      @loaded="tomarCertificados"
    />
  </AppModalShell>
</template>

<script setup>
/*   open, titulo, ocupado (mientras quien lo abre firma), error (lo que contestó la firma)
 *   forzarNoValidados: el firmador de un paso de proceso lo abre siempre con el permiso puesto.
 *   → confirmar({ certificateId, password, stampText, allowUntrusted }) · close */
import { computed, ref, useId, watch } from "vue";
import { API_ROUTES } from "@/core/config/apiConfig";
import { getStoredUser } from "@/core/utils/accessControl.js";
import { fullNameOf } from "@/shared/composables/useCurrentUser.js";
import AppModalShell from "@/shared/components/modals/AppModalShell.vue";
import AppAlert from "@/shared/components/feedback/AppAlert.vue";
import AppEmpty from "@/shared/components/feedback/AppEmpty.vue";
import AppButton from "@/shared/components/buttons/AppButton.vue";
import SToggle from "@/shared/components/forms/SToggle.vue";
import { ilustracionDe } from "@/shared/components/ilustraciones/index.js";
import UserCertificatesPanel from "@/modules/firmas/components/UserCertificatesPanel.vue";
import { cabecerasDeAutorizacion, mensajeDeError } from "@/modules/firmas/utils/respuestasDeFirma.js";

const props = defineProps({
  open: { type: Boolean, default: false },
  titulo: { type: String, default: "Firmar documento" },
  ocupado: { type: Boolean, default: false },
  error: { type: String, default: "" },
  forzarNoValidados: { type: Boolean, default: false }
});

const emit = defineEmits(["confirmar", "close"]);

/* La preferencia «Permitir certificados no validados» se recuerda en el navegador. */
const CLAVE_DE_PREFERENCIA = "deasy.allowUntrustedSigner";
const leerPreferencia = () => {
  try {
    const guardada = localStorage.getItem(CLAVE_DE_PREFERENCIA);
    return guardada === null ? true : guardada === "true";
  } catch {
    return true;
  }
};

const uid = useId();
const certificados = ref([]);
const elegido = ref(null);
const cargando = ref(false);
const clave = ref("");
const sello = ref("");
const permitirNoValidados = ref(leerPreferencia());
const gestionAbierta = ref(false);
const errorPropio = ref("");

const mensaje = computed(() => errorPropio.value || props.error);

watch(permitirNoValidados, (valor) => {
  try {
    localStorage.setItem(CLAVE_DE_PREFERENCIA, valor ? "true" : "false");
  } catch {
    // el navegador no deja guardar: la preferencia vale sólo esta vez
  }
});

/* Si el elegido ya no está, el predeterminado; si no hay, el primero. */
const tomarCertificados = (lista) => {
  certificados.value = Array.isArray(lista) ? lista : [];
  if (certificados.value.some((c) => c.id === elegido.value)) return;
  elegido.value = (certificados.value.find((c) => c.is_default) || certificados.value[0])?.id || null;
};

const cargar = async () => {
  cargando.value = true;
  try {
    const respuesta = await fetch(API_ROUTES.USERS_MY_CERTIFICATES, { headers: cabecerasDeAutorizacion() });
    const datos = await respuesta.json();
    if (!respuesta.ok) throw new Error(datos?.message || "No se pudieron cargar los certificados.");
    tomarCertificados(datos?.certificates);
  } catch (fallo) {
    errorPropio.value = mensajeDeError(fallo, "No se pudieron cargar los certificados.");
    tomarCertificados([]);
  } finally {
    cargando.value = false;
  }
};

watch(
  () => props.open,
  (abierto) => {
    if (!abierto) return;
    errorPropio.value = "";
    clave.value = "";
    if (!sello.value) sello.value = fullNameOf(getStoredUser() || {}, "");
    if (props.forzarNoValidados) permitirNoValidados.value = true;
    cargar();
  },
  { immediate: true }
);

const confirmar = () => {
  errorPropio.value = "";
  if (!elegido.value) errorPropio.value = "Debes seleccionar un certificado.";
  else if (!clave.value) errorPropio.value = "Debes ingresar la contraseña del certificado.";
  else if (!sello.value.trim()) errorPropio.value = "Debes indicar el texto del sello.";
  if (errorPropio.value) return;
  emit("confirmar", {
    certificateId: elegido.value,
    password: clave.value,
    stampText: sello.value.trim(),
    allowUntrusted: permitirNoValidados.value
  });
};

const cerrar = () => {
  if (!props.ocupado) emit("close");
};
</script>
