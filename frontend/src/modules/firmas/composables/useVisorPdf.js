/* EL VISOR DE UN PDF EN EL QUE SE COLOCAN CAMPOS DE FIRMA.
 *
 * Estaba escrito dos veces, en `FirmarPdf.vue` y en `MultiSignerPanel.vue`, con la misma forma: pintar
 * una página en un lienzo, convertir píxeles de pantalla a puntos del PDF, seguir al puntero con la
 * caja fantasma y colocar una caja del tamaño fijo centrada en el clic. El defecto 1.7 estaba en los
 * dos y hubo que corregirlo en los dos (ver el comentario de `vistaPrevia`). Desde 2026-12-02 lo usan
 * la solicitud de firmas (`ModalSolicitarFirmas`) y el multifirmador; el firmador de un paso de
 * proceso (`FirmarPdf`) aún lleva su copia.
 *
 * Lo que NO hace: decidir qué es un campo ni guardarlo. Devuelve la selección en puntos del PDF y
 * quien lo usa la convierte en su campo (con firmante, con página contada desde el final…). */
import { computed, nextTick, onBeforeUnmount, ref } from "vue";
import { pdfjsLib } from "@/core/utils/pdfjsSetup";

/* El tamaño de un campo de firma, en puntos del PDF. Lo comparten todos los firmadores y el signer. */
export const ANCHO_CAMPO = 124;
export const ALTO_CAMPO = 48;

const OPCIONES_DE_CARGA = { enableXfa: true, stopAtErrors: false };

/* La caja de `ancho`×`alto` centrada en (x, y) sin salirse del visor. En píxeles de pantalla. */
export const cajaCentrada = ({ x, y, anchoVisor, altoVisor, ancho, alto }) => {
  const maxLeft = Math.max(0, anchoVisor - ancho);
  const maxTop = Math.max(0, altoVisor - alto);
  return {
    left: Math.min(Math.max(x - ancho / 2, 0), maxLeft),
    top: Math.min(Math.max(y - alto / 2, 0), maxTop),
    width: ancho,
    height: alto
  };
};

/* De una caja en píxeles a la selección en puntos del PDF, con el origen abajo a la izquierda como
   lo cuenta el PDF. `aPdf` convierte una longitud. */
export const seleccionDeCaja = (caja, { pagina, altoPaginaPdf, aPdf }) => ({
  page: pagina,
  x1: Number(aPdf(caja.left).toFixed(2)),
  y1: Number((altoPaginaPdf - aPdf(caja.top)).toFixed(2)),
  x2: Number(aPdf(caja.left + caja.width).toFixed(2)),
  y2: Number((altoPaginaPdf - aPdf(caja.top + caja.height)).toFixed(2))
});

const enPixeles = (caja) => ({
  left: `${caja.left}px`,
  top: `${caja.top}px`,
  width: `${caja.width}px`,
  height: `${caja.height}px`
});

/**
 * @param {object} refs
 * @param {import("vue").Ref<HTMLElement|null>} refs.contenedor  el que da el ancho disponible
 * @param {import("vue").Ref<HTMLElement|null>} refs.visor       el que envuelve al lienzo y a las cajas
 * @param {import("vue").Ref<HTMLCanvasElement|null>} refs.lienzo
 */
export const useVisorPdf = ({ contenedor, visor, lienzo }) => {
  let documento = null;
  let tareaDePintado = null;
  let observador = null;
  let anchoObservado = null;
  let esperaDeRedimension = null;

  const paginaActual = ref(1);
  const paginaEscrita = ref(1);
  const totalPaginas = ref(0);
  const altoPaginaPdf = ref(0);
  const anchoPaginaPdf = ref(0);
  /* Píxeles de lienzo por punto del PDF, y píxeles de lienzo por píxel de pantalla. `SignatureBox`
     necesita los dos para dibujar un campo guardado en puntos. */
  const escalaPdf = ref(1);
  const escalaPantalla = ref(1);
  const error = ref("");
  /* ⚠️ SIN CENTINELA `display` (defecto 1.7): «el puntero está sobre el PDF» lo dice `punteroDentro`,
     que se enciende en la misma llamada que escribe la posición. No hay una tercera condición. */
  const vistaPrevia = ref({});
  const punteroDentro = ref(false);

  const hayDocumento = computed(() => totalPaginas.value > 0);
  const puedeRetroceder = computed(() => paginaActual.value > 1);
  const puedeAvanzar = computed(() => paginaActual.value < totalPaginas.value);

  const rectVisor = () => visor.value?.getBoundingClientRect() || null;

  const medirEscalaPantalla = () => {
    const rect = rectVisor();
    if (!rect?.width || !lienzo.value?.width) return 1;
    return lienzo.value.width / rect.width;
  };

  const aPdf = (pixeles) => (pixeles * medirEscalaPantalla()) / escalaPdf.value;
  const aPantalla = (puntos) => (puntos * escalaPdf.value) / medirEscalaPantalla();

  const pintarPagina = async (numero) => {
    if (!documento || !lienzo.value) return;
    try {
      const pagina = await documento.getPage(numero);
      const base = pagina.getViewport({ scale: 1 });
      altoPaginaPdf.value = base.height;
      anchoPaginaPdf.value = base.width;
      const anchoDisponible = contenedor.value?.clientWidth || base.width;
      escalaPdf.value = anchoDisponible / base.width;
      const vista = pagina.getViewport({ scale: escalaPdf.value });
      lienzo.value.width = vista.width;
      lienzo.value.height = vista.height;
      if (visor.value) {
        visor.value.style.width = `${vista.width}px`;
        visor.value.style.height = `${vista.height}px`;
      }
      try { tareaDePintado?.cancel(); } catch { /* ya terminó */ }
      tareaDePintado = pagina.render({ canvasContext: lienzo.value.getContext("2d"), viewport: vista });
      await tareaDePintado.promise;
      escalaPantalla.value = medirEscalaPantalla();
      paginaActual.value = numero;
      paginaEscrita.value = numero;
      error.value = "";
    } catch (fallo) {
      if (fallo?.name === "RenderingCancelledException") return;
      error.value = "No se pudo visualizar la página del PDF.";
      console.error("Error al pintar la página del PDF:", fallo);
    }
  };

  const vaciar = () => {
    try { tareaDePintado?.cancel(); } catch { /* nada que cancelar */ }
    documento = null;
    totalPaginas.value = 0;
    paginaActual.value = 1;
    paginaEscrita.value = 1;
    punteroDentro.value = false;
  };

  /* Carga un `File` (o `Blob`) y pinta su primera página. Lanza si el PDF no se puede leer. */
  const cargar = async (archivo) => {
    vaciar();
    const datos = new Uint8Array(await archivo.arrayBuffer());
    documento = await pdfjsLib.getDocument({ data: datos, ...OPCIONES_DE_CARGA }).promise;
    totalPaginas.value = documento.numPages;
    await nextTick();
    observarAncho();
    await pintarPagina(1);
  };

  const paginaAnterior = () => (puedeRetroceder.value ? pintarPagina(paginaActual.value - 1) : undefined);
  const paginaSiguiente = () => (puedeAvanzar.value ? pintarPagina(paginaActual.value + 1) : undefined);
  const irAPagina = (valor = paginaEscrita.value) => {
    const numero = Number.parseInt(valor, 10);
    if (Number.isNaN(numero)) {
      paginaEscrita.value = paginaActual.value;
      return undefined;
    }
    return pintarPagina(Math.min(Math.max(numero, 1), totalPaginas.value || 1));
  };

  /* Al cambiar el ancho disponible (se pliega el menú, se redimensiona la ventana) se repinta la
     página, para que el PDF llene el visor y las cajas sigan en su sitio. */
  const observarAncho = () => {
    if (!contenedor.value || typeof ResizeObserver === "undefined") return;
    if (!observador) {
      observador = new ResizeObserver((entradas) => {
        const ancho = entradas?.[0]?.contentRect?.width;
        if (!ancho || ancho === anchoObservado) return;
        const primeraMedida = anchoObservado === null;
        anchoObservado = ancho;
        if (primeraMedida || !documento) return;
        clearTimeout(esperaDeRedimension);
        esperaDeRedimension = setTimeout(() => pintarPagina(paginaActual.value), 150);
      });
    }
    observador.observe(contenedor.value);
  };

  const cajaEn = (evento) => {
    const rect = rectVisor();
    if (!rect) return null;
    return cajaCentrada({
      x: evento.clientX - rect.left,
      y: evento.clientY - rect.top,
      anchoVisor: rect.width,
      altoVisor: rect.height,
      ancho: aPantalla(ANCHO_CAMPO),
      alto: aPantalla(ALTO_CAMPO)
    });
  };

  const alMover = (evento) => {
    const caja = cajaEn(evento);
    if (!caja) return;
    punteroDentro.value = true;
    vistaPrevia.value = enPixeles(caja);
  };

  const alSalir = () => {
    punteroDentro.value = false;
  };

  /* La selección (en puntos del PDF) de un campo colocado donde está el puntero. */
  const seleccionEn = (evento) => {
    if (!documento) return null;
    const caja = cajaEn(evento);
    if (!caja) return null;
    return seleccionDeCaja(caja, { pagina: paginaActual.value, altoPaginaPdf: altoPaginaPdf.value, aPdf });
  };

  onBeforeUnmount(() => {
    observador?.disconnect();
    observador = null;
    clearTimeout(esperaDeRedimension);
    try { tareaDePintado?.cancel(); } catch { /* nada */ }
  });

  return {
    paginaActual,
    paginaEscrita,
    totalPaginas,
    altoPaginaPdf,
    anchoPaginaPdf,
    escalaPdf,
    escalaPantalla,
    error,
    hayDocumento,
    puedeRetroceder,
    puedeAvanzar,
    cargar,
    vaciar,
    pintarPagina,
    paginaAnterior,
    paginaSiguiente,
    irAPagina,
    vistaPrevia,
    punteroDentro,
    alMover,
    alSalir,
    seleccionEn
  };
};
