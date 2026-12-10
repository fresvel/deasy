---
title: "El disparo: cuando la declaración se convierte en trabajo"
description: "El instante en que una configuración se cruza con un periodo, aplica sus reglas de reparto y materializa corridas, tareas y entregables con nombre y apellido."
sidebar:
  label: "7 · El disparo"
  order: 7
---

Hasta aquí no ha pasado nada: todo lo anterior son reglas esperando. El disparo es el instante en que
el sistema toma una configuración activa, la cruza con un periodo, aplica sus reglas de reparto y
**materializa trabajo con nombre y apellido**. Un proceso **permanente** se dispara sin periodo
(D-58): su corrida y sus tareas tienen `term_id` vacío, y sus tareas empiezan el día del lanzamiento
y no tienen fin. Lanzar un periódico sin periodo, o un permanente con uno, se rechaza.

Produce tres cosas encadenadas:

- Una **corrida** (`process_runs`) — el acto de lanzamiento. Guarda quién lo lanzó
  (`created_by_user_id`, hacia `persons`), si fue automático o a mano (`run_mode`), por qué
  (`reason`) y si viene de relanzar otra corrida anterior (`source_run_id`).
- Una **tarea** (`tasks`) por cada unidad alcanzada — «esta configuración, en este periodo, para esta
  unidad». La tarea es el sobre; todavía no es el documento.
- Un **entregable concreto** (`task_items`) por cada vínculo de emisión `unica` y por cada puesto que
  deba producirlo.

## La idempotencia, que es lo que evita duplicar el trabajo de media universidad

El disparo es idempotente en los tres niveles, y cada uno lo consigue de una manera distinta:

| Nivel | Qué lo protege | Dónde |
|---|---|---|
| Corrida | se reutiliza la corrida `active` de (configuración, periodo) si ya existe | `ensureProcessRun()`, en código |
| Tarea | índice único parcial `uq_tasks_definition_term_scope (edicion_de_proceso_id, term_id, normalized_scope_unit_id)`, sobre las tareas con corrida | en la base |
| Entregable | índice único `uq_task_items_defined_target (task_id, vinculo_de_lanzamiento, responsible_position_key)` | en la base |

`normalized_scope_unit_id` es una columna **generada** (`COALESCE(scope_unit_id, 0)`) que existe solo
para que ese índice funcione. Hoy es casi redundante: `scope_unit_id` pasó a `NOT NULL` el
2026-08-23, porque sus escritores la rellenan siempre. Desde D-59 (F40.P6.T3) el único es el
lanzamiento: el encargo libre ya no crea tarea, cuelga de la puerta del puesto.

El índice sólo cuenta las tareas **con corrida** (`WHERE process_run_id IS NOT NULL`), que son las
que crea un lanzamiento. Las tareas sin corrida eran las del encargo libre hasta D-59, cuando dejó de
crearlas; el índice conserva la condición. Un permanente lanzado no tiene periodo, y el índice compara el periodo vacío como igual
(`NULLS NOT DISTINCT`): lanzarlo dos veces sigue sin duplicar tareas. Por lo mismo, un lanzamiento del Proceso por
defecto no adopta esas tareas: busca las existentes entre las que tienen corrida.

:::note[Relanzar no repite: crea una corrida nueva]

Cuando el lanzamiento se pide con relanzamiento y ya hay una corrida activa para esa configuración y
ese periodo, pasan tres cosas en orden: la corrida vieja se marca `completed`, se abre una nueva con
`source_run_id` apuntando a la anterior, y **las tareas existentes se repuntan a la corrida nueva**
(`UPDATE tasks SET process_run_id = …`). Es decir, se conserva el trabajo y se distingue la segunda
vuelta de la primera; no se duplican tareas.

`source_run_id` **se escribe al abrir la corrida y no cambia**: la base rechaza cualquier `UPDATE`
que lo toque, también desde `/admin`, donde se ve en sólo lectura. Una corrida tampoco puede venir
de sí misma. Con las dos cosas, la cadena de relanzamientos no puede cerrarse en círculo.

:::

## Sin puestos no hay entregable

Si las reglas de alcance no encuentran ningún puesto para una configuración, el lanzamiento devuelve
`no_assignees` y **no crea nada**. Es un cambio de comportamiento del 2026-08-23: antes existía un
respaldo (`ensureTaskItemsForTask`) que creaba el entregable igual, sin puesto responsable, de modo
que nacía sin nadie que respondiera de él —y en la misma respuesta el lanzamiento ya declaraba
`has_assignees: false`—. Ese respaldo se retiró, y con él `task_items.responsible_position_id` pudo
pasar a `NOT NULL`.

El aviso sigue saliendo igual, y es el que hay que atender: si un proceso no encuentra a quién
dirigirse, lo que falta es una regla de alcance o un puesto ocupado, no un entregable huérfano.

## Lo que `tasks` dejó de guardar

Tres columnas murieron el 2026-08-23 y conviene saberlo porque aparecen en documentación antigua:

- `created_by_user_id` — estaba vacía en 12 de 13 tareas: el lanzamiento automático no la rellenaba,
  y quien lanza una corrida ya consta en `process_runs`. En el encargo el dato vive más fino, en
  `task_items.created_by_person_id`.
- `responsible_position_id` — no era un responsable: el lanzamiento la ponía como el puesto de menor
  `slot_no` de la unidad, determinista pero arbitrario, y sus lecturas se unían con `unit_positions`
  solo **para sacar la unidad**, que ya estaba al lado en `scope_unit_id`. El responsable de verdad
  vive en `task_items.responsible_position_id`, uno por entregable.
- `comments_thread_ref` — fósil sin lecturas ni escrituras; los comentarios viven en
  `document_workflow_observations`.

:::caution[`tasks.status` existe, pero no avanza]

Es `VARCHAR(30) NOT NULL DEFAULT 'pendiente'` y **no tiene catálogo declarado en la base**: ningún
`CHECK` la cubre. Su escritor —el lanzamiento; hasta D-59 también el encargo libre— la inserta literalmente como
`'pendiente'`, y **no hay un solo `UPDATE` en el backend que la mueva**. Lo que de verdad avanza es
el estado del documento, en `task_items.document_status`.

Es exactamente el mismo diagnóstico que retiró `task_items.status`. Si vas a apoyarte en el estado de
algo, apóyate en el del documento.

:::

```mermaid
erDiagram
  ediciones_de_proceso ||--o{ process_runs : "se lanza en"
  terms ||--o{ process_runs : "para este periodo"
  persons ||--o{ process_runs : "lanzada por"
  process_runs ||--o{ process_runs : "relanzamiento de"
  process_runs ||--o{ tasks : "produce"
  ediciones_de_proceso ||--o{ tasks : "segun estas reglas"
  terms ||--o{ tasks : "en este periodo"
  units ||--o{ tasks : "para esta unidad"
  tasks ||--o{ task_items : "contiene"

  process_runs {
    int id PK "LA CORRIDA"
    int edicion_de_proceso_id FK
    int term_id FK "nullable"
    text run_mode "automatic, manual"
    int source_run_id FK "si es relanzamiento"
    int created_by_user_id FK "hacia persons"
    varchar reason "por que se relanzo"
    text status "pending, active, completed, cancelled"
    timestamp created_at
    timestamp updated_at
  }
  tasks {
    int id PK "LA TAREA"
    int edicion_de_proceso_id FK
    int process_run_id FK
    int term_id FK "vacio si el proceso es permanente"
    int scope_unit_id FK "unidad destino, NOT NULL"
    int normalized_scope_unit_id "generada, sostiene el indice unico"
    text description
    date start_date
    date end_date
    varchar status "sin catalogo y sin escritor que la mueva"
    timestamp created_at
  }
```
