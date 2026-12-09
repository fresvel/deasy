// EL PROCESO PERIÓDICO DE PRUEBAS (F36.P1.T1).
//
// Hasta el 2026-12-08 las pruebas que necesitaban un vínculo de emisión única —una plantilla nueva
// con su recorrido, una línea armada por SQL con su tarea— lo colgaban del «Proceso por defecto»,
// porque era el único proceso que la fixture garantizaba. Ese proceso es PERMANENTE, y la emisión
// única no cabe en lo permanente (D-52, D-54): un entregable de emisión única lo crea el
// lanzamiento, una vez por periodo. Con la regla en la base, esas pruebas dejaban de poder armar su
// escenario.
//
// Éste es su campo de pruebas: un proceso periódico (Semestre) propio del harness, con una línea
// para los docentes de la Carrera de la fixture, una versión vigente SIN plantillas y lanzado en el
// semestre que dejan los datos de ejemplo. Las pruebas que guardan una plantilla mandan
// `FIXTURE.periodicDefinitionId` (el servidor la cuelga del borrador de trabajo de la línea) y las
// que arman una línea por SQL la cuelgan de `FIXTURE.periodicProcessId`, con el tipo Semestre y sus
// tareas en `FIXTURE.semesterTermId`.
//
// LOS IDS SON FIJOS Y ALTOS A PROPÓSITO (88xx, fuera del rango 9xxx que usan los flujos): una fila
// con id explícito no avanza la secuencia de su tabla, así que sembrar este proceso no mueve los
// ids que los goldens ya tenían fijados.
//
// EL LANZAMIENTO va por la API, como lo haría la pantalla, y comprueba que la versión es lanzable en
// un semestre. OJO con lo que deja: la versión no tiene plantillas, así que responde
// `no_task_items` y NO crea corrida ni tareas. Es a propósito —un entregable sembrado aquí
// aparecería en los paneles y menús de «usuario» que los goldens ya fijan—; la prueba que necesite
// una tarea la inserta ella, en su propia línea de este proceso, como ya hacían.
//
// Por SQL, y no por la API de /admin, por lo mismo que `ensureDefaultProcess` y
// `procesosDeEjemplo.js`: lo que se fija aquí es un escenario, no el contrato de crear un proceso
// (ése lo cubre `admin_crud`). Las reglas de la base corren igual. Idempotente.

import { post } from "../lib/http.mjs";
import { tokenFor } from "../lib/auth.mjs";
import { waitForReady } from "../lib/readiness.mjs";
import { query, closeDb } from "../lib/db.mjs";
import { FIXTURE } from "../config.mjs";

const {
  periodicProcessId: PROCESO,
  periodicLineaId: LINEA,
  periodicDefinitionId: VERSION,
  semesterTermId: SEMESTRE,
  unitId: UNIDAD,
  unitPositionCargoCode: CARGO,
} = FIXTURE;

async function main() {
  await waitForReady();

  const [semestre] = await query(
    `SELECT tt.code FROM terms t INNER JOIN term_types tt ON tt.id = t.term_type_id WHERE t.id = $1`,
    [SEMESTRE],
  );
  if (semestre?.code !== "SEM") {
    throw new Error(
      `Desajuste de fixture: el periodo ${SEMESTRE} debía ser un Semestre (el de los datos de ejemplo) ` +
        `y es «${semestre?.code ?? "inexistente"}». Ajusta FIXTURE_SEMESTER_TERM_ID en config.mjs.`,
    );
  }

  await query(
    `INSERT INTO processes (id, name, slug)
       VALUES (${PROCESO}, 'Proceso periódico de pruebas', 'pruebas-periodico')
       ON CONFLICT (id) DO NOTHING;
     INSERT INTO process_vigencias (id, process_id, vigente_desde, inicio_origen)
       VALUES (${PROCESO}, ${PROCESO}, DATE '2020-01-01', 'carga_inicial')
       ON CONFLICT (id) DO NOTHING;
     INSERT INTO lineas (id, process_id, nombre, cargo_id, unit_scope_type, unit_id, effective_from)
       VALUES (${LINEA}, ${PROCESO}, 'Proceso periódico de pruebas',
               (SELECT id FROM cargos WHERE code = '${CARGO}'), 'unit_exact', ${UNIDAD}, DATE '2020-01-01')
       ON CONFLICT (id) DO NOTHING;
     INSERT INTO process_definition_versions (id, linea_id, definition_version, description, status, effective_from)
       VALUES (${VERSION}, ${LINEA}, '1.0.0', 'Campo de pruebas periódico del harness.', 'draft', DATE '2020-01-01')
       ON CONFLICT (id) DO NOTHING;
     INSERT INTO process_definition_period_types (id, process_definition_id, term_type_id)
       VALUES (${VERSION}, ${VERSION}, (SELECT id FROM term_types WHERE code = 'SEM'))
       ON CONFLICT (id) DO NOTHING;
     UPDATE process_definition_versions SET status = 'active' WHERE id = ${VERSION} AND status = 'draft';`,
  );
  console.log("[periodico] proceso %s, línea %s, versión %s (Semestre)", PROCESO, LINEA, VERSION);

  const admin = await tokenFor("admin");
  const lanzado = await post(`/admin/process-definitions/${VERSION}/launch`, {
    token: admin,
    body: { term_id: SEMESTRE },
  });
  console.log("[periodico] lanzado en el periodo %s:", SEMESTRE, lanzado.status, JSON.stringify(lanzado.body));
  if (lanzado.status !== 200 && lanzado.status !== 201) {
    throw new Error(`el lanzamiento del proceso periódico de pruebas falló: ${lanzado.status} ${JSON.stringify(lanzado.body)}`);
  }
}

main()
  .then(() => closeDb())
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
