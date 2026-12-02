<template>
  <div :class="responsiveClass">
    <div :class="scrollClass || undefined">
      <table :class="resolvedTableClass">
        <thead v-if="showHeader">
          <tr>
            <!-- ⚠️ `??` Y NO `||`: un rótulo VACÍO es una decisión del llamante (la columna de la
                 casilla de selección, la del estado de verificación del dossier), no un olvido.
                 Con `||` la tabla caía al `name` y la cabecera decía «sera» o «select» (F32.P5.T12).
                 Sólo cae al `name` quien no declara `label`. Lo que no se ve pero se anuncia va en
                 `srLabel`. -->
            <th v-for="field in fields" :key="field.name" :class="headerCellClass">
              {{ field.label ?? field.name }}<span v-if="!field.label && field.srLabel" class="sr-only">{{ field.srLabel }}</span>
            </th>
            <th v-if="$slots.actions" :class="[headerCellClass, actionsHeaderClass]">{{ actionsLabel }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-if="rows.length === 0">
            <td :colspan="fields.length + ($slots.actions ? 1 : 0)" :class="emptyCellClass">
              <!-- El vacío de toda tabla es `AppEmpty`, con su bandeja: antes era un `<p>` suelto. -->
              <slot name="empty">
                <AppEmpty>{{ emptyText }}</AppEmpty>
              </slot>
            </td>
          </tr>
          <tr v-for="row in rows" :key="rowKey(row)" :class="rowClass">
            <slot name="row" :row="row" :fields="fields">
              <td v-for="field in fields" :key="field.name" :class="bodyCellClass">
                <slot name="cell" :row="row" :field="field">
                  {{ row[field.name] }}
                </slot>
              </td>
              <td v-if="$slots.actions" :class="[bodyCellClass, actionsBodyClass]">
                <slot name="actions" :row="row" />
              </td>
            </slot>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<script setup>
import { computed } from "vue";
import AppEmpty from "@/shared/components/feedback/AppEmpty.vue";

const props = defineProps({
  fields: {
    type: Array,
    default: () => []
  },
  rows: {
    type: Array,
    default: () => []
  },
  rowKey: {
    type: Function,
    required: true
  },
  emptyText: {
    type: String,
    default: "No hay registros disponibles"
  },
  actionsLabel: {
    type: String,
    default: "Acción"
  },
  tableClass: {
    type: String,
    default: ""
  },
  showHeader: {
    type: Boolean,
    default: true
  },
  responsiveClass: {
    type: String,
    default: "deasy-table-responsive"
  },
  scrollClass: {
    type: String,
    default: ""
  },
  headerCellClass: {
    type: String,
    default: "text-start"
  },
  bodyCellClass: {
    type: String,
    default: ""
  },
  /* `admin-action-col` acompañaba a estos dos por defecto y **no la declara ningun CSS**: viajaba
     al DOM de cada tabla sin pintar nada. La cazo la señal nueva de `check:orphan-classes` en su
     primera ejecucion (2026-08-17), y no la habia visto nadie porque vivia en un valor por
     defecto de JavaScript, no en un atributo. */
  actionsHeaderClass: {
    type: String,
    default: "text-start"
  },
  actionsBodyClass: {
    type: String,
    default: "text-end"
  },
  rowClass: {
    type: String,
    default: ""
  },
  emptyCellClass: {
    type: String,
    /* El texto, el color y el centrado los pone `AppEmpty`; la celda sólo separa su caja del borde. */
    default: "p-4"
  }
});

const resolvedTableClass = computed(() => props.tableClass || "deasy-table");
</script>
