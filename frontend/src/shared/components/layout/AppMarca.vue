<!-- LA MARCA DE DEASY: la «D» es un documento, la cola de la «y» subraya la palabra hasta la «D» y,
     sobre la «y», una rúbrica. Elegida por el dueño el 2026-12-01 entre ~15 variantes.
     Las letras son trazados de Red Hat Display Bold (OFL), no texto: la marca no depende de la
     fuente que cargue la página. Medidas: la «D» va del final de la cola de la «y» al tope de la
     rúbrica; la rúbrica se centra entre las ramas de la «y» y mide su ancho; el hueco rúbrica–«y»
     es el mismo que «D»–«e».
     Los colores no están aquí: cada relleno es una clase `deasy-marca__*` de layout.css, que lee de
     un token. El generador (Python + fontTools) no está en el repo; si hay que redibujarla, se
     pide de nuevo. -->
<!-- Es la ÚNICA marca de la aplicación (2026-12-02): la barra y las pantallas sin sesión (entrada,
     registro, recuperar, bootstrap) dibujan esta. Hasta entonces las segundas seguían con el PNG
     anterior, y la misma persona veía dos logos según hubiera entrado o no. El favicon es su «D»
     (`public/favicon.svg`), con los mismos colores escritos en hex porque un favicon no lee tokens. -->
<template>
  <component :is="raiz" v-bind="atributos" class="deasy-marca" :class="`deasy-marca--${contexto}`">
    <!-- Por debajo de `sm` la barra no tiene sitio para la palabra (a 375 px ya iba justa): sólo la «D».
         En las pantallas de acceso sí lo hay, y la marca va siempre entera. -->
    <svg v-if="contexto === 'barra'" class="deasy-marca__svg deasy-marca__svg--d" viewBox="0 56.78 89.48 114.72" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path class="deasy-marca__d" d="M0 56.78h36.71a52.77 52.77 0 0 1 52.77 52.77v9.18a52.77 52.77 0 0 1 -52.77 52.77h-36.71z"/>
      <path class="deasy-marca__hoja" d="M13.77 70.54h22.94a39.01 39.01 0 0 1 39.01 39.01v9.18a39.01 39.01 0 0 1 -39.01 39.01h-22.94z"/>
      <polygon class="deasy-marca__esquina" points="13.77,70.54 43.59,70.54 13.77,100.37"/>
      <rect class="deasy-marca__renglon" x="27.53" y="100.66" width="36.71" height="8.6" rx="4.3"/>
      <rect class="deasy-marca__renglon" x="27.53" y="115.57" width="27.53" height="8.6" rx="4.3"/>
      <rect class="deasy-marca__renglon" x="27.53" y="130.49" width="36.71" height="8.6" rx="4.3"/>
    </svg>
    <svg class="deasy-marca__svg" :class="{ 'deasy-marca__svg--completa': contexto === 'barra' }" viewBox="0 56.78 305.24 114.72" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <defs><clipPath :id="corte"><path clip-rule="evenodd" d="M-50 -50H900V300H-50Z M-50 150.50H259.70V300H-50Z"/></clipPath></defs>
      <rect class="deasy-marca__firma" x="44.74" y="161.17" width="215.46" height="10.33"/>
      <path class="deasy-marca__d" d="M0 56.78h36.71a52.77 52.77 0 0 1 52.77 52.77v9.18a52.77 52.77 0 0 1 -52.77 52.77h-36.71z"/>
      <path class="deasy-marca__hoja" d="M13.77 70.54h22.94a39.01 39.01 0 0 1 39.01 39.01v9.18a39.01 39.01 0 0 1 -39.01 39.01h-22.94z"/>
      <polygon class="deasy-marca__esquina" points="13.77,70.54 43.59,70.54 13.77,100.37"/>
      <rect class="deasy-marca__renglon" x="27.53" y="100.66" width="36.71" height="8.6" rx="4.3"/>
      <rect class="deasy-marca__renglon" x="27.53" y="115.57" width="27.53" height="8.6" rx="4.3"/>
      <rect class="deasy-marca__renglon" x="27.53" y="130.49" width="36.71" height="8.6" rx="4.3"/>
      <path class="deasy-marca__letra" d="M123.57 150.95Q115.93 150.95 109.73 147.4Q103.54 143.85 99.92 137.81Q96.3 131.76 96.3 124.26Q96.3 116.82 99.77 110.8Q103.24 104.77 109.18 101.23Q115.13 97.68 122.42 97.68Q129.66 97.68 135.33 101.27Q141 104.87 144.29 111.04Q147.59 117.21 147.59 125V128.13H108.16Q109 131.85 111.21 134.77Q113.42 137.69 116.78 139.35Q120.14 141.02 124.11 141.02Q127.72 141.02 130.93 139.89Q134.14 138.76 136.34 136.71L143.93 143.87Q139.34 147.51 134.45 149.23Q129.56 150.95 123.57 150.95ZM108.11 119.58H136.02Q135.32 116.02 133.32 113.3Q131.31 110.58 128.45 109.02Q125.58 107.46 122.17 107.46Q118.65 107.46 115.74 108.97Q112.83 110.48 110.84 113.2Q108.86 115.92 108.11 119.58Z"/>
      <path class="deasy-marca__letra" d="M171.88 150.9Q166.34 150.9 162.09 148.9Q157.84 146.9 155.44 143.36Q153.04 139.81 153.04 135.16Q153.04 127.82 158.61 123.69Q164.18 119.57 173.92 119.57Q181.09 119.57 187.3 122.04V117.4Q187.3 112.38 184.32 109.87Q181.33 107.36 175.57 107.36Q172.16 107.36 168.36 108.38Q164.57 109.41 159.72 111.66L155.45 102.92Q161.39 100.17 166.7 98.85Q172.01 97.53 177.35 97.53Q187.58 97.53 193.2 102.39Q198.82 107.26 198.82 116.2V150.0H187.3V145.93Q184 148.49 180.19 149.7Q176.39 150.9 171.88 150.9ZM164.21 134.91Q164.21 138.28 167.1 140.32Q169.99 142.35 174.75 142.35Q178.47 142.35 181.6 141.35Q184.74 140.34 187.3 138.17V130.05Q184.59 128.68 181.63 128.05Q178.67 127.42 175.2 127.42Q170.09 127.42 167.15 129.43Q164.21 131.45 164.21 134.91Z"/>
      <path class="deasy-marca__letra" d="M227.25 151.0Q220.41 151.0 214.49 149.1Q208.58 147.19 204.24 143.64L210.3 135.85Q214.54 138.95 218.69 140.5Q222.84 142.06 227.05 142.06Q232.07 142.06 235.15 140.22Q238.24 138.38 238.24 135.41Q238.24 133 236.46 131.59Q234.67 130.18 230.86 129.63L221.27 128.23Q213.58 127.08 209.68 123.36Q205.79 119.64 205.79 113.5Q205.79 108.71 208.36 105.14Q210.93 101.57 215.6 99.6Q220.26 97.62 226.55 97.62Q232.2 97.62 237.44 99.22Q242.68 100.82 247.43 104.13L241.66 111.78Q237.41 109.07 233.49 107.82Q229.56 106.57 225.56 106.57Q221.39 106.57 218.83 108.25Q216.27 109.94 216.27 112.66Q216.27 115.18 218.07 116.54Q219.88 117.89 224.04 118.49L233.63 119.89Q241.27 120.94 245.27 124.66Q249.27 128.38 249.27 134.42Q249.27 139.17 246.37 142.91Q243.47 146.66 238.53 148.83Q233.59 151.0 227.25 151.0Z"/>
      <path class="deasy-marca__firma" :clip-path="`url(#${corte})`" d="M259.7 171.5Q258.06 171.5 256.54 171.35Q255.02 171.2 254.02 170.95V160.77Q255.87 161.17 258.62 161.17Q265.8 161.17 268.86 153.86L270.39 150.29L250.04 98.53H263L276.99 135.8L292.58 98.53H305.24L280.87 155.3Q278.38 161.13 275.44 164.69Q272.5 168.26 268.69 169.88Q264.88 171.5 259.7 171.5Z"/>
      <path class="deasy-marca__firma" d="M250.80 82.83 L251.92 81.76 L252.84 80.66 L253.69 79.60 L254.50 78.57 L255.27 77.60 L256.01 76.67 L256.72 75.79 L257.40 74.96 L258.06 74.18 L258.69 73.45 L259.29 72.78 L259.87 72.15 L260.43 71.58 L260.95 71.06 L261.45 70.60 L261.92 70.19 L262.35 69.83 L262.76 69.53 L263.13 69.28 L263.45 69.08 L263.73 68.94 L263.96 68.85 L264.14 68.80 L264.25 68.79 L264.29 68.80 L264.28 68.84 L264.20 68.87 L264.08 68.89 L263.93 68.89 L263.78 68.88 L263.65 68.85 L263.56 68.82 L263.50 68.81 L263.49 68.83 L263.52 68.90 L263.58 69.01 L263.67 69.18 L263.78 69.41 L263.90 69.70 L264.04 70.04 L264.18 70.44 L264.32 70.89 L264.46 71.40 L264.60 71.95 L264.73 72.55 L264.87 73.20 L265.00 73.90 L265.12 74.64 L265.24 75.43 L265.37 76.36 L265.54 77.32 L265.76 78.27 L266.03 79.18 L266.38 80.08 L266.82 80.96 L267.38 81.82 L268.09 82.65 L268.97 83.39 L270.00 83.99 L271.11 84.40 L272.22 84.60 L273.27 84.62 L274.23 84.51 L275.10 84.31 L275.89 84.05 L276.64 83.74 L277.34 83.40 L278.01 83.03 L278.67 82.63 L279.32 82.21 L279.97 81.77 L280.62 81.30 L281.28 80.82 L281.94 80.32 L282.62 79.80 L283.30 79.27 L284.00 78.72 L284.70 78.16 L285.43 77.60 L286.17 77.02 L286.92 76.44 L287.69 75.85 L288.48 75.26 L289.29 74.67 L290.11 74.08 L290.95 73.50 L291.81 72.91 L292.69 72.34 L293.60 71.77 L294.52 71.22 L295.47 70.67 L296.45 70.14 L297.45 69.62 L298.47 69.12 L299.53 68.63 L300.61 68.16 L301.73 67.70 L302.89 67.25 L304.08 66.79 L305.32 66.18 L305.15 64.48 L303.77 64.13 L302.39 64.02 L301.03 64.00 L299.68 64.06 L298.36 64.18 L297.05 64.36 L295.77 64.59 L294.51 64.86 L293.28 65.18 L292.07 65.53 L290.89 65.91 L289.74 66.33 L288.62 66.76 L287.53 67.22 L286.46 67.70 L285.43 68.20 L284.44 68.70 L283.47 69.21 L282.53 69.72 L281.63 70.24 L280.76 70.75 L279.93 71.25 L279.13 71.74 L278.36 72.22 L277.63 72.68 L276.93 73.12 L276.28 73.53 L275.66 73.92 L275.09 74.26 L274.56 74.58 L274.07 74.85 L273.65 75.07 L273.28 75.24 L272.99 75.37 L272.79 75.44 L272.68 75.46 L272.70 75.45 L272.85 75.43 L273.13 75.44 L273.52 75.51 L273.95 75.66 L274.34 75.89 L274.63 76.13 L274.80 76.32 L274.86 76.41 L274.84 76.37 L274.77 76.19 L274.68 75.88 L274.57 75.44 L274.45 74.84 L274.31 73.96 L274.13 73.01 L273.93 72.09 L273.72 71.20 L273.50 70.34 L273.25 69.51 L272.99 68.71 L272.71 67.94 L272.40 67.20 L272.07 66.48 L271.72 65.79 L271.33 65.12 L270.91 64.48 L270.45 63.86 L269.94 63.27 L269.38 62.71 L268.75 62.19 L268.06 61.73 L267.31 61.34 L266.50 61.02 L265.65 60.81 L264.78 60.71 L263.92 60.71 L263.08 60.81 L262.28 61.01 L261.52 61.27 L260.81 61.60 L260.13 61.99 L259.49 62.42 L258.88 62.90 L258.30 63.41 L257.73 63.97 L257.18 64.57 L256.64 65.21 L256.12 65.89 L255.60 66.62 L255.08 67.39 L254.58 68.20 L254.07 69.06 L253.58 69.97 L253.08 70.93 L252.59 71.93 L252.11 72.99 L251.63 74.10 L251.17 75.26 L250.71 76.48 L250.27 77.76 L249.85 79.10 L249.47 80.51 L249.27 82.06z"/>
    </svg>
  </component>
</template>

<script setup>
import { computed, useId } from "vue";
import { RouterLink } from "vue-router";

const props = defineProps({
  to: { type: [String, Object], default: "" },
  ariaLabel: { type: String, default: "Deasy" },
  /** Dónde se pinta: `barra`, sobre el marco oscuro (letra clara, 40 px, sólo la «D» en móvil);
   *  `acceso`, sobre la tarjeta blanca de las pantallas sin sesión (letra oscura, 64 px, entera). */
  contexto: {
    type: String,
    default: "barra",
    validator: (valor) => ["barra", "acceso"].includes(valor)
  }
});

/* El recorte de la «y» va por id; con dos marcas en la misma página, un id fijo se repetiría. */
const corte = `deasy-marca-corte-${useId()}`;

const raiz = computed(() => (props.to ? RouterLink : "div"));
const atributos = computed(() =>
  props.to ? { to: props.to, "aria-label": props.ariaLabel } : { role: "img", "aria-label": props.ariaLabel }
);
</script>
