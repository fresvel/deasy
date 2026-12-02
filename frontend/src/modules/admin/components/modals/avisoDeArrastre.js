// Cuántas LÍNEAS alcanza el arrastre: una línea puede salir dos veces si cambian dos de sus formatos.
export const lineasAlcanzadas = (lineas = []) => new Set(lineas.map((l) => l.linea_id)).size;

// `ademas` es el caso de activar una versión: la línea que se activa ya cambia, y éstas son OTRAS.
// Al publicar una edición a secas no hay una línea propia, y decir «otras» no tendría con qué comparar.
export const tituloDelArrastre = (lineas = [], { ademas = false } = {}) => {
  const total = lineasAlcanzadas(lineas);
  if (!total) return "";
  if (ademas) {
    return total === 1
      ? "Otra línea también cambia de versión"
      : `Otras ${total} líneas también cambian de versión`;
  }
  return total === 1 ? "Una línea cambia de versión" : `${total} líneas cambian de versión`;
};
