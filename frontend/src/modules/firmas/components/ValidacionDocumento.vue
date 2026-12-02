<template>
  <!-- VALIDAR DOCUMENTO (rediseño, 2026-12-02). El primer modal dice sólo lo principal: el
       veredicto, quién firmó y si cada firma vale. Todo lo técnico (certificado, revocación,
       estampa de tiempo, el informe del validador) pasa al modal anidado «Detalle de la firma»,
       que se abre desde la fila. Antes había cuatro tarjetas de cifras y una tabla de once
       columnas; la entidad certificadora tenía su propio modal, que también absorbe el detalle. -->
  <AppModalShell
    ref="modalValidacion"
    :labelled-by="`${uid}-titulo`"
    title="Validar documento"
    :rotulo="nombreArchivo"
    :imagen="ilustracionDe('validar-documento')"
    size="md"
    body-class="relative flex flex-col gap-4"
  >
    <Loading
      :visible="validando"
      text="Validando firmas..."
      sub-text="Puede tardar unos segundos según el tamaño del documento."
      :overlay="true"
    />

    <AppAlert v-if="error">{{ error }}</AppAlert>

    <template v-if="resultado">
      <AppEmpty
        v-if="!firmas.length"
        :imagen="ilustracionDe('firmas')"
        title="El documento no tiene firmas"
      >
        No se encontró ninguna firma electrónica dentro del PDF.
      </AppEmpty>

      <div v-else class="deasy-veredicto" :class="`deasy-veredicto--${veredicto.tono}`">
        <component :is="veredicto.imagen" class="deasy-veredicto__imagen" aria-hidden="true" />
        <div class="min-w-0">
          <p class="deasy-veredicto__titulo">{{ veredicto.titulo }}</p>
          <p class="deasy-veredicto__detalle">{{ veredicto.detalle }}</p>
        </div>
      </div>

      <AppAlert v-if="avisos.length" variant="warning">
        <p v-for="aviso in avisos" :key="aviso" class="m-0">{{ aviso }}</p>
      </AppAlert>

      <section v-if="firmas.length" class="flex flex-col gap-3" :aria-labelledby="`${uid}-firmas`">
        <h6 :id="`${uid}-firmas`" class="deasy-title deasy-title--block">Firmas ({{ firmas.length }})</h6>
        <ul class="deasy-card m-0 list-none divide-y divide-line p-0">
          <li v-for="firma in firmas" :key="claveDe(firma)" class="px-4 py-3">
            <div class="deasy-fila-imagen">
              <component :is="ilustracionDe('firmas')" class="deasy-fila-imagen__imagen" aria-hidden="true" />
              <div class="deasy-fila-imagen__texto">
                <span class="deasy-fila-imagen__nombre" :title="firma.signerName">
                  {{ firma.signerName }}
                  <AppTag v-if="firma.matchesCedula" variant="info" class="ml-1">Coincide</AppTag>
                </span>
                <span class="deasy-fila-imagen__detalle">
                  {{ firma.signerCedula }} · {{ firma.signingTime }}
                </span>
              </div>
              <div class="deasy-fila-imagen__acciones">
                <span
                  class="deasy-fila-imagen__marca"
                  role="img"
                  :aria-label="firma.valid ? 'Firma válida' : 'Firma no válida'"
                  :title="firma.valid ? 'Firma válida' : 'Firma no válida'"
                >
                  <component
                    :is="ilustracionDe(firma.valid ? 'firma-valida' : 'firma-invalida')"
                    class="deasy-fila-imagen__marca-imagen"
                    aria-hidden="true"
                  />
                </span>
                <AppBotonImagen
                  :imagen="ilustracionDe('ver-detalle')"
                  :label="`Ver el detalle de la firma de ${firma.signerName}`"
                  @click="abrirDetalle(firma)"
                />
              </div>
            </div>
          </li>
        </ul>
      </section>

      <!-- Buscar una cédula entre las firmas: opcional, por eso va al final y en una sola línea. -->
      <form v-if="firmas.length" class="flex items-end gap-2" @submit.prevent="validar()">
        <div class="flex min-w-0 flex-1 flex-col">
          <label :for="`${uid}-cedula`" class="deasy-form-label">¿Firmó una persona en concreto? Busca su cédula</label>
          <input :id="`${uid}-cedula`" v-model="cedula" type="text" class="deasy-control" placeholder="Ej. 0999999999" />
        </div>
        <AppBotonImagen
          :imagen="ilustracionDe('buscar')"
          label="Buscar la cédula en las firmas"
          :disabled="validando || !archivo || !cedula.trim()"
          @click="validar()"
        />
      </form>
    </template>
  </AppModalShell>

  <!-- EL DETALLE DE UNA FIRMA: modal anidado sobre el de validar. -->
  <AppModalShell
    ref="modalDetalle"
    :labelled-by="`${uid}-detalle-titulo`"
    :title="firmaAbierta?.signerName || 'Detalle de la firma'"
    :rotulo="firmaAbierta ? `Firma ${firmaAbierta.index} de ${firmas.length}` : ''"
    :imagen="ilustracionDe('firmas')"
    size="md"
    body-class="flex flex-col gap-4"
  >
    <template v-if="firmaAbierta">
      <div class="deasy-veredicto" :class="firmaAbierta.valid ? 'deasy-veredicto--ok' : 'deasy-veredicto--error'">
        <component
          :is="ilustracionDe(firmaAbierta.valid ? 'firma-valida' : 'firma-invalida')"
          class="deasy-veredicto__imagen"
          aria-hidden="true"
        />
        <div class="min-w-0">
          <p class="deasy-veredicto__titulo">{{ firmaAbierta.valid ? 'Firma válida' : 'Firma no válida' }}</p>
          <p class="deasy-veredicto__detalle">{{ explicacionDe(firmaAbierta) }}</p>
        </div>
      </div>

      <section class="flex flex-col gap-3">
        <h6 class="deasy-title deasy-title--block">La firma</h6>
        <dl class="deasy-ficha">
          <div v-for="dato in datosDeFirma" :key="dato.rotulo" :class="{ 'deasy-ficha__valor--ancho': dato.ancho }">
            <dt class="deasy-ficha__rotulo">{{ dato.rotulo }}</dt>
            <dd class="deasy-ficha__valor">{{ dato.valor }}</dd>
          </div>
        </dl>
      </section>

      <section class="flex flex-col gap-3">
        <h6 class="deasy-title deasy-title--block">El certificado</h6>
        <dl class="deasy-ficha">
          <div v-for="dato in datosDeCertificado" :key="dato.rotulo" :class="{ 'deasy-ficha__valor--ancho': dato.ancho }">
            <dt class="deasy-ficha__rotulo">{{ dato.rotulo }}</dt>
            <dd class="deasy-ficha__valor">{{ dato.valor }}</dd>
          </div>
        </dl>
      </section>

      <details class="deasy-card p-4">
        <summary class="cursor-pointer text-sm font-semibold text-primary">Informe técnico del validador</summary>
        <pre class="mt-3 max-h-72 overflow-auto whitespace-pre-wrap text-xs text-icon">{{ informeTecnico }}</pre>
      </details>
    </template>
  </AppModalShell>
</template>

<script setup>
/* EL MODAL DE VALIDAR DOCUMENTO, sacado de `FirmarPdf.vue` el 2026-12-02 (el skill deasy-frontend
 * pide partir ese fichero y no añadirle más). `FirmarPdf` sólo le pasa el PDF: `validar(archivo)`
 * abre el modal y llama a `SIGN_VALIDATE`; `reiniciar()` lo deja vacío. Si la validación falla, el
 * mensaje sale dentro del modal y además se emite `error`, para que el lanzador lo muestre también.
 */
import { computed, ref, useId } from "vue";
import { API_ROUTES } from "@/core/config/apiConfig";
import { Modal } from "@/shared/utils/modalController";
import { formatearFecha } from "@/shared/utils/fecha.js";
import { ilustracionDe } from "@/shared/components/ilustraciones/index.js";
import AppModalShell from "@/shared/components/modals/AppModalShell.vue";
import AppAlert from "@/shared/components/feedback/AppAlert.vue";
import AppEmpty from "@/shared/components/feedback/AppEmpty.vue";
import Loading from "@/shared/components/feedback/Loading.vue";
import AppTag from "@/shared/components/data/AppTag.vue";
import AppBotonImagen from "@/shared/components/buttons/AppBotonImagen.vue";

const emit = defineEmits(["error"]);

const uid = useId();
const NO_DISPONIBLE = "No disponible";

const modalValidacion = ref(null);
const modalDetalle = ref(null);
const archivo = ref(null);
const cedula = ref("");
const validando = ref(false);
const error = ref("");
const resultado = ref(null);
const firmaAbierta = ref(null);

const nombreArchivo = computed(() => archivo.value?.name || "");
const firmas = computed(() => resultado.value?.signatures || []);

const fecha = (valor) => formatearFecha(valor, "completa", { vacio: NO_DISPONIBLE });
const siNo = (valor) => (valor === true ? "Sí" : valor === false ? "No" : NO_DISPONIBLE);
const claveDe = (firma) => `${firma.index}-${firma.fieldName || firma.signerCedula || "firma"}`;

const aFila = (firma) => ({
  ...firma,
  signerCedula: firma.signerCedula || NO_DISPONIBLE,
  signerName:
    [firma.firstNames, firma.lastName, firma.secondLastName].filter(Boolean).join(" ")
    || firma.signerName
    || NO_DISPONIBLE,
  signingTime: fecha(firma.signingTime),
});

const veredicto = computed(() => {
  const total = firmas.value.length;
  const validas = resultado.value?.summary?.validSignatureCount ?? firmas.value.filter((f) => f.valid).length;
  const sellos = resultado.value?.summary?.timestampCount || 0;
  const conSellos = sellos ? ` Incluye ${sellos} sello(s) de tiempo.` : "";
  if (validas === total) {
    return {
      tono: "ok",
      imagen: ilustracionDe("firma-valida"),
      titulo: total === 1 ? "La firma es válida" : `Las ${total} firmas son válidas`,
      detalle: `El documento no cambió después de firmarse.${conSellos}`,
    };
  }
  const invalidas = total - validas;
  return {
    tono: "error",
    imagen: ilustracionDe("firma-invalida"),
    titulo: `${validas} de ${total} firmas son válidas`,
    detalle: `${invalidas === 1 ? "Una firma no es válida" : `${invalidas} firmas no son válidas`}: abre su detalle para ver por qué.${conSellos}`,
  };
});

/* El firmador ya avisa «El documento no contiene firmas embebidas»: el estado vacío lo dice. */
const avisos = computed(() =>
  (resultado.value?.warnings || []).filter((aviso) => !/no contiene firmas/i.test(aviso)),
);

const explicacionDe = (firma) => {
  if (firma.valid) return "La firma es íntegra y su certificado es de confianza.";
  const motivos = [];
  if (firma.intact === false) motivos.push("el documento cambió después de firmarse");
  if (firma.trusted === false) motivos.push("el certificado no es de una entidad de confianza");
  if (firma.revoked) motivos.push("el certificado está revocado");
  if (!motivos.length) return "El validador no la aceptó: mira el informe técnico.";
  const texto = motivos.join("; ");
  return `${texto.charAt(0).toUpperCase()}${texto.slice(1)}.`;
};

const datosDeFirma = computed(() => {
  const f = firmaAbierta.value;
  if (!f) return [];
  const estampa = f.timestampStatus === "Sí" && f.timestampTime ? `Sí, ${fecha(f.timestampTime)}` : f.timestampStatus || "No";
  return [
    { rotulo: "Cédula", valor: f.signerCedula },
    { rotulo: "Fecha de firmado", valor: f.signingTime },
    { rotulo: "Razón", valor: f.reason || NO_DISPONIBLE },
    { rotulo: "Localización", valor: f.location || NO_DISPONIBLE },
    { rotulo: "Íntegra (sin cambios)", valor: siNo(f.intact) },
    { rotulo: "Estampa de tiempo", valor: estampa },
  ];
});

const datosDeCertificado = computed(() => {
  const f = firmaAbierta.value;
  if (!f) return [];
  const datos = [
    { rotulo: "Entidad certificadora", valor: f.certificateAuthority || NO_DISPONIBLE },
    { rotulo: "De confianza", valor: siNo(f.trusted) },
    { rotulo: "Emitido", valor: fecha(f.certificateIssuedAt) },
    { rotulo: "Expira", valor: fecha(f.certificateExpiresAt) },
    { rotulo: "Revocación", valor: f.revocationStatus || NO_DISPONIBLE, ancho: true },
  ];
  if (f.extras?.issuer && f.extras.issuer !== f.certificateAuthority) datos.push({ rotulo: "Emisor completo", valor: f.extras.issuer, ancho: true });
  return datos;
});

const informeTecnico = computed(() => {
  const extras = firmaAbierta.value?.extras || {};
  const { validationDetails, ...resto } = extras;
  return [validationDetails, JSON.stringify(resto, null, 2)].filter(Boolean).join("\n\n");
});

const mostrar = (shell) => {
  if (!shell?.el) return;
  Modal.getOrCreateInstance(shell.el).show();
};

const abrirDetalle = (firma) => {
  firmaAbierta.value = firma;
  mostrar(modalDetalle.value);
};

const cabeceras = () => {
  const token = localStorage.getItem("token");
  return token ? { Authorization: `Bearer ${token}` } : {};
};

const validar = async (nuevo = null) => {
  if (nuevo) {
    archivo.value = nuevo;
    cedula.value = "";
  }
  if (!archivo.value) return;
  mostrar(modalValidacion.value);
  validando.value = true;
  error.value = "";
  resultado.value = null;
  try {
    const formData = new FormData();
    formData.append("pdf", archivo.value);
    if (cedula.value.trim()) formData.append("cedula", cedula.value.trim());
    const response = await fetch(API_ROUTES.SIGN_VALIDATE, { method: "POST", headers: cabeceras(), body: formData });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data?.error || data?.message || "No se pudo validar el documento.");
    resultado.value = { ...data, signatures: (data.signatures || []).map(aFila) };
  } catch (e) {
    error.value = e.message || "No se pudo validar el documento.";
    emit("error", error.value);
  } finally {
    validando.value = false;
  }
};

const reiniciar = () => {
  archivo.value = null;
  cedula.value = "";
  validando.value = false;
  error.value = "";
  resultado.value = null;
  firmaAbierta.value = null;
};

defineExpose({ validar, reiniciar });
</script>
