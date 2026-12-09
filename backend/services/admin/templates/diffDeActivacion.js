// QUÉ CAMBIA DE UNA PLANTILLA AL ACTIVAR UNA VERSIÓN (F36.P6.T6).
//
// El resumen de «qué cambia al activar» compara, plantilla por plantilla, el vínculo de la versión
// que se va a activar con el de la vigente. Comparaba sólo la versión de la edición, y los ejes del
// vínculo (D-54) son del vínculo, no de la edición: pasar «Acta de reunión» de emisión múltiple a
// única no mueve la versión de la plantilla, y el resumen decía «Igual, sin cambios» de un cambio
// que decide si el entregable lo crea el lanzamiento o la persona.
//
// LO QUE SE COMPARA ESTÁ AQUÍ, EN UNA LISTA. Un dato nuevo del vínculo que deba salir en el
// resumen se añade a `CAMPOS_COMPARADOS` (y a la consulta de `getConfigActivationDiff`, que es la
// que lo trae); el rótulo con el que se lee lo pone la pantalla (`cambiosDeActivacion.js`).

const CAMPOS_COMPARADOS = [
  { campo: "version", columna: "storage_version" },
  { campo: "emision", columna: "emision" },
  { campo: "recorrido", columna: "recorrido" }
];

const valorDe = (fila, columna) => (fila?.[columna] === undefined || fila?.[columna] === null ? null : String(fila[columna]));

// Los campos que difieren entre el vínculo vigente y el nuevo: [{ campo, de, a }].
export const cambiosDelVinculo = (vigente, nuevo) =>
  CAMPOS_COMPARADOS
    .map(({ campo, columna }) => ({ campo, de: valorDe(vigente, columna), a: valorDe(nuevo, columna) }))
    .filter(({ de, a }) => de !== a);

// La fila del resumen de una plantilla. `vigente` o `nuevo` faltan cuando se agrega o se quita.
export const filaDelResumen = (code, vigente, nuevo) => {
  if (vigente && nuevo) {
    const cambios = cambiosDelVinculo(vigente, nuevo);
    return {
      template_code: code,
      display_name: nuevo.display_name,
      from_version: vigente.storage_version,
      to_version: nuevo.storage_version,
      to_state: nuevo.lifecycle_state,
      change: cambios.length ? "changed" : "unchanged",
      cambios
    };
  }
  if (nuevo) {
    return {
      template_code: code, display_name: nuevo.display_name, from_version: null,
      to_version: nuevo.storage_version, to_state: nuevo.lifecycle_state, change: "added", cambios: []
    };
  }
  return {
    template_code: code, display_name: vigente.display_name, from_version: vigente.storage_version,
    to_version: null, change: "removed", cambios: []
  };
};
