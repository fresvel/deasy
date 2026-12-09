// LOS DOS EJES DEL VÍNCULO PLANTILLA↔PROCESO (D-54), con las palabras que eligió el dueño: iguales
// en la base (`vinculos.emision`, `vinculos.recorrido`) y en pantalla.
//
//   emisión    cuántas veces se entrega: única (una, la crea el lanzamiento) o múltiple (las que la
//              persona quiera, creadas a mano).
//   recorrido  quién traza la entrega y la firma: fijo (quien configura, en la plantilla) o libre
//              (quien envía, cada vez).
//
// Los dos se declaran y ninguno se deduce del otro: las cuatro combinaciones valen. Es el único
// sitio del frontend que enumera los valores; el panel de plantillas, el modal de plantilla y el
// modal de la línea leen de aquí.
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
