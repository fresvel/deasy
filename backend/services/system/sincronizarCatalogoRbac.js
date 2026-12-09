import { getPostgresPool } from "../../config/postgres.js";
import {
  ACTION_CATALOG,
  PERMISSION_CATALOG,
  RESOURCE_CATALOG,
  ROLE_CATALOG,
  ROLE_PERMISSION_MATRIX,
  AMBITOS_VEDADOS,
  permissionCode,
  recursosVedadosA
} from "../../config/rbacCatalog.js";

// El catalogo RBAC del codigo, llevado a una base YA INSTALADA, en cada arranque (frente 20, P8).
//
// POR QUE EXISTE. El catalogo solo llegaba a la base por `seedBaseRbacCatalog`, y esa funcion solo
// corre desde `POST /system/bootstrap/initialize` -- 409 en cuanto hay instalacion-- y desde
// `npm run recover:admin`. Asi que un recurso nuevo en `rbacCatalog.js` NO LLEGABA NUNCA a una base
// existente. Y desde que una tabla sin permiso queda cerrada, eso no es un permiso de menos: son
// tablas enteras (catalogos, datos sensibles, la bitacora) inaccesibles para todos menos el administrador.
//
// POR QUE NO SE REUTILIZA `seedBaseRbacCatalog` NI SUS UPSERTS, aunque sea lo primero que se piensa:
// estan hechos para una instalacion, no para una base viva.
//   - Borran y reescriben `role_permissions` de cada rol: al arrancar desharian cada permiso que un
//     administrador haya quitado a mano.
//   - Sus upserts hacen `is_active = 1` y pisan nombre y descripcion: reactivarian un permiso que
//     alguien desactivo.
//   - Y ninguno dice si la fila la acaba de crear, que es justo lo que decide si se concede.
// Lo que SI se comparte es el catalogo y la forma de cada permiso (`PERMISSION_CATALOG`), para que un
// permiso llegado por aqui sea identico al sembrado en la instalacion.
//
// LAS REGLAS, y cada una cierra una forma de hacer daño:
//   1. AÑADE, Y SOLO RETIRA LO VEDADO. Inserta los roles, recursos, acciones y permisos que falten; no
//      actualiza nada, y borra UNA sola cosa: las concesiones que `AMBITOS_VEDADOS` prohibe a un rol
//      (F33.P2.T7: el Administrador no tiene lo propio). Eso no es deshacer el trabajo de un
//      administrador: es una regla del modelo, y una base instalada antes de ella -- o una concesion
//      hecha a mano en /admin -- la incumpliria para siempre si el arranque solo añadiera. Lo demas
//      retirado del catalogo lo borra el bootstrap (`seedBaseRbacCatalog`), no el arranque.
//   2. SOLO CONCEDE LO QUE ACABA DE CREAR, segun ROLE_PERMISSION_MATRIX: a un rol que acaba de crear,
//      su paquete entero; a un rol que ya existia, solo los permisos que acaba de crear. Un permiso que
//      ya existia no se vuelve a conceder: si un rol no lo tiene, es porque alguien se lo quito, y el
//      arranque no es quien para devolverselo.
//   3. NO SE APAGA SI NO HAY ROLES (F33.P2.T2). Hasta el 2026-12-01 salia sin hacer nada con la tabla
//      de roles vacia, y una base a la que le faltaba un rol se quedaba sin el para siempre. Ahora
//      repone lo que falte tambien ahi; que la instalacion este hecha o no lo decide `/setup` por los
//      administradores, no por los roles, asi que sembrar el catalogo no la da por hecha.
//   4. TODO EN UNA TRANSACCION. Sin ella, un fallo entre crear el permiso y concederlo lo dejaria
//      creado y SIN CONCEDER PARA SIEMPRE: al arranque siguiente ya «existia», y la regla 2 lo daria
//      por quitado a mano.
//
// Las concesiones de un rol a los recursos que su codigo tiene vedados. Se LEEN antes de borrar para
// que una base al dia no reciba ni una sentencia de escritura.
const retirarLasVedadas = async (conexion) => {
  let retiradas = 0;
  const idsRol = await idsPorCodigo(conexion, "SELECT id, code FROM roles");
  for (const rol of Object.keys(AMBITOS_VEDADOS)) {
    const roleId = idsRol.get(rol);
    const vedados = new Set(recursosVedadosA(rol));
    if (!roleId || !vedados.size) continue;
    const [filas] = await conexion.query(
      `SELECT p.id, p.code FROM role_permissions rp INNER JOIN permissions p ON p.id = rp.permission_id WHERE rp.role_id = ?`,
      [roleId]
    );
    for (const fila of filas ?? []) {
      if (!vedados.has(String(fila.code).split(".")[0])) continue;
      const [resultado] = await conexion.query(
        `DELETE FROM role_permissions WHERE role_id = ? AND permission_id = ?`,
        [roleId, Number(fila.id)]
      );
      retiradas += Number(resultado?.affectedRows) > 0 ? 1 : 0;
    }
  }
  return retiradas;
};

// Los roles se reconocen por su CODIGO (F33.P2.T1): un rol renombrado en /admin no se vuelve a crear.
//
// Dos arranques a la vez no se pisan: el segundo INSERT espera en el indice unico a que el primero
// confirme, y entonces no inserta nada -- asi que no concede nada, y concede solo el primero.
//
// ⚠️ LO QUE NO PUEDE DISTINGUIR: un permiso BORRADO de `permissions` a mano (no quitado a un rol,
// borrado) es indistinguible de uno que nunca existio, y vuelve con sus concesiones. Quitar un
// permiso a un rol es `role_permissions`; eso se respeta. Lo mismo un rol borrado a mano.

const codigosExistentes = async (conexion, sql) => {
  const [filas] = await conexion.query(sql);
  return new Set((filas ?? []).map((fila) => String(fila.code)));
};

const idsPorCodigo = async (conexion, sql) => {
  const [filas] = await conexion.query(sql);
  return new Map((filas ?? []).map((fila) => [String(fila.code), Number(fila.id)]));
};

// Inserta cada entrada que falte y devuelve los codigos que ESTA llamada creo de verdad. El
// `ON CONFLICT DO NOTHING` no es redundante con la lectura previa: es lo que resuelve la carrera entre
// dos arranques, y `affectedRows` a 0 es como se entera de que la fila ya la puso otro.
const insertarLasQueFalten = async (conexion, { existentes, catalogo, insertar }) => {
  const presentes = await codigosExistentes(conexion, existentes);
  const creados = [];
  for (const entrada of catalogo.filter((item) => !presentes.has(item.code))) {
    const [resultado] = await conexion.query(insertar, entrada.valores);
    if (Number(resultado?.affectedRows) > 0) {
      creados.push(entrada.code);
    }
  }
  return creados;
};

export async function sincronizarCatalogoRbac(pool = getPostgresPool()) {
  if (!pool) {
    throw new Error("Conexión PostgreSQL no disponible.");
  }
  const conexion = await pool.getConnection();
  try {
    await conexion.beginTransaction();

    const roles = await insertarLasQueFalten(conexion, {
      existentes: "SELECT code FROM roles",
      catalogo: ROLE_CATALOG.map((rol) => ({
        code: rol.code,
        valores: [rol.code, rol.name, rol.description]
      })),
      insertar: `INSERT INTO roles (code, name, description, is_active)
                 VALUES (?, ?, ?, 1) ON CONFLICT DO NOTHING`
    });

    const recursos = await insertarLasQueFalten(conexion, {
      existentes: "SELECT code FROM resources",
      catalogo: RESOURCE_CATALOG.map((recurso) => ({
        code: recurso.code,
        valores: [recurso.code, recurso.name, recurso.description]
      })),
      insertar: `INSERT INTO resources (code, name, description, is_active)
                 VALUES (?, ?, ?, 1) ON CONFLICT DO NOTHING`
    });

    const acciones = await insertarLasQueFalten(conexion, {
      existentes: "SELECT code FROM actions",
      catalogo: ACTION_CATALOG.map((accion) => ({
        code: accion.code,
        valores: [accion.code, accion.name, accion.description]
      })),
      insertar: `INSERT INTO actions (code, name, description, is_active)
                 VALUES (?, ?, ?, 1) ON CONFLICT DO NOTHING`
    });

    const idsRecurso = await idsPorCodigo(conexion, "SELECT id, code FROM resources");
    const idsAccion = await idsPorCodigo(conexion, "SELECT id, code FROM actions");
    const permisos = await insertarLasQueFalten(conexion, {
      existentes: "SELECT code FROM permissions",
      catalogo: PERMISSION_CATALOG.map((permiso) => ({
        code: permiso.code,
        valores: [
          idsRecurso.get(permiso.resourceCode),
          idsAccion.get(permiso.actionCode),
          permiso.code,
          permiso.description
        ]
      })),
      insertar: `INSERT INTO permissions (resource_id, action_id, code, description, is_active)
                 VALUES (?, ?, ?, ?, 1) ON CONFLICT DO NOTHING`
    });

    let concesiones = 0;
    if (permisos.length || roles.length) {
      const nuevos = new Set(permisos);
      const rolesNuevos = new Set(roles);
      const idsPermiso = await idsPorCodigo(conexion, "SELECT id, code FROM permissions");
      const idsRol = await idsPorCodigo(conexion, "SELECT id, code FROM roles");
      for (const [rol, matriz] of Object.entries(ROLE_PERMISSION_MATRIX)) {
        const roleId = idsRol.get(rol);
        if (!roleId) continue;
        for (const [recurso, accionesDelRol] of Object.entries(matriz)) {
          for (const accion of accionesDelRol) {
            const codigo = permissionCode(recurso, accion);
            if (!rolesNuevos.has(rol) && !nuevos.has(codigo)) continue;
            const permissionId = idsPermiso.get(codigo);
            if (!permissionId) continue;
            const [resultado] = await conexion.query(
              "INSERT INTO role_permissions (role_id, permission_id) VALUES (?, ?) ON CONFLICT DO NOTHING",
              [roleId, permissionId]
            );
            concesiones += Number(resultado?.affectedRows) > 0 ? 1 : 0;
          }
        }
      }
    }

    const retiradas = await retirarLasVedadas(conexion);

    await conexion.commit();
    return { roles, recursos, acciones, permisos, concesiones, retiradas };
  } catch (error) {
    await conexion.rollback().catch(() => {});
    throw error;
  } finally {
    conexion.release();
  }
}
