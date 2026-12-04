// Una plantilla personal tiene siempre dueño y proceso, y una institucional ninguno de los dos
// (frente 25, D-40).
//
// ── Por qué asierta contra SQL ────────────────────────────────────────────────────────────
// La regla es un CHECK de `catalogo_documental`, justamente para que valga por CUALQUIER vía de
// escritura. Por HTTP sólo se llega a los escritores que ya la cumplen, así que la respuesta no
// diría si la base sabe defenderse sola. El oráculo es la base.
//
// ── Por qué no deja nada ──────────────────────────────────────────────────────────────────
// Cada caso va en UNA sola cadena de varias sentencias, que PostgreSQL ejecuta como una
// transacción implícita: el error de la última lo deshace todo. Los casos que deben ENTRAR
// terminan con un error puesto a propósito, `fin_de_prueba`, y lo que se comprueba es que el
// error sea ése y no el de la regla. Los ids van escritos, sin pasar por las secuencias, para
// que los goldens de las demás suites no se muevan.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { waitForReady } from "../lib/readiness.mjs";
import { query, closeDb } from "../lib/db.mjs";

before(async () => {
  await waitForReady();
});
after(async () => {
  await closeDb();
});

const UNA_PERSONA = "(SELECT MIN(id) FROM persons)";
const UN_PROCESO = "(SELECT MIN(id) FROM processes)";
const FIN = `DO $$ BEGIN RAISE EXCEPTION 'fin_de_prueba'; END $$;`;

const plantilla = ({ id = 9401, scope, dueno = "NULL", proceso = "NULL" }) =>
  `INSERT INTO catalogo_documental (id, code, display_name, template_scope, owner_person_id, owner_process_id)
   VALUES (${id}, 'personal-prueba-${id}', 'Plantilla de prueba', '${scope}', ${dueno}, ${proceso});`;

// Ejecuta las sentencias en una transacción implícita y devuelve el error que la deshizo. Siempre
// hay uno: el de la regla o el `fin_de_prueba`.
const errorDe = async (...sentencias) => {
  try {
    await query([...sentencias, FIN].join("\n"));
  } catch (error) {
    return error;
  }
  throw new Error("la transacción de prueba terminó sin error: habría dejado filas en la base");
};

const esRechazoDelCheck = (error, restriccion) => {
  assert.equal(error.code, "23514", `se esperaba el rechazo de un CHECK y llegó: ${error.message}`);
  assert.equal(error.constraint, restriccion);
};
const entro = (error) => assert.equal(error.message, "fin_de_prueba");

const CK_PLANTILLA = "ck_catalogo_documental_personal_con_dueno_y_proceso";

test("una plantilla personal con dueño y proceso entra", async () => {
  entro(await errorDe(plantilla({ scope: "ad_hoc", dueno: UNA_PERSONA, proceso: UN_PROCESO })));
});

test("una plantilla personal sin dueño se rechaza", async () => {
  esRechazoDelCheck(await errorDe(plantilla({ scope: "ad_hoc", proceso: UN_PROCESO })), CK_PLANTILLA);
});

test("una plantilla personal sin proceso se rechaza", async () => {
  esRechazoDelCheck(await errorDe(plantilla({ scope: "ad_hoc", dueno: UNA_PERSONA })), CK_PLANTILLA);
});

test("una plantilla institucional sin dueño ni proceso entra", async () => {
  entro(await errorDe(plantilla({ scope: "official" })));
});

test("una plantilla institucional con dueño se rechaza", async () => {
  esRechazoDelCheck(await errorDe(plantilla({ scope: "official", dueno: UNA_PERSONA })), CK_PLANTILLA);
});

test("una plantilla institucional con proceso propio se rechaza", async () => {
  esRechazoDelCheck(await errorDe(plantilla({ scope: "official", proceso: UN_PROCESO })), CK_PLANTILLA);
});

test("una plantilla institucional no pasa a personal sin recibir dueño y proceso", async () => {
  esRechazoDelCheck(
    await errorDe(
      plantilla({ scope: "official" }),
      "UPDATE catalogo_documental SET template_scope = 'ad_hoc' WHERE id = 9401;"
    ),
    CK_PLANTILLA
  );
});

test("ninguna plantilla sembrada tiene dueño ni proceso propio: todas son institucionales", async () => {
  const filas = await query(
    `SELECT COUNT(*)::int AS con_dueno
       FROM catalogo_documental
      WHERE owner_person_id IS NOT NULL OR owner_process_id IS NOT NULL OR template_scope <> 'official'`
  );
  assert.equal(filas[0].con_dueno, 0);
});
