// CÓMO SE LEE LO QUE CAMBIA DE UNA PLANTILLA AL ACTIVAR UNA VERSIÓN (F36.P6.T6).
//
// La comparación la hace el servidor (`backend/services/admin/templates/diffDeActivacion.js`) y
// llega en `cambios: [{ campo, de, a }]`. Aquí sólo se le ponen los rótulos de pantalla, que para
// los ejes del vínculo salen de `ejesDelVinculo.js`, el único sitio que los enumera: «Emisión:
// Múltiple → Única».
import { EMISIONES, RECORRIDOS } from "@/modules/admin/services/ejesDelVinculo.js";

const EJES = {
  emision: { rotulo: "Emisión", opciones: EMISIONES },
  recorrido: { rotulo: "Recorrido", opciones: RECORRIDOS }
};

const valorLegible = (opciones, valor) => opciones.find((opcion) => opcion.value === valor)?.label ?? valor ?? "—";

// ¿Cambia la versión de la plantilla? Si el servidor no dice qué cambió, lo dice la propia fila.
export const cambiaLaVersion = (fila) =>
  (Array.isArray(fila?.cambios)
    ? fila.cambios.some((cambio) => cambio.campo === "version")
    : fila?.from_version !== fila?.to_version);

// Los cambios de los ejes del vínculo, ya escritos. La versión no entra: la fila la pinta aparte.
export const cambiosDeEjes = (fila) =>
  (fila?.cambios || [])
    .filter((cambio) => EJES[cambio.campo])
    .map(({ campo, de, a }) => {
      const { rotulo, opciones } = EJES[campo];
      return `${rotulo}: ${valorLegible(opciones, de)} → ${valorLegible(opciones, a)}`;
    });
