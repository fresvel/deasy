---
name: deasy-datos
description: Modelo de datos y de dominio de Deasy — esquemas de PostgreSQL por dominio, mapa de tablas (dominios.json) con sus niveles, artefactos generados (DBML, diagramas, páginas), Azimutt, motor de procesos, emisión y recorrido del vínculo y el entregable. Cárgalo antes de tocar postgres_schema.sql, añadir o mover una tabla, o cambiar procesos, plantillas, tareas o entregables.
---

# Modelo de datos y de dominio de Deasy

Cómo está organizado el modelo y qué puertas lo vigilan. Para montar o refrescar Azimutt con layouts, usa además el skill `azimutt-layouts`.

## Las tablas viven en ocho esquemas de PostgreSQL, uno por dominio

En `public` sólo están las funciones de los disparadores. Una tabla vive en el esquema de su dominio:
`identidad.persons`, `firmas.signature_requests`, `plantillas.ediciones_de_formato`. El `search_path` resuelve
los nombres sin cualificar, así que las consultas no necesitan el prefijo.

| | |
|---|---|
| Si **añades una tabla** | cualifícala con su dominio: `CREATE TABLE IF NOT EXISTS firmas.lo_que_sea (`. Sin el prefijo se crea en `identidad`, el primero del `search_path`. Lo caza la comprobación **A-bis** |
| Si **añades un dominio** | va en tres sitios: el `SET search_path` del esquema, `ESQUEMAS` en `config/postgres.js` y el mapa. Los compara `config/postgres.searchPath.test.js` |

- La lista de esquemas la usan tres pools: el de la aplicación (`config/postgres.js`), el del
  inicializador y el del harness de caracterización (`tests/characterization/lib/db.mjs`). Los dos
  últimos importan `ESQUEMAS`.
- **`postgres_schema.sql` describe la forma y no migra** (contrato `TD7-s`): no tiene `ALTER TABLE`,
  todo es `CREATE TABLE IF NOT EXISTS` con los `CHECK` en línea. Sobre una base que ya existe, un
  `CHECK` nuevo ni se aplica ni falla; un esquema recreado desde cero sí lo aplica. Una base
  anterior a los esquemas se resetea (`scripts/reset-system.sh dev`) o se reubica con
  `scripts/migrar-a-esquemas.sql` antes de arrancar; si no, se crean tablas nuevas y vacías en el
  esquema del dominio y las viejas quedan en `public`, en silencio.
- Cuatro programas quitan el esquema del nombre al leer el fichero: `postprocess-dbml.mjs`,
  `check-doc-modelo.mjs`, `postgres_schema.test.js` y los otros dos tests que lo leen. Comprueban la
  forma de la tabla; dónde vive lo comprueba la puerta.
- El esquema se aplica por nivel y no por dominio, porque ninguna relación sube de nivel y los
  dominios se necesitan mutuamente.

## El documento de identidad

Vive en `documentos_identidad`, con su clase (`documento_nacional` · `pasaporte` ·
`documento_extranjero`) y su país emisor. Cuál es el documento nacional lo decide
`instituciones.pais_id`, que se edita en `/admin`. Se comprueba el dígito verificador de la cédula
ecuatoriana: un número inventado no se puede insertar. El documento no sirve para iniciar sesión.

## El mapa de las tablas — `scripts/docs/dominios.json` es la fuente única

Tres palabras, tres significados, y no se mezclan:

| | |
|---|---|
| **dominio** | de qué trata una tabla. Son **8**; de ahí salen los 8 diagramas y los 8 esquemas, y es donde vive su código |
| **nivel** | de qué depende. **0** (abajo) a **7** (arriba). De aquí sale el orden de lectura y la regla de las claves ajenas |
| **capa** | `routes` / `controllers` / `services` / `datos`, dentro del código de un dominio. Nada más |

Un texto heredado que diga «capa 3» habla de un nivel. No hay un tercer eje de «módulos»; no lo
introduzcas.

Cada tabla aparece una vez, dentro de su dominio, y su valor es su nivel. Dos reglas:

- **Nivel:** una clave ajena sólo apunta a su nivel o a uno inferior.
- **Propiedad:** una tabla la escribe un solo sitio, con dos escritores transversales declarados por
  nombre (el bootstrap y el editor genérico de `/admin`).

```bash
node scripts/docs/check-mapa-tablas.mjs
```

| | Qué caza |
|---|---|
| **0** | `dominios.json` vuelve a decir «tema» o «capa» |
| **A** | una tabla del esquema sin dominio, o en dos |
| **A-bis** | una tabla creada en el esquema de PostgreSQL equivocado |
| **B** | una clave ajena que sube de nivel |
| **C** | una tabla que escriben dos sitios, siendo nueva |
| **D** | un flujo que escribe un dominio que no declaró |
| **E** | una lectura que cruza dominios fuera de `datos/consulta/` |

- La D cuenta los dominios de un flujo por dos vías: las tablas que escribe él mismo y los dominios
  cuyo `datos/` importa. Importar la puerta (`index.js`) de un dominio para leer no cuenta.
- La exención de la C es por fichero, no por carpeta.
- Punto ciego de la C: `services/admin/SqlAdminService.js`, el editor genérico, construye el nombre
  de la tabla. Lo cubren el catálogo de `sqlTables.js` y la A-bis.
- C, D y E ignoran los comentarios (`sinProsa()` en `check-mapa-tablas.mjs`). Si escribes una puerta
  que busca nombres en el código, quítale los comentarios antes de buscar.
- **`_flujos`** son los ficheros que cruzan dominios por diseño, cada uno con los dominios que
  escribe y su motivo. Escriben tablas de dos o tres dominios en una misma transacción, que abre
  quien llama. La lista es cerrada: la D falla si un flujo escribe un dominio que no declaró, y avisa
  si declara uno que ya no escribe o si se quedó con uno solo (entonces se mueve a su dominio).
- Corre en CI en dos sitios: `docs-dbml.yml` (cambios de esquema y de mapa) y `backend-checks` de
  `cd-multienv.yml` (cambios de código).

Al tocar el mapa:

1. **Si añades una tabla, ponla en un dominio con su nivel**:
   `"<dominio>": { "tablas": { "<tabla>": <nivel> } }`. El generador y la puerta fallan a propósito
   si está en ninguno o en dos.
2. **Si la tabla nueva obliga a una clave ajena que sube, no está en el nivel que crees** o la
   relación va al revés.
3. **`_deuda_escritura` lleva el motivo de cada tabla con dos escritores y dice qué la cierra.** Se
   cierra quitando líneas; no añadas una para callar la puerta. La forma de cerrarlas es que el
   escritor de fuera pida por la puerta del dominio dueño en vez de escribir: el escritor sigue
   siendo uno y los demás son llamadores. Antes de inventar un módulo nuevo, mira si el dueño ya
   tiene lo que hace falta. Si mueves código, repasa las rutas que nombra la prosa de esa lista: la
   puerta la usa por nombre de tabla y no avisa de una ruta vencida.

El dominio no da un orden de lectura: hay cuatro parejas de dominios que se apuntan mutuamente
(identidad↔organización, plantillas↔procesos, plantillas↔tareas, firmas↔tareas). Para eso existe el
nivel.

## Modelo de datos — GENERADO, no se escribe

```bash
bash scripts/docs/gen-dbml.sh            # regenera DBML + los diagramas
bash scripts/docs/gen-dbml.sh --check    # y falla si hay deriva (lo que corre en CI)
bash scripts/docs/gen-campos.sh <pila>   # regenera referencia/campos-proceso-documento.md
```

Son artefactos, y editarlos a mano no sirve (`.github/workflows/docs-dbml.yml` detecta la deriva):

| Artefacto | Quién lo escribe |
|---|---|
| `docs/02-dominio-datos/consolidado.dbml`, `dominios/*.dbml`, `docs/public/diagramas/*.svg` | `gen-dbml.sh` |
| `complemento/mapa-con-campos.md`, `modelo/mapa-con-campos.md` y las cifras entre marcas `<!-- gen:… -->` de `referencia/modelo-datos.md` | `scripts/docs/gen-mapa-campos.mjs`, dentro de `gen-dbml.sh` |
| `referencia/campos-proceso-documento.md` | `backend/scripts/docs/gen-campos-md.mjs` (`gen-campos.sh`), vigilada por el trabajo `campos-al-dia` |

- **Si cambias `postgres_schema.sql`, regenera en el mismo commit.**
- `gen-campos.sh` lee la **base viva**, no el fichero del esquema. El orden es `reset` (o
  `test:char:run`) y luego `gen-campos.sh`.
- La agrupación de los mapas con campos sale de los dos mapas escritos a mano
  (`complemento/mapa-completo.md` y `modelo/mapa-completo.md`). Si añades una tabla, dibújala en uno
  de los dos, dentro de su subgrupo, o el generador falla a propósito.
- Lo único que se escribe a mano es `docs/02-dominio-datos/anotaciones.json`: qué significa una
  tabla o una columna. Se inyecta como nota en el DBML, y el generador falla si nombras algo que no
  existe.
- El generador levanta su propio PostgreSQL desechable (no toca ninguna pila) y aplica el esquema
  con `ON_ERROR_STOP=1`: es lo que valida `postgres_schema.sql`.

## Azimutt — el explorador interactivo (perfil `explorer`)

Las credenciales de conexión van aquí porque `CLAUDE.md` no se publica. En el sitio de `docs/` sólo
se nombran las variables. Son las de dev, que viven en `docker/.env.dev`.

```bash
bash scripts/stack.sh c --profile explorer up -d azimutt   # la app -> http://localhost:4900
npx -y azimutt@latest gateway                              # la PASARELA, en el host -> :4177
```

Luego, en Azimutt: «From database connection» y pegar la cadena de la pila que uses:

| Pila | Azimutt | Cadena de conexión |
|---|---|---|
| **A** | `:4700` | `postgresql://deasy:deasy@localhost:5432/deasy` |
| **B** | `:4800` | `postgresql://deasy:deasy@localhost:5532/deasy` |
| **C** | `:4900` | `postgresql://deasy:deasy@localhost:5632/deasy` |
| **D** | `:5000` | `postgresql://deasy:deasy@localhost:5732/deasy` |

1. **Sin la pasarela local no hay conexión viva**, y si no levantas la tuya Azimutt usa la alojada
   de ellos: tu cadena de conexión sale de tu máquina.
2. **La pasarela va en el host.** Se ata a `127.0.0.1` y no hay imagen publicada. Se apaga con Ctrl-C.
3. **`localhost:<puerto publicado>`, no `postgres:5432`**: quien conecta es la pasarela, desde el host.
4. **Importar el `.sql` no sirve**: da una foto y su parser se traga los `CREATE INDEX` y los triggers.
5. **El plan `free` no guarda proyectos.** Por eso el compose fija `ORGANIZATION_DEFAULT_PLAN`.

Son dos contenedores: la app y su propia base, separada de la del proyecto porque `test:char:run`
resetea la de dev. Van tras un perfil y no arrancan por defecto.

Azimutt lee en vivo cuando refrescas la fuente, y un layout guardado no incorpora tablas nuevas
solo. Es para explorar; la documentación son los diagramas generados, y su puerta es la del DBML.

## Process engine (core domain)
Processes are modeled as `processes` + `ediciones_de_proceso` + `process_target_rules` in PostgreSQL. The series → rule → flow model governs assignment: a series names the process, a rule distributes the process scope, and the flow distributes the steps. Templates (Jinja2) linked to a process determine whether it is document-producing.

## Emisión y recorrido de un entregable (D-54) — LEER `/modelo/vinculo/` del sitio
Cada plantilla ligada declara DOS datos en su vínculo, independientes y con el mismo nombre en la
base y en pantalla:
- **`vinculos.emision`** — cuántas veces se entrega: `unica` (una, creada al lanzar) o `multiple`
  (las que la persona quiera, creadas a mano). Por defecto `unica`.
- **`vinculos.recorrido`** — quién traza la entrega y la firma: `fijo` (quien configura, en la
  plantilla) o `libre` (quien envía, cada vez). Por defecto `fijo`.

Con el ciclo del proceso valen **cinco** combinaciones (D-59): S·C·F, R·C·F, R·P·F, R·P·L y
S·P·L (emisión S única / R múltiple · ciclo C periódico / P permanente · recorrido F fijo / L libre).
Lo periódico va por recorrido fijo, y la emisión única en lo permanente es la **puerta para
encargar**: libre y sin plantilla (`vinculos.edicion_id` NULL sólo ahí, CHECK
`ck_vinculos_sin_plantilla_solo_la_puerta`). La regla vive en la función `combinacion_prohibida`, que
usan `trg_combinacion_del_vinculo` y `trg_ciclo_del_proceso`, con `restrict_violation` y su frase.
`trg_emision_unica_solo_periodico` ya no existe. En el harness, el campo de pruebas de la emisión
única es el proceso periódico de pruebas (`FIXTURE.periodicProcessId`).

**Permanente o periódico lo declara el proceso** (`processes.ciclo`, D-58, frente 39), sin valor
por defecto y fijo desde su primer lanzamiento. Lo permanente **no tiene periodo**: ni tipo de
periodo en sus versiones (`trg_periodos_solo_periodico`) ni `term_id` en sus tareas y corridas
(`trg_*_periodo_segun_ciclo`); se lanza sin periodo y sus tareas empiezan el día del lanzamiento.
No existe el tipo `PERM` ni el periodo «Permanente». Una lectura que una `tasks` con `terms` va con
`LEFT JOIN`, o pierde las tareas permanentes sin error.

Hasta el 2026-12-08 era una columna de tres valores (`item_mode`:
single = unica + fijo, replicated = multiple + fijo, routed = multiple + libre), que ya no existe;
`docs/arquitecturas/modelo-emision-entregables.md` cuenta esa historia. Quien decide si se crea el
entregable al lanzar o si admite otra entrega mira sólo `emision`; quien decide obligación o encargo,
quien exige el flujo al enviar y quien exige paso de entrega al publicar miran sólo `recorrido`.

El editor de flujo en runtime es `useFlowBuilder.js` + `GeneralTaskModal.vue`, materializado por
`materializeRuntimeFlowForTaskItem`. El recorrido libre no traza flujo en la plantilla.

El **«Proceso por defecto»** es, desde F40.P6.T2 (D-59), la **puerta para encargar**: un vínculo sin
plantilla, de emisión única y recorrido libre (S·P·L). Cada puesto tiene un entregable de puerta,
creado la primera vez que hace falta (`services/admin/generation/puerta.js`), del que cuelgan los
encargos que no salen de una tarea propia. La puerta no se entrega: no lleva documento ni sale en
panel, bandejas o panel del jefe; la vista `plantilla_del_entregable` la marca con `es_puerta`, y
toda consulta nueva que liste entregables tiene que excluirla. No es «memorandums». «Documento
libre» se retiró el 2026-12-10. Un encargo es un entregable con padre (`source_task_item_id`) que vive en la
tarea de su padre: encargar no crea tareas (F40.P6.T3). Sin padre, cuelga de la puerta del puesto
desde el que se encarga (`origen_position_id`; por defecto, el principal).

- **Resolutores de paso:** `plantillas.participantes_declarados.resolver_type` admite cuatro, y es
  el mismo para entrega y firma: `task_assignee` («Responsable del entregable»), `cargo_in_scope`
  («Por cargo»), `ancestor_unit_head` (la jefatura N niveles arriba, D-19; sólo institucional) y
  `specific_person` (sólo plantilla personal y recorrido al encargar). Las tablas
  `fill_flow_steps`/`signature_flow_steps` y su JSONB `signers` ya no existen: los pasos y
  participantes son filas con `CHECK`, así que `document_owner`, `position` y `manual_pick` no
  pueden llegar y no tienen `case` (F25.P9.T27).
- **Ámbitos:** dos columnas con el mismo nombre y valores distintos. En `lineas.unit_scope_type`
  (a quién reparte el proceso): `all_units`, `unit_type` y `unit_exact`. En
  `participantes_declarados.unit_scope_type` (dónde se busca el cargo): `unit_exact`,
  `context_exact` (la unidad del documento), `unit_type` y `all_units`; admite NULL y sólo
  significa algo con `cargo_in_scope`. `unit_subtree` no existe en ninguna de las dos.
- **La unidad de partida** de un recorrido —desde dónde se resuelven `context_exact` y
  `ancestor_unit_head`— es `COALESCE(ti.target_unit_id, up_item.unit_id, t.scope_unit_id)`, escrita
  una vez en `services/documents/unidadDePartida.js` para entrega y firma (F25.P9.T11).
- Criterio: lo que la web no autora, no existe.

## El entregable: qué se debe, quién lo debe, qué se produjo

| Pregunta | Dónde vive |
|---|---|
| **Qué se debe** | `task_items`. Su identidad es *(tarea, plantilla, puesto que lo produce)* |
| **Quién lo debe** | `task_item_tenures` — una fila por turno, con quién, en calidad de qué puesto, desde y hasta cuándo |
| **Qué se produjo** | `document_versions` (la ronda: llenar → firmar) + `document_version_uploads` (cada corrección del archivo, con su autor) |

No existen `task_assignments`, `task_item_handovers` ni `documents`.

1. **`task_items.assigned_person_id` es una caché.** Su único escritor es el trigger
   `trg_task_item_tenures_sync`, y en el editor genérico es de sólo lectura. Para mover el
   responsable está el traspaso, no un `UPDATE`.
2. **`responsible_position_id` es obligatorio.** Es el ancla (el puesto, no la persona) y el punto
   por el que enganchan los cuatro caminos de relevo. Si el lanzamiento no encuentra a nadie, no
   crea el entregable.
3. **El relevo automático llega hasta antes de la fase de firma.** Esa lista de estados está
   duplicada en JavaScript (`DOCUMENT_RELAYABLE_STATUSES`) y en el SQL de los triggers. La vigila
   `DocumentStateService.test.js`, que lee el fichero del esquema y compara.
4. **Las solicitudes pendientes siguen al responsable**, pero sólo las resueltas por
   `task_assignee`. La regla es alinear al vigente: un relevo pasa por un estado intermedio sin
   persona.
5. **El «Para:» no existe.** El destinatario se deriva del flujo de firma. Un envío sin flujo se
   rechaza.
6. **La edición, la emisión y el recorrido de un entregable se leen de la vista `plantilla_del_entregable`.** Un
   entregable llega a su plantilla por `vinculo_id` (institucional) o por `edicion_id` (personal),
   nunca por los dos. Un `JOIN vinculos … = ti.vinculo_id` deja fuera, sin error, al de plantilla
   personal; lo vigila una prueba de `postgres_schema.test.js`. El **encargo sólo con instrucciones**
   no apunta a ninguna plantilla (D-50): las dos columnas van vacías, y la base lo admite sólo si la
   fila es `persona` y lleva `instructions`. En la vista sale con `edicion_id` NULL, emisión
   `multiple` y recorrido `libre`: un `INNER JOIN ediciones_de_formato` lo deja fuera, sin error.

El diseño y las decisiones, en
`docs/planes/plan_data/asignacion-y-relevo.md`.

## Una tabla que se apunta a sí misma no cierra un círculo

Lo impone la base, no un servicio (frente 26, decisiones D-01, D-10 y D-11). No escribas un guardia
de ciclo en el código: hubo dos y se retiraron, porque sólo veían las vías que pasaban por ellos.

| Si añades | Lleva |
|---|---|
| Una **tabla de aristas** (padre e hijo, dos claves ajenas a la misma tabla) | `CHECK` de que padre e hijo son distintos, y un disparador con `rechazar_ciclo_de_aristas(...)`, como `unit_relations` y `process_relations` |
| Una **columna de linaje que escribe el programa** («de qué fila viene ésta») | `CHECK (id IS DISTINCT FROM columna)` y un disparador con `rechazar_cambio_de_linaje('columna')`: no cambia una vez escrita, y con eso no hay círculo posible. En `sqlTables.js`, `readOnly` |
| Una **columna de linaje que escribe una persona** y tiene que poder corregir | el `CHECK`, y un disparador con `rechazar_circulo_de_linaje('columna', 'columna_del_nombre')`, como `lineas.linea_anterior_id` |

- Bloquear las filas leídas (`FOR UPDATE`) no protege una tabla de aristas de dos escrituras a la
  vez: la arista de la otra sesión aún no existe. Las dos funciones que recorren toman un candado
  por tabla (`pg_advisory_xact_lock`).
- Qué tipos de relación del organigrama se miran juntos lo dice `relation_unit_types.grafo`, no una
  lista de códigos en la función.
- Un recorrido `WITH RECURSIVE` nuevo se escribe con `UNION`, no con `UNION ALL`: con `UNION`
  termina aunque los datos tuvieran un ciclo. Si arrastra un contador o un nivel, `UNION` ya no
  deduplica y hace falta la cláusula `CYCLE`.
- La prueba va contra la base: `backend/tests/characterization/flows/grafos_sin_ciclo.test.mjs`.

## Antes de entregar

| Si hiciste esto | Tiene que pasar |
|---|---|
| Cambiaste `postgres_schema.sql` | `bash scripts/docs/gen-dbml.sh` en el mismo commit, y `--check` en verde |
| Añadiste o moviste una tabla | `node scripts/docs/check-mapa-tablas.mjs` |
| Cambiaste columnas de proceso o documento | `reset` o `test:char:run`, y luego `bash scripts/docs/gen-campos.sh <pila>` |
| Cambiaste el modelo | Las páginas del sitio en el mismo commit (skill `deasy-docs`) |
