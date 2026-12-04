// El catalogo RBAC y la politica de acceso de las tablas del editor de /admin (frente 20, P8; F33).
//
// POR QUE EXISTE. Defectos que ningun test veia:
//   1. (2026-09-10) Diecinueve tablas sin entrada en TABLE_RESOURCE_MAP caian a `process_definitions`,
//      y el gestor de procesos editaba cedulas. Una tabla olvidada no da error: da un permiso.
//   2. (2026-09-10) Nada fijaba quien lee lo sensible: una lectura de mas en cualquier rol pasaba.
//   3. (2026-12-01, D-24/D-25) Trece roles, recursos × 5 acciones y un mismo recurso que abria lo
//      propio y lo de todos. Aqui se fija el catalogo nuevo: tres roles, cada recurso con sus acciones
//      y las concesiones exactas de D-25.
import { strict as assert } from "node:assert";
import { describe, it } from "node:test";

import { SQL_TABLES } from "./sqlTables.js";
import * as catalogo from "./rbacCatalog.js";
import {
  ACTION_CATALOG,
  CONFIG_RESOURCES,
  PERMISO_SOBRE_OTRO,
  PERMISSION_CATALOG,
  RESOURCE_CATALOG,
  ROLE_CATALOG,
  ROLE_PERMISSION_MATRIX,
  SENSITIVE_RESOURCES,
  TABLE_RESOURCE_MAP,
  recursosVedadosA
} from "./rbacCatalog.js";
import { resolveTableResource } from "./rbacPolicy.js";
import { COLUMNA_TITULAR } from "../services/auth/AccesosSensiblesService.js";

const RECURSOS = RESOURCE_CATALOG.map((recurso) => recurso.code);
const TODAS = ACTION_CATALOG.map((accion) => accion.code);
const ESCRITURA = TODAS.filter((accion) => accion !== "leer");

const rolesCon = (recurso, acciones) =>
  Object.entries(ROLE_PERMISSION_MATRIX)
    .filter(([, matriz]) => (matriz[recurso] ?? []).some((accion) => acciones.includes(accion)))
    .map(([rol]) => rol)
    .sort();

describe("toda tabla del editor tiene recurso", () => {
  it("cada tabla de sqlTables.js tiene su entrada en TABLE_RESOURCE_MAP", () => {
    const sinRecurso = SQL_TABLES.map((t) => t.table).filter((t) => !Object.hasOwn(TABLE_RESOURCE_MAP, t));
    assert.deepEqual(sinRecurso, [], `sin recurso, y por tanto CERRADAS: ${sinRecurso.join(", ")}`);
  });

  it("cada recurso del mapa existe en el catalogo", () => {
    const inventados = Object.entries(TABLE_RESOURCE_MAP)
      .filter(([, recurso]) => !RECURSOS.includes(recurso))
      .map(([tabla, recurso]) => `${tabla} -> ${recurso}`);
    assert.deepEqual(inventados, []);
  });

  it("una tabla sin recurso resuelve a NULL, no a un recurso por defecto", () => {
    assert.equal(resolveTableResource("tabla_inventada"), null);
    assert.equal(resolveTableResource(""), null);
  });

  it("los nombres del prototipo no cuelan como recurso", () => {
    for (const nombre of ["constructor", "toString", "__proto__", "hasOwnProperty"]) {
      assert.equal(resolveTableResource(nombre), null, nombre);
    }
  });
});

describe("el catalogo de D-24 y D-25", () => {
  it("tiene tres roles, cada uno con su codigo fijo y su nombre", () => {
    assert.deepEqual(
      ROLE_CATALOG.map(({ code, name }) => [code, name]),
      [["administrador", "Administrador"], ["usuario", "Usuario"], ["procesos", "Procesos"]]
    );
  });

  it("23 recursos: 6 propios y 17 de configuracion", () => {
    assert.equal(RESOURCE_CATALOG.length, 24);
    assert.deepEqual(
      RESOURCE_CATALOG.filter((r) => r.ambito === "propio").map((r) => r.code),
      ["mi_cuenta", "mi_dossier", "mis_tareas", "mis_documentos", "firmas", "chat"]
    );
    assert.equal(RESOURCE_CATALOG.filter((r) => r.ambito === "configuracion").length, 18);
  });

  it("cada recurso declara SOLO sus acciones, y todas existen: 67 permisos, no recursos × acciones", () => {
    for (const recurso of RESOURCE_CATALOG) {
      assert.ok(recurso.acciones.length > 0, recurso.code);
      for (const accion of recurso.acciones) assert.ok(TODAS.includes(accion), `${recurso.code}.${accion}`);
    }
    assert.equal(PERMISSION_CATALOG.length, 71);
    assert.equal(new Set(PERMISSION_CATALOG.map((p) => p.code)).size, 71);
  });

  it("los generadores son solo del administrador (D-41, F25.P9.T12)", () => {
    assert.equal(TABLE_RESOURCE_MAP.generadores_de_documento, "generadores");
    assert.equal(RESOURCE_CATALOG.find((r) => r.code === "generadores").ambito, "configuracion");
    assert.equal(ROLE_PERMISSION_MATRIX.procesos.generadores, undefined, "el rol Procesos no los tiene");
  });

  it("ejecucion no tiene reconciliar (decision 4) y plantillas ya no tiene codigo (F25.P7.T12)", () => {
    assert.deepEqual(RESOURCE_CATALOG.find((r) => r.code === "ejecucion").acciones, ["leer", "editar"]);
    assert.ok(!RESOURCE_CATALOG.find((r) => r.code === "plantillas").acciones.includes("codigo"));
  });

  it("la matriz solo concede permisos que existen", () => {
    const codigos = new Set(PERMISSION_CATALOG.map((p) => p.code));
    for (const [rol, matriz] of Object.entries(ROLE_PERMISSION_MATRIX)) {
      for (const [recurso, acciones] of Object.entries(matriz)) {
        for (const accion of acciones) assert.ok(codigos.has(`${recurso}.${accion}`), `${rol}: ${recurso}.${accion}`);
      }
    }
  });

  it("Administrador toda la configuracion (56, con generadores); Usuario solo lo propio (15); Procesos lo de D-25 (13)", () => {
    const cuantas = (rol) => Object.values(ROLE_PERMISSION_MATRIX[rol]).flat().length;
    assert.equal(cuantas("administrador"), 56);
    assert.equal(cuantas("usuario"), 15);
    assert.equal(cuantas("procesos"), 13);
    assert.deepEqual(
      Object.keys(ROLE_PERMISSION_MATRIX.usuario).sort(),
      ["chat", "firmas", "mi_cuenta", "mi_dossier", "mis_documentos", "mis_tareas"]
    );
    assert.deepEqual(ROLE_PERMISSION_MATRIX.procesos, {
      procesos: ["leer", "crear", "editar", "borrar"],
      plantillas: ["leer", "crear", "editar", "borrar"],
      lanzamientos: ["leer", "crear"],
      estructura: ["leer"],
      puestos: ["leer"],
      calendario: ["leer"]
    });
  });

  it("Procesos no lee personas ni ve lo de otros (decisiones 5 y 9)", () => {
    assert.equal(ROLE_PERMISSION_MATRIX.procesos.personas, undefined);
    assert.equal(ROLE_PERMISSION_MATRIX.procesos.ejecucion, undefined);
  });

  // F33.P2.T7 (ampliacion de D-25): el Administrador solo administra; lo propio sale solo del Usuario.
  it("el Administrador no tiene NINGUN recurso propio, y lo propio solo lo da el Usuario", () => {
    const propios = RESOURCE_CATALOG.filter((r) => r.ambito === "propio").map((r) => r.code);
    for (const recurso of propios) {
      assert.equal(ROLE_PERMISSION_MATRIX.administrador[recurso], undefined, recurso);
      assert.deepEqual(rolesCon(recurso, TODAS), ["usuario"], recurso);
    }
    assert.deepEqual(recursosVedadosA("administrador").sort(), [...propios].sort());
    assert.deepEqual(recursosVedadosA("usuario"), []);
  });

  it("ningun rol tiene en la matriz un recurso que AMBITOS_VEDADOS le veda", () => {
    for (const [rol, matriz] of Object.entries(ROLE_PERMISSION_MATRIX)) {
      const vedados = new Set(recursosVedadosA(rol));
      assert.deepEqual(Object.keys(matriz).filter((recurso) => vedados.has(recurso)), [], rol);
    }
  });

  it("el usuario no lanza procesos (decision 1)", () => {
    assert.deepEqual(rolesCon("lanzamientos", TODAS), ["administrador", "procesos"]);
  });
});

describe("los recursos sensibles", () => {
  it("son datos_sensibles y datos_pago, los dos codigos que admite el CHECK de accesos_sensibles", () => {
    assert.deepEqual([...SENSITIVE_RESOURCES].sort(), ["datos_pago", "datos_sensibles"]);
  });

  it("los lee y los escribe SOLO el Administrador", () => {
    for (const recurso of SENSITIVE_RESOURCES) {
      assert.deepEqual(rolesCon(recurso, TODAS), ["administrador"], recurso);
    }
  });

  it("Usuario no tiene NINGUN recurso de configuracion: el editor de /admin no mira de quien es la fila", () => {
    const usuario = ROLE_PERMISSION_MATRIX.usuario;
    for (const recurso of [...SENSITIVE_RESOURCES, "bitacora", "catalogos", "personas", "ejecucion"]) {
      assert.equal(usuario[recurso], undefined, recurso);
    }
  });

  it("toda tabla sensible del editor lleva el titular que apunta la bitacora", () => {
    const configuracion = Object.fromEntries(SQL_TABLES.map((t) => [t.table, t]));
    const sensibles = Object.entries(TABLE_RESOURCE_MAP)
      .filter(([tabla, recurso]) => SENSITIVE_RESOURCES.includes(recurso) && configuracion[tabla])
      .map(([tabla]) => tabla);
    assert.ok(sensibles.includes("documentos_identidad"));
    assert.ok(sensibles.includes("persona_autoidentificacion"));
    for (const tabla of sensibles) {
      assert.ok(
        configuracion[tabla].fields.some((campo) => campo.name === COLUMNA_TITULAR),
        `${tabla} no tiene ${COLUMNA_TITULAR}: la bitacora no sabria de quien es el dato`
      );
    }
  });
});

describe("catalogos, correcciones y bitacora", () => {
  it("los catalogos, las correcciones y la bitacora son solo del Administrador", () => {
    for (const recurso of ["catalogos", "correcciones", "bitacora"]) {
      assert.deepEqual(rolesCon(recurso, TODAS), ["administrador"], recurso);
    }
    assert.deepEqual(rolesCon("catalogos", ESCRITURA), ["administrador"]);
  });

  it("las 78 tablas del editor se reparten en los recursos de configuracion, ninguna en uno propio", () => {
    assert.equal(Object.keys(TABLE_RESOURCE_MAP).length, 78);
    const propios = new Set(RESOURCE_CATALOG.filter((r) => r.ambito === "propio").map((r) => r.code));
    const enPropio = Object.entries(TABLE_RESOURCE_MAP).filter(([, recurso]) => propios.has(recurso));
    assert.deepEqual(enPropio, []);
  });
});

// F33.P2.T4: lo de OTRA persona se abre por un permiso de configuracion, nunca por una lista de roles.
describe("lo de otra persona: PERMISO_SOBRE_OTRO", () => {
  const permisos = new Set(PERMISSION_CATALOG.map((p) => p.code));
  const ambito = (codigo) => RESOURCE_CATALOG.find((r) => r.code === codigo.split(".")[0])?.ambito;

  it("cada clave es un permiso PROPIO que existe, y cada valor uno de CONFIGURACION que existe", () => {
    for (const [propio, ajeno] of Object.entries(PERMISO_SOBRE_OTRO)) {
      assert.ok(permisos.has(propio), `${propio} no existe`);
      assert.equal(ambito(propio), "propio", propio);
      assert.ok(permisos.has(ajeno), `${ajeno} no existe`);
      assert.ok(CONFIG_RESOURCES.includes(ajeno.split(".")[0]), `${ajeno} no es de configuracion`);
    }
  });

  it("hoy solo el Administrador tiene los permisos que abren lo ajeno (decision 9 de F33.P1.T6)", () => {
    for (const ajeno of new Set(Object.values(PERMISO_SOBRE_OTRO))) {
      const [recurso, accion] = ajeno.split(".");
      assert.deepEqual(rolesCon(recurso, [accion]), ["administrador"], ajeno);
    }
  });

  // F33.P2.T6 (ver no es actuar): sobre el TRABAJO de otro solo se abren lecturas.
  it("ninguna escritura del trabajo propio tiene equivalente ajeno, ni ejecucion.editar abre nada", () => {
    for (const propio of ["mis_tareas.crear", "mis_tareas.editar", "firmas.firmar", "firmas.pedir"]) {
      assert.equal(PERMISO_SOBRE_OTRO[propio], undefined, propio);
    }
    assert.equal(Object.values(PERMISO_SOBRE_OTRO).includes("ejecucion.editar"), false);
  });

  it("las lecturas del trabajo de otro pasan por ejecucion.leer", () => {
    for (const propio of ["mis_tareas.leer", "mis_documentos.leer", "firmas.leer"]) {
      assert.equal(PERMISO_SOBRE_OTRO[propio], "ejecucion.leer", propio);
    }
  });

  it("administrar personas no es actuar en su trabajo: la cuenta y el expediente conservan sus escrituras", () => {
    assert.equal(PERMISO_SOBRE_OTRO["mi_cuenta.editar"], "personas.editar");
    assert.equal(PERMISO_SOBRE_OTRO["mi_dossier.crear"], "personas.crear");
  });

  it("el chat no tiene equivalente ajeno: la conversacion de otro no se abre a nadie", () => {
    assert.equal(Object.keys(PERMISO_SOBRE_OTRO).some((p) => p.startsWith("chat.")), false);
  });

  it("el catalogo ya no exporta listas de roles que decidan rutas", () => {
    for (const nombre of ["ADMIN_ROLES", "MANAGEMENT_ROLES", "OPERATIVE_READ_ROLES", "OPERATIVE_WRITE_ROLES", "PROCESS_MANAGEMENT_ROLES"]) {
      assert.equal(catalogo[nombre], undefined, nombre);
    }
  });

  it("ningun permiso del catalogo es el comodin manage", () => {
    assert.deepEqual([...permisos].filter((p) => p.endsWith(".manage")), []);
  });
});
