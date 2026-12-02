// VER NO ES ACTUAR (F33.P2.T6, ampliacion de D-25 del 2026-12-01): la puerta de cada controlador del
// espacio de trabajo de `/users/:id/...`.
//   · LECTURAS: el dueño y quien tenga `ejecucion.leer` (el administrador) pasan; un usuario ajeno, 403.
//   · ESCRITURAS: solo el dueño; el administrador y el usuario ajeno, 403.
//
// Sin base de datos: cada caso se arma para que, pasada la puerta, el controlador se pare en su
// validacion de parametros (400) antes de pedir la conexion. Asi «paso la puerta» se ve como un 400
// y «no paso» como un 403, sin tocar PostgreSQL. Lo que viene despues de la puerta (las filas) lo
// fija la caracterizacion: `flows/rbac.test.mjs`, claves `f33_t6_*`.
import { test, describe } from "node:test";
import assert from "node:assert/strict";

// La puerta del dominio entra PRIMERO, como en el arranque. Importar el controlador suelto revienta
// con «Cannot access 'createUser' before initialization»: el controlador importa `UserRepository`,
// que llega a la puerta del dominio, que carga `user_router`, que pide el controlador a medio
// inicializar. Es el ciclo conocido entre puertas (skill deasy-backend), no algo de esta prueba.
import "../index.js";
import * as ctl from "./user_controler.js";
import { ROLE_PERMISSION_MATRIX } from "../../../config/rbacCatalog.js";

const permisosDe = (...roles) => [...new Set(roles.flatMap((rol) =>
  Object.entries(ROLE_PERMISSION_MATRIX[rol]).flatMap(([recurso, acciones]) => acciones.map((a) => `${recurso}.${a}`))))];

const USUARIO = { userId: 3, access: { isAdmin: false, permissions: permisosDe("usuario") } };
const OTRO_USUARIO = { userId: 2, access: { isAdmin: false, permissions: permisosDe("procesos", "usuario") } };
const ADMIN = { userId: 1, access: { isAdmin: true, permissions: permisosDe("administrador", "usuario") } };

const respuesta = () => {
  const r = { codigo: 200, cuerpo: null };
  r.status = (c) => { r.codigo = c; return r; };
  r.json = (b) => { r.cuerpo = b; return r; };
  return r;
};

// Pide el trabajo de la persona 3 («usuario»). `params` invalidos a proposito: pasada la puerta, 400.
const llamar = async (controlador, quien, { params = {}, body = {} } = {}) => {
  const res = respuesta();
  await controlador(
    { user: { uid: quien.userId }, auth: quien, params: { id: "3", ...params }, query: {}, body },
    res
  );
  return res.codigo;
};

// Sin definitionId: el controlador responde 400 en cuanto deja pasar.
const SIN_DEFINICION = { params: { definitionId: "x", taskItemId: "x", attachmentId: "x", observationId: "x" } };

const LECTURAS = [
  "listTaskItemObservations",
  "getUserProcessDefinitionPanel",
  "listDeliverableAttachments",
  "listDeliverableHandovers",
  "downloadDeliverableAttachment",
  "downloadDeliverableTemplate",
  "downloadDeliverableFile",
];

const ESCRITURAS = [
  ["uploadDeliverablePdf", SIN_DEFINICION],
  ["addTaskItemObservation", SIN_DEFINICION],
  ["resolveTaskItemObservation", SIN_DEFINICION],
  ["uploadDeliverableAttachment", SIN_DEFINICION],
  ["deleteDeliverableAttachment", SIN_DEFINICION],
  ["resetDeliverableWorkflow", SIN_DEFINICION],
  ["createUserProcessTask", SIN_DEFINICION],
  ["createGeneralTask", { body: {} }],
];

describe("lecturas del trabajo de otro: el dueño y ejecucion.leer", () => {
  for (const nombre of LECTURAS) {
    test(`${nombre}: dueño pasa, administrador pasa, usuario ajeno 403`, async () => {
      assert.equal(await llamar(ctl[nombre], USUARIO, SIN_DEFINICION), 400, "el dueño pasa la puerta");
      assert.equal(await llamar(ctl[nombre], ADMIN, SIN_DEFINICION), 400, "el administrador lee lo de otro");
      assert.equal(await llamar(ctl[nombre], OTRO_USUARIO, SIN_DEFINICION), 403, "un usuario ajeno no lee");
    });
  }

  // Estas cuatro no validan nada antes de pedir la conexion: se fija el rechazo, y el paso lo fija char.
  for (const nombre of ["getUserDocumentCenter", "getUserGlobalSignatureCenter", "listMySends", "listMyReceived"]) {
    test(`${nombre}: usuario ajeno 403`, async () => {
      assert.equal(await llamar(ctl[nombre], OTRO_USUARIO), 403);
    });
  }
});

describe("escrituras del trabajo de otro: solo el dueño", () => {
  for (const [nombre, entrada] of ESCRITURAS) {
    test(`${nombre}: dueño pasa; administrador y usuario ajeno 403`, async () => {
      assert.equal(await llamar(ctl[nombre], USUARIO, entrada), 400, "el dueño pasa la puerta");
      assert.equal(await llamar(ctl[nombre], ADMIN, entrada), 403, "el administrador no escribe en nombre de otro");
      assert.equal(await llamar(ctl[nombre], OTRO_USUARIO, entrada), 403, "un usuario ajeno no escribe");
    });
  }
});
