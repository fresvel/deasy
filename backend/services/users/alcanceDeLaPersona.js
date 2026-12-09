// ¿DÓNDE LA LÍNEA LE REPARTE UN PROCESO A LA PERSONA? — la pregunta, escrita UNA vez (F36.P2.T5).
//
// «Puede emitir aquí» significa siempre lo mismo: el menú dice que una línea alcanza a un puesto
// de la persona en esa unidad (`access_source === "process"`; llegar por un turno abierto, `flow`,
// no da la obligación). Lo preguntaban dos pantallas, cada una con su copia del conjunto —`crear`
// de una bandeja (`bandejasDeLaPersona.js`) y las obligaciones de emisión múltiple del tablero
// (`emisionesMultiplesDeLaPersona.js`)—, y el servidor NO lo preguntaba al crear: `crearOtraEntrega`
// sólo exigía un puesto en la unidad de la tarea, así que un docente de la carrera pudo agregar una
// entrega al requerimiento que la línea reparte al coordinador (medido el 2026-12-09). Ahora las
// tres leen de aquí; quien necesita el menú de una persona para preguntarlo es
// `laLineaLeReparte` de `UserMenuService.js`.
//
// Sin imports a propósito: lo consumen módulos que se importan entre sí.

/** Los procesos de la proyección del menú (unidad › cargo › proceso), en una sola lista. */
export const procesosDelMenu = (units = []) =>
  units.flatMap((unit) => (unit.cargos || []).flatMap((cargo) => cargo.processes || []));

export const claveDeAlcance = (definitionId, unitId) => `${Number(definitionId)}:${Number(unitId)}`;

/** Las parejas (configuración, unidad) en las que la línea alcanza a un puesto de la persona. */
export const dondeLaLineaAlcanza = (procesos = []) => new Set(
  procesos
    .filter((proceso) => proceso.access_source === "process")
    .map((proceso) => claveDeAlcance(proceso.process_definition_id, proceso.unit_id))
);
