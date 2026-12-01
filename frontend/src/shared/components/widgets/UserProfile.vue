<template>
  <!-- ⚠️ EL CENTRADO VIVE AQUI DESDE EL 2026-08-16, y antes no hacia falta: la forma `compact`
       nacio para el rail de 80 px, que la centraba con su propio `items-center`. Al morir el rail
       (F4.C·B) el avatar se quedo pegado a la izquierda de una columna de 282, y no se noto hasta
       medir la distancia al centro. Una forma que depende de que su contenedor la centre no esta
       terminada: el centrado es suyo.
       📌 2026-12-01 (F32.P5.T7): aqui habia una segunda forma, la tarjeta completa (avatar,
       nombre, subtitulo y el token de firma), y la prop `compact` elegia entre las dos. Su unico
       montaje (`AppWorkspaceSidebar`) pasaba `compact`, asi que la tarjeta no se pintaba nunca: se
       borro con `subtitle`, `showSignatureDetails` y `compact`. El avatar es la unica forma. -->
  <div class="flex w-full justify-center">
    <button
      type="button"
      class="deasy-nav-avatar group"
      :class="{ 'cursor-pointer': editable, 'cursor-default': !editable }"
      :title="username"
      :aria-label="`Perfil de ${username}`"
      @click="handleImageClick"
    >
      <img :src="displayPhoto" alt="User Avatar" class="block h-full w-full rounded-2xl bg-white object-cover">
      <span
        v-if="signatureMarker"
        class="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border border-navy-deep bg-emerald-400"
        aria-hidden="true"
      ></span>
    </button>
    <input
      v-if="editable"
      ref="fileInput"
      type="file"
      accept="image/*"
      aria-label="Selecciona una foto de perfil"
      class="hidden"
      @change="onFileChange"
    >
  </div>
</template>

<script setup>
import { computed, defineProps, defineEmits, ref } from 'vue';

const props = defineProps({
    photo: {
        type: String,
        default: '/images/avatar.png'
    },
    username: {
        type: String,
        default: 'Usuario'
    },
    signatureMarker: {
        type: String,
        default: ''
    },
    editable: {
        type: Boolean,
        default: false
    }
});

const emit = defineEmits(['photo-selected']);

const fileInput = ref(null);
const displayPhoto = computed(() => props.photo || '/images/avatar.png');

const handleImageClick = () => {
    if (!props.editable) {
        return;
    }
    fileInput.value?.click();
};

const onFileChange = (event) => {
    const [file] = event.target.files || [];
    if (!file) {
        return;
    }
    emit('photo-selected', file);
    event.target.value = '';
};
</script>
