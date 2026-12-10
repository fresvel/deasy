---
title: "El entregable concreto: la unidad de trabajo real"
description: "La tabla central del sistema: qué documento se debe, con identidad de tarea, plantilla y puesto que lo produce, y las columnas generadas que sostienen su idempotencia."
sidebar:
  label: "8 · El entregable concreto"
  order: 8
---

Esta es la tabla central del sistema (`task_items`), y también la que más cambió en agosto de 2026.
Un **entregable concreto** responde a la pregunta *«qué documento se debe»*, y su identidad son tres
cosas juntas: **qué tarea, qué plantilla, y qué puesto lo produce**. A la plantilla llega por un
vínculo si es de la institución, o directamente si es personal: está contado en
[cómo llega a su plantilla](#cómo-llega-un-entregable-a-su-plantilla).

Esa tercera pata —el puesto responsable— es obligatoria (`responsible_position_id INT NOT NULL`) y es
el ancla de todo lo demás. Es lo durable: un puesto sobrevive a quien lo ocupa, y es el punto por el
que enganchan los cuatro caminos de relevo. **No puede haber un entregable sin puesto responsable**;
si al disparar el proceso no hay a quién dirigirse, el entregable sencillamente no se crea.

:::note[El «Para:» no existe]

`target_position_id` y `target_person_id` vivieron aquí hasta el 2026-08-23. Eran el destinatario —a
quién iba **dirigido** el documento— y no hay que confundirlos con quien lo **produce**: son receptor
y emisor, no dos nombres del mismo dato.

Se retiraron porque el destinatario es derivable: quien firma al final es a quien va dirigido, y un
envío **exige** su flujo, así que ese dato siempre está. Guardarlo aparte era mantener a mano un
resumen del flujo que además podía mentir: el cliente lo calculaba como «el primer firmante», así que
con dos pasos nombraba al aprobador intermedio.

:::

## De dónde puede venir un entregable

Un entregable nace de una de dos formas, y lo dice `origen`, que tiene `CHECK` con dos valores:

- **`lanzamiento`** — lo creó el disparo, a partir de un vínculo de emisión `unica`. Es el valor por
  defecto.
- **`persona`** — lo añadió una persona: una entrega más de un vínculo de emisión `multiple`, o un
  encargo. Guarda quién lo añadió (`created_by_person_id`) y, si es un encargo que salió de la tarjeta
  de otro entregable, de cuál (`source_task_item_id`). Ese enlace **no cambia una vez escrito** —lo impone la base, y en `/admin`
  es de sólo lectura—, y un entregable no desciende de sí mismo.

Sólo un entregable `persona` puede usar una plantilla personal. Lo que nace de un disparo es una
obligación de la institución y lleva la plantilla de la institución; lo impone un `CHECK`
(`ck_task_items_plantilla_personal_solo_en_encargo`).

### El encargo sin archivo lleva instrucciones

Un encargo lleva siempre un archivo o unas instrucciones. Quien encarga sin subir un documento
escribe lo que pide, y eso se guarda en `task_items.instructions`. Ese entregable **no apunta a
ninguna plantilla** (D-50): lo que no tiene papel no finge tenerlo. Quien lo recibe lee las
instrucciones en la tarjeta y en el detalle del entregable, y no se le ofrece la descarga de la
plantilla; si la pide igualmente, la API responde 404 y dice que el encargo no tiene plantilla.

Hasta el 2026-12-08 apuntaba a la plantilla genérica del «Proceso por defecto», el «Documento
libre», por su vínculo: una plantilla de relleno que sólo existía para que la columna no quedara
vacía. Se retiró el 2026-12-10 (D-59).

- La API rechaza con 400 un encargo sin vínculo, sin plantilla propia y sin descripción. Con
  plantilla propia —un archivo que se sube o una ya creada— la descripción es opcional.
- El panel ofrece la descarga de la plantilla sólo si la edición tiene algún formato con sitio en
  el almacén. Es la misma regla con la que la descarga arma su paquete.
- `title` es sólo la etiqueta. Hasta el 2026-12-03 el encargo libre guardaba ahí «título, dos
  saltos de línea y descripción», en una columna de 180 caracteres.

## Tres campos que hay que leer con cuidado

### `assigned_person_id` es una caché, no el dato

Dice quién es hoy el responsable, pero **su único escritor es el trigger
`trg_task_item_tenures_sync`**, que la deriva de la tenencia abierta (la página siguiente). En el
editor genérico es de solo lectura: para cambiar de responsable existe el traspaso, no un `UPDATE`.

No se retiró la columna porque tiene decenas de referencias y está en los dos caminos calientes —el
motor de acceso y el panel—, donde metería un `JOIN`. Lo que se retiró es la posibilidad de que se
desincronice: antes la escribían cuatro sitios.

### `document_status` es el estado que sí avanza

`VARCHAR(30) NOT NULL DEFAULT 'Inicial'`. Se llama así y no `status` **a propósito**:
`task_items.status` vivió aquí hasta el 2026-08-23 y se retiró por no tener escritores —se quedaba en
`'pendiente'` para siempre mientras siete sitios la leían con dos vocabularios que no compartían ni
un literal—. Reutilizar el nombre invitaría a confundirlas.

Su lista de valores válidos **vive en el código, no en la base**: no hay `CHECK`. La escribe
`transitionDocumentState()`, derivándola del estado de la versión del documento.

### Las columnas `_key` son generadas, y sostienen una regla de negocio

`vinculo_de_lanzamiento` y `responsible_position_key` **no son copias de seguridad**: son
columnas `GENERATED ALWAYS AS … STORED` que valen el identificador original *solo si*
`origen = 'lanzamiento'`, y `NULL` si lo añadió una persona.

Existen para que `uq_task_items_defined_target (task_id, vinculo_de_lanzamiento,
responsible_position_key)` se aplique **únicamente a lo que genera el proceso**. En PostgreSQL los
`NULL` no chocan entre sí en un índice único, y de ahí sale el efecto, que es una regla de negocio
real:

> **El disparo no puede crear dos veces el mismo entregable para el mismo puesto, pero una persona sí
> puede crear tantas entregas como necesite.**

## De qué línea y de qué proceso es un entregable, y por qué no puede cambiar

Un entregable no lleva escritos su línea ni su proceso: llega a ellos por cuatro claves, las cuatro
obligatorias.

```
task_items.task_id  →  tasks.edicion_de_proceso_id  →  ediciones_de_proceso.linea_id
                    →  lineas.process_id
```

Desde el 2026-11-18 **ninguna de las cuatro se puede cambiar una vez escrita**. Lo impide la base,
con un disparador por eslabón (`trg_task_items_tarea_inmutable`,
`trg_tasks_configuracion_inmutable`, `trg_configuracion_linea_inmutable`,
`trg_lineas_proceso_inmutable`), así que vale para todos los caminos, incluido el editor genérico de
`/admin`. El intento contesta *«No se puede cambiar tasks.edicion_de_proceso_id una vez
escrito…»*.

Importa porque de esa cadena depende **a qué proceso pertenece cada documento**. Antes, mover una
configuración de línea reclasificaba de golpe todos los entregables de todas sus tareas, hacia atrás
y sin dejar rastro. Ningún código de la aplicación lo hacía —el disparo y el alta a mano sólo
escriben esas claves al crear—, pero nada lo impedía.

Tres cosas que conviene saber:

- **No se copió la línea al entregable.** Sería el mismo dato dicho dos veces, y el modelo ya retiró
  una copia así (`ediciones_de_proceso.process_id`, que duplicaba `lineas.process_id`). La
  línea se sigue leyendo por la cadena; lo que cambió es que la cadena ya no se mueve.
- **Reescribir el mismo valor sí pasa.** El editor genérico manda la fila entera al guardar, y
  rechazarle un eslabón que no ha tocado bloquearía cualquier otra edición.
- **Una línea no se muda de proceso: la sucede otra.** La línea ya tiene vigencia propia
  (`effective_from`, `effective_to`) y sucesión (`linea_anterior_id`), y el proceso es parte de su
  identidad —sus dos índices únicos empiezan por `process_id`—. Si pasa a otro proceso es una línea
  nueva que apunta a la anterior, y los documentos de la antigua siguen siendo de la antigua.
- **Lo que una reorganización mueve es el proceso dentro de su árbol**, no la línea. Que ese
  movimiento guarde su historia está decidido y **sin construir**, igual que el control del borrado.

:::caution[Esta sección decía lo contrario durante unas horas]
La primera versión afirmaba que `lineas.process_id` era «el único eslabón que tiene que poder
cambiar». Era falso, y se corrigió el mismo 2026-11-18 al mirar la tabla de líneas: la vigencia y la
sucesión que hacían innecesario mudarla ya estaban ahí.
:::

## Qué cuelga de aquí

Desde el 2026-08-23 **`document_versions` cuelga directamente de `task_items`**
(`document_versions.task_item_id`). En medio había una tabla `documents`, en
relación 1:1 estricta con el entregable —un solo `INSERT` en todo el backend y siempre con
`task_item_id`— y **sin una sola columna propia**: `owner_person_id` era copia del responsable,
`title` se escribía y nadie la leía, `comments_thread_ref` era un fósil, `status` era derivada, y
`origin_unit_id` una caché. Las dos últimas se mudaron aquí y las tres primeras se retiraron.

También cuelgan de aquí las tenencias (`task_item_tenures`, `ON DELETE CASCADE`), que son la página
siguiente.

### Borrar no arrastra documentos

Desde el 2026-11-23 **la base se niega a borrar una tarea que tenga entregables y un entregable que
tenga documento** (`ON DELETE RESTRICT` en `task_items.task_id` y en
`document_versions.task_item_id`). Antes las dos claves propagaban el borrado, así que eliminar una
tarea se llevaba sus entregables y, con ellos, cada versión de cada documento.

Y por arriba pasa lo mismo: **borrar un proceso ya no se lleva sus líneas** (`ON DELETE RESTRICT` en
`lineas.process_id`). La línea es el eslabón del que cuelga el archivo de un proceso, así que no se
va con nadie; y un proceso que ya rigió no se borra de ninguna forma — ver
[Qué se puede borrar](/modelo/proceso/#qué-se-puede-borrar).

Ningún camino de la aplicación borra tareas, entregables ni versiones; quien lo hace es el harness
de pruebas, y ya lo hacía de abajo arriba. Lo que **sí** sigue cayendo con el entregable son sus
tenencias —la primera la crea un disparador al insertar, y sin esa cascada ningún entregable se
podría borrar— y su receta de runtime.

Una versión, a su vez, sólo se puede borrar mientras no ha recorrido nada: sus recorridos, sus firmas
y sus observaciones la retienen. Sus archivos subidos y sus anexos sí caen con ella, y desde el
2026-11-24 **también sus ficheros del almacén**: una cascada de la base no toca un bucket, así que
al borrar una versión desde `/admin` se apuntan antes las rutas que nombra y, confirmado el borrado,
se borran sus objetos. Un fichero que otra versión, otra subida u otro anexo sigue nombrando **se
conserva**. Hasta esa fecha se quedaban todos: medido, 3 de 3, y nada los limpiaba después.

Lo que esto **no** cubre es un borrado hecho por SQL directo, que no pasa por la aplicación.

## Cómo llega un entregable a su plantilla

Por una de dos vías, y **nunca por las dos**; el encargo sólo con instrucciones no va por ninguna:

| Vía | Columna | Cuándo | De dónde salen la edición, la emisión y el recorrido |
|---|---|---|---|
| Por su **vínculo** | `vinculo_id` | La plantilla es de la institución: todo lo que nace de un disparo, y el encargo que usa la plantilla institucional | Del vínculo de la configuración |
| **Directamente** | `edicion_id` | La plantilla es **personal**: no tiene vínculo ni puede tenerlo | La edición es la referida; la emisión es siempre `multiple` y el recorrido `libre` |

Un `CHECK` (`ck_task_items_vinculo_o_edicion`) exige exactamente una de las dos columnas, con una
sola salvedad: admite **ninguna** cuando el entregable es un **encargo sin papel**. La base lo
reconoce por dos hechos de la propia fila, sin nombrar ningún proceso ni ninguna plantilla:

- lo añadió una persona (`origen = 'persona'`), y
- lleva escrito lo que se pide (`instructions` con texto).

Lo que nace de un disparo sigue exigiendo su vínculo, y un entregable sin plantilla y sin
instrucciones no entra. En la vista `plantilla_del_entregable` ese encargo sale con `vinculo_id` y
`edicion_id` vacíos, emisión `multiple` y recorrido `libre`: como en la plantilla personal, nadie de
la institución le trazó nada y el recorrido es el que se definió al enviar, que cuelga del
entregable. Por eso quien lea `edicion_id` tiene que contar con que venga vacío: un `INNER JOIN` con
`ediciones_de_formato` deja fuera a este encargo, sin error. Abrir el recorrido de entrega, abrir el de firma y
exigir el PDF antes de la firma preguntan por el entregable, no por la plantilla.

Sin vínculo tampoco hay serie: la tarjeta de un encargo sin papel no dice «n de m».

**Nadie lee esas dos columnas para saber la plantilla.** La pregunta «qué edición, qué emisión y qué recorrido tiene
este entregable» se contesta en un solo sitio, la vista `plantilla_del_entregable`, que da una fila
por entregable con `task_item_id`, `vinculo_id`, `edicion_id`, `emision`, `recorrido` y `es_puerta`
—verdadero en el entregable de la puerta para encargar, que tiene vínculo pero no plantilla (D-59)—. Por ella pasan el
panel, las bandejas («Recibidos» y «Enviados»), la descarga de la plantilla, la apertura del recorrido
de entrega y la del de firma. Una consulta que una `task_items` con `vinculos` por su cuenta deja
fuera, sin error, a los entregables de plantilla personal; una prueba de
`backend/database/postgres_schema.test.js` recorre el backend y falla si aparece una.

Sobre la vía directa la base impone dos cosas más, con el disparador
`trg_task_items_plantilla_personal`:

- la edición referida es de una plantilla **personal**. Una institucional se usa por su vínculo,
  que es donde viven su emisión, su recorrido y la regla de que un formato no cruza de proceso;
- el **proceso de la tarea coincide con el de la plantilla**
  (`formatos.owner_process_id`). Un encargo libre cuelga del «Proceso por defecto», y
  entonces la plantilla tiene que ser de ese proceso.

Y por el otro lado, `trg_plantilla_personal_en_uso`: una plantilla personal que ya tiene
entregables no cambia de proceso ni deja de ser personal. Sin él la regla se rodearía en dos pasos,
cambiando la plantilla después de crear el entregable.

Lo que la base **no** impone es que quien encarga sea el dueño de la plantilla. Eso lo impone el
servicio del encargo: sólo el dueño ve sus plantillas y sólo él encarga con ellas. Que otra persona
pueda reutilizarlas es la adopción, que sigue sin decidir.

### Encargar con una plantilla propia

La plantilla personal **nace al encargar**. En el paso «Documento» del encargo libre hay tres
caminos excluyentes:

| Camino | Qué hace | A dónde llega el entregable |
|---|---|---|
| **Sin plantilla** | Nada: se escriben las instrucciones, que entonces son obligatorias | A ninguna plantilla: sin vínculo y sin edición |
| **Subir un archivo** | Crea una plantilla personal con ese archivo | A la edición de la plantilla recién creada, directamente |
| **Una de las mías** | Reutiliza una plantilla que la persona subió en un encargo anterior | A la edición de esa plantilla, directamente |

Lo que nace al subir el archivo:

- una fila de `formatos` con `propiedad = 'personal'`, **quien encarga** como
  `owner_person_id` y el **proceso del encargo** como `owner_process_id`. Su nombre es el del
  archivo sin la extensión, que es por lo que se la reconoce al reutilizarla; su `code` lo genera
  el servidor (`personal_<persona>_<nombre>_<sufijo>`), con un sufijo al azar que lo hace único;
- una fila de `ediciones_de_formato`, la `1.0.0`, **ya publicada**. No hay borrador ni publicación aparte,
  porque se usa en el mismo acto, y no tiene generador: es un documento subido;
- el archivo en el almacén, bajo `Users/<persona>/AdHoc/<code>/1.0.0/template/<formato>/`, **con el
  nombre con el que se subió** —tildes, eñes, espacios y mayúsculas incluidos—. Vale igual para el
  archivo de una plantilla institucional (`System/<code>/<versión>/template/<formato>/`): ese nombre
  es el que lleva el archivo dentro del zip al descargar la plantilla, y el zip lo declara en UTF-8.
  Sólo se le quita lo que un sistema de ficheros no admite (separadores de ruta, caracteres de
  control). Las plantillas subidas antes del 2026-12-09 conservan el nombre con el que se
  guardaron entonces, en minúsculas y sin tildes.

Subir otro archivo crea **otra** plantilla personal: no versiona una existente.

El archivo admite los mismos cuatro formatos que una plantilla institucional —PDF, Word (`.docx`),
Excel (`.xlsx`) y PowerPoint (`.pptx`)—, uno por encargo y con el mismo tope de 30 MB. La regla de
tipos es una sola (`backend/services/admin/templates/artifacts.js`) y manda la extensión.

**Todo o nada.** El archivo se sube al almacén antes de abrir la transacción, porque el almacén no
se deshace con ella; el catálogo, la edición, la tarea y el entregable se escriben en una sola
transacción. Si ésta falla, lo subido se retira, y mientras tanto ninguna fila lo nombra, así que
nadie puede usarlo.

| Petición | Qué hace |
|---|---|
| `POST /users/:id/general-tasks` en multipart, con el archivo de la plantilla | Encarga subiendo la plantilla. El flujo y el periodo viajan como texto JSON |
| `POST /users/:id/general-tasks` con la edición de una plantilla propia | Encarga con una plantilla propia. Se rechaza con 400 si no es de quien encarga, si está retirada o si no es del proceso del encargo |
| `GET /users/:id/plantillas-personales` | Las plantillas propias que se pueden usar en el encargo libre: edición, nombre, formatos y fecha. Con `?source_task_id=`, las del proceso de esa tarea. Sólo las ve su dueño |

Crear el encargo lo protege el permiso de siempre, el de crear las tareas propias, y leer la lista,
el de leerlas; no hay permiso propio de plantillas para quien encarga.

El papel se elige igual **cuelgue de donde cuelgue el encargo** (D-50): el que sale de la tarea de
una tarjeta también admite una plantilla propia. Una plantilla personal es de su dueño y de un
proceso, así que la que se sube al encargar desde una tarea nace para el proceso de esa tarea, y la
de otro proceso se rechaza con 400. Tampoco se admiten a la vez una plantilla propia y la de un
vínculo del proceso: el papel es uno.

### Un solo camino para encargar

`POST /users/:id/general-tasks` atiende todo lo que una persona crea a mano
(`backend/services/tasks/GeneralTaskService.js`). El encargo tiene un solo camino, y lo único que
cambia es **de qué entregable cuelga** (D-59, F40.P6.T3). Un encargo es un entregable con padre
(`source_task_item_id`): vive en la tarea del padre y no tiene vínculo. Encargar ya no crea tareas.

| Petición | De qué cuelga | Periodo y puesto |
|---|---|---|
| Sin `source_task_item_id` | De la **puerta** del puesto desde el que se encarga (`origen_position_id`; sin él, el principal de la persona). Si ese puesto aún no tiene puerta, se crea en ese momento lanzando el Proceso por defecto sólo para él (`asegurarPuertaDelPuesto`, `services/admin/generation/puerta.js`): es el encargo libre | Sin periodo (D-58); el puesto tiene que ser de quien encarga y estar vigente |
| Con `source_task_item_id` | De ese entregable, en su tarea | Los de la tarea; quien encarga tiene que participar en el entregable (si no, 404) y el encargo se ancla a su puesto en la unidad de la tarea o, si no tiene, a su principal |

`source_task_id` sin entregable de origen se rechaza («Un encargo sale de un entregable: indica de
cuál.»); con él, tiene que ser la tarea del entregable. El campo `unit_id` ya no se lee: la unidad
es la del puesto de origen o la de la tarea del padre.

Todo lo demás es igual en los dos: el destinatario se comprueba, las fechas son las que trae la
petición (sin inicio, hoy; sin vencimiento, queda sin fecha de fin), el recorrido que se trazó al
enviar es obligatorio y se materializa sobre el entregable, y el papel es uno de tres: ninguno
(sólo instrucciones, y entonces el entregable no apunta a ninguna plantilla) o una plantilla
personal. La respuesta trae `source_task_item_id` y `term_id` en los dos casos, y ya no trae `mode`: el campo `mode` que
mandaban los clientes se ignora.

Con `vinculo_id` lo que se pide no es un encargo sino una **emisión** del proceso de la tarea
(`source_task_id`, sin entregable de origen): con un vínculo de **recorrido libre** —un memorando,
un oficio—, el entregable lleva ese vínculo y el recorrido que se trazó al enviar; con uno de
**recorrido fijo**, es otra entrega de esa obligación (D-48): exige la tarea de origen, no pide recorrido ni destinatario, hereda las
fechas de la tarea y el entregable es de quien lo crea. Un vínculo de emisión única se rechaza.

Sólo la agrega quien tiene la obligación: la persona a cuyo puesto en la unidad de la tarea la línea
le reparte el proceso. A cualquier otra el servidor le responde **403** («Esta obligación no te
corresponde…»), aunque tenga un puesto en esa misma unidad. Es la regla con la que el menú decide a
quién ofrecerla —en el tablero y en «Nuevo: …» de una bandeja—, y está escrita una
vez (`backend/services/users/alcanceDeLaPersona.js`); el servidor la pregunta con
`laLineaLeReparte` de `UserMenuService.js`. Un encargo no la pasa: lo pide cualquiera con un puesto
en la unidad de la tarea.

### Mis plantillas: descargar, renombrar, retirar y restaurar

Lo que una persona hace después con sus plantillas está en **«Mis plantillas»**, `/home/plantillas`,
a la que se llega por la tarjeta del mismo nombre de la portada de `/home`; no tiene entrada en el
menú lateral. Lista **todas** las suyas, de todos sus procesos, con su formato,
el proceso al que pertenece —«Encargo libre» si es del proceso que aloja los encargos libres: lo
marca el servidor (`encargo_libre`), por el id de ese proceso y no por su nombre (F36.P10.T2)—, la
fecha y cuántos entregables la usan. Las retiradas se enseñan
aparte, debajo de las vigentes.

| Acción | Qué cambia | Qué no cambia |
|---|---|---|
| **Descargar** | Nada: baja el archivo tal como se subió, con el nombre de hoy | — |
| **Renombrar** | `formatos.display_name`: el nombre con el que se elige al encargar y el que enseñan los entregables que la usan | El `code` y la dirección del archivo en el almacén |
| **Retirar**, si algún entregable la usa | `ediciones_de_formato.lifecycle_state` pasa de `published` a `retired` | Ninguna fila se borra, ni el archivo del almacén |
| **Retirar**, si ninguno la usa | se **borra**: la receta, la edición, su formato y, después, su carpeta del almacén | — (no se recupera) |
| **Restaurar** | una retirada vuelve a `published` | — |

**Retirar depende del uso** (D-45, F25.P9.T38). «Uso» son los entregables (`task_items.edicion_id`)
y las rondas (`document_versions.edicion_id`) que la citan; su propia receta no cuenta. Sin uso, se
borra: las filas en una transacción y la carpeta del almacén después, porque la base no puede
deshacer un objeto borrado. El modal lo dice antes de confirmar, y el botón se llama «Borrar».
Como una plantilla personal nace al encargar, nace usada: sólo queda sin uso si se borra el
encargo que la creó.

Con uso, **retirar usa el estado que la edición ya tenía**; no hay columna nueva. Una plantilla retirada:

- deja de salir en «Una de las mías», porque esa lista sólo trae ediciones publicadas;
- no se puede usar en un encargo nuevo aunque se mande su edición: la API responde 400;
- **sigue sirviendo a los entregables que ya la usan**. Llegan a su edición por
  `task_items.edicion_id`, y ni la descarga, ni el recorrido, ni la firma miran el estado de la
  edición;
- se puede **restaurar**: vuelve a `published` y a ofrecerse al encargar. Hasta el 2026-12-04 no se
  podía.

Ningún disparador lo impide. `trg_plantilla_personal_en_uso` sólo vigila que no cambie de proceso
ni deje de ser personal, y `trg_edicion_en_uso_sigue_publicada` mira las configuraciones vigentes
que **vinculan** la edición: una plantilla personal no tiene vínculo.

El nombre nuevo no puede quedar vacío, se guarda sin espacios de sobra y admite hasta 180
caracteres, que es lo que mide la columna. Una retirada se puede seguir descargando y renombrando.

| Petición | Qué hace |
|---|---|
| `GET /users/:id/plantillas-personales/todas` | Todas las propias, vigentes y retiradas: edición, nombre, `archivos` (los tipos de fichero), fecha, `estado` (`vigente` o `retirada`), proceso y número de entregables que la usan |
| `GET /users/:id/plantillas-personales/:edicionId/archivo` | El archivo de la plantilla |
| `PATCH /users/:id/plantillas-personales/:edicionId` con `nombre` | Renombra |
| `POST /users/:id/plantillas-personales/:edicionId/retirar` | Sin uso, la borra y responde `{ borrada: true }`; con uso, la retira y responde `{ borrada: false, plantilla }`. 409 si ya estaba retirada |
| `POST /users/:id/plantillas-personales/:edicionId/restaurar` | Devuelve una retirada a vigente. 409 si no estaba retirada |

Leer y descargar piden el permiso de leer las tareas propias; renombrar, retirar y restaurar, el
de editarlas. **Sólo el dueño**: en la cuenta de otra persona las cinco responden 403, también a
quien gestiona o administra, y desde la cuenta propia la plantilla de otro no existe (404).

:::note[Por qué vuelve una columna que se retiró]

`task_items` tuvo una columna `edicion_id` hasta el 2026-10-04, y ese día `vinculo_id` pasó a ser
obligatoria. La columna de entonces era una **copia** de `vinculos.edicion_id`: la llevaban todas
las filas, repetía lo que ya decía su vínculo y nada obligaba a que coincidieran. Y entonces era
cierto que todo entregable tenía vínculo, los encargos incluidos, porque cuelgan del **Proceso por
defecto** y tomaban el vínculo de su configuración activa.

Desde el 2026-12-04 el vínculo significa una sola cosa —«la institución exige esta plantilla al
lanzar»— y una plantilla personal no se exige a nadie, así que su entregable no puede tener
vínculo. La columna vuelve como **alternativa excluyente**: existe sólo cuando no hay vínculo, y
como nunca van las dos rellenas no hay dos respuestas que comparar. Desde el 2026-12-08 pueden ir
las dos vacías, en el encargo sólo con instrucciones.

La plantilla personal se crea y se usa desde el encargo libre: está en
[encargar con una plantilla propia](#encargar-con-una-plantilla-propia).

:::

```mermaid
erDiagram
  tasks ||--o{ task_items : "contiene"
  vinculos ||--o{ task_items : "segun este vinculo, si la plantilla es institucional"
  ediciones_de_formato ||--o{ task_items : "directamente, si la plantilla es personal"
  unit_positions ||--o{ task_items : "lo debe este puesto"
  persons ||--o{ task_items : "cache del ocupante"
  persons ||--o{ task_items : "lo anadio"
  units ||--o{ task_items : "unidad destino"
  units ||--o{ task_items : "unidad de origen"
  task_items ||--o{ task_items : "encargo que sale de"
  task_items ||--o{ document_versions : "produce rondas"

  task_items {
    int id PK "QUE SE DEBE"
    int task_id FK
    int vinculo_id FK "plantilla institucional -- o este..."
    int edicion_id FK "...o plantilla personal: exactamente uno"
    text origen "lanzamiento, persona"
    varchar title "etiqueta propia de la entrega"
    text instructions "lo que pide quien encarga, sin archivo"
    int sort_order
    int created_by_person_id FK
    int source_task_item_id FK "de que entregable sale el encargo"
    int target_unit_id FK
    int vinculo_de_lanzamiento "GENERADA, solo si lanzamiento"
    int responsible_position_id FK "EL PUESTO, NOT NULL"
    int responsible_position_key "GENERADA, solo si lanzamiento"
    int assigned_person_id FK "CACHE del ocupante vigente"
    varchar document_status "sin CHECK, la escribe transitionDocumentState"
    int origin_unit_id FK
    date start_date
    date end_date
    timestamp user_started_at "cuando la persona lo abrio"
    timestamp created_at
  }
```
