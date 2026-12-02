<template>
  <TarjetaCertificados v-if="lanzador.certificados" :id="lanzador.id" />
  <PdfDropField
    v-else-if="lanzador.pdf"
    :id="lanzador.id"
    variant="tile"
    :title="lanzador.titulo"
    :help-text="lanzador.ayuda"
    :icon="ilustracionDe(lanzador.ilustracion)"
    :input-id="lanzador.inputId"
    :multiple="lanzador.multiple"
    @files-selected="$emit('archivos', $event)"
  />
  <AppNavCard
    v-else
    :id="lanzador.id"
    simple
    :title="lanzador.titulo"
    :description="lanzador.ayuda"
    :icon="ilustracionDe(lanzador.ilustracion)"
    @click="$emit('abrir')"
  />
</template>

<script setup>
/* UNA TARJETA DEL CENTRO DE FIRMAS. Las que aceptan un PDF son zonas de soltar (borde
 * discontinuo); las demás, tarjetas que abren algo. Va aparte porque `FirmarPdf` la pinta en dos
 * sitios —dentro del panel con pestaña de la página y suelta en los modales— y así el marcado
 * de cada tarjeta se escribe una vez. Quién hace qué al soltar o al pulsar lo decide `FirmarPdf`.
 *
 *   lanzador: { modo, id, pdf, titulo, ayuda, ilustracion, inputId?, multiple? }
 *   o { certificados: true }: la tarjeta de certificados, que trae su propio modal.
 */
import PdfDropField from "@/shared/components/forms/PdfDropField.vue";
import TarjetaCertificados from "@/modules/firmas/components/TarjetaCertificados.vue";
import AppNavCard from "@/shared/components/layout/AppNavCard.vue";
import { ilustracionDe } from "@/shared/components/ilustraciones/index.js";

defineProps({
  lanzador: { type: Object, required: true }
});

defineEmits(["archivos", "abrir"]);
</script>
