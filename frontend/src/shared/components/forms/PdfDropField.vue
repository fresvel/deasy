<template>
  <!-- LA VARIANTE `tile`: la tarjeta cuadrada de los menús, que además acepta un archivo. Misma
       lógica de soltar y de elegir; sólo cambia el dibujo. El texto de ayuda pasa a `title`. -->
  <!-- Con `abre`, la tarjeta es un botón: pulsarla emite `abrir` (abre lo suyo, p. ej. un modal) y
       soltar un archivo encima sigue emitiendo `files-selected`. Sin él, pulsar elige un archivo. -->
  <component
    :is="abre ? 'button' : 'label'"
    v-if="variant === 'tile'"
    :type="abre ? 'button' : undefined"
    :for="abre ? undefined : resolvedInputId"
    class="deasy-tile-simple deasy-tile-simple--soltar"
    :class="{ 'deasy-tile-simple--activa': active || internalActive, 'opacity-70': disabled }"
    :title="helpText || actionText"
    @click="abre && $emit('abrir')"
    @dragover.prevent="handleDragOver"
    @dragleave="handleDragLeave"
    @drop="handleDrop"
  >
    <input
      v-if="!abre"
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
  </component>
  <!-- LA ZONA DE SOLTAR (dueño, 2026-12-01): alta, con la imagen del TIPO de archivo que espera
       arriba y el texto debajo; el archivo elegido, debajo de la acción. La ayuda va en `title`.
       `inline` es la misma zona tumbada en una fila, para cuando va entre botones (la cabecera de
       la firma, la tarjeta del entregable). -->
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
      <span class="deasy-dropzone__textos">
        <span class="deasy-dropzone__accion">{{ actionText }}</span>
        <span v-if="nombreArchivo" class="deasy-dropzone__archivo" :title="nombreArchivo">{{ nombreArchivo }}</span>
      </span>
      <AppDeleteButton
        v-if="selectedFile"
        class="deasy-dropzone__quitar"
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
  /* `tile`: la tarjeta cuadrada de los menús de firma. `inline`: la zona tumbada en una fila,
     para cuando va entre botones. Cualquier otro valor, la zona alta. */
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
  },
  /* Sólo en `tile`: pulsar emite `abrir` en vez de abrir el selector de archivos. */
  abre: {
    type: Boolean,
    default: false
  }
});

const emit = defineEmits(["files-selected", "clear", "abrir"]);

const inputRef = ref(null);
const internalActive = ref(false);
const generatedId = `pdf-drop-field-${inputSequence += 1}`;

const resolvedInputId = computed(() => props.inputId || generatedId);

const hasFile = computed(() => props.filled || Boolean(props.selectedFile) || Boolean(props.fileName));
const nombreArchivo = computed(() => props.selectedFile?.name || props.fileName || "");

/* La imagen dice QUÉ archivo espera, leído de `accept`: si todo lo que acepta es de un tipo, la de
   ese tipo; si mezcla tipos, la de «subir». `application/octet-stream` no cuenta: es el comodín
   que acompaña al .p12. Un `icon` explícito gana. */
const TIPOS = [
  ["archivo-pdf", /pdf/],
  ["archivo-word", /\.docx?$|msword|wordprocessingml/],
  ["archivo-excel", /\.xlsx?$|ms-excel|spreadsheetml/],
  ["archivo-powerpoint", /\.pptx?$|powerpoint|presentationml/],
  ["archivo-certificado", /\.p12$|\.pfx$|pkcs12/]
];

const tipoDeAccept = (accept = "") => {
  const tipos = new Set(
    String(accept)
      .split(",")
      .map((parte) => parte.trim().toLowerCase())
      .filter((parte) => parte && parte !== "application/octet-stream")
      .map((parte) => TIPOS.find(([, patron]) => patron.test(parte))?.[0] || "otro")
  );
  return tipos.size === 1 && !tipos.has("otro") ? [...tipos][0] : "soltar-archivo";
};

const imagen = computed(() => props.icon || ilustracionDe(tipoDeAccept(props.accept)));

const wrapperClasses = computed(() => [
  "deasy-dropzone",
  { "opacity-70": props.disabled }
]);

const surfaceClasses = computed(() => ({
  "deasy-dropzone__surface--inline": props.variant === "inline",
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
