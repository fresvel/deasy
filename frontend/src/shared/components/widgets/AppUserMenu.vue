<template>
  <div ref="raiz" class="deasy-user-menu">
    <button
      type="button"
      class="deasy-user-menu__trigger"
      :aria-expanded="abierto"
      aria-haspopup="menu"
      @click="abierto = !abierto"
    >
      <span class="deasy-user-menu__avatar">
        <img :src="foto || '/images/avatar.png'" alt="" class="block h-full w-full object-cover">
      </span>
      <span class="deasy-user-menu__nombre">{{ nombre }}</span>
      <IconChevronDown class="h-4 w-4 shrink-0 transition-transform" :class="{ 'rotate-180': abierto }" />
    </button>

    <div v-if="abierto" class="deasy-user-menu__panel" role="menu">
      <!-- CON IMÁGENES, COMO EL PANEL DE NOTIFICACIONES (dueño, 2026-12-01): la foto de la cuenta en la
           cabecera, a 48 px, y cada opción con su ilustración y una línea que dice qué hace. -->
      <div class="deasy-user-menu__cabecera">
        <span class="deasy-user-menu__foto">
          <img :src="foto || '/images/avatar.png'" alt="" class="block h-full w-full object-cover">
        </span>
        <div class="min-w-0">
          <p class="m-0 truncate text-sm font-semibold text-strong">{{ nombre }}</p>
          <p v-if="subtitulo" class="m-0 mt-0.5 truncate text-xs text-muted">{{ subtitulo }}</p>
        </div>
      </div>

      <router-link
        v-for="item in itemsVisibles"
        :key="item.to"
        :to="item.to"
        class="deasy-user-menu__item"
        role="menuitem"
        @click="abierto = false"
      >
        <component :is="item.imagen" class="h-8 w-8 shrink-0" />
        <span class="flex min-w-0 flex-col">
          <span>{{ item.label }}</span>
          <span class="text-xs font-normal text-muted">{{ item.detalle }}</span>
        </span>
      </router-link>
    </div>
  </div>
</template>

<script setup>
/* EL MENU DE PERFIL DE LA BARRA SUPERIOR — receta §3.5 de `layout-y-paginas.md`.
 *
 * Su disparador es `avatar + nombre + chevron que rota al abrir`, y el panel es **la card base**
 * (`rounded-2xl border bg-white p-3`) con `shadow-theme-lg` y `absolute right-0`. Eso se adopta
 * tal cual, porque es exactamente lo que este sistema ya tiene en `deasy-picker` y en el toast.
 *
 * ── LO QUE NO SE COPIA, Y POR QUE ──────────────────────────────────────────────────────────────
 * La propia referencia lo dice del bloque entero: **«sin trap de foco, sin Escape»**, y su
 * `v-click-outside` esta roto (usa el hook `created` de Vue 2, o sea que el dropdown no se cierra).
 * Un menu que no se cierra con `Escape` ni al pulsar fuera no es adoptable: aqui se cierra con las
 * dos cosas, y el disparador declara `aria-expanded` y `aria-haspopup`, que su markup no tiene.
 *
 * ── EL LOGOUT SALE DE LA BARRA Y ENTRA AQUI ────────────────────────────────────────────────────
 * Era el tercer boton redondo de la derecha. Su sitio natural es este menu —es lo que hace su
 * receta— y ademas libera espacio en una barra que ya lleva la navegacion primaria desde hoy.
 *
 * ⚠️ `/perfil` NO se ofrece a quien no tiene espacio de usuario (la cuenta que solo administra): el
 * guard la manda a `/admin`, asi que un item que lleva a una redireccion es un item roto. Es el
 * mismo motivo por el que «Inicio» no aparece en la navegacion primaria para esa cuenta. Quien
 * monta el menu lo decide y lo pasa en `puedeVerPerfil`.
 */
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { IconChevronDown } from "@tabler/icons-vue";
import IlusBusinessContact from "@/shared/components/ilustraciones/IlusBusinessContact.vue";
import IlusExport from "@/shared/components/ilustraciones/IlusExport.vue";

const props = defineProps({
  nombre: { type: String, default: "Usuario" },
  subtitulo: { type: String, default: "" },
  foto: { type: String, default: "" },
  /* `dossier` — el mismo permiso que condicionaba al item «Perfil» cuando vivia en la navegacion
     primaria. Viaja con el destino: si no puedes leer el dossier, el item no se ofrece. */
  puedeVerPerfil: { type: Boolean, default: true }
});

const abierto = ref(false);
const raiz = ref(null);

const items = [
  // «Mi perfil» lleva la imagen de la tarjeta «Mi dossier» de /home: es la misma página.
  { to: "/perfil", label: "Mi perfil", detalle: "Tu dossier y tus cargos", imagen: IlusBusinessContact, soloUsuario: true },
  { to: "/logout", label: "Cerrar sesión", detalle: "Salir de Deasy en este navegador", imagen: IlusExport, soloUsuario: false }
];

const itemsVisibles = computed(() =>
  items.filter((i) => !i.soloUsuario || props.puedeVerPerfil)
);

const cerrarSiEsFuera = (evento) => {
  if (!abierto.value) return;
  if (raiz.value && !raiz.value.contains(evento.target)) abierto.value = false;
};

const cerrarConEscape = (evento) => {
  if (evento.key === "Escape") abierto.value = false;
};

onMounted(() => {
  document.addEventListener("pointerdown", cerrarSiEsFuera);
  document.addEventListener("keydown", cerrarConEscape);
});

onBeforeUnmount(() => {
  document.removeEventListener("pointerdown", cerrarSiEsFuera);
  document.removeEventListener("keydown", cerrarConEscape);
});
</script>
