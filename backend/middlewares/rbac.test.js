// La regla de «lo propio» (F33.P2.T4): una sola definicion, `puedeSobrePersona`, y los cuatro
// middlewares que solo cambian en como reconocen al dueño en la URL. Sin escape por rol: pasa el
// dueño con su permiso propio, o quien tenga el permiso de CONFIGURACION que cubre lo de otros.
//
// Los permisos de cada perfil salen de la matriz del catalogo, no se escriben a mano: si D-25 cambia,
// estos tests miden la matriz nueva.
import { test, describe } from "node:test";
import assert from "node:assert/strict";

import {
  accesoAlTrabajoDe,
  puedeSobrePersona,
  requireCedulaAccess,
  requireDossierAccess,
  requirePerfilDeGestion,
  requirePermissions,
  requirePersonAccess,
  requireRouteUserAccess
} from "./rbac.js";
import * as rbac from "./rbac.js";
import { ROLE_PERMISSION_MATRIX } from "../config/rbacCatalog.js";

const permisosDe = (...roles) => [...new Set(roles.flatMap((rol) =>
  Object.entries(ROLE_PERMISSION_MATRIX[rol]).flatMap(([recurso, acciones]) => acciones.map((a) => `${recurso}.${a}`))))];

// Tres perfiles como los de la fixture. El administrador lleva `isAdmin` como lo calcula RbacService.
const USUARIO = { userId: 3, cedula: "1122334459", access: { isAdmin: false, permissions: permisosDe("usuario") } };
const GESTOR = { userId: 2, cedula: "0927654327", access: { isAdmin: false, permissions: permisosDe("procesos", "usuario") } };
const ADMIN = { userId: 1, cedula: "1234567897", access: { isAdmin: true, permissions: permisosDe("administrador", "usuario") } };
// Alguien a quien se le concede SOLO el permiso de configuracion, sin ser administrador: prueba que
// lo ajeno se abre por permiso y no por rol.
const SUPERVISOR = { userId: 9, cedula: "0000000009", access: { isAdmin: false, permissions: ["ejecucion.leer", "personas.leer"] } };
const SIN_CHAT = { userId: 3, cedula: "1122334459", access: { isAdmin: false, permissions: permisosDe("usuario").filter((p) => !p.startsWith("chat.")) } };

const respuesta = () => {
  const r = { codigo: null, cuerpo: null };
  r.status = (c) => { r.codigo = c; return r; };
  r.json = (b) => { r.cuerpo = b; return r; };
  return r;
};

// Corre un middleware con el contexto ya resuelto (`req.auth.access`): no toca la base.
const correr = async (middleware, quien, params = {}) => {
  let siguio = false;
  const res = respuesta();
  await middleware({ auth: quien, access: quien.access, params }, res, () => { siguio = true; });
  return siguio ? 200 : res.codigo;
};

describe("puedeSobrePersona — la definicion unica", () => {
  test("el dueño pasa con su permiso propio", () => {
    assert.equal(puedeSobrePersona(USUARIO.access, { esDueno: true, propio: "mis_tareas.leer" }), true);
  });
  test("el dueño SIN su permiso propio no pasa", () => {
    assert.equal(puedeSobrePersona({ permissions: [] }, { esDueno: true, propio: "mis_tareas.leer" }), false);
  });
  test("lo ajeno, sin el permiso de configuracion, no pasa aunque tenga el propio", () => {
    assert.equal(puedeSobrePersona(USUARIO.access, { esDueno: false, propio: "mis_tareas.leer" }), false);
    assert.equal(puedeSobrePersona(GESTOR.access, { esDueno: false, propio: "mis_tareas.leer" }), false);
  });
  test("lo ajeno pasa con el permiso de configuracion que lo cubre, sin mirar el rol", () => {
    assert.equal(puedeSobrePersona(SUPERVISOR.access, { esDueno: false, propio: "mis_tareas.leer" }), true);
    assert.equal(puedeSobrePersona(SUPERVISOR.access, { esDueno: false, propio: "mis_tareas.editar" }), false, "leer no es editar");
  });
  test("el administrador pasa sobre lo ajeno", () => {
    assert.equal(puedeSobrePersona(ADMIN.access, { esDueno: false, propio: "mi_dossier.borrar" }), true);
  });
  test("un permiso propio sin equivalente ajeno no se abre a nadie que no sea el dueño", () => {
    assert.equal(puedeSobrePersona(SUPERVISOR.access, { esDueno: false, propio: "chat.leer" }), false);
  });
  test("un ajeno explicito sustituye al de la tabla (el escaneo del documento)", () => {
    const soloPersonas = { permissions: ["personas.leer"] };
    assert.equal(puedeSobrePersona(soloPersonas, { esDueno: false, propio: "mi_cuenta.leer" }), true);
    assert.equal(puedeSobrePersona(soloPersonas, { esDueno: false, propio: "mi_cuenta.leer", ajeno: "datos_sensibles.leer" }), false);
  });
});

describe("los cuatro middlewares aplican la misma regla", () => {
  const casos = [
    ["requireRouteUserAccess", requireRouteUserAccess({ resource: "mis_tareas", action: "leer" }), (q) => ({ id: String(q.userId) })],
    ["requirePersonAccess", requirePersonAccess({ resource: "mi_cuenta", action: "editar" }), (q) => ({ personId: String(q.userId) })],
    ["requireCedulaAccess", requireCedulaAccess({ resource: "mi_cuenta", action: "leer" }), (q) => ({ cedula: q.cedula })],
    ["requireDossierAccess", requireDossierAccess("borrar"), (q) => ({ cedula: q.cedula })]
  ];
  for (const [nombre, middleware, deQuien] of casos) {
    test(`${nombre}: dueño 200, ajeno sin permiso 403 (usuario y gestor), administrador 200`, async () => {
      assert.equal(await correr(middleware, USUARIO, deQuien(USUARIO)), 200, "usuario sobre lo suyo");
      assert.equal(await correr(middleware, USUARIO, deQuien(ADMIN)), 403, "usuario sobre lo del admin");
      assert.equal(await correr(middleware, GESTOR, deQuien(USUARIO)), 403, "gestor sobre lo del usuario");
      assert.equal(await correr(middleware, ADMIN, deQuien(USUARIO)), 200, "admin sobre lo del usuario");
    });
  }

  test("el id se compara como numero y un id invalido no es de nadie", async () => {
    const mw = requireRouteUserAccess({ resource: "mis_tareas", action: "leer" });
    assert.equal(await correr(mw, USUARIO, { id: "03" }), 200);
    assert.equal(await correr(mw, USUARIO, { id: "abc" }), 403);
    assert.equal(await correr(mw, USUARIO, {}), 403);
  });

  test("el escaneo de otro exige datos_sensibles, no personas", async () => {
    const mw = requirePersonAccess({ resource: "mi_cuenta", action: "leer", ajeno: "datos_sensibles.leer" });
    assert.equal(await correr(mw, USUARIO, { personId: "3" }), 200, "el titular lee el suyo");
    assert.equal(await correr(mw, SUPERVISOR, { personId: "3" }), 403, "personas.leer no basta");
    assert.equal(await correr(mw, ADMIN, { personId: "3" }), 200);
  });

  test("un permiso que no existe, o un ajeno que no es de configuracion, falla al declarar la ruta", () => {
    assert.throws(() => requireRouteUserAccess({ resource: "mis_tareas", action: "manage" }), /no existe/);
    assert.throws(() => requirePersonAccess({ resource: "mi_cuenta", action: "leer", ajeno: "mis_tareas.leer" }), /configuración/);
  });

  test("un permiso propio sin equivalente ajeno declara una ruta SOLO del dueño (chat)", async () => {
    const mw = requireRouteUserAccess({ resource: "chat", action: "leer" });
    assert.equal(await correr(mw, USUARIO, { id: "3" }), 200);
    assert.equal(await correr(mw, ADMIN, { id: "3" }), 403);
  });
});

// F33.P2.T6 (ver no es actuar): las escrituras del espacio de trabajo no tienen equivalente ajeno.
describe("las escrituras del trabajo de otro no se abren a nadie", () => {
  for (const accion of ["crear", "editar"]) {
    test(`mis_tareas.${accion}: dueño 200; administrador, supervisor y usuario ajeno 403`, async () => {
      const mw = requireRouteUserAccess({ resource: "mis_tareas", action: accion });
      assert.equal(await correr(mw, USUARIO, { id: "3" }), 200, "el dueño escribe lo suyo");
      assert.equal(await correr(mw, ADMIN, { id: "3" }), 403, "el administrador no escribe en nombre de otro");
      assert.equal(await correr(mw, { ...SUPERVISOR, access: { isAdmin: false, permissions: ["ejecucion.leer", "ejecucion.editar"] } }, { id: "3" }), 403, "ni con ejecucion.editar");
      assert.equal(await correr(mw, GESTOR, { id: "3" }), 403);
    });
  }
  test("la lectura del mismo trabajo SI se abre al administrador", async () => {
    assert.equal(await correr(requireRouteUserAccess({ resource: "mis_tareas", action: "leer" }), ADMIN, { id: "3" }), 200);
    assert.equal(await correr(requireRouteUserAccess({ resource: "mis_documentos", action: "leer" }), ADMIN, { id: "3" }), 200);
    assert.equal(await correr(requireRouteUserAccess({ resource: "firmas", action: "leer" }), ADMIN, { id: "3" }), 200);
  });
});

describe("accesoAlTrabajoDe — quien lee y quien opera el trabajo de la URL", () => {
  const req = (quien, id) => ({ user: { uid: quien.userId }, auth: quien, params: { id: String(id) } });
  test("el dueño lee y opera", () => {
    assert.deepEqual(accesoAlTrabajoDe(req(USUARIO, 3)), { esDueno: true, puedeLeer: true, puedeOperar: true });
  });
  test("el administrador lee lo de otro y NO opera", () => {
    assert.deepEqual(accesoAlTrabajoDe(req(ADMIN, 3)), { esDueno: false, puedeLeer: true, puedeOperar: false });
    assert.deepEqual(accesoAlTrabajoDe(req(ADMIN, 3), { propio: "firmas.leer" }), { esDueno: false, puedeLeer: true, puedeOperar: false });
  });
  test("quien solo tiene ejecucion.leer lee lo de otro, por permiso y no por rol", () => {
    assert.equal(accesoAlTrabajoDe(req(SUPERVISOR, 3), { propio: "mis_documentos.leer" }).puedeLeer, true);
  });
  test("un usuario o un gestor ajenos ni leen ni operan", () => {
    assert.deepEqual(accesoAlTrabajoDe(req(USUARIO, 1)), { esDueno: false, puedeLeer: false, puedeOperar: false });
    assert.deepEqual(accesoAlTrabajoDe(req(GESTOR, 3)), { esDueno: false, puedeLeer: false, puedeOperar: false });
  });
  test("sin contexto de acceso no lee nadie", () => {
    assert.equal(accesoAlTrabajoDe({ user: { uid: 3 }, params: { id: "3" } }).puedeLeer, false);
  });
});

describe("ya no se decide por rol", () => {
  test("el modulo no exporta requireAnyRole", () => {
    assert.equal(rbac.requireAnyRole, undefined);
  });
  test("un access con el CODIGO de administrador pero sin isAdmin ni permisos no pasa lo ajeno", async () => {
    const soloRol = { userId: 5, cedula: "x", access: { isAdmin: false, roleCodes: ["administrador"], permissions: [] } };
    assert.equal(await correr(requireRouteUserAccess({ resource: "mis_tareas", action: "leer" }), soloRol, { id: "3" }), 403);
  });
});

describe("perfil de gestion (/admin/sql/:tabla, /meta, /stats/operation)", () => {
  test("administrador y procesos pasan; usuario no", async () => {
    assert.equal(await correr(requirePerfilDeGestion, ADMIN), 200);
    assert.equal(await correr(requirePerfilDeGestion, GESTOR), 200);
    assert.equal(await correr(requirePerfilDeGestion, USUARIO), 403);
  });
});

describe("chat: chat.leer y chat.escribir", () => {
  test("con el rol usuario lee y escribe", async () => {
    assert.equal(await correr(requirePermissions("chat.leer"), USUARIO), 200);
    assert.equal(await correr(requirePermissions("chat.escribir"), USUARIO), 200);
  });
  test("sin chat.* no lee ni escribe", async () => {
    assert.equal(await correr(requirePermissions("chat.leer"), SIN_CHAT), 403);
    assert.equal(await correr(requirePermissions("chat.escribir"), SIN_CHAT), 403);
  });
  test("requirePermissions ya no acepta el comodin manage", async () => {
    const conComodin = { userId: 3, access: { isAdmin: false, permissions: ["chat.manage"] } };
    assert.equal(await correr(requirePermissions("chat.leer"), conComodin), 403);
  });
});
