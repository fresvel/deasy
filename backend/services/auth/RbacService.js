import { getPostgresPool } from "../../config/postgres.js";
import { ADMIN_ROLE_CODE, BASE_ROLE_CODE, PROCESOS_ROLE_CODE, permisosDelAdministrador } from "../../config/rbacCatalog.js";

const uniqueStrings = (values = []) =>
  [...new Set(values.map((value) => String(value || "").trim()).filter(Boolean))];

export default class RbacService {
  constructor(pool = getPostgresPool()) {
    this.pool = pool;
  }

  ensurePool() {
    if (!this.pool) {
      throw new Error("La conexion con PostgreSQL no esta disponible.");
    }
  }

  async getUserAccess(userId) {
    this.ensurePool();
    const numericUserId = Number(userId);
    if (!numericUserId || Number.isNaN(numericUserId)) {
      return this.emptyAccess();
    }

    // El orden (rol principal primero) y el rol base van por CODIGO, no por nombre: renombrar un rol
    // en /admin no cambia ni quien es el principal ni a quien se le da el rol base (F33.P2.T1).
    const [roleRows] = await this.pool.query(
      `SELECT DISTINCT
         r.id,
         r.code,
         r.name,
         r.description,
         ra.unit_id,
         ra.source,
         CASE r.code
           WHEN ? THEN 1
           WHEN ? THEN 2
           WHEN ? THEN 3
           ELSE 4
         END AS role_sort_order
       FROM role_assignments ra
       INNER JOIN roles r ON r.id = ra.role_id
       WHERE ra.person_id = ?
         AND ra.is_current = 1
         AND r.is_active = 1
         AND (ra.end_date IS NULL OR ra.end_date >= CURDATE())
       ORDER BY role_sort_order, r.name ASC`,
      [ADMIN_ROLE_CODE, PROCESOS_ROLE_CODE, BASE_ROLE_CODE, numericUserId]
    );

    let roles = roleRows.map((row) => ({
      id: Number(row.id),
      code: row.code,
      name: row.name,
      description: row.description || "",
      unit_id: row.unit_id ? Number(row.unit_id) : null,
      source: row.source || "manual"
    }));

    // Quien no tiene ningun rol vigente recibe el rol BASE, reconocido por su codigo.
    if (!roles.length) {
      const [fallbackRows] = await this.pool.query(
        `SELECT id, code, name, description
         FROM roles
         WHERE code = ? AND is_active = 1
         LIMIT 1`,
        [BASE_ROLE_CODE]
      );
      if (fallbackRows[0]) {
        roles = [{
          id: Number(fallbackRows[0].id),
          code: fallbackRows[0].code,
          name: fallbackRows[0].name,
          description: fallbackRows[0].description || "",
          unit_id: null,
          source: "fallback"
        }];
      }
    }

    const roleIds = uniqueStrings(roles.map((role) => role.id));
    const concedidos = roleIds.length ? await this.getPermissionsForRoles(roleIds) : [];
    const roleNames = uniqueStrings(roles.map((role) => role.name));
    const roleCodes = uniqueStrings(roles.map((role) => role.code));
    const isAdmin = roleCodes.includes(ADMIN_ROLE_CODE);

    // `permissions` es la lista EFECTIVA (F33.P4.T4): al administrador se le añaden los permisos que
    // `isAdmin` le concede aunque su rol no los tenga en la base. Asi el frontend decide solo por la
    // lista, sin un catalogo propio ni un comodin. Se añaden al final para no reordenar los de la base.
    const permissions = isAdmin ? uniqueStrings([...concedidos, ...permisosDelAdministrador()]) : concedidos;

    return {
      roles,
      roleNames,
      roleCodes,
      primaryRole: roleNames[0] || null,
      permissions,
      isAdmin
    };
  }

  async getUserAccessContext(userId) {
    this.ensurePool();
    const numericUserId = Number(userId);
    if (!numericUserId || Number.isNaN(numericUserId)) {
      return null;
    }

    const [userRows] = await this.pool.query(
      `SELECT p.id, d.numero AS cedula, e.direccion AS email, p.first_name, p.last_name, p.is_active, p.status
       FROM persons p
       LEFT JOIN emails e ON e.person_id = p.id AND e.principal = 1 AND e.is_active = 1
       LEFT JOIN documentos_identidad d ON d.person_id = p.id AND d.principal = 1 AND d.is_active = 1
       WHERE p.id = ?
       LIMIT 1`,
      [numericUserId]
    );
    const user = userRows[0];
    if (!user || Number(user.is_active ?? 1) !== 1) {
      return null;
    }

    const access = await this.getUserAccess(numericUserId);
    return {
      userId: numericUserId,
      cedula: user.cedula,
      email: user.email,
      first_name: user.first_name,
      last_name: user.last_name,
      status: user.status,
      access
    };
  }

  async getPermissionsForRoles(roleIds) {
    this.ensurePool();
    if (!roleIds.length) {
      return [];
    }

    const [permissionRows] = await this.pool.query(
      `SELECT DISTINCT p.code
       FROM role_permissions rp
       INNER JOIN permissions p ON p.id = rp.permission_id
       INNER JOIN resources res ON res.id = p.resource_id
       INNER JOIN actions act ON act.id = p.action_id
       WHERE rp.role_id IN (?)
         AND p.is_active = 1
         AND res.is_active = 1
         AND act.is_active = 1
       ORDER BY p.code ASC`,
      [roleIds]
    );

    return uniqueStrings(permissionRows.map((row) => row.code));
  }

  emptyAccess() {
    return {
      roles: [],
      roleNames: [],
      roleCodes: [],
      primaryRole: null,
      permissions: [],
      isAdmin: false
    };
  }

  // Se decide por PERMISO, nunca por rol (F33.P2.T4): la comprobación «tiene alguno de estos roles» se
  // retiró con el middleware que la usaba, y el único rol que el backend reconoce aquí es el
  // administrador, por su CÓDIGO, para `isAdmin`.
  //
  // Sin el comodín `manage` (hasta el 2026-12-01 «recurso punto manage» valía por cualquier acción):
  // el catálogo de D-25 declara cada acción de cada recurso y ya no existe ningún permiso así. Un comodín que nadie concede sólo sirve para que alguien lo
  // conceda sin querer.
  //
  // ESPEJO: frontend/src/core/utils/accessControl.js decide la UI con la misma lógica; su
  // comodín `manage` y su lista de roles los retira F33.P3 (el frontend no entra en F33.P2.T4).
  //
  // `isAdmin` NO ABRE LO PROPIO (F33.P2.T7, ampliacion de D-25): el Administrador solo administra.
  // Hasta el 2026-12-01 `isAdmin` valia por cualquier permiso, asi que una cuenta con solo el rol
  // Administrador tenia espacio de trabajo aunque su rol no tuviera ningun `mi_*`. Ahora lo propio lo
  // da solo el permiso, y el permiso solo lo da el rol Usuario.
  //
  // `isAdmin` SOLO CONCEDE LO QUE EL CATALOGO DECLARA (F33.P4.T4, D-25 «cada recurso con solo sus
  // acciones»): `permisosDelAdministrador()`. Hasta el 2026-12-01 concedia cualquier `recurso.accion`
  // no propio, tambien las que no existen (`ejecucion.crear`, `ejecucion.borrar`).
  hasPermission(access, permissionCode) {
    if (!permissionCode) return false;
    if (Boolean(access?.permissions?.includes(permissionCode))) return true;
    if (!access?.isAdmin) return false;
    return permisosDelAdministrador().includes(String(permissionCode));
  }

  can(access, resource, action) {
    if (!resource || !action) return false;
    return this.hasPermission(access, `${resource}.${action}`);
  }
}
