/**
 * Los cargos de la persona, con su unidad y su TIPO DE PUESTO (real, simbólico, promoción).
 *
 * Salen del menú del usuario (`GET /users/:id/menu`), el mismo que monta «Mis procesos» en /home:
 * cada puesto vigente aparece en `unit_groups[].units[].cargos[]` con su `position_type`. No hace
 * falta otro endpoint.
 *
 * Antes se veían en «Mis cargos» de /home, que salió el 2026-12-01 (F32.P4.T5): el dueño decidió
 * (F32.P4.T1) que el tipo de puesto, lo único propio de esa entrada, pasara a /perfil.
 *
 * Una fila por cargo y unidad, ordenadas por cargo y luego por unidad.
 */

import { tonoClasificacion } from "@/shared/utils/estadoTono.js";

/* El rótulo de cada tipo. El COLOR no se decide aquí: `unit_positions.position_type` es una
   clasificación de pares, sin tono propio (`CLASIFICACION` en estadoTono.js), así que los tres van
   en neutro. La vieja «Mis cargos» los pintaba en verde, azul y ámbar, a contrapelo de ese
   diccionario. */
const ROTULO_DEL_TIPO = {
  real: "Puesto real",
  simbolico: "Puesto simbólico",
  promocion: "Puesto de promoción"
};

/** El rótulo y la variante de pastilla de un tipo de puesto; `null` si no viene. */
export const tipoDePuesto = (codigo) => {
  if (!codigo) return null;
  return {
    texto: ROTULO_DEL_TIPO[codigo] || String(codigo),
    variante: tonoClasificacion("unit_positions", "position_type", codigo)
  };
};

export const cargosDeLaPersona = (menu) => {
  const filas = [];
  const vistas = new Set();
  const grupos = Array.isArray(menu?.unit_groups) ? menu.unit_groups : [];
  grupos.forEach((grupo) => {
    const nombreDelGrupo = grupo?.label || grupo?.name || "";
    (Array.isArray(grupo?.units) ? grupo.units : []).forEach((unidad) => {
      const nombreDeLaUnidad = unidad?.label || unidad?.name || "";
      (Array.isArray(unidad?.cargos) ? unidad.cargos : []).forEach((cargo) => {
        const clave = `${unidad?.id}:${cargo?.id}`;
        if (vistas.has(clave)) return;
        vistas.add(clave);
        filas.push({
          clave,
          cargo: cargo?.name || "Cargo sin nombre",
          unidad: nombreDeLaUnidad,
          // El grupo sólo se enseña si dice algo más que la unidad.
          grupo: nombreDelGrupo && nombreDelGrupo !== nombreDeLaUnidad ? nombreDelGrupo : "",
          tipo: tipoDePuesto(cargo?.position_type)
        });
      });
    });
  });
  return filas.sort((a, b) => a.cargo.localeCompare(b.cargo) || a.unidad.localeCompare(b.unidad));
};
