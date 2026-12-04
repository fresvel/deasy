// LOS CERTIFICADOS DE FIRMA de una persona (`person_certificates`).
//
// Vive en `datos/` y no en `services/` porque **ya era** un modulo de datos: siete consultas, un
// `throw` que es el guard del pool, y `toPublic` para dar forma a la fila. No hay ni una regla de
// negocio que extraer, asi que no se reescribio su API — se reconocio donde tenia que estar. El
// nombre de la clase no cambia: quien la usaba sigue usandola igual.
//
// Nombra solo `person_certificates`, de `identidad`, asi que no es `datos/consulta/`.
import { getPostgresPool } from "../../../config/postgres.js";

export default class UserCertificateRepository {
  constructor(pool = getPostgresPool()) {
    this.pool = pool;
  }

  ensurePool() {
    if (!this.pool) {
      throw new Error("La conexión con PostgreSQL no está disponible.");
    }
  }

  async listByPersonId(personId) {
    this.ensurePool();
    const [rows] = await this.pool.query(
      `SELECT *
       FROM person_certificates
       WHERE person_id = ?
       ORDER BY is_default DESC, created_at DESC, id DESC`,
      [personId]
    );
    return rows;
  }

  async findById(id) {
    this.ensurePool();
    const [rows] = await this.pool.query(
      `SELECT * FROM person_certificates WHERE id = ? LIMIT 1`,
      [id]
    );
    return rows?.[0] ?? null;
  }

  async findOwnedById(personId, certificateId) {
    this.ensurePool();
    const [rows] = await this.pool.query(
      `SELECT *
       FROM person_certificates
       WHERE id = ? AND person_id = ?
       LIMIT 1`,
      [certificateId, personId]
    );
    return rows?.[0] ?? null;
  }

  async create(payload) {
    this.ensurePool();
    const columns = Object.keys(payload);
    const placeholders = columns.map(() => "?").join(", ");
    const values = columns.map((key) => payload[key]);
    const [result] = await this.pool.query(
      `INSERT INTO person_certificates (${columns.join(", ")}) VALUES (${placeholders})`,
      values
    );
    return this.findById(result.insertId);
  }

  async delete(certificateId, personId) {
    this.ensurePool();
    const [result] = await this.pool.query(
      `DELETE FROM person_certificates WHERE id = ? AND person_id = ?`,
      [certificateId, personId]
    );
    return result.affectedRows > 0;
  }

  // Las personas a las que emitir un certificado de prueba (`services/certificadosDePrueba.js`), con
  // lo que hace falta para el sujeto del certificado. Sin `todas`, solo quien no tenga NINGUNO.
  // `persona` acota a una, por cedula o por id.
  async listarParaCertificadoDePrueba({ todas = false, persona = null } = {}) {
    this.ensurePool();
    const params = [];
    let filtro = ``;
    if (persona) {
      // La cedula es varchar y el id int: se acepta cualquiera de los dos como referencia.
      const comoId = Number(persona);
      filtro = `WHERE d.numero = ? OR p.id = ?`;
      params.push(String(persona), Number.isSafeInteger(comoId) && comoId <= 2147483647 ? comoId : 0);
    }
    const [rows] = await this.pool.query(
      `SELECT p.id,
              d.numero AS cedula,
              p.first_name,
              p.last_name,
              e.direccion AS email,
              COUNT(pc.id) AS certificate_count
         FROM persons p
         LEFT JOIN emails e ON e.person_id = p.id AND e.principal = 1 AND e.is_active = 1
         LEFT JOIN documentos_identidad d ON d.person_id = p.id AND d.principal = 1 AND d.is_active = 1
         LEFT JOIN person_certificates pc ON pc.person_id = p.id
        ${filtro}
        GROUP BY p.id, d.numero, p.first_name, p.last_name, e.direccion
        ${todas ? `` : `HAVING COUNT(pc.id) = 0`}
        ORDER BY p.id`,
      params
    );
    return rows;
  }

  async clearDefaultForPerson(personId) {
    this.ensurePool();
    await this.pool.query(
      `UPDATE person_certificates SET is_default = 0 WHERE person_id = ?`,
      [personId]
    );
  }

  async setDefault(certificateId, personId) {
    this.ensurePool();
    await this.clearDefaultForPerson(personId);
    await this.pool.query(
      `UPDATE person_certificates SET is_default = 1 WHERE id = ? AND person_id = ?`,
      [certificateId, personId]
    );
    return this.findOwnedById(personId, certificateId);
  }

  toPublic(row) {
    if (!row) return null;
    return {
      id: row.id,
      person_id: row.person_id,
      label: row.label,
      original_filename: row.original_filename,
      bucket: row.bucket,
      object_name: row.object_name,
      is_default: Boolean(row.is_default),
      created_at: row.created_at,
      updated_at: row.updated_at
    };
  }
}
