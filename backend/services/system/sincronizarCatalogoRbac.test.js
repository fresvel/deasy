// La sincronizacion del catalogo RBAC al arrancar: que añade, que concede, y sobre todo que NO hace.
//
// POR QUE EXISTE. Sus garantias son negativas -- no devuelve un permiso quitado, no borra, no deja
// nada a medias-- y una garantia negativa se rompe en silencio: el arranque sigue en verde. La base
// es un doble en memoria CON TRANSACCIONES DE VERDAD (el rollback restaura la foto), porque la regla
// que mas cuesta ver es la 4: sin transaccion, un fallo entre crear y conceder dejaba el permiso
// creado y sin conceder PARA SIEMPRE.
import { strict as assert } from "node:assert";
import { describe, it } from "node:test";

import { sincronizarCatalogoRbac } from "./sincronizarCatalogoRbac.js";
import {
  ACTION_CATALOG,
  PERMISSION_CATALOG,
  RESOURCE_CATALOG,
  ROLE_CATALOG,
  ROLE_PERMISSION_MATRIX,
  permissionCode
} from "../../config/rbacCatalog.js";

// Dos recursos que una base instalada «antes» no tendria: uno propio y uno de configuracion.
const NUEVOS = ["chat", "datos_pago"];

const crearBase = (tablas) => {
  let datos = structuredClone(tablas);
  let foto = null;
  let fallarEn = null;
  let siguienteId = 10_000;
  const sentencias = [];
  const estado = { confirmadas: 0, deshechas: 0, liberadas: 0 };

  const conexion = {
    async beginTransaction() { foto = structuredClone(datos); },
    async commit() { foto = null; estado.confirmadas += 1; },
    async rollback() { if (foto) datos = foto; foto = null; estado.deshechas += 1; },
    release() { estado.liberadas += 1; },
    async query(sql, params = []) {
      const s = sql.replace(/\s+/g, " ").trim();
      sentencias.push(s);
      if (fallarEn?.test(s)) throw new Error("la base se cayo a medias");
      let m;
      if ((m = s.match(/^SELECT code FROM (roles|resources|actions|permissions)$/))) {
        return [datos[m[1]].map(({ code }) => ({ code }))];
      }
      if ((m = s.match(/^SELECT id, code FROM (roles|resources|actions|permissions)$/))) {
        return [datos[m[1]].map(({ id, code }) => ({ id, code }))];
      }
      if ((m = s.match(/^INSERT INTO (roles|resources|actions) \(code, name, description, is_active\)/))) {
        const [code, name, description] = params;
        if (datos[m[1]].some((fila) => fila.code === code || (m[1] === "roles" && fila.name === name))) {
          return [{ affectedRows: 0 }];
        }
        datos[m[1]].push({ id: siguienteId++, code, name, description, is_active: 1 });
        return [{ affectedRows: 1 }];
      }
      if (s.startsWith("INSERT INTO permissions (resource_id, action_id, code, description, is_active)")) {
        const [resource_id, action_id, code, description] = params;
        assert.ok(resource_id && action_id, `permiso ${code} sin recurso o accion`);
        const choca = datos.permissions.some((fila) =>
          fila.code === code || (fila.resource_id === resource_id && fila.action_id === action_id));
        if (choca) return [{ affectedRows: 0 }];
        datos.permissions.push({ id: siguienteId++, resource_id, action_id, code, description, is_active: 1 });
        return [{ affectedRows: 1 }];
      }
      if (s.startsWith("INSERT INTO role_permissions (role_id, permission_id)")) {
        const [role_id, permission_id] = params;
        assert.ok(role_id && permission_id, "concesion sin rol o permiso");
        if (datos.role_permissions.some((f) => f.role_id === role_id && f.permission_id === permission_id)) {
          return [{ affectedRows: 0 }];
        }
        datos.role_permissions.push({ role_id, permission_id });
        return [{ affectedRows: 1 }];
      }
      throw new Error(`Sentencia no prevista por el doble: ${s}`);
    }
  };

  return {
    pool: { getConnection: async () => conexion },
    sentencias,
    estado,
    get datos() { return datos; },
    fallarEn(patron) { fallarEn = patron; }
  };
};

// Lo que dejaria el bootstrap de hoy: el catalogo entero y la matriz entera.
const instalacionCompleta = () => {
  const roles = ROLE_CATALOG.map((rol, i) => ({ id: i + 1, code: rol.code, name: rol.name }));
  const resources = RESOURCE_CATALOG.map((r, i) => ({ id: 100 + i, code: r.code, name: r.name, description: r.description, is_active: 1 }));
  const actions = ACTION_CATALOG.map((a, i) => ({ id: 200 + i, code: a.code, name: a.name, description: a.description, is_active: 1 }));
  const idDe = (lista, code) => lista.find((fila) => fila.code === code).id;
  const permissions = PERMISSION_CATALOG.map((p, i) => ({
    id: 300 + i,
    resource_id: idDe(resources, p.resourceCode),
    action_id: idDe(actions, p.actionCode),
    code: p.code,
    description: p.description,
    is_active: 1
  }));
  const role_permissions = Object.entries(ROLE_PERMISSION_MATRIX).flatMap(([rol, matriz]) =>
    Object.entries(matriz).flatMap(([recurso, acciones]) => acciones.map((accion) => ({
      role_id: roles.find((r) => r.code === rol).id,
      permission_id: idDe(permissions, permissionCode(recurso, accion))
    }))));
  return { roles, resources, actions, permissions, role_permissions };
};

// Una base instalada ANTES de que existieran `chat` y `datos_pago`, y con un permiso que un
// administrador le quito a un rol a mano (`firmas.pedir` a `usuario`).
const instalacionAntigua = () => {
  const base = instalacionCompleta();
  const viejos = new Set(base.permissions.filter((p) => NUEVOS.includes(p.code.split(".")[0])).map((p) => p.id));
  base.role_permissions = base.role_permissions.filter((rp) => !viejos.has(rp.permission_id));
  base.permissions = base.permissions.filter((p) => !viejos.has(p.id));
  base.resources = base.resources.filter((r) => !NUEVOS.includes(r.code));
  const usuario = base.roles.find((r) => r.code === "usuario").id;
  const pedir = base.permissions.find((p) => p.code === "firmas.pedir").id;
  base.role_permissions = base.role_permissions.filter((rp) => !(rp.role_id === usuario && rp.permission_id === pedir));
  return base;
};

const concedidos = (datos, rol) => {
  const roleId = datos.roles.find((r) => r.code === rol).id;
  const codigos = new Map(datos.permissions.map((p) => [p.id, p.code]));
  return datos.role_permissions.filter((rp) => rp.role_id === roleId).map((rp) => codigos.get(rp.permission_id)).sort();
};

const paqueteDe = (rol, filtro = () => true) =>
  Object.entries(ROLE_PERMISSION_MATRIX[rol] ?? {})
    .filter(([recurso]) => filtro(recurso))
    .flatMap(([recurso, acciones]) => acciones.map((accion) => permissionCode(recurso, accion)))
    .sort();

const totalDeConcesiones = () => ROLE_CATALOG.reduce((suma, rol) => suma + paqueteDe(rol.code).length, 0);

describe("sincronizarCatalogoRbac", () => {
  it("sin roles NO se apaga: siembra los tres roles, el catalogo y la matriz entera (F33.P2.T2)", async () => {
    const base = crearBase({ roles: [], resources: [], actions: [], permissions: [], role_permissions: [] });
    const resultado = await sincronizarCatalogoRbac(base.pool);
    assert.deepEqual([...resultado.roles].sort(), ROLE_CATALOG.map((r) => r.code).sort());
    assert.equal(resultado.recursos.length, RESOURCE_CATALOG.length);
    assert.equal(resultado.acciones.length, ACTION_CATALOG.length);
    assert.equal(resultado.permisos.length, PERMISSION_CATALOG.length);
    assert.equal(resultado.concesiones, totalDeConcesiones());
    for (const { code } of ROLE_CATALOG) {
      assert.deepEqual(concedidos(base.datos, code), paqueteDe(code), code);
    }
    assert.equal(base.estado.confirmadas, 1);
  });

  it("trae los recursos que faltan y concede sus permisos EXACTAMENTE segun la matriz", async () => {
    const base = crearBase(instalacionAntigua());
    const resultado = await sincronizarCatalogoRbac(base.pool);

    assert.deepEqual(resultado.roles, []);
    assert.deepEqual([...resultado.recursos].sort(), [...NUEVOS].sort());
    assert.deepEqual(resultado.acciones, []);
    const permisosNuevos = PERMISSION_CATALOG.filter((p) => NUEVOS.includes(p.resourceCode));
    assert.equal(resultado.permisos.length, permisosNuevos.length);
    const totalEsperado = ROLE_CATALOG.reduce((suma, rol) => suma + paqueteDe(rol.code, (r) => NUEVOS.includes(r)).length, 0);
    assert.equal(resultado.concesiones, totalEsperado);

    for (const { code } of ROLE_CATALOG) {
      const nuevosDelRol = concedidos(base.datos, code).filter((codigo) => NUEVOS.includes(codigo.split(".")[0]));
      assert.deepEqual(nuevosDelRol, paqueteDe(code, (r) => NUEVOS.includes(r)), code);
    }
    assert.ok(concedidos(base.datos, "usuario").includes("chat.escribir"));
    assert.ok(!concedidos(base.datos, "usuario").some((codigo) => codigo.startsWith("datos_pago.")));
    assert.ok(!concedidos(base.datos, "procesos").some((codigo) => codigo.startsWith("chat.")));
  });

  it("NO devuelve un permiso que ya existia y alguien quito a un rol", async () => {
    const base = crearBase(instalacionAntigua());
    await sincronizarCatalogoRbac(base.pool);
    assert.ok(!concedidos(base.datos, "usuario").includes("firmas.pedir"));
  });

  it("repone un rol que falta, con su paquete entero, sin tocar los demas", async () => {
    const tablas = instalacionCompleta();
    const procesos = tablas.roles.find((r) => r.code === "procesos").id;
    tablas.roles = tablas.roles.filter((r) => r.id !== procesos);
    tablas.role_permissions = tablas.role_permissions.filter((rp) => rp.role_id !== procesos);
    const base = crearBase(tablas);
    const resultado = await sincronizarCatalogoRbac(base.pool);
    assert.deepEqual(resultado.roles, ["procesos"]);
    assert.deepEqual(concedidos(base.datos, "procesos"), paqueteDe("procesos"));
    assert.equal(resultado.concesiones, paqueteDe("procesos").length);
  });

  it("un rol RENOMBRADO no se vuelve a crear: se reconoce por su codigo (F33.P2.T1)", async () => {
    const tablas = instalacionCompleta();
    tablas.roles.find((r) => r.code === "usuario").name = "Personal";
    const base = crearBase(tablas);
    const resultado = await sincronizarCatalogoRbac(base.pool);
    assert.deepEqual(resultado.roles, []);
    assert.equal(base.datos.roles.length, ROLE_CATALOG.length);
    assert.equal(base.datos.roles.find((r) => r.code === "usuario").name, "Personal");
  });

  it("solo añade: ni UPDATE ni DELETE, y un permiso desactivado sigue desactivado", async () => {
    const tablas = instalacionAntigua();
    tablas.permissions.find((p) => p.code === "mi_cuenta.leer").is_active = 0;
    tablas.resources.find((r) => r.code === "estructura").name = "Nombre que puso un administrador";
    const base = crearBase(tablas);
    await sincronizarCatalogoRbac(base.pool);
    assert.deepEqual(base.sentencias.filter((s) => /^(UPDATE|DELETE)\b/i.test(s)), []);
    assert.equal(base.datos.permissions.find((p) => p.code === "mi_cuenta.leer").is_active, 0);
    assert.equal(base.datos.resources.find((r) => r.code === "estructura").name, "Nombre que puso un administrador");
  });

  it("es idempotente: la segunda vez no crea ni concede nada, y la base no cambia", async () => {
    const base = crearBase(instalacionAntigua());
    await sincronizarCatalogoRbac(base.pool);
    const trasLaPrimera = structuredClone(base.datos);
    const segunda = await sincronizarCatalogoRbac(base.pool);
    assert.deepEqual(
      { roles: segunda.roles, recursos: segunda.recursos, acciones: segunda.acciones, permisos: segunda.permisos, concesiones: segunda.concesiones },
      { roles: [], recursos: [], acciones: [], permisos: [], concesiones: 0 }
    );
    assert.deepEqual(base.datos, trasLaPrimera);
  });

  it("sobre una instalacion al dia no escribe ni una fila", async () => {
    const base = crearBase(instalacionCompleta());
    await sincronizarCatalogoRbac(base.pool);
    assert.deepEqual(base.sentencias.filter((s) => !s.startsWith("SELECT")), []);
  });

  it("si falla a medias NO deja permisos creados y sin conceder, y el arranque siguiente lo completa", async () => {
    const base = crearBase(instalacionAntigua());
    const antes = structuredClone(base.datos);
    base.fallarEn(/^INSERT INTO role_permissions/);

    await assert.rejects(() => sincronizarCatalogoRbac(base.pool), /se cayo a medias/);
    assert.equal(base.estado.deshechas, 1);
    assert.equal(base.estado.confirmadas, 0);
    assert.equal(base.estado.liberadas, 1);
    assert.deepEqual(base.datos, antes, "el rollback tiene que dejar la base como estaba");

    base.fallarEn(null);
    const reintento = await sincronizarCatalogoRbac(base.pool);
    assert.equal(reintento.permisos.length, PERMISSION_CATALOG.filter((p) => NUEVOS.includes(p.resourceCode)).length);
    assert.ok(concedidos(base.datos, "usuario").includes("chat.leer"));
  });
});
