---
title: "El motor de procesos: línea, regla y flujo"
description: "La línea nombra la obligación, la regla reparte el alcance y el flujo reparte los pasos. Tabla por tabla."
sidebar:
  order: 1
---
Esta es **la parte central del dominio** y la que mas cuesta al principio. La frase mnemotecnica del proyecto:

*la **línea** nombra la obligación, la **regla** la reparte, el **flujo** reparte los pasos.*

```mermaid
%% diagrama 08 — el motor de procesos, de la definicion al documento entregado y firmado
flowchart TD
    PROC["processes<br/>#quot;Informe de Gestion Docente#quot; (solo un nombre)"]
    PDV["ediciones_de_proceso<br/>LA CONFIGURACION (draft / active / retired)"]
    LIN["lineas<br/>LA OBLIGACION: de quien (cargo o jefatura) y donde (alcance)"]
    PDPT["periodos_de_edicion<br/>en que tipos de periodo corre"]
    PDT["vinculos<br/>que documentos produce (+ emision y recorrido)"]
    RUNS["process_runs<br/>EL LANZAMIENTO en un periodo concreto"]
    TSK["tasks<br/>una por (definicion x periodo x unidad)"]
    ITM["task_items<br/>LOS ENTREGABLES concretos (que se debe)"]
    TEN["task_item_tenures<br/>QUIEN lo debe: un turno por relevo"]
    DVER["document_versions<br/>LA RONDA (llenar + firmar)"]
    DVU["document_version_uploads<br/>cada CORRECCION, con su autor"]
    FILL["recorridos / turnos<br/>(accion = entrega)"]
    SIG["recorridos / turnos<br/>(accion = firma)"]

    PROC --> PDV
    PROC --> LIN
    PDV -->|"linea_id"| LIN
    PDV --> PDPT
    PDV --> PDT
    PDV --> RUNS
    RUNS --> TSK
    TSK --> ITM
    ITM --> TEN
    ITM --> DVER
    DVER --> DVU
    DVER --> FILL
    DVER --> SIG
```

## Tabla por tabla

### `processes`.

Identidad —`name` y `slug` único— y nada más. De qué proceso cuelga dejó de ser una columna el 2026-11-23: vive en `process_relations`, con fechas. Su **vigencia** vive aparte, en `process_vigencias`, con una fila por cada vez que ha regido; de ahí se lee si está en borrador, programado, vigente o suprimido (antes era una bandera `is_active`; ver [el proceso](/modelo/proceso/#un-proceso-no-está-activo-tiene-vidas)). **Sin comportamiento.** Se hizo `DROP` de `unit_id`, `program_id`, `person_id` y `term_id` por vestigiales.

### `lineas` — la línea.

Desde el **2026-10-11**, y desde el **2026-10-14** el **único** sitio donde un proceso se relaciona con sus configuraciones: `ediciones_de_proceso.process_id` era una copia de esta columna y se retiró (`P22`), así que el camino es proceso → obligación → norma. La **obligación** de un proceso con los dos ejes juntos: `cargo_id` (el quién, `NULL` = cualquier cargo) y el alcance (el dónde), que usa **los mismos nombres que `process_target_rules`** porque es el mismo concepto: `unit_scope_type` con `all_units`, `unit_type` o `unit_exact`, más `unit_type_id` / `unit_id`. Desde el **2026-10-14** es el **único** sitio donde se declara: la regla de reparto llevaba una copia de las cuatro columnas y las perdió. El alcance se **nombra**, no se deduce de columnas vacías. Lleva `nombre` propio, vigencia (`effective_from`/`effective_to`) y `linea_anterior_id`, el linaje que declara si una obligación cambió de manos — y **suceder a una línea obliga a haberla retirado**, impuesto por un disparador. Su identidad es `(process_id, cargo_id, unit_scope_type, unit_type_id, unit_id)` con `NULLS NOT DISTINCT`, porque «cualquier cargo» y «todas las unidades» son `NULL` y tienen que colisionar entre sí. A diferencia del `code` de la serie, que era **único global**, el nombre es único **por proceso**: la serie era un catálogo compartido, la línea es de su proceso. Lo que la pantalla necesita saber del proceso de una versión se **lee** de su línea y no se guarda: la fila que sirve `GET /admin/sql/ediciones_de_proceso` trae derivados el identificador de su proceso, el nombre de su línea y, desde el 2026-12-09, el nombre de su proceso (que el modal «Activar configuración» enseñaba como un número).

Sustituyó a `process_definition_series` el **2026-10-11**. Aquella admitía un eje **o** el otro —`source_type` con `unit_type`, `cargo` o `default`— y derivaba su nombre de `slugify(cargo.name)`; como los cargos del catálogo son genéricos, el eje que no cabía había que escribirlo en la regla de reparto, y la variación quedaba partida en dos tablas. Con ella se fueron **seis mecanismos**, todos ellos para sostener una identidad derivada, incluidas **dos cascadas no transaccionales** que se disparaban al renombrar un cargo o un tipo de unidad.

### `ediciones_de_proceso` — la configuración.

Tiene `status` (`draft`, `active`, `retired`) y vigencia (`effective_from` / `effective_to`). **No tiene nombre propio**: desde el **2026-10-14** se deriva al leerlo con `nombre_configuracion(lineas.nombre, version)` —una función del esquema, para que el formato viva en un solo sitio y no en las diecisiete consultas que lo leen—. Era una columna `name` copiada de `lineas.nombre`, y la copia fallaba por los dos lados: no distinguía dos versiones de la misma línea (las dos se llamaban igual) y se quedaba atrás al renombrar la línea, porque la única rutina que la resincronizaba se disparaba al renombrar el **proceso**. Tres sitios la reparaban y ninguno cubría ese caso. Dos mecanismos de integridad:

- Una **columna generada** `active_series_flag` mas un índice UNIQUE sobre `(linea_id, active_series_flag)` garantiza **a nivel de base de datos** que solo hay una versión activa por línea. Hasta el 2026-10-11 ese índice iba sobre `(process_id, <la etiqueta de la variación>, active_series_flag)`, o sea sobre una copia del código de la serie; hoy va sobre la línea, que es el dato.

- Un **trigger** (`trg_ediciones_de_proceso_before_update`) impide activarla si no tiene al menos un tipo de periodo activo, lanzando una excepción con mensaje en espanol. Exigía **dos** cosas: hasta el 2026-10-12 que la regla de reparto estuviera *activa* —y la regla dejó de tener interruptor—, y hasta el 2026-10-15 que **existiera** una regla. Esa segunda se fue con la tabla, y vale la pena saber qué garantizaba: contaba **filas**, no destinatarios.

:::tip[Reglas de negocio dentro de la base de datos]

Es poco habitual y merece la pena entender el porque: si la regla “no se puede activar sin un tipo de periodo” viviera solo en el código, cualquier script, migración o consulta manual podría saltarsela. Al ponerla en un trigger, **es imposible dejar la base de datos en un estado inválido**, venga la escritura de donde venga.

:::

### El reparto ya no es una tabla.

**`process_target_rules` se retiró el 2026-10-15**, y su final fue un vaciado de diez días. Llevaba `unit_scope_type`, `unit_id`, `unit_type_id` y `cargo_id` —**copia de su línea**, sostenida por un guardia que comprobaba que coincidieran—, una `priority` que sólo aparecía en un `ORDER BY`, `is_active` y dos fechas propias, y un `position_id` que nombraba **una plaza saltándose la obligación**. Cuando todo eso se fue quedaba **una columna con dos valores**, y los dos decían «quién» — que es lo que la línea ya declara.

Hoy `recipient_policy` es una columna de **`lineas`**, al lado del cargo con el que puede contradecirse, y la base impone que la jefatura no lleve cargo (`ck_lineas_jefatura_sin_cargo`). Dice lo que un cargo **no puede**: «el que manda aquí, sea quien sea», porque el cargo de la jefatura varía por tipo de unidad. Y con la tabla se fue la pierna de la activación que contaba reglas: contaba **filas**, no destinatarios. Está contado en [el reparto](/modelo/reparto/).

### `vinculos` — el paquete de entregables.

Vincula configuración con plantilla: `edicion_de_proceso_id` + `edicion_id`, mas `sort_order` y, sobre todo, `emision` y `recorrido`. Desde el 2026-10-04 es además la **única** fuente de «qué edición de plantilla se usa»: `task_items` guardaba una copia de `edicion_id` y se retiró. `edicion_id` va vacía sólo en la puerta para encargar (emisión única, recorrido libre, proceso permanente; D-59), y con el ciclo del proceso valen cinco combinaciones: [El vínculo](/modelo/vinculo/#las-cinco-combinaciones).

### `process_runs` — la corrida.

`run_mode` (`automatic` o `manual`), `source_run_id` autorreferencial para relanzamientos, `created_by_user_id`, `reason` y `status`. Relanzar es **una corrida nueva**, no sobrescribir la anterior.

### `task_items` — el entregable concreto.

Su identidad son **tres** cosas: la tarea, la edicion de plantilla y **el puesto que lo produce**
(`responsible_position_id`, obligatorio). Si al lanzar no hay a quien dirigirse, **el entregable no se
crea** — antes nacia huerfano. `assigned_person_id` es una **cache** que escribe un trigger a partir
de las tenencias: no se edita a mano.

### `task_item_tenures` — quien lo debe, turno a turno.

Una fila por relevo, con quien, en calidad de que puesto, desde y hasta cuando. **Un solo turno
abierto por entregable**, garantizado por un indice unico parcial. Su `opened_by` guarda la causa
(`original`, `occupancy_start`, `occupancy_end`, `position_deactivated`, `manual`) y su
`work_started` sella si el documento **ya llevaba trabajo** al abrirse el turno — que es lo que
distingue «releve algo intacto» de «releve algo a medias».

Sustituyo a `task_assignments` y `task_item_handovers`, retiradas el 2026-08-23: una era una foto del
reparto que ningun relevo refrescaba y la otra los mismos hechos como eventos sueltos.

### `document_versions` y `document_version_uploads` — la ronda y sus correcciones.

`document_versions.version` es la **ronda** (un intento completo de llenar y firmar), y cada subida
del archivo dentro de esa ronda es una fila de `document_version_uploads` con su **autor**. La
etiqueta legible (`version_label`) la calcula la base. Antes «version» significaba las dos cosas a la
vez y no se sabia quien habia producido el documento — solo quien habia adjuntado las evidencias.

### `tasks`.

Con un UNIQUE sobre `(edicion_de_proceso_id, term_id, normalized_scope_unit_id)` — donde la última es una columna generada `COALESCE(scope_unit_id, 0)` — que garantiza **idempotencia del lanzamiento**: lanzar dos veces no duplica tareas. El índice es **parcial** (`WHERE process_run_id IS NOT NULL`): sólo cuenta las tareas que tienen corrida, que son las lanzadas. El encargo libre no nace de una corrida y no tiene periodo (D-52, D-58), así que en una misma unidad caben tantos como se encarguen. Un permanente lanzado tampoco tiene periodo; el índice lleva `NULLS NOT DISTINCT` para que el periodo vacío cuente como igual y relanzarlo no duplique.
