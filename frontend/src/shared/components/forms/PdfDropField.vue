<template>
  <!-- LA VARIANTE `tile`: la tarjeta cuadrada de los menús, que además acepta un archivo. Misma
       lógica de soltar y de elegir; sólo cambia el dibujo. El texto de ayuda pasa a `title`. -->
  <label
    v-if="variant === 'tile'"
    :for="resolvedInputId"
    class="deasy-tile-simple deasy-tile-simple--soltar"
    :class="{ 'deasy-tile-simple--activa': active || internalActive, 'opacity-70': disabled }"
    :title="helpText || actionText"
    @dragover.prevent="handleDragOver"
    @dragleave="handleDragLeave"
    @drop="handleDrop"
  >
    <input
      :id="resolvedInputId"
      ref="inputRef"
      type="file"
      class="sr-only"
      :accept="accept"
      :multiple="multiple"
      :disabled="disabled"
      :aria-label="title"
      @change="handleInputChange"
    />
    <component :is="icon" v-if="icon" class="deasy-tile-simple__icono" />
    <span class="deasy-tile-simple__nombre">{{ title }}</span>
  </label>
  <!-- LA ZONA DE SOLTAR, UN SOLO ASPECTO (2026-12-01): ilustración, una línea de texto —la acción, o
       el archivo elegido— y la papelera. La ayuda va en `title`. -->
  <div v-else :class="wrapperClasses">
    <label v-if="title" :for="resolvedInputId" class="deasy-dropzone__label deasy-rotulo">{{ title }}</label>

    <div
      class="deasy-dropzone__surface"
      :class="surfaceClasses"
      :title="helpText || undefined"
      @dragover.prevent="handleDragOver"
      @dragleave="handleDragLeave"
      @drop="handleDrop"
    >
      <component :is="imagen" class="deasy-dropzone__imagen" aria-hidden="true" />
      <input
        :id="resolvedInputId"
        ref="inputRef"
        type="file"
        class="deasy-dropzone__input"
        :accept="accept"
        :multiple="multiple"
        :disabled="disabled"
        :aria-label="title ? undefined : actionText"
        @change="handleInputChange"
        @dragover.prevent="handleDragOver"
        @dragleave="handleDragLeave"
        @drop.prevent.stop="handleDrop"
      />
      <span class="deasy-dropzone__texto deasy-rotulo">{{ nombreArchivo || actionText }}</span>
      <AppDeleteButton
        v-if="selectedFile"
        class="relative z-(--z-capa-elemento)"
        label="Quitar archivo"
        @click.stop="$emit('clear')"
      />
    </div>
  </div>
</template>

<script setup>
import { computed, ref } from "vue";
import AppDeleteButton from "@/shared/components/buttons/AppDeleteButton.vue";
import { ilustracionDe } from "@/shared/components/ilustraciones/index.js";

let inputSequence = 0;

const props = defineProps({
  title: {
    type: String,
    default: ""
  },
  actionText: {
    type: String,
    default: "Seleccionar archivo"
  },
  helpText: {
    type: String,
    default: ""
  },
  accept: {
    type: String,
    default: "application/pdf"
  },
  multiple: {
    type: Boolean,
    default: false
  },
  disabled: {
    type: Boolean,
    default: false
  },
  /* `tile`: la tarjeta cuadrada de los menús de firma. Cualquier otro valor da la zona de
     soltar, que tiene un solo aspecto. */
  variant: {
    type: String,
    default: "zona"
  },
  /* El nombre del archivo que ya hay, cuando el padre lo gestiona y no pasa `selectedFile`. */
  fileName: {
    type: String,
    default: ""
  },
  icon: {
    type: [Object, Function],
    default: null
  },
  active: {
    type: Boolean,
    default: false
  },
  selectedFile: {
    type: Object,
    default: null
  },
  // Señal explícita de "hay archivo" para usos donde el archivo se gestiona en el padre y no se pasa
  // selectedFile (p. ej. el wizard de plantillas). Si no se pasa, se deriva de selectedFile.
  filled: {
    type: Boolean,
    default: false
  },
  inputId: {
    type: String,
    default: ""
  }
});

const emit = defineEmits(["files-selected", "clear"]);

const inputRef = ref(null);
const internalActive = ref(false);
const generatedId = `pdf-drop-field-${inputSequence += 1}`;

const resolvedInputId = computed(() => props.inputId || generatedId);

const hasFile = computed(() => props.filled || Boolean(props.selectedFile) || Boolean(props.fileName));
const nombreArchivo = computed(() => props.selectedFile?.name || props.fileName || "");

/* La imagen: la de «subir» mientras está vacía y la del documento cuando ya tiene archivo. Un
   `icon` explícito sólo cambia la de vacía. */
const imagen = computed(() => (hasFile.value ? ilustracionDe("archivo-elegido") : props.icon || ilustracionDe("soltar-archivo")));

const wrapperClasses = computed(() => [
  "deasy-dropzone",
  { "opacity-70": props.disabled }
]);

const surfaceClasses = computed(() => ({
  "deasy-dropzone__surface--active": props.active || internalActive.value,
  "deasy-dropzone__surface--filled": hasFile.value && !props.disabled,
  "deasy-dropzone__surface--clickable": !props.disabled,
  "deasy-dropzone__surface--disabled": props.disabled
}));

const emitFiles = (files) => {
  const normalizedFiles = Array.from(files || []);
  if (!normalizedFiles.length || props.disabled) return;
  emit("files-selected", normalizedFiles);
  if (inputRef.value) {
    inputRef.value.value = "";
  }
};

const handleInputChange = (event) => {
  emitFiles(event.target.files);
};

const handleDragOver = () => {
  if (props.disabled) return;
  internalActive.value = true;
};

const handleDragLeave = () => {
  internalActive.value = false;
};

// Lee el File de una entrada del FileSystem API y le adjunta su ruta interna multinivel
// (fullPath: "/carpeta/sub/doc.pdf"), ya que webkitRelativePath no se rellena al arrastrar.
const readEntryFile = (entry) =>
  new Promise((resolve) => {
    entry.file(
      (file) => {
        try {
          file.relativePathOverride = String(entry.fullPath || entry.name).replace(/^\/+/, "");
        } catch {
          // File no extensible en algunos navegadores: se ignora y caera al nombre plano.
        }
        resolve(file);
      },
      () => resolve(null)
    );
  });

// readEntries devuelve los hijos por lotes; hay que invocarlo hasta que llegue un lote vacio.
const readDirectoryEntries = (directoryReader) =>
  new Promise((resolve) => {
    const collected = [];
    const readBatch = () => {
      directoryReader.readEntries(
        (batch) => {
          if (!batch.length) {
            resolve(collected);
            return;
          }
          collected.push(...batch);
          readBatch();
        },
        () => resolve(collected)
      );
    };
    readBatch();
  });

// Recorre recursivamente una entrada (archivo o carpeta multinivel) y devuelve todos los File.
const collectEntryFiles = async (entry) => {
  if (!entry) return [];
  if (entry.isFile) {
    const file = await readEntryFile(entry);
    return file ? [file] : [];
  }
  if (entry.isDirectory) {
    const children = await readDirectoryEntries(entry.createReader());
    const nested = await Promise.all(children.map(collectEntryFiles));
    return nested.flat();
  }
  return [];
};

const handleDrop = async (event) => {
  event.preventDefault();
  if (props.disabled) return;
  internalActive.value = false;

  // Las entradas del DataTransfer deben capturarse de forma SINCRONA antes de cualquier await,
  // porque el DataTransfer se invalida al terminar el handler.
  const items = event.dataTransfer?.items;
  const entries = items && items.length
    ? Array.from(items)
        .map((item) => (typeof item.webkitGetAsEntry === "function" ? item.webkitGetAsEntry() : null))
        .filter(Boolean)
    : [];

  if (entries.some((entry) => entry.isDirectory)) {
    const nested = await Promise.all(entries.map(collectEntryFiles));
    emitFiles(nested.flat());
    return;
  }

  emitFiles(event.dataTransfer?.files);
};
</script>
