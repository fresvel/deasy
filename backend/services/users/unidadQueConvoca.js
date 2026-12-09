// LA UNIDAD DESDE LA QUE SE CONVOCA UN TURNO, escrita una sola vez.
//
// Un turno (de entrega o de firma) puede caerle a alguien que no es de la unidad de la tarea: «la
// jefatura de una unidad superior» convoca a quien dirige la Escuela para el entregable de una
// Carrera, y «por cargo · en una unidad concreta» convoca a otra oficina. El menú cuelga ese
// proceso de la unidad DESDE LA QUE se convoca a la persona —la de su puesto—, no de la unidad de
// la tarea, y la pantalla le pide al panel «las tareas de esa unidad».
//
// Hasta el 2026-12-04 el panel contestaba a eso con `t.scope_unit_id = ?`, es decir, con OTRA
// definición de «unidad»: la de la tarea. Las dos coinciden mientras el convocado es de la unidad
// del entregable, y por eso nadie lo vio; en cuanto no lo es, el menú ofrecía el proceso y el panel
// venía vacío (0 tareas con 8 turnos pendientes, medido con la jefatura de la Escuela).
//
// Por eso el menú (`UserMenuService`, dos ramas) y el panel (`UserWorkspaceRepository`) componen la
// MISMA expresión desde aquí. Si se cambia cómo se deduce la unidad, se cambia para los dos.
//
// De lo más firme a lo más laxo:
//   1. la del puesto DESDE EL QUE SE CONVOCÓ, que el turno anota (`turnos.puesto_id`, F36.P6.T1);
//   2. la unidad que el paso declara («por cargo · en una unidad concreta»);
//   3. la del puesto del convocado, si hoy ocupa uno solo;
//   4. la del puesto responsable del entregable;
//   5. la de la tarea.
//
// El escalón 1 es el que resuelve a la persona con VARIOS puestos convocada por un paso que no
// declara unidad (la jefatura superior): antes caía al 4 y se colgaba como si fuera de la unidad del
// entregable. El turno sólo lo anota cuando el participante la encontró por un puesto y por uno
// solo; en lo demás (responsable del entregable, persona concreta, dos puestos que casan, turnos
// anteriores a la columna) va nulo y rigen los escalones de abajo.
//
// ⚠️ El puesto anotado sólo se cree si la persona LO SIGUE OCUPANDO: el turno puede seguir abierto
// después de que deje el puesto. Esa condición va en el JOIN, y por eso se compone aquí también.

/**
 * La condición del JOIN al puesto que el turno anota: ese puesto, y sólo si su persona lo ocupa hoy.
 * `turno` es el alias del turno y `alias` el del puesto. El `LEFT JOIN unit_positions <alias> ON` lo
 * escribe cada consulta, a la vista: `check:sql-aliases` necesita leer ahí la declaración del alias.
 */
export const puestoDelTurnoOnSql = ({ turno, alias }) =>
  `${alias}.id = ${turno}.puesto_id
        AND EXISTS (
          SELECT 1 FROM position_assignments ${alias}_pa
           WHERE ${alias}_pa.position_id = ${turno}.puesto_id
             AND ${alias}_pa.person_id = ${turno}.persona_id
             AND ${alias}_pa.is_current = 1
        )`;

/** Los alias de cada llamador: puesto anotado en el turno, participante declarado, puesto único del convocado, puesto del entregable y tarea. */
export const unidadQueConvocaSql = ({ puestoDelTurno, participante, puestoUnico, puestoDelEntregable, tarea }) =>
  `COALESCE(${puestoDelTurno}.unit_id, ${participante}.unit_id, ${puestoUnico}.unit_id, ${puestoDelEntregable}.unit_id, ${tarea}.scope_unit_id)`;
