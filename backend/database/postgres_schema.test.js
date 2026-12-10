// Tests unitarios del ESQUEMA. Vigilan lo que `node --check`, `check:imports` y el arranque no ven:
// el SQL es una cadena de texto hasta que alguien la ejecuta.
//
// Cinco bloques:
//   0. EL CONTRATO DEL FICHERO: describe la forma, NO converge bases anteriores (`TD7-s`).
//   1. `ediciones_de_formato.lifecycle_state` nace SIN PUBLICAR (defecto 1.13).
//   2. El portador `edicion_id` de las dos cabeceras de flujo (frente 0.8, sub-paso 1).
//   3. `code` y `name` en los PASOS de entrega, la simetria que le faltaba a `fill_flow_steps`
//      respecto de `signature_flow_steps` (frente 0.8, sub-paso 1-bis).
//   4. LO QUE EL FRENTE 23 RETIRO, en negativo: que no vuelva, y el catalogo que lo sustituye.
//
// --- BLOQUE 1 -------------------------------------------------------------------------------------
//
// Por que un test sobre el TEXTO del esquema y no sobre la base: el defecto no tiene disparador vivo
// —los cuatro `INSERT INTO ediciones_de_formato` del repo fijan `lifecycle_state` explicitamente y el
// CRUD generico ni llega al INSERT, porque `tableHooks.ediciones_de_formato.beforeCreate()` lanza
// siempre—, asi que no hay ruta HTTP que lo ejercite y ningun golden puede vigilarlo. Lo que si se
// puede romper en silencio es el PAR que hace efectivo el arreglo, y eso es lo que se fija aqui:
//
//   1. el DEFAULT de la definicion de la tabla, para bases nuevas; y
//   2. el `ALTER TABLE ... SET DEFAULT`, para las que YA existen.
//
// Hacen falta LOS DOS. `postgres_schema.sql` se reaplica en cada arranque, pero
// `CREATE TABLE IF NOT EXISTS` no toca una tabla que ya existe: sin el ALTER, cada base desplegada
// seguiria pariendo filas `published`. Y sin el DEFAULT de la definicion, el ALTER seria un parche
// que contradice el esquema que dice ser la fuente de verdad.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";


// ⚠️ SE QUITA EL ESQUEMA DEL NOMBRE AL LEER. Desde el 2026-10-04 cada tabla vive en el esquema de su
// tema, asi que el fichero dice 'CREATE TABLE IF NOT EXISTS plantillas.ediciones_de_formato'. Estas
// pruebas van sobre LA FORMA de la tabla --sus columnas, sus CHECK, sus claves-- y no sobre donde
// vive; normalizar aqui, una vez, evita tocar los once sitios que la buscan por su nombre. Que cada
// tabla este en el esquema de su tema lo comprueba 'scripts/docs/check-mapa-tablas.mjs'.
const sinEsquema = (texto) => texto.replace(/CREATE TABLE IF NOT EXISTS \w+\./g, "CREATE TABLE IF NOT EXISTS ");
const SCHEMA = sinEsquema(
  fs.readFileSync(
  path.join(path.dirname(fileURLToPath(import.meta.url)), "postgres_schema.sql"),
  "utf8"
)
);

// --- BLOQUE 0 -------------------------------------------------------------------------------------
//
// EL CONTRATO DEL FICHERO (`TD7-s`, 2026-08-24, decision del dueno). `postgres_schema.sql` DESCRIBE
// la forma y nada mas: cada columna, cada CHECK y cada clave se declara UNA sola vez, dentro de su
// `CREATE TABLE`. Una base con forma vieja no se pone al dia sola — se recrea.
//
// POR QUE ES UN TEST Y NO UNA NOTA. Antes el fichero hacia los dos trabajos, y el precio fue que la
// MISMA columna quedo declarada dos veces y en CONTRADICCION: `persons.token` decia
// `VARCHAR(10) NOT NULL UNIQUE` en su tabla y `VARCHAR(10) NULL` en su ALTER. Nadie lo vio porque
// sobre una base recien creada el ALTER es un no-op y todo sale verde. Esta puerta lo caza.
//
// Los `CREATE INDEX` / `CREATE UNIQUE INDEX` NO cuentan: un indice es siempre una sentencia aparte,
// no una segunda declaracion de la columna.
const SENTENCIAS_DE_MIGRACION = [
  [/^\s*ALTER TABLE /m, "ALTER TABLE"],
  [/ADD COLUMN IF NOT EXISTS/, "ADD COLUMN IF NOT EXISTS"],
  [/^\s*ALTER COLUMN /m, "ALTER COLUMN"],
  [/^\s*DROP COLUMN IF EXISTS/m, "DROP COLUMN IF EXISTS"],
  [/^UPDATE /m, "UPDATE de relleno"],
  [/^DO \$\$/m, "bloque DO $$"],
];

// Los comentarios se juzgan aparte: un `-- ALTER TABLE ...` dentro de una nota no ejecuta nada, pero
// tampoco puede quedarse describiendo un mecanismo que ya no existe.
const SIN_COMENTARIOS = SCHEMA.split("\n")
  .filter((linea) => !linea.trim().startsWith("--"))
  .join("\n");

for (const [patron, nombre] of SENTENCIAS_DE_MIGRACION) {
  test(`el esquema no contiene ${nombre}: describe la forma, no converge una base anterior`, () => {
    assert.doesNotMatch(
      SIN_COMENTARIOS,
      patron,
      "una columna se declara UNA vez, en su CREATE TABLE. Si hace falta cambiarla, se recrea la base"
    );
  });
}

test("persons.token se declara una sola vez", () => {
  const declaraciones = SIN_COMENTARIOS.split("\n").filter((linea) =>
    /^\s*token VARCHAR\(10\)/.test(linea)
  );
  assert.equal(declaraciones.length, 1, "estuvo declarada dos veces y en contradiccion (TD7-s)");
  assert.match(declaraciones[0], /NOT NULL UNIQUE/);
});

// Solo el bloque `CREATE TABLE ... ediciones_de_formato (...)`, para no confundirlo con otras tablas.
const createTemplateArtifacts = SCHEMA.slice(
  SCHEMA.indexOf("CREATE TABLE IF NOT EXISTS ediciones_de_formato (")
).split(");")[0];

test("la definicion de ediciones_de_formato declara lifecycle_state con DEFAULT 'draft'", () => {
  const columna = createTemplateArtifacts
    .split("\n")
    .find((linea) => linea.trim().startsWith("lifecycle_state"));
  assert.ok(columna, "la columna lifecycle_state debe existir en la definicion de la tabla");
  assert.match(columna, /NOT NULL DEFAULT 'draft'/);
});

test("el DEFAULT inseguro no vuelve por la puerta de atras", () => {
  assert.doesNotMatch(
    createTemplateArtifacts,
    /lifecycle_state[^\n]*DEFAULT 'published'/,
    "lo que nace, nace sin publicar: el default seguro es el que falla cerrado"
  );
});

// El CHECK sigue admitiendo los tres estados: bajar el default no estrecha el dominio.
test("lifecycle_state sigue admitiendo draft, published y retired", () => {
  assert.match(
    createTemplateArtifacts,
    /lifecycle_state TEXT CHECK \(lifecycle_state IN \('draft','published','retired'\)\)/
  );
});

// --- BLOQUE 2: LAS OCHO TABLAS DEL RECORRIDO PARTIDO NO VUELVEN ---------------------------------
//
// AQUI VIVIAN ONCE PRUEBAS, y se fueron con su sujeto en el paso 4 de la fase 4 del frente 24. Lo que
// vigilaban era real mientras las tablas lo fueran:
//
//   · BLOQUE 2 (5 x 2 tablas) · la definicion del portador de las dos cabeceras: `edicion_id`
//     nulable, su FK a `ediciones_de_formato`, el `CHECK` de "exactamente un portador", que `vinculo_id` no
//     volviera, y que el `CREATE INDEX` fuera DESPUES de su tabla.
//   · BLOQUE 3 (5) · la SIMETRIA de los dos pasos: que `code` y `name` tuvieran el MISMO tipo en
//     entrega y en firma, que nacieran NULL sin DEFAULT, y que nadie indexara columnas descriptivas.
//
// Las dos cosas que esas pruebas protegian siguen protegidas, pero en otro sitio y mejor: la de "un
// solo origen" la vigila `pasos_declarados: un paso cuelga de UN origen y solo de uno` (bloque 5), y
// la de la SIMETRIA ya no hace falta porque **no hay dos tablas que simetrizar**: hay una, con una
// columna `accion`. Era una prueba que existia por la duplicacion.
//
// Lo que queda es la puerta inversa, el mismo tipo que el bloque 4: que lo retirado SIGA retirado.
// Hace falta porque un `CREATE TABLE IF NOT EXISTS` reintroducido **no rompe nada visible** —arranca,
// y la tabla vuelve a existir vacia—, y porque el camino de vuelta es facil: copiar y pegar un bloque
// de un commit viejo. Mira el SQL SIN COMENTARIOS a proposito: el epitafio de arriba nombra las ocho,
// como debe.

const OCHO_RETIRADAS = [
  "fill_flow_templates", "fill_flow_steps", "document_fill_flows", "fill_requests",
  "signature_flow_templates", "signature_flow_steps", "signature_flow_instances", "signature_requests",
];

for (const tabla of OCHO_RETIRADAS) {
  test(`${tabla} no vuelve: la sustituyeron las cuatro del recorrido unificado`, () => {
    assert.doesNotMatch(
      SIN_COMENTARIOS,
      new RegExp(`\\b${tabla}\\b`),
      `${tabla} se retiro en el paso 4 de la fase 4 del frente 24. `
        + "Si hace falta algo de ella, va en `pasos_declarados` / `participantes_declarados` "
        + "(la receta) o en `recorridos` / `turnos` (la ejecucion), con su `accion`."
    );
  });
}

// --- BLOQUE 4: lo que el frente 23 RETIRO, y que no debe volver por inercia --------------------
//
// Aqui vivian ocho pruebas sobre `template_artifact_fields` (frente 0.4, sub-paso S6): su portador,
// el CHECK de los nueve `ui_component`, `field_order`, `field_code`, el unico por `data_key` y el
// orden de sus dos `CREATE INDEX`. La tabla se retiro en el frente 23 (F4.1) porque su unico lector
// era el codigo que la copiaba a la version siguiente, asi que sus pruebas se van con ella.
//
// Lo que queda es la puerta inversa: que lo retirado SIGA retirado. Es el mismo tipo de prueba que
// las de arriba —el SQL es texto hasta que alguien lo ejecuta— aplicada en negativo, y hace falta
// porque un `CREATE TABLE IF NOT EXISTS` reintroducido no rompe nada visible: arranca, y la tabla
// vuelve a existir vacia para copiarse a si misma.

// ⚠️ ESTAS PRUEBAS MIRAN EL SQL, NO EL FICHERO, y por eso reusan el `SIN_COMENTARIOS` del bloque 0.
// El esquema lleva, donde estaba cada cosa retirada, la explicacion de por que se fue —y esa
// explicacion NOMBRA lo retirado, como debe—. Un `doesNotMatch` sobre el texto crudo fallaria por el
// epitafio, que es justo lo que hay que conservar.

test("no vuelve `template_artifact_fields`: su unico lector era el que la copiaba", () => {
  assert.doesNotMatch(SIN_COMENTARIOS, /template_artifact_fields/);
});

test("no vuelve `ediciones_de_formato.schema_object_key`: era base_object_prefix + schema.json", () => {
  // Se deriva al leer. Una columna para un valor derivable es una tercera forma de decir lo mismo.
  assert.doesNotMatch(SIN_COMENTARIOS, /schema_object_key/);
});

test("no vuelve `template_seeds`: la tabla sigue, con otro nombre y otro significado", () => {
  assert.doesNotMatch(SIN_COMENTARIOS, /template_seeds/);
});

test("`generadores_de_documento` no lleva tipo ni rutas de paquete: un generador es un servicio", () => {
  // Tuvo `tipo` (latex | servicio), `source_path` y `preview_path` hasta el 2026-12-03: se fueron
  // con la semilla LaTeX. Queda `destino`, que es a quien se le pide el documento, y es opcional.
  const create = SCHEMA.slice(
    SCHEMA.indexOf("CREATE TABLE IF NOT EXISTS generadores_de_documento")
  ).split(");")[0];
  assert.ok(create.includes("generadores_de_documento"), "la tabla debe existir");
  const columnas = create.split("\n").map((l) => l.trim().split(/\s+/)[0]);
  for (const retirada of ["tipo", "source_path", "preview_path"]) {
    assert.ok(!columnas.includes(retirada), `${retirada} no debe volver`);
  }
  const destino = create.split("\n").find((l) => l.trim().startsWith("destino"));
  assert.ok(destino, "destino debe existir");
  assert.doesNotMatch(destino, /NOT NULL/);
});

test("quien produce el PDF lo declara la EDICION, y apunta al catalogo", () => {
  // Estaba en `formatos.template_seed_id`. Se movio, no se duplico: la columna vieja no vuelve.
  const create = SCHEMA.slice(
    SCHEMA.indexOf("CREATE TABLE IF NOT EXISTS ediciones_de_formato (")
  ).split(");")[0];
  assert.ok(create.split("\n").some((l) => l.trim().startsWith("generador_id")));
  assert.match(
    create,
    /CONSTRAINT fk_ediciones_de_formato_generador FOREIGN KEY \(generador_id\) REFERENCES generadores_de_documento\(id\)/
  );
  assert.doesNotMatch(SIN_COMENTARIOS, /template_seed_id/);
});

test("`render_engine` NO se toca: esta en otra tabla y dice otra cosa", () => {
  // El plan del frente 23 decia que `generador_id` lo sustituia, y era falso: `render_engine` vive en
  // `document_versions` y significa «con que motor se renderizo ESTA ronda», que es un hecho de la
  // ejecucion, no una declaracion de la plantilla. Queda fuera del frente, y esta prueba lo fija.
  const create = SCHEMA.slice(
    SCHEMA.indexOf("CREATE TABLE IF NOT EXISTS document_versions")
  ).split(");")[0];
  assert.ok(create.split("\n").some((l) => l.trim().startsWith("render_engine")));
});

test("el catalogo se declara ANTES de la tabla que lo referencia", () => {
  // Precedentes `673f1fb`, `8f9f1ad`, `99fc7c7`: el fichero se reaplica en CADA arranque, y una FK
  // a una tabla que aun no existe mata el arranque en bucle.
  assert.ok(
    SCHEMA.indexOf("CREATE TABLE IF NOT EXISTS generadores_de_documento")
      < SCHEMA.indexOf("CREATE TABLE IF NOT EXISTS ediciones_de_formato (")
  );
});

// --- EL RECORRIDO UNIFICADO (frente 24, fase 4) --------------------------------------------------
//
// Cuatro tablas que sustituyen a ocho. Lo que aqui se pinza NO es que existan —eso lo comprueba el
// arranque— sino las cuatro reglas que no se ven leyendo el CREATE de corrido, y que son justo las
// que el diseno costo decidir.

const bloqueRecorrido = (tabla) =>
  SCHEMA.slice(SCHEMA.indexOf(`CREATE TABLE IF NOT EXISTS ${tabla} (`)).split(");")[0];

// ⚠️ `SCHEMA` viene NORMALIZADO: `sinEsquema` (:40) le quita el prefijo de dominio a cada CREATE,
// para que los once sitios que buscan una tabla por su nombre no tengan que saber donde vive. Para
// comprobar justamente eso --en que esquema NACE-- hace falta el fichero crudo.
const SCHEMA_CRUDO = fs.readFileSync(
  path.join(path.dirname(fileURLToPath(import.meta.url)), "postgres_schema.sql"),
  "utf8"
);

test("pasos_declarados: un paso cuelga de UN origen y solo de uno", () => {
  const create = bloqueRecorrido("pasos_declarados");
  assert.match(create, /num_nonnulls\(edicion_id, task_item_id\) = 1/);
  // Los dos origenes son claves ajenas de verdad, que es lo que se gana frente a un `origen_id`
  // polimorfico: la base impide apuntar a una edicion que ya no existe.
  assert.match(create, /FOREIGN KEY \(edicion_id\) REFERENCES ediciones_de_formato\(id\)/);
  assert.match(create, /FOREIGN KEY \(task_item_id\) REFERENCES task_items\(id\)/);
});

test("pasos_declarados: la unicidad que NO existia, una por origen", () => {
  // Hoy hay CERO indices unicos sobre las anclas de los flujos y el codigo lo compensa con
  // `ORDER BY id DESC LIMIT 1`. Son DOS indices porque el origen son dos columnas excluyentes.
  assert.match(
    SCHEMA,
    /uq_pasos_declarados_edicion[\s\S]{0,120}\(edicion_id, accion, orden\) WHERE edicion_id IS NOT NULL/
  );
  assert.match(
    SCHEMA,
    /uq_pasos_declarados_entregable[\s\S]{0,120}\(task_item_id, accion, orden\) WHERE task_item_id IS NOT NULL/
  );
});

test("participantes_declarados: los dos vocabularios quedan cerrados, y mas estrechos", () => {
  const create = bloqueRecorrido("participantes_declarados");
  // Cuatro resolutores: los seis retirados ya no pueden colarse por un JSONB sin CHECK, y el cuarto
  // es la jefatura de la unidad N niveles arriba (D-19, F25.P5.T5).
  assert.match(create, /resolver_type IN \('task_assignee', 'specific_person', 'cargo_in_scope', 'ancestor_unit_head'\)/);
  // CUATRO ambitos. `unit_type` volvio en el frente 25: la pantalla lo ofrecia y no habia columna.
  assert.match(create, /unit_scope_type IN \('unit_exact', 'context_exact', 'unit_type', 'all_units'\)/);

  // ⚠️ SIN LA PROSA, y no es un detalle: el comentario de esa columna NOMBRA los dos ambitos que se
  // retiraron, porque explica por que se fueron. Buscarlos sobre el texto crudo hacia fallar el
  // aserto justo por estar explicado. Es la misma leccion que `check-mapa-tablas.mjs` lleva escrita
  // en su `sinProsa()`: una comprobacion que mira los comentarios castiga al que explica.
  const sinProsa = create.split("\n").filter((l) => !l.trim().startsWith("--")).join("\n");
  assert.doesNotMatch(sinProsa, /unit_subtree/);
  // El tipo de unidad tiene columna, y dos restricciones dicen donde puede aparecer.
  assert.match(sinProsa, /^\s*unit_type_id INT NULL,/m);
  assert.match(sinProsa, /ck_participantes_ambito CHECK/);
  assert.match(sinProsa, /unit_scope_type = 'unit_type'\s+AND unit_id IS NULL\s+AND unit_type_id IS NOT NULL/);
  assert.match(sinProsa, /ck_participantes_tipo_solo_su_ambito CHECK/);
});

test("participantes_declarados: el ambito se exige con el cargo y se prohibe sin el", () => {
  // F25.P5.T7. La columna era obligatoria y los escritores dejaban un relleno donde no significaba
  // nada, distinto en entrega y en firma.
  const sinProsa = bloqueRecorrido("participantes_declarados")
    .split("\n").filter((l) => !l.trim().startsWith("--")).join("\n");

  // Admite NULL y no trae valor por defecto: un defecto seria otra vez un relleno.
  const columna = sinProsa.match(/^\s*unit_scope_type TEXT[\s\S]*?\)\),$/m)?.[0] || "";
  assert.match(columna, /unit_scope_type TEXT NULL CONSTRAINT chk_participantes_unit_scope_type/);
  assert.doesNotMatch(columna, /NOT NULL/);
  assert.doesNotMatch(columna, /DEFAULT/);

  // Una sola restriccion con las dos mitades. `unit_scope_type IS NOT NULL` va escrito: con el
  // ambito vacio las cuatro ramas dan NULL y el CHECK dejaria pasar la fila.
  assert.match(
    sinProsa,
    /ck_participantes_ambito CHECK \(\s+CASE WHEN resolver_type = 'cargo_in_scope'\s+THEN cargo_id IS NOT NULL AND unit_scope_type IS NOT NULL AND \(/
  );
  assert.match(sinProsa, /ELSE unit_scope_type IS NULL AND unit_id IS NULL\s+END\s+\),\s+CONSTRAINT ck_participantes_tipo_solo_su_ambito/);
  assert.equal(sinProsa.match(/CONSTRAINT ck_participantes_ambito/g).length, 1);
});

test("participantes_declarados: la subida va completa, solo en su resolutor y con techo", () => {
  const create = bloqueRecorrido("participantes_declarados");
  const sinProsa = create.split("\n").filter((l) => !l.trim().startsWith("--")).join("\n");
  assert.match(sinProsa, /^\s*relation_type_id INT NULL,/m);
  assert.match(sinProsa, /^\s*niveles SMALLINT NULL,/m);
  assert.match(sinProsa, /FOREIGN KEY \(relation_type_id\) REFERENCES relation_unit_types\(id\)/);
  // Completa y sin cargo, unidad ni tipo; fuera de su resolutor, las dos columnas vacias.
  assert.match(
    sinProsa,
    /ck_participantes_subida CHECK \(\s+CASE WHEN resolver_type = 'ancestor_unit_head'\s+THEN relation_type_id IS NOT NULL AND niveles IS NOT NULL\s+AND cargo_id IS NULL AND unit_id IS NULL AND unit_type_id IS NULL\s+ELSE relation_type_id IS NULL AND niveles IS NULL\s+END/
  );
  assert.match(sinProsa, /ck_participantes_niveles CHECK \(niveles IS NULL OR niveles BETWEEN 1 AND 10\)/);
});

test("participantes_declarados: el hueco de firma vive aqui, no en el paso", () => {
  // Con N firmantes y un solo hueco, el firmador solo encontraba la marca del primero.
  assert.match(bloqueRecorrido("participantes_declarados"), /^\s*slot VARCHAR\(80\) NULL,/m);
  assert.doesNotMatch(bloqueRecorrido("pasos_declarados"), /\bslot\b/);
});

test("turnos: `devuelto` solo es legal en entrega, y la accion no puede mentir", () => {
  const create = bloqueRecorrido("turnos");
  // El CHECK necesita ver la accion, que vive en `recorridos`: por eso esta duplicada aqui...
  assert.match(create, /CHECK \(estado <> 'devuelto' OR accion = 'entrega'\)/);
  // ...y por eso la clave ajena es COMPUESTA. Sin ella la copia podria desincronizarse y el CHECK
  // se estaria aplicando contra una mentira.
  assert.match(create, /FOREIGN KEY \(recorrido_id, accion\) REFERENCES recorridos\(id, accion\)/);
});

test("recorridos: uno por version y accion, y con la UNIQUE que la FK compuesta necesita", () => {
  assert.match(SCHEMA, /uq_recorridos_version_accion[\s\S]{0,80}\(document_version_id, accion\)/);
  assert.match(bloqueRecorrido("recorridos"), /CONSTRAINT uq_recorridos_id_accion UNIQUE \(id, accion\)/);
});

test("las cuatro nacen en el esquema de su dominio", () => {
  for (const tabla of ["plantillas.pasos_declarados", "plantillas.participantes_declarados",
                       "tareas.recorridos", "tareas.turnos"]) {
    assert.ok(
      SCHEMA_CRUDO.includes(`CREATE TABLE IF NOT EXISTS ${tabla} (`),
      `${tabla} tiene que nacer en el esquema de su dominio`
    );
  }
});

// --- BLOQUE 6: LA SIMETRIA DE LAS DOS IDENTIDADES (frente 25 — 2026-10-12) -----------------------
//
// El modelo declara DOS identidades AL MISMO NIVEL, cada una con sus versiones, y un puente que une
// VERSION con VERSION:
//
//     formato (formatos)  1 ---- N  ediciones_de_formato
//     linea   (lineas)               1 ---- N  ediciones_de_proceso
//                    vinculos: edicion <-> configuracion
//
// ESTO NO ES ESTETICA, Y YA SE ROMPIO DOS VECES:
//
//   · `formatos.owner_process_id` + `owner_variation_key` --retiradas por el frente 23--
//     ponian el proceso DENTRO del papel. Eran una copia de lo que el vinculo ya decia, y su unico
//     lector era el guardia que comprobaba que coincidieran.
//   · `trg_pdt_linea_unica` --retirado el 2026-10-12 por decision del dueño-- imponia «un formato
//     pertenece a UNA linea». Su enunciado espejo, «una linea pertenece a UN formato», es falso:
//     una obligacion produce varios entregables. Una regla cierta en un sentido y absurda en el
//     otro subordina una identidad a la otra.
//
// Lo que se vigila aqui es que ninguna de las dos vuelva a apuntar a la otra: si hace falta saber
// a que obligacion sirve un formato, se DERIVA del vinculo, que es donde esta declarado.

// `owner_process_id` VUELVE CON D-40 (2026-12-04) Y NO ROMPE LA SIMETRIA, por una razon que se puede
// comprobar: la lleva SOLO la plantilla personal, que es la que no tiene vinculo ni puede tenerlo.
// En una institucional el CHECK la obliga a estar vacia, asi que su proceso se sigue DERIVANDO del
// vinculo y no hay copia que vigilar. Lo que sigue prohibido es todo lo demas de la lista.
test("la simetria: el FORMATO no apunta a la obligacion", () => {
  const create = bloqueRecorrido("formatos");
  for (const columna of ["owner_variation_key", "linea_id", "process_id", "edicion_de_proceso_id"]) {
    assert.ok(
      !new RegExp(`\\b${columna}\\b`).test(create),
      `formatos no puede declarar ${columna}: la pertenencia se deriva del vinculo`
    );
  }
});

test("una plantilla personal tiene dueño y proceso, y una institucional ninguno de los dos", () => {
  const create = bloqueRecorrido("formatos").replace(/\s+/g, " ");
  assert.match(create, /owner_person_id INT NULL/);
  assert.match(create, /owner_process_id INT NULL/);
  assert.match(
    create,
    /FOREIGN KEY \(owner_process_id\) REFERENCES processes\(id\)/,
    "el proceso de la plantilla personal apunta al PROCESO, no a una version de configuracion"
  );
  assert.ok(
    create.includes(
      "CONSTRAINT ck_formatos_personal_con_dueno_y_proceso CHECK ( "
        + "(propiedad = 'personal' AND owner_person_id IS NOT NULL AND owner_process_id IS NOT NULL) "
        + "OR (propiedad = 'institucional' AND owner_person_id IS NULL AND owner_process_id IS NULL) )"
    ),
    "el CHECK tiene que cubrir las dos ramas: sin la segunda, una institucional vuelve a tener dueño"
  );
});

test("la simetria: la OBLIGACION no apunta al papel", () => {
  const create = bloqueRecorrido("lineas");
  for (const columna of ["formato_id", "edicion_id"]) {
    assert.ok(
      !new RegExp(`\\b${columna}\\b`).test(create),
      `lineas no puede declarar ${columna}: una obligacion produce VARIOS entregables`
    );
  }
});

test("el puente une VERSION con VERSION, no identidad con identidad", () => {
  const create = bloqueRecorrido("vinculos");
  // La edición falta sólo en la puerta para encargar (D-59), que no lleva plantilla.
  assert.match(create, /edicion_id INT NULL/);
  assert.match(create, /edicion_de_proceso_id INT NOT NULL/);
  // Y lo contrario: si algun dia apunta a la identidad, la correccion del dueño del 2026-10-09
  // --«una edicion sirve a una VERSION de variacion, no a una variacion»-- se habria perdido.
  assert.ok(!/\blinea_id\b/.test(create), "vinculos no apunta a la linea: une versiones");
  assert.ok(!/\bformato_id\b/.test(create), "vinculos no apunta al formato: une versiones");
});

// LA LINEA DE UN ENTREGABLE SE SELLA HACIENDO INMUTABLE LA CADENA (frente 27, D-02). Son cuatro
// eslabones y los cuatro llevan su disparador; si falta uno, la cadena vuelve a poder moverse por ahi.
//
// Eran tres, y un cuarto test afirmaba que `lineas.process_id` TENIA que poder cambiar. Estaba mal:
// la linea ya tiene vigencia y sucesion propias y el proceso es parte de su identidad, asi que una
// linea que pasa a otro proceso es una linea nueva. Aquel test protegia el error.
const ESLABONES_SELLADOS = [
  ["trg_task_items_tarea_inmutable", "task_id", "task_items"],
  ["trg_tasks_configuracion_inmutable", "edicion_de_proceso_id", "tasks"],
  ["trg_configuracion_linea_inmutable", "linea_id", "ediciones_de_proceso"],
  ["trg_lineas_proceso_inmutable", "process_id", "lineas"],
];

for (const [disparador, columna, tabla] of ESLABONES_SELLADOS) {
  test(`${tabla}.${columna} no se puede cambiar una vez escrito`, () => {
    const patron = new RegExp(
      `CREATE OR REPLACE TRIGGER ${disparador}\\s+BEFORE UPDATE OF ${columna} ON ${tabla}\\s+` +
        `FOR EACH ROW WHEN \\(OLD\\.${columna} IS DISTINCT FROM NEW\\.${columna}\\)\\s+` +
        `EXECUTE FUNCTION rechazar_cambio_de_eslabon\\('${columna}'\\);`
    );
    assert.match(SIN_COMENTARIOS, patron);
  });
}

test("la linea conserva lo que hace innecesario mudarla: vigencia propia y sucesion", () => {
  const create = bloqueRecorrido("lineas");
  for (const columna of ["effective_from", "effective_to", "linea_anterior_id"]) {
    assert.match(create, new RegExp(`\\b${columna}\\b`), `lineas pierde ${columna}`);
  }
});

// EL BORRADO NO ARRASTRA DOCUMENTOS (frente 27, D-03). Las dos claves que lo propagaban lo frenan, y
// la tercera se queda en cascada a proposito: sin ella un entregable no se podria borrar nunca.
test("borrar una tarea no se lleva sus entregables, ni un entregable sus documentos", () => {
  assert.match(SIN_COMENTARIOS, /fk_task_items_task FOREIGN KEY \(task_id\) REFERENCES tasks\(id\) ON DELETE RESTRICT/);
  assert.match(
    SIN_COMENTARIOS,
    /fk_document_versions_task_item FOREIGN KEY \(task_item_id\) REFERENCES task_items\(id\) ON DELETE RESTRICT/
  );
});

test("los turnos SI caen con su entregable: el primero lo crea un disparador al insertar", () => {
  assert.match(
    SIN_COMENTARIOS,
    /fk_task_item_tenures_item FOREIGN KEY \(task_item_id\) REFERENCES task_items\(id\) ON DELETE CASCADE/
  );
});

// EL ACTO (frente 27, D-05): el papel que ordena un cambio de estructura.
test("un acto tiene exactamente un emisor: una unidad o un texto, nunca los dos ni ninguno", () => {
  const create = bloqueRecorrido("actos");
  assert.match(create, /unidad_emisora_id INT NULL/);
  assert.match(create, /emisor_externo VARCHAR\(255\) NULL/);
  assert.match(SCHEMA, /ck_actos_un_solo_emisor CHECK \(\(unidad_emisora_id IS NULL\) <> \(emisor_externo IS NULL\)\)/);
});

test("el acto NO apunta a un puesto ni a un documento: emite el organo, y el enlace va al reves", () => {
  const create = bloqueRecorrido("actos");
  for (const columna of ["position_id", "puesto_id", "document_version_id"]) {
    assert.ok(!new RegExp(`\\b${columna}\\b`).test(create), `actos no puede declarar ${columna}`);
  }
});

test("el acto lleva dos fechas obligatorias: cuando se emitio y desde cuando rige", () => {
  const create = bloqueRecorrido("actos");
  assert.match(create, /fecha_emision DATE NOT NULL/);
  assert.match(create, /fecha_vigencia DATE NOT NULL/);
});

test("el enlace al documento vive en tareas y retiene la version: su clave no propaga el borrado", () => {
  assert.match(SCHEMA_CRUDO, /CREATE TABLE IF NOT EXISTS tareas\.acto_documentos \(/);
  assert.match(
    SIN_COMENTARIOS,
    /fk_acto_documentos_version FOREIGN KEY \(document_version_id\) REFERENCES document_versions\(id\)\n/
  );
});

// LA VIGENCIA DE UN PROCESO (frente 27, D-03): ni bandera ni columnas en su fila; una tabla de
// periodos, con una fila por cada vez que ha regido.
test("processes no lleva ni is_active ni fechas: su vigencia vive en process_vigencias", () => {
  const create = bloqueRecorrido("processes").split("\n").filter((l) => !l.trim().startsWith("--")).join("\n");
  for (const columna of ["is_active", "vigente_desde", "vigente_hasta", "inicio_acto_id", "fin_acto_id"]) {
    assert.ok(!new RegExp(`\\b${columna}\\b`).test(create), `processes no puede declarar ${columna}`);
  }
  assert.match(SCHEMA_CRUDO, /CREATE TABLE IF NOT EXISTS procesos\.process_vigencias \(/);
});

test("una vida siempre tiene inicio y su origen: el borrador es NO tener ninguna fila", () => {
  const create = bloqueRecorrido("process_vigencias");
  assert.match(create, /vigente_desde DATE NOT NULL/);
  assert.match(create, /inicio_origen TEXT NOT NULL/);
  assert.match(create, /vigente_hasta DATE NULL/);
});

test("el origen decide si el acto es obligatorio, en el inicio y en el fin", () => {
  assert.match(SCHEMA, /ck_process_vigencias_inicio_acto CHECK \(inicio_origen <> 'reorganizacion' OR inicio_acto_id IS NOT NULL\)/);
  assert.match(
    SCHEMA,
    /ck_process_vigencias_fin_acto CHECK \(\s*\(fin_origen IS DISTINCT FROM 'reorganizacion' OR fin_acto_id IS NOT NULL\)/
  );
});

test("dos vidas del mismo proceso no se solapan, y lo impide una exclusion, no un disparador", () => {
  assert.match(SCHEMA, /CREATE EXTENSION IF NOT EXISTS btree_gist/);
  assert.match(
    SCHEMA,
    /ex_process_vigencias_sin_solape EXCLUDE USING gist \(\s*process_id WITH =,\s*daterange\(vigente_desde, vigente_hasta, '\[\)'\) WITH &&\s*\)/
  );
});

test("hay UNA definicion de «vigente», y depende del dia: es una funcion STABLE, no una columna", () => {
  assert.equal((SCHEMA.match(/CREATE OR REPLACE FUNCTION public\.esta_vigente\(/g) || []).length, 1);
  assert.equal((SCHEMA.match(/CREATE OR REPLACE FUNCTION public\.estado_de_vigencia\(/g) || []).length, 1);
  const cuerpo = SCHEMA.slice(SCHEMA.indexOf("FUNCTION public.estado_de_vigencia("), SCHEMA.indexOf("FUNCTION public.esta_vigente("));
  assert.match(cuerpo, /LANGUAGE sql STABLE/);
  for (const estado of ["borrador", "programado", "suprimido", "vigente"]) {
    assert.ok(cuerpo.includes(`'${estado}'`), `falta el estado ${estado}`);
  }
});

// LA VIGENCIA DE UNA UNIDAD (frente 27, D-03): la misma forma que la del proceso.
test("units no lleva is_active ni apunta a actos: su vigencia vive en unit_vigencias", () => {
  const create = bloqueRecorrido("units").split("\n").filter((l) => !l.trim().startsWith("--")).join("\n");
  for (const columna of ["is_active", "vigente_desde", "inicio_acto_id", "fin_acto_id"]) {
    assert.ok(!new RegExp(`\\b${columna}\\b`).test(create), `units no puede declarar ${columna}`);
  }
  assert.match(SCHEMA_CRUDO, /CREATE TABLE IF NOT EXISTS organizacion\.unit_vigencias \(/);
});

test("unit_vigencias se crea DESPUES de units y de actos: es lo que deshace el circulo", () => {
  const pos = (tabla) => SCHEMA_CRUDO.indexOf(`CREATE TABLE IF NOT EXISTS organizacion.${tabla} (`);
  assert.ok(pos("units") > 0 && pos("actos") > 0 && pos("unit_vigencias") > 0);
  assert.ok(pos("units") < pos("actos"), "el acto apunta a la unidad que lo emite");
  assert.ok(pos("actos") < pos("unit_vigencias"), "las vidas apuntan al acto que las ordena");
});

test("las tablas de vigencias tienen las mismas reglas, con el nombre de su tabla", () => {
  for (const tabla of ["process_vigencias", "unit_vigencias", "position_vigencias"]) {
    for (const regla of ["periodo", "fin_con_origen", "inicio_acto", "fin_acto"]) {
      assert.ok(SCHEMA.includes(`CONSTRAINT ck_${tabla}_${regla} CHECK`), `falta ck_${tabla}_${regla}`);
    }
    assert.ok(SCHEMA.includes(`CONSTRAINT ex_${tabla}_sin_solape EXCLUDE USING gist`), `falta la exclusion de ${tabla}`);
  }
});

// UN DISPARADOR NO PUEDE LEER UNA COLUMNA QUE SU TABLA YA NO TIENE. PostgreSQL no valida el cuerpo de
// una funcion plpgsql al crearla: el esquema se aplica sin queja y el fallo sale al primer UPDATE.
// Paso el 2026-11-23 con `units.is_active` --se retiro la columna y el disparador de «unidad
// inactivada» se quedo leyendo `OLD.is_active`-- y rompio toda actualizacion de una unidad sin que
// lo viera ninguna puerta. Esto cruza cada disparador con las columnas de SU tabla.
test("ningun disparador lee con OLD/NEW una columna que su tabla no declara", () => {
  const cuerpos = new Map();
  for (const m of SCHEMA.matchAll(/CREATE OR REPLACE FUNCTION public\.(\w+)\(\) RETURNS trigger[\s\S]*?AS \$\$([\s\S]*?)\$\$ LANGUAGE plpgsql;/g)) {
    cuerpos.set(m[1], m[2]);
  }
  const disparadores = [...SIN_COMENTARIOS.matchAll(/CREATE OR REPLACE TRIGGER (\w+)\s+[\s\S]*?\bON (\w+)[\s\S]*?EXECUTE FUNCTION (\w+)\(/g)];
  assert.ok(disparadores.length > 20, `se esperaban decenas de disparadores y salieron ${disparadores.length}`);
  let cruzados = 0;
  for (const [, nombre, tabla, funcion] of disparadores) {
    const cuerpo = cuerpos.get(funcion);
    if (!cuerpo) continue; // funciones genericas con otra firma: no leen columnas por nombre
    const create = bloqueRecorrido(tabla);
    const sinComentarios = cuerpo.split("\n").filter((l) => !l.trim().startsWith("--")).join("\n");
    for (const [, columna] of sinComentarios.matchAll(/\b(?:OLD|NEW)\.(\w+)/g)) {
      cruzados += 1;
      assert.ok(
        new RegExp(`^\\s*${columna}\\s`, "m").test(create),
        `${nombre} (sobre ${tabla}) lee ${columna}, que ${tabla} no declara`
      );
    }
  }
  assert.ok(cruzados > 30, `se cruzaron solo ${cruzados} lecturas: el test se quedo sin mirar`);
});

// LA VIGENCIA DE UN PUESTO (frente 27, D-03): cierra el conjunto. Ninguno de los tres nodos de la
// estructura lleva ya la bandera.
test("is_active no vuelve a unidades, procesos ni puestos", () => {
  for (const tabla of ["units", "processes", "unit_positions"]) {
    const create = bloqueRecorrido(tabla).split("\n").filter((l) => !l.trim().startsWith("--")).join("\n");
    assert.ok(!/\bis_active\b/.test(create), `${tabla} vuelve a declarar is_active`);
  }
});

test("hay UNA forma de preguntar si un nodo rige, por cada clase de nodo", () => {
  for (const funcion of ["proceso_rige", "unidad_rige", "puesto_rige"]) {
    assert.equal((SCHEMA.match(new RegExp(`CREATE OR REPLACE FUNCTION public\\.${funcion}\\(`, "g")) || []).length, 1, funcion);
  }
});

test("el efecto de suprimir se escribe una vez y lo llaman dos: el disparador y la tarea", () => {
  for (const [funcion, disparador] of [
    ["aplicar_supresion_de_unidad", "trg_unit_vigencias_cierre_fn"],
    ["aplicar_supresion_de_puesto", "trg_position_vigencias_cierre_fn"],
  ]) {
    assert.equal((SCHEMA.match(new RegExp(`CREATE OR REPLACE FUNCTION public\\.${funcion}\\(`, "g")) || []).length, 1, funcion);
    const cuerpoDisparador = SCHEMA.slice(SCHEMA.indexOf(`FUNCTION public.${disparador}()`));
    assert.match(cuerpoDisparador.slice(0, 600), new RegExp(`PERFORM ${funcion}\\(`));
  }
  const tarea = SCHEMA.slice(SCHEMA.indexOf("FUNCTION public.aplicar_vencimientos_de_estructura()"));
  assert.match(tarea, /aplicar_supresion_de_unidad\(/);
  assert.match(tarea, /aplicar_supresion_de_puesto\(/);
});

test("suprimir no destruye lo que se preparaba: el efecto solo actua sobre lo SUPRIMIDO", () => {
  for (const funcion of ["aplicar_supresion_de_unidad", "aplicar_supresion_de_puesto"]) {
    const cuerpo = SCHEMA.slice(SCHEMA.indexOf(`FUNCTION public.${funcion}(`)).split("$$ LANGUAGE plpgsql;")[0];
    assert.match(cuerpo, /IS DISTINCT FROM 'suprimido' THEN\s+RETURN 0;/, funcion);
  }
});

// SUPRIMIR UN PUESTO CIERRA SU OCUPACION, Y LO HACE DESPUES DE TRATAR SUS ENTREGABLES. El orden no es
// estetico: cerrar una ocupacion tiene su propio disparador, que deja huerfanos los entregables con
// la causa `occupancy_end` («se fue el titular, vendra otro»). Si fuera antes, esa causa ganaria a
// `position_deactivated`, que es la verdadera: el puesto dejo de existir y no va a venir nadie.
test("suprimir un puesto cierra su ocupacion despues de dejar huerfanos sus entregables", () => {
  const cuerpo = SCHEMA.slice(SCHEMA.indexOf("FUNCTION public.aplicar_supresion_de_puesto(")).split("$$ LANGUAGE plpgsql;")[0];
  const huerfanos = cuerpo.indexOf("'position_deactivated', 'El puesto responsable se desactivo'");
  const ocupacion = cuerpo.indexOf("UPDATE position_assignments pa");
  assert.ok(huerfanos > 0, "la funcion ya no abre el turno de puesto desactivado");
  assert.ok(ocupacion > 0, "la funcion ya no cierra la ocupacion");
  assert.ok(huerfanos < ocupacion, "la ocupacion se cierra ANTES que los entregables: gana la causa equivocada");
});

// SE BORRA SOLO LO QUE AUN NO HA REGIDO (frente 27, D-03, punto 5). La regla vive en la VIDA: una
// vida empezada no se borra, y la clave ajena de la tabla de vidas frena el borrado del nodo
// mientras tenga alguna. Si a una de las tres tablas le falta el disparador, o su clave ajena pasa
// a CASCADE, un nodo que ya rigio se puede borrar con todo su historial.
test("una vida que ya empezo no se borra, en ninguna de las tres tablas de vidas", () => {
  for (const tabla of ["process_vigencias", "unit_vigencias", "position_vigencias"]) {
    assert.match(
      SCHEMA,
      new RegExp(`BEFORE DELETE ON ${tabla}\\s+FOR EACH ROW EXECUTE FUNCTION rechazar_borrado_de_vida_empezada\\(\\)`),
      `${tabla} no frena el borrado de una vida empezada`
    );
    const create = bloqueRecorrido(tabla);
    assert.ok(!/ON DELETE CASCADE/.test(create), `${tabla}: borrar el nodo se llevaria sus vidas`);
  }
});

test("borrar un proceso no se lleva sus lineas", () => {
  assert.match(SCHEMA, /CONSTRAINT fk_lineas_process FOREIGN KEY \(process_id\) REFERENCES processes\(id\) ON DELETE RESTRICT/);
});

// LA ARISTA FECHADA (frente 27, D-04): la misma forma en los dos arboles. Si una de las dos tablas
// pierde una regla, los arboles dejan de comportarse igual y nada mas lo avisa.
const ARISTAS = [
  { tabla: "unit_relations", padre: "parent_unit_id", hijo: "child_unit_id", vidas: "unit_vigencias", arbol: "unit_arbol_vigente", actual: "unit_relacion_actual" },
  { tabla: "process_relations", padre: "parent_process_id", hijo: "child_process_id", vidas: "process_vigencias", arbol: "process_arbol_vigente", actual: "process_relacion_actual" },
];

test("las dos tablas de aristas llevan fechas, origen y acto, con las mismas reglas", () => {
  for (const { tabla, hijo } of ARISTAS) {
    const create = bloqueRecorrido(tabla);
    for (const columna of ["vigente_desde", "vigente_hasta", "inicio_origen", "inicio_acto_id", "fin_origen", "fin_acto_id"]) {
      assert.match(create, new RegExp(`\\b${columna}\\b`), `${tabla} sin ${columna}`);
    }
    for (const regla of ["no_propia", "inicio_con_origen", "borrador_sin_fin", "periodo", "fin_con_origen", "inicio_acto", "fin_acto"]) {
      assert.match(create, new RegExp(`CONSTRAINT ck_${tabla}_${regla} CHECK`), `${tabla} sin ck_${regla}`);
    }
    // El solape lo impide una exclusion por rango, y solo entre aristas con fecha.
    assert.match(create, new RegExp(`CONSTRAINT ex_${tabla}_sin_solape EXCLUDE USING gist \\(\\s+${hijo} WITH =`));
    assert.match(create, /daterange\(vigente_desde, vigente_hasta, '\[\)'\) WITH &&\s+\) WHERE \(vigente_desde IS NOT NULL\)/);
    // Y un solo borrador por hijo, que la exclusion no ve.
    assert.match(SCHEMA, new RegExp(`CREATE UNIQUE INDEX IF NOT EXISTS uq_${tabla}_borrador ON ${tabla} \\(${hijo}[^)]*\\) WHERE vigente_desde IS NULL`));
  }
});

test("cada arbol tiene su vista del arbol vigente y la de la arista que cuenta hoy", () => {
  for (const { arbol, actual, tabla } of ARISTAS) {
    assert.match(SCHEMA, new RegExp(`CREATE OR REPLACE VIEW \\w+\\.${arbol} AS[\\s\\S]{0,260}FROM ${tabla} a\\s+WHERE esta_vigente\\(`), arbol);
    assert.match(SCHEMA, new RegExp(`CREATE OR REPLACE VIEW \\w+\\.${actual} AS\\s+SELECT DISTINCT ON`), actual);
  }
});

test("las tres reglas de una arista estan enganchadas en los dos arboles", () => {
  for (const { tabla, padre, hijo, vidas } of ARISTAS) {
    assert.match(SCHEMA, new RegExp(`BEFORE INSERT OR UPDATE OF vigente_desde, ${padre}, ${hijo} ON ${tabla}\\s+FOR EACH ROW EXECUTE FUNCTION comprobar_arista_en_vida\\('${vidas}'`), `${tabla}: empezar dentro de la vida`);
    assert.match(SCHEMA, new RegExp(`BEFORE UPDATE OF ${padre}, ${hijo}[^\\n]* ON ${tabla}\\s+FOR EACH ROW\\s+WHEN \\(OLD.vigente_desde <= CURRENT_DATE`), `${tabla}: extremos inmutables`);
    assert.match(SCHEMA, new RegExp(`BEFORE DELETE ON ${tabla}\\s+FOR EACH ROW EXECUTE FUNCTION rechazar_borrado_de_vida_empezada\\('Esta relacion'\\)`), `${tabla}: borrado`);
    assert.match(SCHEMA, new RegExp(`AFTER INSERT OR UPDATE OR DELETE ON ${vidas}\\s+FOR EACH ROW EXECUTE FUNCTION sincronizar_aristas_con_vida\\('${tabla}', '${hijo}'`), `${vidas}: la vida arrastra a la arista`);
  }
});

test("processes ya no tiene columna de padre, y los niveles salen del arbol vigente", () => {
  const create = bloqueRecorrido("processes").split("\n").filter((l) => !l.trim().startsWith("--")).join("\n");
  assert.ok(!/\bparent_id\b/.test(create), "processes vuelve a declarar parent_id");
  const niveles = SCHEMA.slice(SCHEMA.indexOf("CREATE VIEW organizacion.unit_org_levels AS")).split(";")[0];
  assert.ok(!/FROM unit_relations\b/.test(niveles), "unit_org_levels lee las aristas sin mirar si rigen");
  assert.match(niveles, /FROM unit_arbol_vigente ur/);
});

// LAS CORRECCIONES DE LA ESTRUCTURA (frente 27, D-05). La bitacora es la unica memoria de lo que una
// fila decia antes de corregirse, asi que su forma se fija: solo altas, sin claves ajenas, y las
// cinco tablas que se corrigen enganchadas a la regla que exige la entrada.
test("la bitacora de correcciones solo admite altas y no tiene claves ajenas", () => {
  const create = bloqueRecorrido("correcciones_de_estructura");
  assert.ok(!/FOREIGN KEY/.test(create), "la prueba tiene que sobrevivir a la fila corregida y a quien la corrigio");
  assert.match(create, /CONSTRAINT ck_correcciones_de_estructura_motivo CHECK \(char_length\(btrim\(motivo\)\) >= 10\)/);
  assert.match(SCHEMA, /BEFORE UPDATE OR DELETE ON correcciones_de_estructura FOR EACH ROW EXECUTE FUNCTION rechazar_modificacion_de_bitacora\(\)/);
});

test("las cinco tablas que se corrigen exigen la entrada, y la lista coincide con la de la bitacora", () => {
  const tablas = ["unit_vigencias", "position_vigencias", "process_vigencias", "unit_relations", "process_relations"];
  for (const tabla of tablas) {
    assert.match(SCHEMA, new RegExp(`BEFORE INSERT OR UPDATE ON ${tabla}\\s+FOR EACH ROW EXECUTE FUNCTION exigir_correccion_registrada\\(\\)`), tabla);
    assert.match(bloqueRecorrido("correcciones_de_estructura"), new RegExp(`'${tabla}'`), `la bitacora no admite ${tabla}`);
  }
});

test("la marca de correccion no basta sola: tiene que existir la entrada, de esa tabla y de esa fila", () => {
  const cuerpo = SCHEMA.slice(SCHEMA.indexOf("FUNCTION public.correccion_en_curso(")).split("$$ LANGUAGE plpgsql")[0];
  assert.match(cuerpo, /current_setting\('deasy\.correccion', true\)/);
  assert.match(cuerpo, /SELECT 1 FROM correcciones_de_estructura c\s+WHERE c\.id = marca::BIGINT/);
  assert.match(cuerpo, /c\.tabla = de_tabla AND \(c\.registro_id IS NULL OR c\.registro_id = de_registro\)/);
  // Y la regla que protege los extremos de una relacion pregunta aqui antes de rechazar.
  const extremos = SCHEMA.slice(SCHEMA.indexOf("FUNCTION public.rechazar_cambio_de_arista_empezada()")).split("$$ LANGUAGE plpgsql")[0];
  assert.match(extremos, /IF correccion_en_curso\(TG_TABLE_NAME, OLD\.id\) THEN\s+RETURN NEW;/);
});

// Decision del dueño, 2026-11-24: mover o quitar un fin que YA OCURRIO tambien es correccion.
test("cambiar una fecha que ya ocurrio, de inicio o de fin, exige la correccion registrada", () => {
  const cuerpo = SCHEMA.slice(SCHEMA.indexOf("FUNCTION public.exigir_correccion_registrada()")).split("$$ LANGUAGE plpgsql")[0];
  assert.match(cuerpo, /OLD\.vigente_desde <= CURRENT_DATE\s+AND NEW\.vigente_desde IS DISTINCT FROM OLD\.vigente_desde\s+AND NOT correccion_en_curso/);
  assert.match(cuerpo, /OLD\.vigente_hasta <= CURRENT_DATE\s+AND NEW\.vigente_hasta IS DISTINCT FROM OLD\.vigente_hasta THEN/);
});

// Decision del dueño, 2026-11-25: un fin que ya ocurrio NO SE QUITA NI SE APLAZA, ni como correccion.
// Suprimir cierra ademas lo que colgaba del nodo y reabrir no lo devuelve; el camino es reactivar.
test("quitar o aplazar un fin ya ocurrido se rechaza ANTES de mirar si hay correccion", () => {
  const cuerpo = SCHEMA.slice(SCHEMA.indexOf("FUNCTION public.exigir_correccion_registrada()")).split("$$ LANGUAGE plpgsql")[0];
  const rechazo = cuerpo.indexOf("IF NEW.vigente_hasta IS NULL OR NEW.vigente_hasta > CURRENT_DATE THEN");
  const cede = cuerpo.indexOf("Terminó el %, y esa fecha ya ocurrió: cambiarla es una corrección");
  assert.ok(rechazo > 0, "la regla ya no distingue quitar o aplazar de corregir la fecha");
  assert.ok(rechazo < cede, "una correccion podria quitar un fin ya ocurrido");
});

// Decision del dueño, 2026-11-24 («Se rechaza»): un nodo no se suprime mientras tenga hijos que
// sigan mas alla de su fin. En los dos arboles, y antes de escribir el fin.
test("suprimir un nodo con hijos se rechaza, en unidades y en procesos", () => {
  for (const [vidas, relaciones, padre] of [
    ["unit_vigencias", "unit_relations", "parent_unit_id"],
    ["process_vigencias", "process_relations", "parent_process_id"],
  ]) {
    assert.match(
      SCHEMA,
      new RegExp(`BEFORE INSERT OR UPDATE OF vigente_hasta ON ${vidas}\\s+FOR EACH ROW EXECUTE FUNCTION rechazar_supresion_con_hijos\\('${relaciones}', '${padre}'`),
      `${vidas} deja suprimir un nodo con hijos`
    );
  }
  const cuerpo = SCHEMA.slice(SCHEMA.indexOf("FUNCTION public.rechazar_supresion_con_hijos()")).split("$$ LANGUAGE plpgsql;")[0];
  // Mover los hijos con la MISMA fecha del fin tiene que bastar: «mayor que», no «mayor o igual».
  assert.match(cuerpo, /r\.vigente_hasta IS NULL OR r\.vigente_hasta > \$3/);
});

// Decision del dueño, 2026-11-24: una unidad tampoco se suprime mientras tenga puestos que rijan.
test("suprimir una unidad con puestos que siguen rigiendo se rechaza", () => {
  assert.match(SCHEMA, /BEFORE INSERT OR UPDATE OF vigente_hasta ON unit_vigencias\s+FOR EACH ROW EXECUTE FUNCTION rechazar_supresion_de_unidad_con_puestos\(\)/);
  const cuerpo = SCHEMA.slice(SCHEMA.indexOf("FUNCTION public.rechazar_supresion_de_unidad_con_puestos()")).split("$$ LANGUAGE plpgsql;")[0];
  // Suprimir los puestos con la MISMA fecha tiene que bastar: «mayor que», no «mayor o igual».
  assert.match(cuerpo, /pv\.vigente_hasta IS NULL OR pv\.vigente_hasta > NEW\.vigente_hasta/);
});

// QUIEN REGISTRO UN ACTO (frente 27, D-05): lo escribe el sistema una vez y no se cambia.
test("un acto guarda quien lo registro, y esa columna es inmutable", () => {
  const create = bloqueRecorrido("actos");
  assert.match(create, /registrado_por_person_id INT NULL/);
  assert.match(create, /CONSTRAINT fk_actos_registrado_por FOREIGN KEY \(registrado_por_person_id\) REFERENCES persons\(id\)/);
  assert.match(SCHEMA, /BEFORE UPDATE OF registrado_por_person_id ON actos\s+FOR EACH ROW WHEN \(OLD\.registrado_por_person_id IS DISTINCT FROM NEW\.registrado_por_person_id\)\s+EXECUTE FUNCTION rechazar_cambio_de_sello\('registrado_por_person_id'\)/);
});


// LAS EQUIVALENCIAS (frente 27, D-05, punto 6): que sucede a lo que se suprime, con fusiones y
// divisiones. Una tabla por clase de nodo, las tres con las mismas reglas.
test("cada clase de nodo tiene su tabla de equivalencias, anclada a la vida que termina", () => {
  for (const [clase, vidas, nodos, nodoEnVidas, nombre] of [
    ["unit", "unit_vigencias", "units", "unit_id", "name"],
    ["position", "position_vigencias", "unit_positions", "position_id", "title"],
    ["process", "process_vigencias", "processes", "process_id", "name"],
  ]) {
    const tabla = `${clase}_equivalencias`;
    const sucesor = `sucesor_${clase}_id`;
    const create = bloqueRecorrido(tabla);
    // El antecesor es una VIDA, no un nodo: la fecha y el acto salen de su fin y no se repiten.
    assert.match(create, new RegExp(`FOREIGN KEY \\(antecesor_vigencia_id\\) REFERENCES ${vidas}\\(id\\) ON DELETE CASCADE`));
    assert.match(create, new RegExp(`FOREIGN KEY \\(${sucesor}\\) REFERENCES ${nodos}\\(id\\)`));
    assert.match(create, new RegExp(`UNIQUE \\(antecesor_vigencia_id, ${sucesor}\\)`));
    assert.doesNotMatch(create, /vigente_desde|acto_id|origen/, `${tabla} repite lo que ya dice el fin de la vida`);
    assert.match(
      SCHEMA,
      new RegExp(`BEFORE INSERT ON ${tabla}\\s+FOR EACH ROW EXECUTE FUNCTION comprobar_equivalencia\\('${vidas}', '${nodoEnVidas}', '${sucesor}', '${nodos}', '${nombre}'\\)`)
    );
    assert.match(SCHEMA, new RegExp(`BEFORE UPDATE ON ${tabla}\\s+FOR EACH ROW EXECUTE FUNCTION rechazar_cambio_de_equivalencia\\(\\)`));
    assert.match(
      SCHEMA,
      new RegExp(`BEFORE UPDATE OF vigente_hasta ON ${vidas}\\s+FOR EACH ROW WHEN \\(OLD\\.vigente_hasta IS DISTINCT FROM NEW\\.vigente_hasta\\)\\s+EXECUTE FUNCTION rechazar_fin_incoherente_con_sucesores\\('${tabla}', '${sucesor}', '${nodoEnVidas}', '${nodos}', '${nombre}'\\)`)
    );
  }
});

test("un sucesor tiene que regir el dia del fin o despues", () => {
  const cuerpo = SCHEMA.slice(SCHEMA.indexOf("FUNCTION public.comprobar_equivalencia()")).split("$$ LANGUAGE plpgsql;")[0];
  // «Mayor que»: uno que termina ESE MISMO dia no recibe nada.
  assert.match(cuerpo, /v\.vigente_hasta IS NULL OR v\.vigente_hasta > \$2/);
  assert.match(cuerpo, /IF antecesor = sucesor THEN/);
  assert.match(cuerpo, /IF fin IS NULL THEN/);
});

// Decision del dueño, 2026-11-24: quitar un sucesor de un fin que YA OCURRIO es una correccion.
test("un sucesor no deja de regir el dia del fin que hereda ni antes, ni pierde la vida que lo sostiene", () => {
  const clases = [
    ["unit", "unit_vigencias", "unit_id", "sucesor_unit_id", "units", "name"],
    ["position", "position_vigencias", "position_id", "sucesor_position_id", "unit_positions", "title"],
    ["process", "process_vigencias", "process_id", "sucesor_process_id", "processes", "name"]
  ];
  for (const [clase, vidas, nodoEnVidas, sucesor, nodos, nombre] of clases) {
    assert.match(
      SCHEMA,
      new RegExp(`BEFORE UPDATE OF vigente_hasta OR DELETE ON ${vidas}\\s+FOR EACH ROW\\s+EXECUTE FUNCTION rechazar_fin_incoherente_del_sucesor\\('${clase}_equivalencias', '${sucesor}', '${nodoEnVidas}', '${nodos}', '${nombre}'\\)`)
    );
  }
  const cuerpo = SCHEMA.slice(SCHEMA.indexOf("FUNCTION public.rechazar_fin_incoherente_del_sucesor()")).split("$$ LANGUAGE plpgsql;")[0];
  // Suprimir al sucesor MAS TARDE es legitimo: solo se rechaza un fin que no pasa del heredado.
  assert.match(cuerpo, /\$3::date <= a\.vigente_hasta/);
  // Y cuenta cualquier OTRA vida del nodo que rija despues: la que se toca no vale.
  assert.match(cuerpo, /v\.id <> \$2 AND \(v\.vigente_hasta IS NULL OR v\.vigente_hasta > a\.vigente_hasta\)/);
});

test("el fichero de un acto externo: uno de los dos papeles, y cambiarlo es correccion si el acto ya ordena algo", () => {
  const tabla = bloqueRecorrido("acto_adjuntos");
  assert.match(tabla, /acto_id INT NOT NULL UNIQUE/);
  assert.match(tabla, /sha256 CHAR\(64\) NOT NULL/);
  assert.match(tabla, /REFERENCES actos\(id\) ON DELETE CASCADE/);
  assert.match(SCHEMA, /BEFORE INSERT OR UPDATE OR DELETE ON acto_adjuntos\s+FOR EACH ROW EXECUTE FUNCTION proteger_adjunto_de_acto\(\)/);
  assert.match(SCHEMA, /BEFORE INSERT ON acto_documentos\s+FOR EACH ROW EXECUTE FUNCTION rechazar_documento_si_hay_adjunto\(\)/);
  const regla = SCHEMA.slice(SCHEMA.indexOf("FUNCTION public.proteger_adjunto_de_acto()")).split("$$ LANGUAGE plpgsql;")[0];
  assert.match(regla, /acto_ordena_algo\(OLD\.acto_id\) AND NOT correccion_en_curso\(TG_TABLE_NAME, OLD\.id\)/);
  // «Ordena algo» mira las CINCO tablas fechadas: si se añade una sexta que cite actos, tiene que entrar aqui.
  const ordena = SCHEMA.slice(SCHEMA.indexOf("FUNCTION public.acto_ordena_algo(")).split("$$ LANGUAGE plpgsql")[0];
  for (const fechada of ["unit_vigencias", "position_vigencias", "process_vigencias", "unit_relations", "process_relations"]) {
    assert.match(ordena, new RegExp(`FROM ${fechada} `));
  }
  assert.equal((SCHEMA.match(/inicio_acto_id INT NULL/g) || []).length, 5);
  assert.match(bloqueRecorrido("correcciones_de_estructura"), /'acto_adjuntos'/);
});

test("el documento firmado de un acto que ya ordena algo no se desenlaza ni se cambia", () => {
  assert.match(SCHEMA, /BEFORE UPDATE OR DELETE ON acto_documentos\s+FOR EACH ROW EXECUTE FUNCTION proteger_documento_de_acto\(\)/);
  const regla = SCHEMA.slice(SCHEMA.indexOf("FUNCTION public.proteger_documento_de_acto()")).split("$$ LANGUAGE plpgsql;")[0];
  assert.match(regla, /IF acto_ordena_algo\(OLD\.acto_id\) THEN/);
  // Aqui NO hay camino de correccion, a diferencia del fichero adjunto.
  assert.doesNotMatch(regla, /correccion_en_curso/);
});

test("quitar una equivalencia de algo que ya termino exige una correccion registrada", () => {
  for (const [clase, vidas] of [["unit", "unit_vigencias"], ["position", "position_vigencias"], ["process", "process_vigencias"]]) {
    assert.match(
      SCHEMA,
      new RegExp(`BEFORE DELETE ON ${clase}_equivalencias\\s+FOR EACH ROW EXECUTE FUNCTION exigir_correccion_al_quitar_equivalencia\\('${vidas}'\\)`)
    );
    assert.match(bloqueRecorrido("correcciones_de_estructura"), new RegExp(`'${clase}_equivalencias'`));
  }
  const cuerpo = SCHEMA.slice(SCHEMA.indexOf("FUNCTION public.exigir_correccion_al_quitar_equivalencia()")).split("$$ LANGUAGE plpgsql;")[0];
  // Con el fin todavia futuro es un plan y se quita sin mas: «menor o igual que hoy».
  assert.match(cuerpo, /fin <= CURRENT_DATE AND NOT correccion_en_curso\(TG_TABLE_NAME, OLD\.id\)/);
  // Una baja no tiene «despues»: la columna lo admite, pero algo tiene que quedar.
  assert.match(bloqueRecorrido("correcciones_de_estructura"), /despues JSONB NULL/);
  assert.match(SCHEMA, /ck_correcciones_de_estructura_algo CHECK \(antes IS NOT NULL OR despues IS NOT NULL\)/);
});

// --- FRENTE 28 · LOS ORGANOS COLEGIADOS (D-07) ----------------------------------------------------
//
// Un organo es una unidad, y lo que lo distingue va en su TIPO. Pertenecer y mandar son dos datos:
// la relacion «organo» dice a que unidad pertenece y `funcion` que autoridad tiene sobre ella.

test("el tipo de unidad lleva naturaleza y funcion, y la funcion va si y solo si es colegiado", () => {
  const desde = SCHEMA.indexOf("CREATE TABLE IF NOT EXISTS unit_types (");
  const tipos = SCHEMA.slice(desde, SCHEMA.indexOf("trg_unit_types_set_updated_at", desde));
  assert.match(tipos, /naturaleza TEXT NOT NULL DEFAULT 'jerarquica' CHECK \(naturaleza IN \('jerarquica', 'colegiado'\)\)/);
  assert.match(tipos, /funcion TEXT NULL CHECK \(funcion IN \('gobierno', 'asesoria', 'control'\)\)/);
  // Juntas en la misma fila: es lo que permite que la base lo exija sin un disparador.
  assert.match(tipos, /ck_unit_types_funcion_si_colegiado CHECK \(\(naturaleza = 'colegiado'\) = \(funcion IS NOT NULL\)\)/);
});

test("una instalacion nueva trae la relacion «es organo de», distinta de la organica", () => {
  assert.match(SCHEMA, /INSERT INTO relation_unit_types[\s\S]{0,160}'organo',[\s\S]{0,200}WHERE code = 'organo'/);
  // Los tres lectores de la cadena de mando piden `org`: si alguien renombra una de las dos, se nota.
  assert.match(SCHEMA, /WHERE code = 'org'\s*\n\);/);
});

test("cada relacion admite su clase de unidad: por «organo» solo un colegiado, por la organica solo una jerarquica", () => {
  const cuerpo = SCHEMA.slice(SCHEMA.indexOf("FUNCTION public.comprobar_naturaleza_de_arista()")).split("$$ LANGUAGE plpgsql;")[0];
  assert.match(cuerpo, /codigo = 'organo' AND naturaleza_del_hijo IS DISTINCT FROM 'colegiado'/);
  assert.match(cuerpo, /codigo = 'org' AND naturaleza_del_hijo = 'colegiado'/);
  // Solo se mira el HIJO: el padre de un organo puede ser otro organo (el comite de un directorio).
  assert.doesNotMatch(cuerpo, /parent_unit_id/);
  assert.match(
    SCHEMA,
    /CREATE OR REPLACE TRIGGER trg_unit_relations_naturaleza\s+BEFORE INSERT OR UPDATE OF relation_type_id, child_unit_id ON unit_relations\s+FOR EACH ROW EXECUTE FUNCTION comprobar_naturaleza_de_arista\(\)/
  );
});

test("la naturaleza no se le mueve por debajo a una relacion: ni desde el tipo ni desde la unidad", () => {
  assert.match(
    SCHEMA,
    /CREATE OR REPLACE TRIGGER trg_unit_types_naturaleza_fija\s+BEFORE UPDATE OF naturaleza ON unit_types[\s\S]{0,120}EXECUTE FUNCTION rechazar_cambio_de_naturaleza_del_tipo\(\)/
  );
  assert.match(
    SCHEMA,
    /CREATE OR REPLACE TRIGGER trg_units_naturaleza_fija\s+BEFORE UPDATE OF unit_type_id ON units[\s\S]{0,120}EXECUTE FUNCTION rechazar_cambio_de_naturaleza_de_la_unidad\(\)/
  );
  const unidad = SCHEMA.slice(SCHEMA.indexOf("FUNCTION public.rechazar_cambio_de_naturaleza_de_la_unidad()")).split("$$ LANGUAGE plpgsql;")[0];
  // Solo estorba la relacion que NO ha terminado: una unidad sin padre cambia de tipo libremente.
  assert.match(unidad, /r\.child_unit_id = NEW\.id AND \(r\.vigente_hasta IS NULL OR r\.vigente_hasta > CURRENT_DATE\)/);
});

// --- FRENTE 28 · EL ASIENTO POR DERECHO PROPIO (D-08) ---------------------------------------------
//
// «Este puesto lo ocupa quien ocupe aquel». La base copia la ocupacion; nadie la escribe a mano.

test("el puesto lleva su origen, y no puede ser el mismo", () => {
  const desde = SCHEMA.indexOf("CREATE TABLE IF NOT EXISTS unit_positions (");
  const puestos = SCHEMA.slice(desde, SCHEMA.indexOf("uq_unit_cargo_slot", desde));
  assert.match(puestos, /origen_position_id INT NULL/);
  assert.match(puestos, /fk_unit_positions_origen FOREIGN KEY \(origen_position_id\) REFERENCES unit_positions\(id\)/);
  assert.match(puestos, /ck_unit_positions_origen_no_propio CHECK \(origen_position_id IS DISTINCT FROM id\)/);
});

test("cada cambio de ocupacion llega a los asientos: alta, baja y cambio de vigente o de persona", () => {
  assert.match(
    SCHEMA,
    /CREATE OR REPLACE TRIGGER trg_position_assignments_asientos\s+AFTER INSERT OR DELETE OR UPDATE OF is_current, person_id ON position_assignments\s+FOR EACH ROW EXECUTE FUNCTION propagar_ocupacion_a_asientos\(\)/
  );
  const cuerpo = SCHEMA.slice(SCHEMA.indexOf("FUNCTION public.propagar_ocupacion_a_asientos()")).split("$$ LANGUAGE plpgsql;")[0];
  assert.match(cuerpo, /up\.origen_position_id = puesto LOOP\s+PERFORM sincronizar_asiento\(asiento\.id\)/);
});

test("sincronizar un asiento no escribe si ya coincide, y restaura la marca que encontro", () => {
  const cuerpo = SCHEMA.slice(SCHEMA.indexOf("FUNCTION public.sincronizar_asiento(")).split("$$ LANGUAGE plpgsql;")[0];
  // Sin esto, una cadena de asientos se llamaria a si misma sin fin.
  assert.match(cuerpo, /pa\.position_id = asiento AND pa\.is_current = 1 AND pa\.person_id = quien\s+\) THEN\s+RETURN;/);
  // Una cadena anida llamadas: apagar la marca al salir dejaria a la de fuera sin permiso.
  assert.match(cuerpo, /marca_previa TEXT := current_setting\('deasy\.sincronizando_asientos', true\)/);
  assert.match(cuerpo, /set_config\('deasy\.sincronizando_asientos', COALESCE\(marca_previa, ''\), true\)/);
});

test("un asiento enlazado no se asigna ni se vacia a mano, salvo que ya no rija", () => {
  const cuerpo = SCHEMA.slice(SCHEMA.indexOf("FUNCTION public.rechazar_ocupacion_manual_de_asiento()")).split("$$ LANGUAGE plpgsql;")[0];
  assert.match(cuerpo, /current_setting\('deasy\.sincronizando_asientos', true\) = '1'/);
  assert.match(cuerpo, /TG_OP = 'INSERT' AND NEW\.is_current = 1/);
  // La supresion de un puesto cierra su ocupacion: por eso la regla solo estorba si el asiento rige.
  assert.match(cuerpo, /NEW\.is_current = 0 AND puesto_rige\(NEW\.position_id\)/);
  assert.match(SCHEMA, /CREATE OR REPLACE TRIGGER trg_position_assignments_asiento_manual\s+BEFORE INSERT OR UPDATE ON position_assignments/);
});

test("sin circulos, y al enlazar se copia lo que ya haya", () => {
  assert.match(
    SCHEMA,
    /CREATE OR REPLACE TRIGGER trg_unit_positions_sin_circulo\s+BEFORE INSERT OR UPDATE OF origen_position_id ON unit_positions[\s\S]{0,90}EXECUTE FUNCTION rechazar_circulo_de_asientos\(\)/
  );
  assert.match(
    SCHEMA,
    /CREATE OR REPLACE TRIGGER trg_unit_positions_enlazar\s+AFTER INSERT OR UPDATE OF origen_position_id ON unit_positions[\s\S]{0,90}EXECUTE FUNCTION copiar_ocupacion_al_enlazar\(\)/
  );
});

// --- FRENTE 26 · NINGUNA ARISTA CIERRA UN CICLO ---------------------------------------------------
// Que el disparador funciona lo prueba `tests/characterization/flows/grafos_sin_ciclo.test.mjs`,
// contra la base. Aqui solo se fija que sigue ENGANCHADO a las dos tablas, y con que argumentos:
// quitar los tres ultimos del organigrama lo dejaria buscando ciclos sin distinguir tipos.
test("las dos tablas de aristas llevan el disparador que rechaza un ciclo", () => {
  assert.match(
    SCHEMA,
    /CREATE OR REPLACE TRIGGER trg_unit_relations_sin_ciclo\s+BEFORE INSERT OR UPDATE OF parent_unit_id, child_unit_id, relation_type_id, vigente_desde, vigente_hasta ON unit_relations\s+FOR EACH ROW EXECUTE FUNCTION rechazar_ciclo_de_aristas\('parent_unit_id', 'child_unit_id', 'units', 'name', 'relation_type_id', 'relation_unit_types', 'grafo'\)/
  );
  assert.match(
    SCHEMA,
    /CREATE OR REPLACE TRIGGER trg_process_relations_sin_ciclo\s+BEFORE INSERT OR UPDATE OF parent_process_id, child_process_id, vigente_desde, vigente_hasta ON process_relations\s+FOR EACH ROW EXECUTE FUNCTION rechazar_ciclo_de_aristas\('parent_process_id', 'child_process_id', 'processes', 'name'\)/
  );
});

test("la organica y «es organo de» comparten grafo, y el ciclo se busca con candado", () => {
  for (const codigo of ["org", "organo"]) {
    assert.match(SCHEMA, new RegExp(`SELECT\\s+'${codigo}',[^;]*?'estructura'\\s+WHERE NOT EXISTS`));
  }
  const funcion = SCHEMA.slice(SCHEMA.indexOf("FUNCTION public.rechazar_ciclo_de_aristas()"));
  assert.match(funcion.slice(0, funcion.indexOf("$$ LANGUAGE plpgsql")), /pg_advisory_xact_lock/);
});

// Los linajes (D-10). Como arriba: el comportamiento lo prueba `grafos_sin_ciclo.test.mjs`; aqui se
// fija que cada columna sigue llevando su sello, porque solo dos de las cuatro se ejercitan alli.
test("los cuatro linajes que escribe el programa no cambian, y ninguno viene de si mismo", () => {
  const LINAJES = [
    ["ediciones_de_formato", "parent_version_id", "ck_ediciones_de_formato_no_viene_de_si_misma"],
    ["process_runs", "source_run_id", "ck_process_runs_no_viene_de_si_misma"],
    ["task_items", "source_task_item_id", "ck_task_items_no_viene_de_si_mismo"],
    ["chat_messages", "reply_to_message_id", "ck_chat_messages_no_se_responde_a_si_mismo"]
  ];
  for (const [tabla, columna, check] of LINAJES) {
    assert.match(
      SCHEMA,
      new RegExp(
        `CREATE OR REPLACE TRIGGER trg_${tabla}_linaje_inmutable\\s+BEFORE UPDATE OF ${columna} ON ${tabla}\\s+FOR EACH ROW WHEN \\([^\\n]*OLD\\.${columna} IS DISTINCT FROM NEW\\.${columna}\\)\\s+EXECUTE FUNCTION rechazar_cambio_de_linaje\\('${columna}'\\)`
      )
    );
    assert.match(SCHEMA, new RegExp(`CONSTRAINT ${check} CHECK \\(id IS DISTINCT FROM ${columna}\\)`));
  }
});

test("el enlace de una linea se puede cambiar, y lo vigila el disparador de circulo", () => {
  assert.match(
    SCHEMA,
    /CREATE OR REPLACE TRIGGER trg_lineas_sin_circulo\s+BEFORE UPDATE OF linea_anterior_id ON lineas[\s\S]{0,140}EXECUTE FUNCTION rechazar_circulo_de_linaje\('linea_anterior_id', 'nombre'\)/
  );
  assert.doesNotMatch(SCHEMA, /TRIGGER trg_lineas_linaje_inmutable/);
});

// --- FRENTE 28 · UN ORGANO NO ES UNA RAIZ DEL ORGANIGRAMA -----------------------------------------
test("los niveles bajan por las dos relaciones, y por «organo» el hijo hereda nivel y grupo", () => {
  const niveles = SCHEMA.slice(SCHEMA.indexOf("CREATE VIEW organizacion.unit_org_levels AS")).split(";")[0];
  // Raiz es quien no cuelga de nadie por NINGUNA de las dos: antes un organo lo era siempre.
  assert.match(niveles, /rt\.code IN \('org', 'organo'\)\s+WHERE ur\.child_unit_id = u\.id/);
  assert.match(niveles, /CASE WHEN rt\.code = 'org' THEN parent\.org_level \+ 1 ELSE parent\.org_level END AS org_level/);
  assert.match(niveles, /CASE WHEN rt\.code = 'org' THEN child\.id ELSE parent\.propietaria_unit_id END AS propietaria_unit_id/);
  assert.match(niveles, /COALESCE\(level3_unit_id, level2_unit_id, propietaria_unit_id\) AS group_unit_id/);
});

// --- FRENTE 25, D-40 · UN ENTREGABLE LLEGA A SU PLANTILLA POR EL VINCULO O DIRECTAMENTE ------------
//
// El frente 23 hizo `task_items.vinculo_id` NOT NULL y retiro una `edicion_id` que era copia del
// vinculo. D-40 trae la plantilla personal, que no tiene vinculo, y la columna vuelve como
// ALTERNATIVA: exactamente una de las dos. Lo que se pinza aqui es lo que impide que vuelva a ser
// una copia, y que la pregunta «que edicion y que modo» siga teniendo un solo sitio.

test("task_items lleva el vinculo O la edicion directa, nunca los dos; y ninguno solo en el encargo sin papel", () => {
  const create = bloqueRecorrido("task_items");
  assert.match(create, /^\s*vinculo_id INT NULL,$/m);
  assert.match(create, /^\s*edicion_id INT NULL,$/m);
  assert.match(create, /CONSTRAINT fk_task_items_edicion FOREIGN KEY \(edicion_id\) REFERENCES ediciones_de_formato\(id\)/);
  // D-50 (F36.P4.T2): un encargo solo con instrucciones no apunta a ninguna plantilla. Lo que lo
  // identifica son dos hechos de la fila --lo creo una persona y lleva instrucciones--, no un nombre.
  const check = /CONSTRAINT ck_task_items_vinculo_o_edicion CHECK \(\s*num_nonnulls\(vinculo_id, edicion_id\) = 1\s+OR \(\s*num_nonnulls\(vinculo_id, edicion_id\) = 0\s+AND origen = 'persona'\s+AND NULLIF\(btrim\(instructions\), ''\) IS NOT NULL\s*\)\s*\),/;
  assert.match(
    create,
    check,
    "con las dos rellenas la columna volveria a ser la copia que el frente 23 retiro; con ninguna, solo el encargo sin papel"
  );
});

test("lo que nace de un lanzamiento lleva vinculo: la plantilla personal solo cabe en un encargo", () => {
  // La casilla (3) de la matriz. Y sin esto `vinculo_de_lanzamiento` quedaria NULL en un
  // `lanzamiento` sin vinculo, que se saldria de `uq_task_items_defined_target`.
  assert.match(
    bloqueRecorrido("task_items"),
    /CONSTRAINT ck_task_items_plantilla_personal_solo_en_encargo CHECK \(edicion_id IS NULL OR origen = 'persona'\)/
  );
});

test("la edicion y el modo de un entregable se resuelven en UNA vista", () => {
  const vista = SCHEMA_CRUDO
    .slice(SCHEMA_CRUDO.indexOf("CREATE OR REPLACE VIEW tareas.plantilla_del_entregable AS"))
    .split(";")[0]
    .replace(/\s+/g, " ");
  assert.match(vista, /ti\.id AS task_item_id/);
  assert.match(vista, /COALESCE\(ti\.edicion_id, v\.edicion_id\) AS edicion_id/);
  assert.match(vista, /COALESCE\(v\.emision, 'multiple'\) AS emision/);
  assert.match(vista, /COALESCE\(v\.recorrido, 'libre'\) AS recorrido/);
  // LEFT, no INNER: con INNER la vista misma haria desaparecer el entregable de plantilla personal.
  assert.match(vista, /FROM task_items ti LEFT JOIN vinculos v ON v\.id = ti\.vinculo_id$/);
});

test("la edicion directa se vigila por los dos lados: el entregable y la plantilla", () => {
  assert.match(
    SIN_COMENTARIOS,
    /CREATE OR REPLACE TRIGGER trg_task_items_plantilla_personal\s+BEFORE INSERT OR UPDATE OF edicion_id ON task_items\s+FOR EACH ROW EXECUTE FUNCTION trg_task_items_plantilla_personal_fn\(\);/
  );
  assert.match(
    SIN_COMENTARIOS,
    /CREATE OR REPLACE TRIGGER trg_plantilla_personal_en_uso\s+BEFORE UPDATE OF propiedad, owner_process_id ON formatos\s+FOR EACH ROW\s+WHEN \(OLD\.propiedad IS DISTINCT FROM NEW\.propiedad\s+OR OLD\.owner_process_id IS DISTINCT FROM NEW\.owner_process_id\)\s+EXECUTE FUNCTION trg_plantilla_personal_en_uso_fn\(\);/
  );
});

// EL PUNTO UNICO SOLO SIRVE SI NADIE LO RODEA. Un `JOIN vinculos ... = ti.vinculo_id` escrito en
// una consulta nueva funciona con todos los datos de hoy y deja fuera, sin error, al entregable de
// plantilla personal. Se recorre el codigo del backend, sin tests ni comentarios.
test("ninguna consulta del backend une un entregable con `vinculos` por su cuenta", () => {
  const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
  const ficheros = [];
  const recorrer = (dir) => {
    for (const entrada of fs.readdirSync(dir, { withFileTypes: true })) {
      const ruta = path.join(dir, entrada.name);
      if (entrada.isDirectory()) {
        if (entrada.name === "node_modules" || ruta === path.join(raiz, "tests")) continue;
        recorrer(ruta);
      } else if (/\.(js|mjs)$/.test(entrada.name) && !/\.test\.(js|mjs)$/.test(entrada.name)) {
        ficheros.push(ruta);
      }
    }
  };
  recorrer(raiz);
  assert.ok(ficheros.length > 100, "el recorrido tiene que haber encontrado el backend");

  const infractores = [];
  for (const ruta of ficheros) {
    const codigo = fs.readFileSync(ruta, "utf8")
      .split("\n")
      .filter((linea) => !/^\s*(\/\/|--|\*)/.test(linea))
      .join("\n");
    if (/vinculos\s+\w+\s+ON\s+\w+\.id\s*=\s*\w+\.vinculo_id/.test(codigo)
      || /\w+\.vinculo_id\s*=\s*\w+\.id\b[^\n]*\n?[^\n]*vinculos/.test(codigo)) {
      infractores.push(path.relative(raiz, ruta));
    }
  }
  assert.deepEqual(
    infractores,
    [],
    "la edicion y el modo de un entregable salen de la vista `plantilla_del_entregable`"
  );
});

// F25.P9.T30 y T32: medidos en F25.P9.T24.
test("una edicion no cambia de formato: el disparador vigila formato_id", () => {
  assert.match(
    SCHEMA,
    /CREATE OR REPLACE TRIGGER trg_ediciones_de_formato_formato_inmutable\s+BEFORE UPDATE OF formato_id ON ediciones_de_formato\s+FOR EACH ROW WHEN \(OLD\.formato_id IS DISTINCT FROM NEW\.formato_id\)/
  );
});

test("las plantillas personales se leen por su dueño con indice", () => {
  assert.match(SCHEMA, /CREATE INDEX IF NOT EXISTS idx_formatos_owner_person ON formatos \(owner_person_id\)/);
  assert.match(SCHEMA, /CREATE INDEX IF NOT EXISTS idx_formatos_owner_process ON formatos \(owner_process_id\)/);
});

// F36.P3.T2 (D-52, D-58): el encargo libre no nace de una corrida, así que varios comparten
// configuración y unidad. La unicidad es sólo de lo lanzado, y vale también sin periodo (un permanente
// lanzado): por eso `NULLS NOT DISTINCT`.
test("la tarea es única por configuración, periodo y unidad sólo entre las lanzadas", () => {
  assert.match(
    SCHEMA,
    /CREATE UNIQUE INDEX IF NOT EXISTS uq_tasks_definition_term_scope ON tasks \(edicion_de_proceso_id, term_id, normalized_scope_unit_id\) NULLS NOT DISTINCT WHERE process_run_id IS NOT NULL;/
  );
});

// D-58 (frente 39): el ciclo lo declara el proceso, sin valor por defecto, y una sola función lo pregunta.
test("un proceso declara su ciclo y proceso_es_permanente lo lee", () => {
  assert.match(SCHEMA, /ciclo TEXT NOT NULL CHECK \(ciclo IN \('periodico', 'permanente'\)\),/);
  assert.match(SCHEMA, /CREATE OR REPLACE FUNCTION public\.proceso_es_permanente\(proceso INT\) RETURNS BOOLEAN/);
  assert.match(SCHEMA, /SELECT COALESCE\(\(SELECT p\.ciclo = 'permanente' FROM processes p WHERE p\.id = proceso\), FALSE\);/);
  assert.doesNotMatch(SCHEMA, /'PERM'/, "el tipo de periodo sentinela ya no existe");
  assert.doesNotMatch(SCHEMA, /CREATE OR REPLACE TRIGGER trg_permanente_o_periodico\b/);
});

test("un tipo de periodo sólo cabe en un proceso periódico", () => {
  assert.match(SCHEMA, /CREATE OR REPLACE TRIGGER trg_periodos_solo_periodico\s+BEFORE INSERT OR UPDATE OF term_type_id, edicion_de_proceso_id ON periodos_de_edicion/);
  assert.match(SCHEMA, /no corre por periodos y no admite un tipo de periodo\.'\s+USING ERRCODE = 'restrict_violation'/);
});

test("la tarea y la corrida tienen periodo si y sólo si el proceso es periódico", () => {
  assert.match(SCHEMA, /term_id INT NULL,\n  -- La unidad de la tarea\./);
  for (const tabla of ["tasks", "process_runs"]) {
    assert.match(SCHEMA, new RegExp(`CREATE OR REPLACE TRIGGER trg_${tabla}_periodo_segun_ciclo\\s+BEFORE INSERT OR UPDATE OF term_id, edicion_de_proceso_id ON ${tabla}`));
  }
});

// D-59 (F40.P6.T1): las cinco combinaciones del vínculo. Una función con la regla y dos lados que la
// usan: el vínculo y el ciclo del proceso. Lo que hacen contra una base lo fija
// `tests/characterization/flows/…_combinaciones_del_vinculo.test.mjs`.
const cuerpoDe = (funcion) => {
  const desde = SCHEMA.indexOf(`CREATE OR REPLACE FUNCTION public.${funcion}(`);
  assert.notEqual(desde, -1, `falta la función ${funcion}`);
  const abre = SCHEMA.indexOf("AS $$", desde) + 5;
  return SCHEMA.slice(desde, SCHEMA.indexOf("$$", abre) + 2);
};

test("la regla de las combinaciones vive en una función, con una frase por cada una de las tres prohibidas", () => {
  const cuerpo = cuerpoDe("combinacion_prohibida");
  assert.match(cuerpo, /WHEN ciclo = 'periodico' AND recorrido = 'libre' THEN/);
  assert.match(cuerpo, /WHEN ciclo = 'permanente' AND emision = 'unica' AND recorrido = 'fijo' THEN/);
  assert.match(cuerpo, /WHEN ciclo = 'permanente' AND emision = 'unica' AND edicion_id IS NOT NULL THEN/);
  assert.doesNotMatch(cuerpo, /single|replicated|routed|item_mode/);
});

test("el vínculo y el ciclo del proceso preguntan a la misma función", () => {
  assert.match(
    SCHEMA,
    /CREATE OR REPLACE TRIGGER trg_combinacion_del_vinculo\s+BEFORE INSERT OR UPDATE OF emision, recorrido, edicion_id, edicion_de_proceso_id ON vinculos/
  );
  assert.match(cuerpoDe("trg_combinacion_del_vinculo_fn"), /combinacion_prohibida\(ciclo_del_proceso, NEW\.emision, NEW\.recorrido, NEW\.edicion_id\)/);
  const ciclo = cuerpoDe("trg_ciclo_del_proceso_fn");
  assert.match(ciclo, /El proceso ya se lanzó: su ciclo no cambia\./);
  assert.match(ciclo, /combinacion_prohibida\(NEW\.ciclo, v\.emision, v\.recorrido, v\.edicion_id\)/);
  assert.doesNotMatch(SCHEMA, /CREATE OR REPLACE TRIGGER trg_emision_unica_solo_periodico/);
});

test("sólo la puerta va sin plantilla, y una configuración tiene una puerta como mucho", () => {
  assert.match(SCHEMA, /edicion_id INT NULL,\n  sort_order INT NOT NULL DEFAULT 1,\n  -- LOS DOS EJES DEL VINCULO/);
  assert.match(SCHEMA, /CONSTRAINT ck_vinculos_sin_plantilla_solo_la_puerta CHECK \(\s+edicion_id IS NOT NULL OR \(emision = 'unica' AND recorrido = 'libre'\)\s+\)/);
  assert.match(SCHEMA, /uq_vinculos ON vinculos \(edicion_de_proceso_id, edicion_id\) NULLS NOT DISTINCT;/);
});
