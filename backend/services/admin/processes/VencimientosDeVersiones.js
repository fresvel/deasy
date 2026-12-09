import { getPostgresPool } from "../../../config/postgres.js";

/**
 * Retira las versiones cuyo último día ya pasó (D-46, F36.P6.T3).
 *
 * ── QUÉ CIERRA ──────────────────────────────────────────────────────────────────────────────────
 *
 * «Retirar línea» admite un día futuro: la línea y la versión que rige reciben esa fecha de fin y
 * siguen rigiendo hasta entonces. El día siguiente nadie escribe nada, y la versión seguiría con
 * `status = 'active'` para siempre: el historial la enseñaría como vigente y las lecturas que sólo
 * miran el estado (el lanzamiento, el mapa) la seguirían contando. Las que preguntan qué rige HOY
 * —el menú de la persona— ya comparan la fecha de fin, así que no dependen de esta tarea.
 *
 * ── CÓMO ────────────────────────────────────────────────────────────────────────────────────────
 *
 * Igual que `VencimientosDeEstructura`, y por los mismos motivos: no lleva lista de pendientes, la
 * deduce. Pregunta qué versión sigue `active` con el fin ya pasado y la pasa a `retired`; la fecha
 * no se toca (`trg_fechas_de_la_version` conserva la que tenía). Se repara sola si el proceso
 * estuvo parado, y repetirla no hace nada.
 *
 * El último día todavía rige: se retira cuando `effective_to` es ANTERIOR a hoy, no igual.
 *
 * ⚠️ Vive en el proceso del backend (una instancia) y hay un desfase de hasta una vuelta entre que
 * pasa el día y el estado cambia.
 */
export const retirarVersionesVencidas = async (conexion) => {
  const [filas] = await conexion.query(
    `WITH vencidas AS (
       UPDATE process_definition_versions
          SET status = 'retired'
        WHERE status = 'active'
          AND effective_to IS NOT NULL
          AND effective_to < CURRENT_DATE
       RETURNING id, linea_id, definition_version, effective_to
     )
     SELECT v.id, v.linea_id, v.definition_version, v.effective_to::text AS effective_to
       FROM vencidas v
      ORDER BY v.id`
  );
  return filas ?? [];
};

export default class VencimientosDeVersiones {
  constructor({
    pool = null,
    cadaMs = 60 * 60_000,
    registro = console,
  } = {}) {
    // La conexión se resuelve al usarla, no al construir: el pool aún no existe al cargar el módulo.
    this.pool = pool;
    this.cadaMs = cadaMs;
    this.registro = registro;
    this.reloj = null;
  }

  conexion() {
    const pool = this.pool ?? getPostgresPool();
    if (!pool) throw new Error("La conexión a PostgreSQL no está disponible.");
    return pool;
  }

  /** Arranca: una vuelta ya —lo que venció con el proceso parado— y luego cada `cadaMs`. */
  iniciar() {
    if (this.reloj) return;
    const vuelta = () => this.unaVuelta().catch((error) => {
      this.registro.error(`[vencimientos] versiones: la vuelta falló: ${error.message}`);
    });
    vuelta();
    this.reloj = setInterval(vuelta, this.cadaMs);
    this.reloj.unref?.();
    this.registro.log(`[vencimientos] versiones: comprobando cada ${Math.round(this.cadaMs / 60_000)} min`);
  }

  detener() {
    clearInterval(this.reloj);
    this.reloj = null;
  }

  /** Una comprobación completa. Es la unidad que se prueba: sin temporizador. */
  async unaVuelta() {
    const retiradas = await retirarVersionesVencidas(this.conexion());
    // Sólo se dice algo cuando se hizo algo.
    for (const version of retiradas) {
      this.registro.log(
        `[vencimientos] línea ${version.linea_id}: la versión ${version.definition_version} regía hasta el ${version.effective_to} y queda retirada`
      );
    }
    return retiradas;
  }
}
