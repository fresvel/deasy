// LOS DOS EJES DEL VÍNCULO PLANTILLA↔PROCESO (D-54), con las palabras que eligió el dueño: iguales
// en la base (`vinculos.emision`, `vinculos.recorrido`) y en pantalla.
//
//   emisión    cuántas veces se entrega: única (una, la crea el lanzamiento) o múltiple (las que la
//              persona quiera, creadas a mano).
//   recorrido  quién traza la entrega y la firma: fijo (quien configura, en la plantilla) o libre
//              (quien envía, cada vez).
//
// Los dos se declaran y ninguno se deduce del otro. Las cuatro combinaciones valen en un proceso
// periódico; en uno permanente sólo las dos de emisión múltiple, porque una emisión única la crea el
// lanzamiento una vez por periodo y lo permanente no tiene periodos que lo repitan (D-52, D-54). La
// base lo impone (`trg_emision_unica_solo_periodico`) y aquí se deja de ofrecer: ver
// `emisionesPara`. Es el único sitio del frontend que enumera los valores; el panel de plantillas,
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
// campo del mismo nombre de la versión (`/admin/sql/process_definition_versions`) y de la línea
// (`/admin/sql/lineas/:id/detail`). Un proceso que aún no declara tipo de periodo no es permanente
// y admite las dos, igual que en la base.
export const MOTIVO_SIN_EMISION_UNICA = "En un proceso permanente sólo cabe la emisión múltiple.";

// El campo llega como booleano por JSON; `1`/`"true"` por si pasa por un formulario.
export const esProcesoPermanente = (fuente) =>
  [true, 1, "1", "true"].includes(fuente?.proceso_es_permanente);

// Las opciones del selector de emisión. «Única» sigue en la lista, deshabilitada: quien configura
// ve que existe y, en la ayuda de al lado, por qué no puede elegirla.
export const emisionesPara = (procesoPermanente) =>
  EMISIONES.map((opcion) => ({ ...opcion, disabled: Boolean(procesoPermanente) && opcion.value === "unica" }));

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

// «Fijo: lo trazas tú en las pestañas Entrega y Firmas» / «Libre: lo traza quien envía, cada vez».
export const ayudaDeRecorrido = (vinculo) => {
  const opcion = RECORRIDOS.find((candidata) => candidata.value === recorridoDe(vinculo));
  return `${opcion.label}: ${opcion.ayuda}`;
};
