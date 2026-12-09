// LA LÍNEA EN EL MAPA DE PROCESOS (frente 25, P5).
//
// El mapa dibujaba un nodo por cada versión —«Proceso por defecto · 1.0.0», «… · 1.1.0»— y la
// línea, que es lo que una persona reconoce («el informe del coordinador de carrera»), no aparecía.
// Aquí vive lo que el nodo y su modal necesitan decir de ella, sin tocar la pantalla: son funciones
// puras, con su test al lado.

import { formatearFecha } from "@/shared/utils/fecha.js";
import { tonoVigencia } from "@/shared/utils/estadoTono.js";

// Las fechas de una línea y de sus versiones son DÍAS (AAAA-MM-DD), no instantes: leídas como
// instante caen a medianoche UTC, que en América es el día anterior. Se anclan al mediodía.
export const fechaDelDia = (valor) =>
  (valor ? formatearFecha(`${String(valor).slice(0, 10)}T12:00:00`, "diaMesAnio", { vacio: "—" }) : "—");

// Si un día vale como último día de una línea que se retira. El primer día posible (`minimo`) lo da
// el servidor, junto con su `hoy`; no hay último: el día puede ser futuro (D-46), y entonces la
// línea rige hasta ese día y se retira sola. Las fechas son `YYYY-MM-DD`, que se ordenan como texto.
export const fechaDeRetiroValida = (hasta, retiro) =>
  /^\d{4}-\d{2}-\d{2}$/.test(String(hasta || ""))
  && Boolean(retiro?.minimo)
  && hasta >= retiro.minimo;

// El día que el modal propone: hoy, que es el caso corriente; o el primero posible, si es posterior.
export const fechaDeRetiroPropuesta = (retiro) =>
  [String(retiro?.hoy || ""), String(retiro?.minimo || "")].sort().at(-1);

// ¿El día elegido es posterior a hoy? Entonces la línea no queda retirada al pulsar.
export const retiroAFuturo = (hasta, retiro) =>
  Boolean(hasta && retiro?.hoy) && String(hasta) > String(retiro.hoy);

// «TODAS» PUEDE ACOTARSE POR NATURALEZA (frente 28): sólo las unidades jerárquicas, sólo los órganos
// colegiados, o sin acotar. Sin acotar se dice entero, para que se sepa que alcanza a los órganos.
export const rotuloDeTodas = (naturaleza) =>
  ({ jerarquica: "Todas las unidades jerárquicas", colegiado: "Todos los órganos colegiados" })[String(naturaleza || "")]
    || "Todas las unidades y órganos";

// QUIÉN DEBE. Tres estados, y los tres se dicen: un cargo, cualquiera, o quien manda en cada unidad.
export const rotuloDeQuien = (linea) => {
  if (String(linea?.recipient_policy || "") === "unit_head") return "La jefatura de cada unidad";
  return linea?.cargo_name || "Cualquier cargo";
};

// DÓNDE.
export const rotuloDeDonde = (linea) => {
  const alcance = String(linea?.unit_scope_type || "all_units");
  if (alcance === "unit_type") return `Unidades de tipo ${linea?.unit_type_name || "?"}`;
  if (alcance === "unit_exact") return linea?.unit_name || "Una unidad concreta";
  return rotuloDeTodas(linea?.unit_naturaleza);
};

// LO QUE LA LÍNEA ACOTA, para el nodo del mapa: sólo lo que dice algo. «Cualquier cargo» y «todas
// las unidades y órganos» son la ausencia de acotación, y escritas en cada nodo eran ruido. Una
// línea sin acotar devuelve cadena vacía y el nodo no pinta la fila; el modal sigue diciéndolo entero.
export const acotacionDeLaLinea = (linea) => {
  const partes = [];
  if (String(linea?.recipient_policy || "") === "unit_head" || linea?.cargo_name) partes.push(rotuloDeQuien(linea));
  const alcance = String(linea?.unit_scope_type || "all_units");
  if (alcance !== "all_units" || linea?.unit_naturaleza) partes.push(rotuloDeDonde(linea));
  return partes.join(" · ");
};

// Una línea cuya fecha de fin YA LLEGÓ no obliga a nadie: la obligación pasó a su sucesora o se
// acabó. Una con fin FUTURO sigue rigiendo hasta ese día. Hasta el 2026-12-04 bastaba con tener
// fecha de fin, y una línea que terminaba el 20 salía «Retirada» el 4.
//
// EL DÍA DE FIN tiene dos lecturas, y las distingue la versión: al retirar HOY la versión pasa a
// retirada en el acto y la línea deja de repartir hoy; con un retiro puesto A FUTURO (D-46), ese
// último día la versión sigue vigente y la línea todavía obliga. Quien llama pasa la línea con su
// `vigente`, como la trae el mapa.
const hoyLocal = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
export const lineaRetirada = (linea, hoy = hoyLocal()) => {
  const fin = String(linea?.effective_to || "").slice(0, 10);
  if (!fin) return false;
  return fin < hoy || (fin === hoy && !linea?.vigente);
};

// EL ESTADO DE LA LÍNEA, CON LAS MISMAS PALABRAS QUE EL PROCESO (dueño, 2026-12-04). Un proceso es
// borrador, vigente o suprimido, y su color sale de `tonoVigencia`; la línea usa ese diccionario y
// no uno propio: «vigente» si tiene una versión que rige, «suprimido» si ya está retirada, y
// «borrador» si obliga pero aún no tiene versión vigente. Hasta ese día la retirada salía en gris
// y la que no tenía versión en ámbar: justo al revés de lo que el ámbar dice en un proceso.
export const estadoDeLaLinea = (linea) => {
  if (lineaRetirada(linea)) return "suprimido";
  return linea?.vigente ? "vigente" : "borrador";
};

// LO QUE EL NODO DICE DE SUS VERSIONES, en dos piezas: la que rige y, si la hay, la que se prepara.
// El tono es el de su estado.
export const versionDelNodo = (linea) => {
  const vigente = linea?.vigente || null;
  const borrador = linea?.borrador || null;
  const estado = estadoDeLaLinea(linea);
  const tono = tonoVigencia(estado);
  const principal = estado === "suprimido"
    ? { texto: "Retirada", detalle: "", tono }
    : vigente
      ? { texto: `v${vigente.definition_version}`, detalle: "vigente", tono }
      : { texto: "Sin versión vigente", detalle: "", tono };
  return {
    principal,
    borrador: borrador ? { texto: `v${borrador.definition_version}`, detalle: "en preparación" } : null
  };
};

// Los entregables que el mapa enseña de una línea: los de la versión que se muestra —la vigente y,
// si no hay, el borrador—. Los de las versiones retiradas se consultan en el modal.
export const entregablesDeLaLinea = (linea, vinculos = []) => {
  if (!linea?.mostrada_id) return [];
  return vinculos.filter((v) => Number(v.definition_id) === Number(linea.mostrada_id));
};

// Dentro de un proceso, la antecesora va antes que su sucesora: así la flecha de la sucesión va de
// izquierda a derecha y no cruza a sus hermanas.
export const ordenarPorSucesion = (lineas = []) => {
  const porId = new Map(lineas.map((l) => [Number(l.id), l]));
  const profundidad = (linea, vistos = new Set()) => {
    const anterior = porId.get(Number(linea.linea_anterior_id));
    if (!anterior || vistos.has(Number(linea.id))) return 0;
    vistos.add(Number(linea.id));
    return 1 + profundidad(anterior, vistos);
  };
  return [...lineas].sort((a, b) =>
    profundidad(a) - profundidad(b)
    || String(a.effective_from || "").localeCompare(String(b.effective_from || ""))
    || Number(a.id) - Number(b.id));
};

// LA SUCESIÓN, COMO ARISTA: sólo entre dos líneas que se estén viendo. La que no cabe en el mapa
// —su antecesora está oculta— se sigue leyendo en el modal de la línea.
export const aristasDeSucesion = (lineas = [], visibles = new Set()) =>
  lineas
    .filter((l) => l.linea_anterior_id && visibles.has(Number(l.id)) && visibles.has(Number(l.linea_anterior_id)))
    .map((l) => ({ id: `ls-${l.linea_anterior_id}-${l.id}`, desde: Number(l.linea_anterior_id), hasta: Number(l.id) }));

// Cuántas líneas de un proceso tienen versión vigente, de las que siguen obligando.
export const coberturaDeLineas = (lineas = []) => {
  const vivas = lineas.filter((l) => !lineaRetirada(l));
  return { total: vivas.length, conVigente: vivas.filter((l) => l.vigente).length, retiradas: lineas.length - vivas.length };
};

// LOS TRES MODOS DE UN ENTREGABLE, con las palabras de la documentación del modelo.
export const MODOS_DE_ENTREGA = [
  { value: "single", label: "Único", detalle: "uno por persona alcanzada" },
  { value: "replicated", label: "Replicado", detalle: "los que cree el responsable" },
  { value: "routed", label: "Ruteado", detalle: "el recorrido se decide al enviar" }
];
export const rotuloDelModo = (modo) =>
  (MODOS_DE_ENTREGA.find((m) => m.value === String(modo || "single")) || MODOS_DE_ENTREGA[0]).label;

// La segunda línea de un entregable en el modal de la línea: su edición, su modo y —sólo si no
// está publicada— su estado. `conModo: false` cuando el modo se elige al lado y repetirlo sobra.
const ESTADOS_DE_EDICION = { draft: "en borrador", retired: "retirada" };
export const detalleDelEntregable = (vinculo, { conModo = true } = {}) => {
  const partes = [`Edición ${vinculo?.storage_version || "?"}`];
  if (conModo) partes.push(rotuloDelModo(vinculo?.item_mode));
  const estado = ESTADOS_DE_EDICION[String(vinculo?.lifecycle_state || "")];
  if (estado) partes.push(estado);
  return partes.join(" · ");
};

// QUÉ LE FALTA A UN BORRADOR PARA PODER ACTIVARSE. Son las dos condiciones que la base exige al
// pasar una versión a vigente; decirlas antes evita descubrirlas por el error.
export const pasosParaActivar = (version) => {
  const entregables = (version?.vinculos || []).length;
  const periodos = (version?.tipos_de_periodo || []).filter((t) => Number(t.is_active) === 1).length;
  return [
    { clave: "entregables", listo: entregables > 0, texto: entregables ? `${entregables} ${entregables === 1 ? "entregable" : "entregables"}` : "Falta al menos un entregable" },
    { clave: "periodos", listo: periodos > 0, texto: periodos ? `${periodos} ${periodos === 1 ? "tipo de periodo" : "tipos de periodo"}` : "Falta al menos un tipo de periodo" }
  ];
};
export const sePuedeActivar = (version) => pasosParaActivar(version).every((paso) => paso.listo);

// Las versiones de una línea, repartidas en lo que el modal enseña en cada pestaña.
export const repartirVersiones = (versiones = []) => ({
  vigente: versiones.find((v) => v.status === "active") || null,
  borrador: versiones.find((v) => v.status === "draft") || null,
  retiradas: versiones.filter((v) => v.status === "retired")
});
