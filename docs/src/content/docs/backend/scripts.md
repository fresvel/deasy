---
title: "Los scripts del backend"
description: "Qué hace cada script operativo y cuál resetea la base sin avisar."
sidebar:
  order: 6
---
| **Fichero**                      | **L.** | **Para que**                                                                                                                                                                                                                                                    |
|:---------------------------------|:-------|:----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| `reset.mjs`                      | 114    | CLI de reset con **objetivos positivos y explícitos**: `node scripts/reset.mjs <db|storage> [--yes]`. Sin argumentos imprime el uso y sale **sin tocar nada**. Antes eran tres ficheros con borrado por defecto y opt-out (`--keep-db`); se invirtio la lógica. |
| `lib/reset_targets.mjs`          | 155    | Libreria: `resetPostgres()`, `resetAlmacen()` (vacia los 7 buckets) y `describeContents()` (inventario previo al borrado).                                                                                                                                        |
| `bootstrap_admin_recovery.mjs`   | 46     | Recupera o recrea el administrador. `npm run recover:admin`.                                                                                                                                                                                                    |
| `check_missing_imports.mjs`      | 131    | **Detector de “simbolo movido pero no importado”**. Ver el aviso de abajo.                                                                                                                                                                                      |
| `check_todo.mjs` | 85 | **Todas las puertas obligatorias en un comando**: `npm run check:todo`. Corre las del job `backend-checks` de CI sin detenerse en la primera que falle, imprime una línea por puerta (nombre, pasa o falla, duración) y la salida completa sólo de las que fallaron; sale con 1 si alguna falla. Las tres que viven en `scripts/` de la raíz salen como «omitida» dentro del contenedor, que sólo monta `backend/`. No incluye `test:unit` ni `test:char:run`. |
| `seed_dev_rich.mjs`              | 349    | Fixture rica de desarrollo: da a la persona de prueba un segundo puesto de docente (en Sistemas de Información). Su primera fase, que creaba «Informe de Gestión Docente», ya no corre tras un bootstrap con datos de ejemplo: ese proceso lo siembra `procesosDeEjemplo.js` (F36.P2.T2) y el script lo detecta por su slug.                                      |
| `check_sql_comment_backticks.mjs` | 80     | **Detector de backtick dentro de un comentario `--` de SQL.** El SQL vive en plantillas de JavaScript, asi que un backtick **cierra la plantilla**: con suerte lo caza `node --check` apuntando a la linea equivocada; sin suerte el fichero compila y el SQL sale truncado en ejecucion. A techo cero, 200 ficheros. |
| `check_sql_aliases.mjs`          | 188    | **Detector de alias de SQL sin su tabla.** Un `ti.id` cuyo `JOIN` ya no esta es sintaxis perfecta para todos menos para PostgreSQL, que responde `missing FROM-clause entry` **en tiempo de llamada**. A techo cero, **442 consultas en 200 ficheros**. |
| `audit_bindparams.mjs`           | 391    | Cuadra los huecos de cada consulta con sus parámetros, en **los dos dialectos** —`?` del adaptador y `$N` nativo de `pg`—. En verde: **413 llamadas decidibles, 0 desajustes**; las 66 indecidibles (SQL compuesto con `${…}`) las cierra la sonda de `bindParams`, no este gate. |
| `generate_demo_certificates.mjs` | 62     | Reemite a mano los certificados PKCS#12 de prueba (`npm run seed:certs`, `--force`, `--person`). El bootstrap con datos de ejemplo ya los emite; la lógica es `dominios/identidad/services/certificadosDePrueba.js`, que comparten los dos. |

:::caution[npm run check:imports es obligatorio tras mover código]

`node --check` válida **sintaxis, no imports**. Un simbolo movido sin su `import` es sintaxis perfectamente válida, el modulo **carga sin quejarse**, y revienta en tiempo de **llamada**. Así estuvieron rotos tres semanas cuatro `ReferenceError` en producción (`createUnitWithParent`, `getCargoCodeMap`, `getNextStorageVersionForTemplateCode`, `loadTemplateArtifactMetaDocument` — esta última ya retirada con el `meta.yaml`, pero sigue nombrada en el script como caso de prueba histórico).

Comprobar que el backend arranca **no sustituye** a ejecutar este script. Esta en CI.

:::

:::note[No hay migraciones incrementales]

No existe nada tipo Flyway o Knex. El esquema se aplica **entero** en cada arranque desde `backend/database/postgres_schema.sql`, apoyandose en que es idempotente (`CREATE TABLE IF NOT EXISTS`, `CREATE OR REPLACE FUNCTION`, siembras con `ON CONFLICT`).

:::
