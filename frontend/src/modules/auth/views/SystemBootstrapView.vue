<template>
  <AuthLayout size="2xl">
    <div class="mb-7 flex flex-col items-center text-center">
      <AppMarca contexto="acceso" class="mb-4" />
      <span class="deasy-overline rounded-full border border-line bg-surface px-3 py-1">
        Primera instalación · {{ environmentLabel }}
      </span>
      <h1 class="deasy-title deasy-title--page mt-4">Bootstrap del sistema</h1>
      <p class="deasy-auth-copy max-w-md">{{ copyText }}</p>
    </div>

    <div v-if="mode === 'bootstrap'" class="space-y-6" autocomplete="off">
      <div class="rounded-xl border p-3.5 transition-colors deasy-elegible" :class="[useExampleData ? 'deasy-elegible--activa' : '']">
        <SToggle v-model="useExampleData">
          <span>
            <span class="deasy-form-label">Usar datos de ejemplo</span>
            <span class="block text-xs text-muted">Deja la instalación lista para probar: crea las cuentas de referencia, todos los catálogos y el organigrama de demostración. Sin esto se crea solo tu cuenta administradora.</span>
          </span>
        </SToggle>
      </div>

      <!-- Con datos de ejemplo: lo que se va a crear -->
      <div v-if="useExampleData" class="space-y-3 text-sm">
        <div class="rounded-xl border border-line p-4">
          <p class="deasy-overline">Cuentas de referencia</p>
          <ul class="m-0 mt-2 space-y-2 p-0">
            <li v-for="account in EXAMPLE_ACCOUNTS" :key="account.role" class="list-none text-muted">
              <span class="font-semibold text-body">{{ account.role }}:</span>
              {{ account.person.email }} · {{ account.person.password }}
            </li>
          </ul>
        </div>
        <div class="rounded-xl border border-line p-4">
          <p class="deasy-overline">Catálogos y organigrama</p>
          <ul class="m-0 mt-2 space-y-2 p-0">
            <li v-for="item in EXAMPLE_CONTENTS" :key="item.label" class="list-none text-muted">
              <span class="font-semibold text-body">{{ item.label }}:</span>
              {{ item.value }}
            </li>
          </ul>
        </div>
      </div>

      <!-- Sin datos de ejemplo: la cuenta administradora se escribe a mano -->
      <div v-else class="grid gap-4 md:grid-cols-2">
        <div>
          <label :for="fieldId('cedula')" class="deasy-form-label">Cédula</label>
          <input :id="fieldId('cedula')" v-model="form.cedula" type="text" inputmode="numeric" autocomplete="off" class="deasy-control" placeholder="1234567897" />
        </div>
        <div>
          <label :for="fieldId('email')" class="deasy-form-label">Correo electrónico</label>
          <input :id="fieldId('email')" v-model="form.email" type="email" autocomplete="off" class="deasy-control" placeholder="admin@domain.com" />
        </div>
        <div>
          <label :for="fieldId('first-name')" class="deasy-form-label">Nombres</label>
          <input :id="fieldId('first-name')" v-model="form.first_name" type="text" autocomplete="off" class="deasy-control" placeholder="Administrador" />
        </div>
        <div>
          <label :for="fieldId('last-name')" class="deasy-form-label">Apellidos</label>
          <input :id="fieldId('last-name')" v-model="form.last_name" type="text" autocomplete="off" class="deasy-control" placeholder="Principal" />
        </div>
        <div>
          <label :for="fieldId('whatsapp')" class="deasy-form-label">WhatsApp (opcional)</label>
          <input :id="fieldId('whatsapp')" v-model="form.whatsapp" type="text" inputmode="tel" autocomplete="off" class="deasy-control" placeholder="0990000000" />
        </div>
        <div class="hidden md:block"></div>
        <div>
          <label :for="fieldId('password')" class="deasy-form-label">Contraseña</label>
          <input :id="fieldId('password')" v-model="form.password" type="password" autocomplete="new-password" class="deasy-control" placeholder="Nueva contraseña" />
        </div>
        <div>
          <label :for="fieldId('confirm-password')" class="deasy-form-label">Confirmar contraseña</label>
          <input :id="fieldId('confirm-password')" v-model="form.confirm_password" type="password" autocomplete="new-password" class="deasy-control" placeholder="Repite la contraseña" />
        </div>
        <div class="rounded-xl border p-3.5 transition-colors deasy-elegible md:col-span-2" :class="[adminAlsoUser ? 'deasy-elegible--activa' : '']">
          <SToggle v-model="adminAlsoUser">
            <span>
              <span class="deasy-form-label">Esta cuenta también es de un usuario</span>
              <span class="block text-xs text-muted">Actívalo si quien administra tiene además expediente, tareas y firmas propias: recibe el rol Usuario y entra a Inicio y a su perfil. Sin esto la cuenta solo administra.</span>
            </span>
          </SToggle>
        </div>
      </div>

      <div class="flex justify-end pt-1">
        <button type="button" class="deasy-btn deasy-btn--primary-outline" :disabled="isSubmitting || !canSubmit" @click="submitBootstrap">
          <IconLoader2 v-if="isSubmitting" class="h-5 w-5 animate-spin" />
          <template v-else>Crear sistema <IconArrowRight class="h-5 w-5" /></template>
        </button>
      </div>
    </div>

    <AppAlert variant="warning" v-else-if="mode === 'recovery_required'">
      <div class="flex items-start gap-3">
        <IconAlertTriangle class="mt-0.5 h-5 w-5 shrink-0 text-warning" />
        <div class="space-y-2">
          <p class="m-0 font-semibold">La instancia requiere recuperación administrativa.</p>
          <p class="m-0">
            Existen datos operativos en la base y ya no es seguro reinicializar desde la UI. Hay que
            recrear el administrador desde el contenedor del backend, sustituyendo
            <code class="rounded bg-white/80 px-1 py-0.5 text-theme-xs">&lt;env&gt;</code> por el ambiente
            (<code class="rounded bg-white/80 px-1 py-0.5 text-theme-xs">dev</code>,
            <code class="rounded bg-white/80 px-1 py-0.5 text-theme-xs">qa</code> o
            <code class="rounded bg-white/80 px-1 py-0.5 text-theme-xs">prod</code>):
          </p>
          <pre
            class="m-0 overflow-x-auto rounded bg-white/80 p-3 text-theme-xs leading-relaxed"
          ><code>bash scripts/docker-env.sh &lt;env&gt; exec -T backend \
  npm run recover:admin -- \
    --cedula 1234567897 \
    --first-name Nombre --last-name Apellido \
    --email admin@tu-dominio \
    --password 'TuClaveSegura1!'</code></pre>
          <p class="m-0">
            El procedimiento completo, con la alternativa por variables de entorno para no dejar la
            contraseña en el historial del shell, está en
            <code class="rounded bg-white/80 px-1 py-0.5 text-theme-xs">docs/07-despliegue/COMANDOS_PROYECTO.md</code>.
          </p>
        </div>
      </div>
    </AppAlert>
    <div v-else class="deasy-card p-5 text-center text-sm text-icon">
      Esta instancia ya tiene un administrador activo. El bootstrap inicial ya no está disponible.
    </div>

    <Transition
      enter-active-class="transition duration-300 ease-out"
      enter-from-class="-translate-y-2 opacity-0"
      enter-to-class="translate-y-0 opacity-100"
      leave-active-class="transition duration-200 ease-in"
      leave-from-class="translate-y-0 opacity-100"
      leave-to-class="-translate-y-2 opacity-0"
    >
      <AppAlert v-if="message" :variant="isError ? 'danger' : 'success'" class="mt-6 flex">
        <component :is="isError ? IconAlertCircle : IconCheck" class="mr-3 mt-0.5 h-5 w-5 shrink-0" />
        <div class="flex-1 text-sm font-medium">{{ message }}</div>
      </AppAlert>
    </Transition>

    <div v-if="mode === 'normal'" class="mt-8 flex justify-center">
      <button type="button" class="deasy-btn deasy-btn--neutral-outline" @click="router.replace({ name: 'login' })">
        Ir al login
      </button>
    </div>
  </AuthLayout>
</template>

<script setup>
import { computed, onMounted, reactive, ref, useId } from "vue";
import AppAlert from "@/shared/components/feedback/AppAlert.vue";
import { resolveApiErrorMessage } from '@/shared/utils/apiError.js';
import AuthLayout from '@/layouts/auth/AuthLayout.vue';
import { useRouter } from "vue-router";
import AppMarca from "@/shared/components/layout/AppMarca.vue";
import SToggle from "@/shared/components/forms/SToggle.vue";
import SystemBootstrapService from "@/modules/auth/services/SystemBootstrapService";

// Enlaza cada <label for> con su control. useId() da un prefijo distinto por
// instancia, para que dos montajes simultaneos no compartan el mismo id.
const uid = useId();
const fieldId = (name) => `${uid}-${name}`;
import {
  IconAlertCircle,
  IconAlertTriangle,
  IconArrowRight,
  IconCheck,
  IconLoader2
} from "@tabler/icons-vue";

const router = useRouter();
const isSubmitting = ref(false);
const message = ref("");
const isError = ref(false);
const mode = ref("bootstrap");
const environment = ref("development");

const blankPerson = () => ({
  cedula: "", first_name: "", last_name: "", email: "", whatsapp: "", password: "", confirm_password: ""
});

// ⚠️ LOS DATOS DE EJEMPLO FIJAN EL TOKEN DE FIRMA, y por eso sobreviven a un reseteo.
//
// `persons.token` es el marcador `!-token-!` que la plantilla deja como hueco para la firma. Lo
// sorteaba el bootstrap, asi que cada reseteo de la base de prueba lo cambiaba y cualquier plantilla
// o fixture que lo citara dejaba de casar. Pedirlo aqui lo vuelve reproducible SIN tocar el azar:
// la cuenta escrita a mano no manda `signature_token` y el backend lo sigue sorteando.
//
// Las MISMAS tres personas y la misma preconfiguracion estan en
// `backend/tests/characterization/setup/bootstrap_system.mjs`, para que un reseteo por esta pantalla
// y uno por el harness dejen la base igual. Si cambias uno, cambia el otro. La UNICA diferencia es
// `actividad_de_ejemplo`, que esta pantalla pide y el harness no: siembra entregas, encargos y
// documentos cerrados que desplazarian los ids que fijan los goldens. El digito final del
// token es el `persons.id` que le toca a cada uno.
//
// Las tres llevan telefono porque sin el no se entra a nada: la verificacion del telefono es
// obligatoria y el bootstrap da por verificado el que recibe.
const examplePerson = (cedula, firstName, lastName, email, whatsapp, signatureToken) => ({
  cedula, first_name: firstName, last_name: lastName, email, whatsapp,
  password: "Demo1234!", confirm_password: "Demo1234!", signature_token: signatureToken
});
const EXAMPLE_ADMIN = examplePerson("1234567897", "Administrador", "Principal", "admin@domain.com", "0990000000", "FIRMAdemo1");
const EXAMPLE_GESTOR = examplePerson("0927654327", "Gestor", "Procesos", "gestor@domain.com", "0990000001", "FIRMAdemo2");
const EXAMPLE_USUARIO = examplePerson("1122334459", "Usuario", "Prueba", "usuario@domain.com", "0990000002", "FIRMAdemo3");

// Todo lo opcional del bootstrap, de una vez. `true` en un catalogo es «todas sus entradas».
const EXAMPLE_PRECONFIG = {
  unit_types: true,
  relation_unit_types: true,
  cargos: true,
  term_types: true,
  example_units: true,
  example_positions: true,
  example_users: true,
  certificados_de_prueba: true,
  actividad_de_ejemplo: true
};

// Lo que la pantalla anuncia que se va a crear.
const EXAMPLE_ACCOUNTS = [
  { role: "Administrador (también Usuario)", person: EXAMPLE_ADMIN },
  { role: "Procesos (también Usuario)", person: EXAMPLE_GESTOR },
  { role: "Usuario", person: EXAMPLE_USUARIO }
];
const EXAMPLE_CONTENTS = [
  { label: "Catálogos", value: "Todos los tipos de unidad, los cargos y los tipos de periodo, más la relación orgánica entre unidades." },
  { label: "Organigrama", value: "Las unidades de demostración con sus puestos (jefaturas y docentes)." },
  { label: "Personas", value: "Una por cada puesto del organigrama, con contraseña Demo1234! y su rol de ejecución." },
  { label: "Procesos", value: "«Requerimiento docente» e «Informe de gestión docente», periódicos, lanzados en el semestre de ejemplo; y «Memorando» y «Oficio», permanentes y ya lanzados." },
  { label: "Actividad", value: "Entregas, encargos, un memorando, un oficio y documentos terminados y rechazados, como tras unos días de uso." },
  { label: "Certificados de firma", value: "Uno de prueba por persona, autofirmado, con contraseña Demo1234!." }
];

const useExampleData = ref(false);
// Solo se pregunta al escribir la cuenta a mano: el administrador de ejemplo lo lleva siempre.
const adminAlsoUser = ref(true);
const form = reactive(blankPerson());

const canSubmit = computed(() =>
  useExampleData.value
  || Boolean(form.cedula.trim().length >= 10
    && form.first_name.trim() && form.last_name.trim() && form.email.trim()
    && form.password && form.password === form.confirm_password));

const environmentLabel = computed(() => environment.value);

const copyText = computed(() => {
  if (mode.value === "recovery_required") {
    return "La base contiene información operativa. La creación del admin debe hacerse por recuperación controlada.";
  }
  if (mode.value === "normal") {
    return "El sistema ya tiene un administrador activo. Esta pantalla ya no está disponible para bootstrap.";
  }
  return "Define la cuenta administradora, o usa los datos de ejemplo para dejar la instalación lista para probar.";
});

const loadStatus = async ({ force = false } = {}) => {
  try {
    const status = await SystemBootstrapService.getStatus({ force });
    mode.value = status.installationMode || "normal";
    environment.value = status.environment || "development";
    if (mode.value === "normal") {
      message.value = "La instancia ya fue inicializada. Puedes continuar con el login normal.";
      isError.value = false;
    }
  } catch (error) {
    message.value = resolveApiErrorMessage(error, "No se pudo consultar el estado del sistema.");
    isError.value = true;
  }
};

const submitBootstrap = async () => {
  isSubmitting.value = true;
  message.value = "";
  isError.value = false;

  try {
    const payload = useExampleData.value
      ? { ...EXAMPLE_ADMIN, tambien_usuario: true, gestor: EXAMPLE_GESTOR, usuario: EXAMPLE_USUARIO, preconfig: EXAMPLE_PRECONFIG }
      : { ...form, tambien_usuario: adminAlsoUser.value };
    await SystemBootstrapService.initialize(payload);
    message.value = "Sistema inicializado correctamente. Serás redirigido al login.";
    isError.value = false;
    await loadStatus({ force: true });
    window.setTimeout(() => {
      router.replace({ name: "login" });
    }, 900);
  } catch (error) {
    message.value = resolveApiErrorMessage(error, "No se pudo inicializar el sistema.");
    isError.value = true;
    await loadStatus({ force: true });
  } finally {
    isSubmitting.value = false;
  }
};

onMounted(() => {
  loadStatus({ force: true });
});
</script>
