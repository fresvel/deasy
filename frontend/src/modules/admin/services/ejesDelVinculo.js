// LOS DOS EJES DEL VÍNCULO PLANTILLA↔PROCESO (D-54), con las palabras que eligió el dueño: iguales
// en la base (`vinculos.emision`, `vinculos.recorrido`) y en pantalla.
//
//   emisión    cuántas veces se entrega: única (una, la crea el lanzamiento) o múltiple (las que la
//              persona quiera, creadas a mano).
//   recorrido  quién traza la entrega y la firma: fijo (quien configura, en la plantilla) o libre
//              (quien envía, cada vez).
//
// Los dos se declaran y ninguno se deduce del otro, pero con el ciclo del proceso no valen todas las
// combinaciones (D-59): lo periódico va por el recorrido fijo, y en lo permanente la emisión única es
// la puerta para encargar, que no lleva plantilla, así que una plantilla de un proceso permanente es
// de emisión múltiple. La base lo impone (`trg_combinacion_del_vinculo`) y aquí se deja de ofrecer:
// ver `emisionesPara` y `recorridosPara`. Es el único sitio del frontend que enumera los valores; el panel de plantillas,
// el modal de plantilla y el modal de la línea leen de aquí.
export const EMISIONES = [
  { value: "unica", label: "Única" },
  { value: "multiple", label: "Múltiple" }
];

// `ayuda` es la línea que acompaña al valor elegido: dice quién traza el recorrido.
export const RECORRIDOS = [
  { value: "fijo", label: "Fijo", ayuda: "lo trazas tú en las pestañas Entrega y Firmas" },
  { value: "libre", label: "Libre", ayuda: "lo traza quien envía, cada vez" }
];

export const EMISION_POR_DEFECTO = "unica";
export const RECORRIDO_POR_DEFECTO = "fijo";

// LA EMISIÓN ÚNICA NO SE OFRECE EN UN PROCESO PERMANENTE (F36.P8.T7). Si el proceso lo es no se
// calcula aquí: lo dice el servidor con la función del esquema (`proceso_es_permanente`), en el
// campo del mismo nombre de la versión (`/admin/sql/ediciones_de_proceso`) y de la línea
// (`/admin/sql/lineas/:id/detail`). Un proceso que aún no declara tipo de periodo no es permanente
// y admite las dos, igual que en la base.
export const MOTIVO_SIN_EMISION_UNICA = "En un proceso permanente sólo cabe la emisión múltiple.";

// EL RECORRIDO LIBRE NO SE OFRECE EN UN PROCESO PERIÓDICO (D-59, F40.P6.T1): lo que se entrega por
// periodo sigue el recorrido que traza quien configura. El ciclo es dato del proceso (D-58), así que
// no permanente es periódico.
export const MOTIVO_SIN_RECORRIDO_LIBRE = "En un proceso periódico el recorrido lo traza quien configura.";

// La línea que acompaña a los dos selectores: por qué una opción sale deshabilitada.
export const motivoDeLosEjes = (procesoPermanente) =>
  (procesoPermanente ? MOTIVO_SIN_EMISION_UNICA : MOTIVO_SIN_RECORRIDO_LIBRE);

// El campo llega como booleano por JSON; `1`/`"true"` por si pasa por un formulario.
export const esProcesoPermanente = (fuente) =>
  [true, 1, "1", "true"].includes(fuente?.proceso_es_permanente);

// Las opciones del selector de emisión. «Única» sigue en la lista, deshabilitada: quien configura
// ve que existe y, en la ayuda de al lado, por qué no puede elegirla.
export const emisionesPara = (procesoPermanente) =>
  EMISIONES.map((opcion) => ({ ...opcion, disabled: Boolean(procesoPermanente) && opcion.value === "unica" }));

// Las opciones del selector de recorrido, con «Libre» deshabilitado en un proceso periódico.
export const recorridosPara = (procesoPermanente) =>
  RECORRIDOS.map((opcion) => ({ ...opcion, disabled: !procesoPermanente && opcion.value === "libre" }));

// La emisión con la que nace un vínculo: la de siempre, salvo en un proceso permanente.
export const emisionInicial = (procesoPermanente) => (procesoPermanente ? "multiple" : EMISION_POR_DEFECTO);

// La emisión de un vínculo que todavía no se ha guardado (el formulario de una plantilla nueva):
// la que se eligió si cabe en el proceso y, si no se eligió o no cabe, la inicial.
export const emisionDeUnoNuevo = (formulario, procesoPermanente) => {
  const elegida = EMISIONES.find((opcion) => opcion.value === String(formulario?.emision ?? ""))?.value;
  if (!elegida || (procesoPermanente && elegida === "unica")) return emisionInicial(procesoPermanente);
  return elegida;
};

const valorDe = (opciones, valor, porDefecto) =>
  (opciones.some((opcion) => opcion.value === String(valor ?? "")) ? String(valor) : porDefecto);

export const emisionDe = (vinculo) => valorDe(EMISIONES, vinculo?.emision, EMISION_POR_DEFECTO);
export const recorridoDe = (vinculo) => valorDe(RECORRIDOS, vinculo?.recorrido, RECORRIDO_POR_DEFECTO);

const rotuloDe = (opciones, valor) => opciones.find((opcion) => opcion.value === valor).label;
export const rotuloDeEmision = (vinculo) => rotuloDe(EMISIONES, emisionDe(vinculo));
export const rotuloDeRecorrido = (vinculo) => rotuloDe(RECORRIDOS, recorridoDe(vinculo));

export const esRecorridoLibre = (vinculo) => recorridoDe(vinculo) === "libre";

// LA RECETA QUE VIAJA AL GUARDAR UNA PLANTILLA (F36.P8.T11): siempre los dos lados, y enteros.
// Guardar declara la receta completa, así que un lado sin pasos viaja vacío en vez de no viajar.
// Hasta el 2026-12-08 el editor sólo enviaba el lado que tenía pasos y el servidor no escribía nada
// si no llegaba ninguno: quitar el último paso no se guardaba. Con recorrido libre la plantilla no
// declara pasos, así que viajan vacíos aunque el formulario conserve los que se trazaron antes.
const ladoQueViaja = (flujo, libre) => ({ ...(flujo || {}), steps: libre ? [] : (flujo?.steps || []) });
export const recetaQueViaja = (formulario) => {
  const libre = esRecorridoLibre(formulario);
  return {
    fill_workflow: ladoQueViaja(formulario?.fill_workflow, libre),
    signature_workflow: ladoQueViaja(formulario?.signature_workflow, libre)
  };
};

// Cuántos pasos trazados se van al guardar con recorrido libre; cero con recorrido fijo.
export const pasosQueSeRetiran = (formulario) => (
  esRecorridoLibre(formulario)
    ? (formulario?.fill_workflow?.steps?.length || 0) + (formulario?.signature_workflow?.steps?.length || 0)
    : 0
);

// La línea de ayuda que lo avisa en el formulario; vacía si no se retira nada.
export const avisoDePasosQueSeRetiran = (formulario) => {
  const cuantos = pasosQueSeRetiran(formulario);
  if (!cuantos) return "";
  return cuantos === 1
    ? "Con recorrido libre los pasos los traza quien envía: al guardar se retira el paso que esta plantilla tiene."
    : `Con recorrido libre los pasos los traza quien envía: al guardar se retiran los ${cuantos} pasos que esta plantilla tiene.`;
};

// «Fijo: lo trazas tú en las pestañas Entrega y Firmas» / «Libre: lo traza quien envía, cada vez».
export const ayudaDeRecorrido = (vinculo) => {
  const opcion = RECORRIDOS.find((candidata) => candidata.value === recorridoDe(vinculo));
  return `${opcion.label}: ${opcion.ayuda}`;
};
