<template>
  <s-menu :show="show" @close-mobile="$emit('close-mobile')">
    <!-- En escritorio la barra no se pliega (F33.P3.T15): se fueron el rail de 88 px, el vistazo al
         pasar el ratón o el foco y el plegado por clic fuera. -->
    <div class="deasy-sidebar">
      <!-- ══ AQUI VIVIA EL RAIL DE 80 px — retirado el 2026-08-16 (F4.C·B) ═════════════════════
           La barra lateral llevaba DOS navegaciones a la vez: este rail con la primaria (Inicio ·
           Procesos · Sistema) y el panel de al lado con la secundaria. Eran 424 px de ancho fijo
           en escritorio, frente a los 290 de la receta de TailAdmin, que monta UNA sola barra.

           Por decision del dueño la primaria sube al HEADER y aqui queda solo la secundaria. Se
           eligio esa colocacion sobre la alternativa —meter los tres destinos como primer nivel
           del mismo arbol, que es lo que hace su `layout-one`— porque aquella habria añadido un
           TERCER nivel de profundidad: llegar a «Tareas» pasaria de dos clics a tres.

           Con el rail se van tres cosas mas:
             · el avatar COMPACTO, que era una segunda copia del `UserProfile` de aqui abajo;
             · el logo pequeño del rail, ya duplicado con el del panel;
             · el doble renderizado del slot `rail`, que se pintaba una vez aqui (escritorio) y
               otra en `deasy-sidebar__rail-mobile` (movil). El mismo menu estaba DOS VECES en el
               DOM, con una copia oculta por `hidden`/`xl:hidden`.
           ══════════════════════════════════════════════════════════════════════════════════════ -->
      <div
        class="deasy-sidebar__flyout"
        :class="containerClass"
      >
        <!-- SOLO EL AVATAR, CENTRADO — decision del dueño, 2026-08-16.
             Aqui iba la tarjeta completa: avatar + nombre + subtitulo + el bloque del token de
             firma. Se va entera y usa el modo `compact`, que YA EXISTIA en el componente (era el
             del rail que murio esta misma tarde) — o sea que no hay forma nueva, hay una que
             estaba sin consumidor.

             📌 El bloque del token NO se pierde: no se pintaba nunca. `showSignatureDetails` llega
             desde `showSidebarSignatureDetails` de `AppWorkspaceShell`, y **ninguna vista lo pasa**,
             asi que su `v-if` era falso en las seis. Comprobado antes de quitarlo.
             📌 2026-12-01 (F32.P5.T7): la forma completa de `UserProfile`, que sólo se montaba
             aquí sin `compact`, se borró con sus props (`subtitle`, `showSignatureDetails`); el
             avatar es ya la única forma y `compact` dejó de existir. Con ella se fueron aquí
             `profileSubtitle`, `showSignatureDetails` y `showLogo` (el shell lo pasaba a `false`
             siempre, así que el logo de este bloque no se pintaba nunca). -->
        <UserProfile
          :photo="photo"
          :username="username"
          :signature-marker="signatureMarker"
          :editable="editable"
          @photo-selected="$emit('photo-selected', $event)"
        />
        <slot />
      </div>
    </div>
  </s-menu>
</template>

<script setup>
import SMenu from "@/layouts/menus/SMenu.vue";
import UserProfile from "@/shared/components/widgets/UserProfile.vue";

defineProps({
  show: {
    type: Boolean,
    default: false
  },
  photo: {
    type: String,
    default: "/images/avatar.png"
  },
  username: {
    type: String,
    default: "Usuario"
  },
  signatureMarker: {
    type: String,
    default: ""
  },
  editable: {
    type: Boolean,
    default: false
  },
  containerClass: {
    type: [String, Array, Object],
    default: "flex flex-col gap-0 h-full"
  }
});

defineEmits(["close-mobile", "photo-selected"]);
</script>
