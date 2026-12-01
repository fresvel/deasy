/*
 * Los conteos de operación de /procesos, uno por tarjeta del menú (dueño, 2026-12-01).
 * Antes eran un bloque de cuatro cajas encima de las tarjetas, con el mismo nombre que cuatro de
 * ellas. Ahora cada número va en la esquina de su tarjeta, como las estadísticas de /home Resumen,
 * y el bloque desaparece.
 *
 * Qué cuenta cada uno lo dice la consulta de `SqlAdminService.getOperationStats`:
 *   · tareas     → `tasks` abiertas (pendiente + en_proceso) más las vencidas
 *   · documentos → `task_items` por `document_status`
 *   · recorrido  → `turnos` con `accion = 'entrega'`
 *   · firmas     → `recorridos` con `accion = 'firma'`
 * Lo que no viene (sin permiso o consulta fallida) no tiene clave: la tarjeta sale sin número.
 */

const n = (map, key) => Number(map?.[key] || 0);
const sumar = (by, claves) => claves.reduce((total, clave) => total + n(by, clave), 0);

const CONTEOS = [
  {
    tarjeta: "tareas",
    dato: "tasks",
    que: (total) => `${total} ${total === 1 ? "tarea abierta" : "tareas abiertas"}`,
    total: (s) => sumar(s.byStatus, ["pendiente", "en_proceso"]) + Number(s.overdue || 0)
  },
  {
    tarjeta: "documentos",
    dato: "documents",
    que: (total) => `${total} ${total === 1 ? "documento" : "documentos"}`,
    total: (s) => sumar(s.byStatus, ["En proceso", "Observado", "Listo para firma", "Firmado completo"])
  },
  {
    tarjeta: "recorrido",
    dato: "deliveries",
    que: (total) => `${total} ${total === 1 ? "entrega" : "entregas"}`,
    total: (s) => sumar(s.byStatus, ["pendiente", "en_progreso", "devuelto", "completado"])
  },
  {
    tarjeta: "firmas",
    dato: "signatures",
    que: (total) => `${total} ${total === 1 ? "firma" : "firmas"}`,
    total: (s) => sumar(s.byStatus, ["pendiente", "en_progreso", "completado"])
  }
];

/** `{ tareas: { total: "13", que: "13 tareas abiertas" }, … }` según la clave de la tarjeta. */
export const conteosDeOperacion = (stats) => {
  const conteos = {};
  for (const conteo of CONTEOS) {
    const fuente = stats?.[conteo.dato];
    if (!fuente) continue;
    const total = conteo.total(fuente);
    conteos[conteo.tarjeta] = { total: String(total), que: conteo.que(total) };
  }
  return conteos;
};
