// LAS VERSIONES DE UNA LINEA, RESUMIDAS (frente 25, P5).
//
// El mapa de procesos dibujaba un nodo por cada fila de `process_definition_versions`, asi que la
// linea --la obligacion, que es lo que una persona reconoce-- no aparecia: la del «Proceso por
// defecto» salia dos veces (una por version) y las lineas sin version no salian. Aqui se dobla la
// lista de versiones sobre su linea: cual rige, cual se prepara y cuantas quedaron atras.
//
// Son funciones puras, sin base: la consulta trae filas y esto las ordena.

import { bumpSemanticVersion } from "../kernel/versioning.js";

// Una version «1.10.0» va despues de «1.9.0»: comparar como texto las ordena al reves.
const claveDeVersion = (version) => {
  const partes = String(version || "").trim().match(/^(\d+)\.(\d+)\.(\d+)$/);
  if (!partes) return -1;
  return Number(partes[1]) * 1e6 + Number(partes[2]) * 1e3 + Number(partes[3]);
};

// De la mas reciente a la mas antigua. Las ilegibles van al final, en el orden en que llegaron.
export const ordenarVersiones = (versiones = []) =>
  [...versiones].sort((a, b) => claveDeVersion(b.definition_version) - claveDeVersion(a.definition_version));

// El numero que llevara la version siguiente: la mayor que exista, mas un paso menor. Es la misma
// cuenta que `getNextProcessDefinitionVersion`, sobre filas que ya estan en memoria.
export const siguienteVersion = (versiones = []) => {
  const legibles = ordenarVersiones(versiones).filter((v) => claveDeVersion(v.definition_version) >= 0);
  return legibles.length ? bumpSemanticVersion(legibles[0].definition_version, "minor") : "1.0.0";
};

const corta = (version) => (version
  ? { id: version.id, definition_version: version.definition_version, effective_from: version.effective_from ?? null }
  : null);

// Lo que el nodo de la linea necesita saber de sus versiones.
//   vigente    la que rige (la base garantiza que es una sola)
//   borrador   la que se prepara; si hubiera varias, la mas reciente
//   retiradas  cuantas quedaron atras: no son nodos, se consultan en el modal
//   mostrada   de cual se ensenan los formatos en el mapa: la vigente, y si no hay, el borrador
export const resumirVersiones = (versiones = []) => {
  const ordenadas = ordenarVersiones(versiones);
  const vigente = ordenadas.find((v) => v.status === "active") || null;
  const borrador = ordenadas.find((v) => v.status === "draft") || null;
  return {
    vigente: corta(vigente),
    borrador: corta(borrador),
    retiradas: ordenadas.filter((v) => v.status === "retired").length,
    versiones: ordenadas.length,
    mostrada_id: (vigente || borrador)?.id ?? null
  };
};

// Cada linea con el resumen de SUS versiones. Una linea sin ninguna tambien sale: existe, y que no
// tenga version es justo lo que hay que ver.
export const conSusVersiones = (lineas = [], versiones = []) => {
  const porLinea = new Map();
  for (const version of versiones) {
    const clave = Number(version.linea_id);
    if (!porLinea.has(clave)) porLinea.set(clave, []);
    porLinea.get(clave).push(version);
  }
  return lineas.map((linea) => ({ ...linea, ...resumirVersiones(porLinea.get(Number(linea.id)) || []) }));
};

// Reparte filas hijas (formatos, tipos de periodo) entre las versiones a las que pertenecen.
export const repartirPorVersion = (versiones = [], hijas = {}) =>
  ordenarVersiones(versiones).map((version) => {
    const completa = { ...version };
    for (const [nombre, filas] of Object.entries(hijas)) {
      completa[nombre] = (filas || []).filter((fila) => Number(fila.process_definition_id) === Number(version.id));
    }
    return completa;
  });

// RETIRAR UNA LINEA: desde que dia puede dejar de obligar, y por que no antes.
//
// La base no deja recortar una linea por debajo de sus versiones (`trg_linea_no_recorta_sus_normas`),
// y cuenta TODAS, las retiradas incluidas. Asi que el ultimo dia en que obliga no puede ser anterior
// a: su propio inicio, el inicio de la version que rige, ni el fin de ninguna version ya retirada.
//
// NO TIENE TECHO (D-46, F36.P6.T3): el dia puede ser futuro. Entonces la linea y su version siguen
// rigiendo hasta ese dia y la version se retira sola (`VencimientosDeVersiones`). `hoy` viaja para
// que quien pinta el modal sepa que proponer y pueda decir si el dia elegido es futuro; es el dia
// de la BASE, no el del navegador. Las fechas son `YYYY-MM-DD`, que se ordenan como texto.
export const ventanaDeRetiro = (linea, versiones = [], hoy) => {
  const candidatas = [String(linea?.effective_from || "").slice(0, 10)];
  for (const version of versiones) {
    if (version.status === "active") candidatas.push(String(version.effective_from || "").slice(0, 10));
    if (version.status === "retired") candidatas.push(String(version.effective_to || "").slice(0, 10));
  }
  const minimo = candidatas.filter(Boolean).sort().at(-1) || hoy;
  return { minimo, hoy };
};

// Por que una fecha no vale, o `null` si vale. La frase es la que lee quien retira.
export const motivoDeNoRetirar = (linea, versiones, hasta, hoy) => {
  if (!linea) return "La línea no existe.";
  const fin = String(linea.effective_to || "").slice(0, 10);
  // Con fin futuro aun rige, y decir «ya esta retirada» seria falso: lo que tiene es fecha.
  if (fin) return fin > hoy ? `La línea ya tiene fecha de retiro: obliga hasta el ${fin}.` : "La línea ya está retirada.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(hasta || ""))) return "Indica el último día en que la línea obliga.";
  const { minimo } = ventanaDeRetiro(linea, versiones, hoy);
  if (hasta < minimo) return `La línea no puede dejar de obligar antes del ${minimo}: hay una versión suya que rige o rigió hasta ese día.`;
  return null;
};

// ¿El retiro es A FUTURO? Entonces la version vigente no se retira al pulsar: se le pone el fin y
// sigue rigiendo hasta ese dia. El dia de hoy NO es futuro: retirar hoy deja de repartir hoy.
export const retiroEsFuturo = (hasta, hoy) => String(hasta || "") > String(hoy || "");
