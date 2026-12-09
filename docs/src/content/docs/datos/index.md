---
title: "El modelo de datos: vocabulario"
description: "Los términos del dominio que hay que tener claros antes de mirar una sola tabla."
sidebar:
  order: 0
---
**90 tablas** y una vista, en un único fichero: `backend/database/postgres_schema.sql` (**2 566 líneas**).

:::caution[El esquema describe la forma; no migra]

El fichero declara **cada columna una sola vez**, dentro de su `CREATE TABLE`. El arranque lo reaplica entero, pero `CREATE TABLE IF NOT EXISTS` no toca una tabla que ya existe: **una base con forma vieja no se pone al día sola, se recrea** (`node scripts/reset.mjs db`).

No hay `ALTER TABLE` evolutivo, y es deliberado desde el 2026-08-24. Antes los había —20 operaciones idempotentes repartidas entre las tablas— y el precio fue que la misma columna acabara declarada **dos veces y en contradicción**. Mientras no exista una base declarada como validada, recrear sale más barato que mantener dos versiones de la verdad.

:::

## Vocabulario del dominio

| **Termino**          | **Que es en Deasy**                                                                                                                                       | **Donde vive**                             |
|:---------------------|:----------------------------------------------------------------------------------------------------------------------------------------------------------|:-------------------------------------------|
| **Proceso**          | El tramite institucional en abstracto (“Informe de Gestion Docente”). Es solo un nombre y una jerarquía; el comportamiento esta en sus *configuraciones*. | `processes`                                |
| **Configuración**    | La versión vigente del proceso: a quien alcanza, en que periodos corre, que entregables produce. Se activa y se retira.                                   | `ediciones_de_proceso`              |
| **Línea**            | La **obligación**: qué documento, **de quién** (un cargo, o cualquiera) y **dónde** (todas las unidades, un tipo de unidad, o una concreta). Los dos ejes juntos, con nombre propio, vigencia y linaje.          | `lineas`                                   |
| **Corrida (run)**    | El acto de *lanzar* la configuración en un periodo. Genera las tareas.                                                                                    | `process_runs`                             |
| **Tarea**            | La instancia del proceso para un ámbito concreto (una unidad, un periodo). Es el contenedor.                                                              | `tasks`                                    |
| **Entregable**       | Cada documento concreto a producir dentro de la tarea, con responsable, vencimiento y estado.                                                             | `task_items`                               |
| **Plantilla**        | El *molde* del documento: los archivos ofimáticos que sube quien configura (Word, Excel, PowerPoint o PDF), versionados y guardados en el almacén. **Son tres tablas, no una**: ver abajo. | `formatos` + `ediciones_de_formato` + `vinculos` |
| **Recorrido**        | Cadena de pasos “quien llena, quien aprueba y quien firma”, con su ejecucion. **Uno para los dos lados**, con una columna `accion`.                        | `pasos_declarados` + `participantes_declarados` + `recorridos` + `turnos` |
| **Firma**            | Firma electronica PAdES sobre el PDF, con certificado `.p12` del firmante.                                                                                | `document_signatures` + `signature_statuses` |
| **Dossier**          | El **expediente o CV personal** (titulos, experiencia, publicaciones). *No* es el expediente de un proceso.                                               | `dossiers` + `dossier_items`               |

### Los cuatro eslabones de “entregable”, que son cuatro cosas distintas

Esta era **la confusion que mas tiempo costaba en este repositorio**: cuatro tablas distintas se
llamaban «plantilla» o «entregable» segun quien hablara. Desde el **2026-10-08** cada eslabon se llama
como lo que es, y esta tabla es el mapa — incluido **el nombre viejo**, porque la prosa anterior a esa
fecha lo usa.

| **Tabla** | **Que es** | **Se llamaba** |
|:---|:---|:---|
| `formatos` | El entregable como **tipo**: su identidad institucional y su codigo. *No es un archivo*, y desde el 2026-10-04 tampoco lleva escrito a que linea de proceso sirve: eso lo dice su vinculo. La plantilla personal, que no tiene vinculo, lleva en su fila su dueño y su proceso. | `deliverables` |
| `ediciones_de_formato` | Una **edicion** de ese tipo, con sus ficheros en el almacén y su ciclo de vida (`draft` / `published` / `retired`). | `template_artifacts`, que el codigo abreviaba `artifact` |
| `vinculos` | El **vinculo** entre una configuracion de proceso y una edicion. **Aqui viven `emision` y `recorrido`**: por eso la misma edicion puede emitirse de maneras distintas segun a que proceso este enlazada. | `process_definition_templates` |
| `task_items` | La **instancia con dueno**: lo que una persona concreta tiene que entregar. Es la tarjeta que el usuario ve en su Home. | — |

⚠️ **Por que `formatos` y no `documentos_tipo`.** `tipo` ya significa la clase de un documento de
identidad (`documentos_identidad.tipo`, con su `CHECK`). `formatos` se descarto al principio porque
la columna de los ficheros de una edicion se llamaba «formatos disponibles» y «formato» habria
significado pdf/docx; desde D-20 (frente 38) esa columna es `ediciones_de_formato.archivos`, y el nombre quedo
libre. Un nombre que colisiona con otro que ya existe no resuelve una confusion: la mueve.

Y un quinto eslabon al lado de la edicion, el **generador** (`generadores_de_documento`): **quien
produce el PDF**. Lo declara `ediciones_de_formato.generador_id`, que queda vacio en una plantilla: el
generador es un servicio, lo registra y lo asigna el administrador, y el catalogo nace vacio. Se
llamaba `template_seed` y era *el* mecanismo —un paquete LaTeX que se copiaba al crear cada
plantilla—; desde el 2026-12-03 el sistema no sube ni copia ese paquete. La cadena completa, de
molde a documento firmado:

`formatos` → `ediciones_de_formato` (← `generador`) → `vinculos` → `task_items` → `document_versions` → `document_version_uploads`

Un entregable de plantilla **personal** se salta el vínculo: va de `ediciones_de_formato` a `task_items`
directamente, porque una plantilla personal no se exige al lanzar.

:::caution[Y “documento” tampoco es lo que parece]

**La tabla `documents` ya no existe.** Se retiró el **2026-08-23**: era una cáscara 1:1 sobre
`task_items` **sin ni una columna propia**, y `postgres_schema.sql` le deja epitafio en el sitio
donde estaba. Lo que se produce cuelga hoy **directamente del entregable**, en dos niveles:

| Nivel | Tabla | Qué es |
|---|---|---|
| **Ronda** | `document_versions` | Un intento completo del ciclo llenar → firmar. Lleva `working_file_path` (el que se está trabajando) y `final_file_path` (el firmado) |
| **Corrección** | `document_version_uploads` | Cada vez que se sube el archivo dentro de la misma ronda, **con su autor** |

`document_versions.task_item_id` es la clave: la ronda cuelga del entregable, no de un documento
intermedio.

⚠️ **Y con la tabla se cayó la frase que había aquí.** Decía que «"tiene documento" significa *se
lanzó el proceso*, no *alguien empezó a trabajar*», y que eso dejó **tres** relevos automáticos sin
ejecutarse. Hoy los caminos de relevo son **cuatro**, y la señal de trabajo empezado sigue siendo
`task_items.user_started_at`. El detalle, en
[Quién lo debe](/modelo/tenencias-y-relevo/) y en [El documento](/modelo/documento/).

:::
