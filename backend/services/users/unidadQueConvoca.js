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
//   1. la unidad que el paso declara («por cargo · en una unidad concreta»);
//   2. la del puesto del convocado, si hoy ocupa uno solo;
//   3. la del puesto responsable del entregable;
//   4. la de la tarea.
//
// ⚠️ Lo que NO resuelve: una persona con VARIOS puestos convocada por un paso que no declara unidad
// (la jefatura superior). El turno no guarda desde qué puesto se la convocó, así que cae al escalón
// 3 y se cuelga como si fuera de la unidad del entregable. Cerrarlo exige que el turno recuerde el
// puesto, y eso es modelo, no consulta.

/** Los alias de cada llamador: participante declarado, puesto único del convocado, puesto del entregable y tarea. */
export const unidadQueConvocaSql = ({ participante, puestoUnico, puestoDelEntregable, tarea }) =>
  `COALESCE(${participante}.unit_id, ${puestoUnico}.unit_id, ${puestoDelEntregable}.unit_id, ${tarea}.scope_unit_id)`;
