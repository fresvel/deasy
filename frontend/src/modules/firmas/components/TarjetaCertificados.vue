<template>
  <!-- LA TARJETA DE CERTIFICADOS DE FIRMA (dueño, 2026-12-01). La misma en /home/firmas y en
       /perfil: pulsarla abre el modal de certificados; soltar un .p12 encima lo abre con ese
       archivo ya en el formulario, listo para agregar. Sustituye a la página
       /perfil/certificados-firma, que era una ruta para un solo panel. -->
  <PdfDropField
    :id="id || undefined"
    variant="tile"
    abre
    title="Certificados de firma"
    help-text="Gestiona tus certificados digitales. Suelta un .p12 para agregarlo."
    accept=".p12,application/x-pkcs12"
    :icon="ilustracionDe('certificados-firma')"
    @abrir="abrir(null)"
    @files-selected="abrir(soloP12($event))"
  />

  <AppModalShell
    controlled
    :open="abierto"
    labelled-by="certificados-firma-modal"
    title="Certificados de firma"
    :imagen="ilustracionDe('certificados-firma')"
    size="xl"
    @close="abierto = false"
  >
    <UserCertificatesPanel v-if="abierto" title="" description="" :archivo-inicial="archivo" />
  </AppModalShell>
</template>

<script setup>
import { ref } from "vue";
import PdfDropField from "@/shared/components/forms/PdfDropField.vue";
import AppModalShell from "@/shared/components/modals/AppModalShell.vue";
import UserCertificatesPanel from "@/modules/firmas/components/UserCertificatesPanel.vue";
import { ilustracionDe } from "@/shared/components/ilustraciones/index.js";

/* El `id` es el ancla del aside en /home/firmas (F33.P3.T4). Va por prop y no cae solo: la
   tarjeta y su modal son dos raíces. */
defineProps({ id: { type: String, default: "" } });

const abierto = ref(false);
const archivo = ref(null);

/* Soltar otra cosa que un .p12 abre el modal igual, pero sin archivo: el formulario no se llena
   con algo que el servidor va a rechazar. */
const soloP12 = (archivos = []) => archivos.find((f) => /\.p12$/i.test(f?.name || "")) || null;

/* El panel se monta al abrir (`v-if`): así carga la lista al día y el archivo soltado entra como
   archivo inicial, sin restos de la vez anterior. */
const abrir = (elegido) => {
  archivo.value = elegido;
  abierto.value = true;
};
</script>
