<template>
  <template v-if="rige === false">
    <span v-if="compacto" class="text-xs font-medium text-warning" data-aviso="proceso-sin-vigor">
      {{ AVISO_PROCESO_SIN_VIGOR }}
    </span>
    <AppAlert v-else variant="warning" data-aviso="proceso-sin-vigor">
      {{ AVISO_PROCESO_SIN_VIGOR }}
    </AppAlert>
  </template>
</template>

<script setup>
/*
 * EL AVISO DE QUE EL PROCESO NO ESTÁ EN VIGOR, en un solo sitio.
 *
 * Lo pintan tres modales: el de activar una versión y los DOS de lanzar (el de la tabla de periodos
 * y el del cohete de la fila de una versión). Cada uno escribía su `v-if` y su marcado, y por eso
 * al segundo de lanzar le faltaba: se lanzaba la versión de un proceso que no rige sin que nada lo
 * dijera (F36.P6.T7). Quien abra un cuarto sitio monta este componente; no copia la condición.
 *
 * `rige` es el dato del servidor (`proceso_rige`), y sólo `false` avisa: `null` o `undefined` es
 * «no se pudo leer», y no se afirma lo que no se leyó.
 *
 * `compacto` lo deja en una línea de texto, para la fila de una lista; sin él es una alerta.
 */
import AppAlert from "@/shared/components/feedback/AppAlert.vue";
import { AVISO_PROCESO_SIN_VIGOR } from "@/modules/admin/composables/processes/useEstadoDelProceso.js";

defineProps({
  rige: { type: Boolean, default: null },
  compacto: { type: Boolean, default: false }
});
</script>
