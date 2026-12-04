import assert from "node:assert/strict";
import test from "node:test";
import {
  GENERIC_CATALOG,
  seedGenericCatalog,
  telefonoDeEjemplo,
  correoDeEjemplo
} from "./genericCatalog.js";

class FakeConnection {
  constructor() {
    this.calls = [];
  }

  async query(sql, params = []) {
    this.calls.push({ sql, params });
    if (sql.startsWith("SELECT id FROM cargos")) {
      return [[{ id: 101 }]];
    }
    return [[], []];
  }
}

const callsContaining = (connection, fragment) =>
  connection.calls.filter(({ sql }) => sql.includes(fragment));

test("siembra solo los registros seleccionados y descarta identificadores desconocidos", async () => {
  const connection = new FakeConnection();
  const result = await seedGenericCatalog(
    connection,
    {
      unit_types: ["Dirección", "Sede", "No permitido"],
      relation_unit_types: false,
      cargos: ["COORDINADOR", "NO_EXISTE"],
      term_types: ["SEM"]
    },
    new Map([["procesos", 7]])
  );

  assert.deepEqual(result, {
    unit_types: 2,
    cargos: 1,
    term_types: 1
  });
  assert.deepEqual(
    callsContaining(connection, "INSERT INTO unit_types").map(({ params }) => params[0]),
    ["Dirección", "Sede"]
  );
  assert.deepEqual(
    callsContaining(connection, "INSERT IGNORE INTO cargos").map(({ params }) => params[0]),
    ["COORDINADOR"]
  );
  assert.deepEqual(
    callsContaining(connection, "INSERT IGNORE INTO term_types").map(({ params }) => params[0]),
    ["SEM"]
  );
  // F33.P2.T3: ningún cargo da rol. Aunque el rol exista y el cargo se siembre, el mapa queda vacío.
  assert.equal(callsContaining(connection, "INSERT IGNORE INTO cargo_role_map").length, 0);
});

test("el catálogo genérico no lleva ningún cargo que dé un rol (F33.P2.T3)", () => {
  assert.deepEqual(GENERIC_CATALOG.cargo_role_map, []);
});

test("con true siembra el catálogo completo, que es lo que piden los datos de ejemplo", async () => {
  const connection = new FakeConnection();
  const result = await seedGenericCatalog(connection, {
    unit_types: true,
    relation_unit_types: true,
    cargos: true,
    term_types: true
  });

  assert.deepEqual(result, {
    unit_types: GENERIC_CATALOG.unit_types.length,
    relation_unit_types: GENERIC_CATALOG.relation_unit_types.length,
    cargos: GENERIC_CATALOG.cargos.length,
    term_types: GENERIC_CATALOG.term_types.length
  });
});

test("el telefono de un usuario de ejemplo es un movil unico por cedula", () => {
  assert.equal(telefonoDeEjemplo("1700000258"), "900000258");
  const numeros = GENERIC_CATALOG.example_users.map((u) => telefonoDeEjemplo(u.cedula));
  assert.equal(new Set(numeros).size, numeros.length);
  for (const numero of numeros) assert.match(numero, /^9\d{8}$/);
});

test("el correo de un usuario de ejemplo se puede recordar y no se repite", () => {
  const correos = GENERIC_CATALOG.example_users.map(correoDeEjemplo);
  assert.equal(new Set(correos).size, correos.length);
  assert.ok(correos.includes("docente.ti01@domain.com"));
  assert.ok(correos.includes("docente.si08@domain.com"));
  assert.ok(correos.includes("coordinador.ti@domain.com"));
  assert.ok(correos.includes("director.sb@domain.com"));
  for (const correo of correos) assert.match(correo, /^[a-z0-9.-]+@domain\.com$/);
  assert.ok(correos.includes("coordinador.si@domain.com"));
  assert.ok(correos.includes("director.des@domain.com"));
  assert.ok(correos.includes("director.ftt@domain.com"));
  assert.ok(correos.includes("director.ne@domain.com"));
  assert.ok(correos.includes("director.ehic@domain.com"));
});
