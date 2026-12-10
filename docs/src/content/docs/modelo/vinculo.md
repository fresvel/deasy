---
title: "El vínculo: qué edición usa cada configuración, cuántas veces y con qué recorrido"
description: "La tabla pequeña que cierra la mitad declarativa del modelo: une una configuración de proceso con una edición de plantilla y declara cuántas veces se entrega y quién traza el recorrido."
sidebar:
  label: "6 · El vínculo y sus dos ejes"
  order: 6
---

El **vínculo** (`vinculos`) es la frase que cierra la mitad declarativa: *«en
esta configuración del proceso, se entrega este documento, usando esta edición de la plantilla, de
esta manera»*.

Es una tabla pequeña y hace mucho. Además de unir configuración (`edicion_de_proceso_id`) con
edición (`edicion_id`), guarda el **orden** en que aparecen los documentos de un proceso
(`sort_order`) y, sobre todo, **dos datos** sobre cómo se entrega: la **emisión** (`emision`) y el
**recorrido** (`recorrido`).

## Los dos ejes: cuántas veces se entrega y quién traza el recorrido

Al enlazar una plantilla con un proceso, quien configura contesta dos preguntas, y cada una tiene su
columna:

1. **¿Cuántas veces se entrega este documento?** Una sola vez en cada periodo, o las veces que haga
   falta. Es la **emisión**.
2. **¿Quién decide por qué manos pasa?** El **recorrido** de un documento es la lista de quién lo
   elabora, quién lo revisa y quién lo firma. Puede dejarlo escrito quien configura, en la
   plantilla, o puede escribirlo quien envía el documento, cada vez. Es el **recorrido**.

| Columna | Pregunta | Valores | Por defecto |
|---|---|---|---|
| `emision` | ¿Cuántas veces se entrega? | `unica` · `multiple` | `unica` |
| `recorrido` | ¿Quién traza el recorrido de entrega y de firma? | `fijo` · `libre` | `fijo` |

En pantalla se llaman igual: **Emisión** («Única» / «Múltiple») y **Recorrido** («Fijo» / «Libre»).
Cada columna tiene un `CHECK` con sus dos valores. Las dos se **declaran**: ninguna se deduce de la
otra ni de los pasos que tenga la edición (decisión D-54).

- **Emisión única** (`unica`) — se entrega una vez por periodo. Al lanzarse el proceso aparece *un*
  entregable por cada puesto al que alcanza. Es la única emisión que el lanzamiento crea solo
  (`ensureTaskItemsForTaskTargets()` filtra por `emision === 'unica'`), y nadie puede añadirle
  entregas a mano.
- **Emisión múltiple** (`multiple`) — se entrega las veces que haga falta. El lanzamiento no crea
  ningún entregable: cada entrega la crea una persona, con su etiqueta (`task_items.title`). Es el
  caso de «un requerimiento por cada docente que quieres contratar». De aquí sale la marca «2 de 3»
  de la tarjeta.
- **Recorrido fijo** (`fijo`) — quién entrega y quién firma lo dejó escrito quien configura, en los
  pasos de la plantilla. Todas las entregas siguen ese recorrido.
- **Recorrido libre** (`libre`) — la plantilla no trae pasos: los escribe **quien envía, cada vez**.
  Es lo que permite «hazme el informe de este evento y que lo firme el decano» sin que nadie haya
  configurado nada antes.

### Las cinco combinaciones

Con el ciclo del proceso ([El proceso](/modelo/proceso/)) son tres preguntas de dos respuestas: ocho
casos, de los que valen cinco (D-59). La notación es la del dueño: emisión **S** (única) o **R**
(múltiple) · ciclo **C** (periódico) o **P** (permanente) · recorrido **F** (fijo) o **L** (libre).

| | Emisión | Ciclo | Recorrido | Qué pasa | Ejemplo de la siembra |
|---|---|---|---|---|---|
| **S·C·F** | `unica` | periódico | `fijo` | Al lanzar en un periodo nace una entrega por puesto, con el recorrido de la plantilla | «Informe de gestión docente»: cada docente entrega el suyo una vez por semestre; lo revisa la coordinación y firman los dos |
| **R·C·F** | `multiple` | periódico | `fijo` | Al lanzar no nace ninguna entrega; quien responde de la obligación crea las que necesite y todas siguen el recorrido de la plantilla | «Requerimiento docente»: la coordinación de la carrera envía uno por cada docente que quiere contratar |
| **R·P·F** | `multiple` | permanente | `fijo` | Cada emisión la crea una persona cuando la necesita y sigue el recorrido de la plantilla | Ninguno |
| **R·P·L** | `multiple` | permanente | `libre` | Cada emisión la crea una persona cuando la necesita y le traza el recorrido | «Memorando», «Oficio» y, hasta F40.P6.T2, el «Proceso por defecto» |
| **S·P·L** | `unica` | permanente | `libre` | La **puerta para encargar**: el vínculo no lleva plantilla, cada puesto tiene un entregable de puerta (nace la primera vez que hace falta) y desde él sólo se encargan entregables hijos; no se entrega ni lleva documento | El «Proceso por defecto», desde F40.P6.T2 |

Se prohíben las otras tres, y una S·P con plantilla:

- **S·C·L y R·C·L.** Lo que se entrega por periodo va por el recorrido que traza quien configura. Un
  firmante que cambia según la persona lo resuelve el recorrido fijo, que busca por cargo o por la
  jefatura de la unidad.
- **S·P·F.** En lo permanente la emisión única es la puerta, y la puerta la traza quien encarga.

### Única y libre en un proceso periódico (retirada)

Hasta el 2026-12-10 la combinación S·C·L valía: el lanzamiento creaba el entregable **por trazar** y
lo trazaba quien lo recibía al pulsar «Iniciar» (F36.P8.T12, con una consulta `recorridoPorTrazar`
y la ruta `POST /users/:id/process-definitions/:definitionId/task-items/:taskItemId/recorrido`).
D-59 la prohíbe y la base ya no deja configurarla (F40.P6.T1). El camino de «trazar al iniciar» se
retiró entero en F40.P6.T5: la consulta, la ruta, su servicio, las marcas `recorrido_por_trazar` y
`can_trace_route` del panel, y el modo «Iniciar: …» del formulario de encargar.

### Qué es cada entrega para la persona: obligación, encargo o lo permanente

De los dos ejes y de la clase de proceso sale lo que la persona ve, que son tres cosas distintas:

| Naturaleza | Cuándo | Dónde la ve la persona |
|---|---|---|
| **Obligación** | El proceso es periódico y el entregable no es un encargo: recorrido fijo, lo cree el lanzamiento (emisión única) o la propia persona (emisión múltiple) | En el tablero «Mis procesos» |
| **Encargo** | El entregable tiene padre (`source_task_item_id`): una persona lo pidió a otra desde un entregable o desde la puerta (D-59) | Quien lo recibe, en el tablero; quien lo pidió, en el modal del entregable del que cuelga o en la bandeja «Encargo» |
| **Lo permanente** | El entregable es de un proceso permanente, sea cual sea su recorrido | Mientras le toca a la persona, en el tablero; lo que envió, en la bandeja de ese proceso, en «Bandejas» |

Desde D-60 (F42.P2.T1) el tablero tiene todo lo vivo que espera por la persona, sea de la naturaleza
que sea; las bandejas quedan para crear y seguir lo enviado. El detalle de qué entra en cada columna
está en [«Mis procesos»](/frontend/#mis-procesos-el-tablero-de-la-persona).

- La emisión no decide la naturaleza: una obligación lo es se entregue una vez o varias.
- Un memorando es de recorrido libre y lo crea una persona, igual que un encargo, y aun así no es
  un encargo: no sale de ningún entregable. Hasta el 2026-12-10 el encargo se adivinaba por esa
  forma (F40.P6.T4).
- El entregable de la puerta (S·P·L) no se entrega: es desde donde se encarga (D-59, F40.P6.T2).

La regla está escrita una vez, en `backend/services/users/relacionDelEntregable.js`
(`relacionDelEntregable` y `destinoDelEntregable`), y las pantallas están contadas en
[«Mis procesos» y «Bandejas»](/frontend/#lo-que-una-persona-tiene-entre-manos-tres-naturalezas-dos-pantallas).

## La regla del recorrido: los pasos de la plantilla dicen lo mismo que el vínculo

Los pasos de entrega y de firma se escriben en la **edición** de la plantilla; el recorrido se
declara en el **vínculo**. Tienen que decir lo mismo, y lo exige una sola regla, escrita en un
sitio (`backend/services/admin/templates/reglaDelRecorrido.js`):

| El vínculo dice | La edición tiene que | Si no, el mensaje dice |
|---|---|---|
| Recorrido `fijo` | declarar **al menos un paso de entrega** | «…la plantilla debe definir al menos un paso de flujo de entrega.» |
| Recorrido `libre` | **no declarar ningún paso**, ni de entrega ni de firma: los traza quien envía | «…está enlazada con recorrido libre y declara pasos de entrega o de firma. Quita los pasos o cambia el recorrido a fijo.» |
| `fijo` en una configuración y `libre` en otra | — no hay pasos que cumplan las dos mitades: **no se publica** | «…está enlazada con recorrido fijo en una configuración y libre en otra, y sus pasos son los mismos para las dos. Deja el mismo recorrido en todas.» |

Los pasos de firma son opcionales con recorrido fijo: una plantilla sin ellos es un documento que
no se firma.

**Cuándo se aplica.** La llaman los tres caminos que publican —publicar una edición, activar una
versión y la actualización guiada— y la creación de un borrador que nace ya enlazado, que juzga lo
que trae la petición.

**Qué vínculos mira.** Todos los de la edición en versiones que no estén retiradas, porque los pasos
son de la edición y publicarla la publica para todos sus vínculos a la vez. Una edición sin ningún
vínculo se trata como de recorrido fijo.

**Activar una versión juzga todas sus ediciones, no sólo las que publica.** El recorrido se cambia
en el borrador de una versión sin tocar la edición, así que una edición ya publicada puede llegar a
la activación con un recorrido que sus pasos no cumplen: publicada con pasos y enlazada ahora como
`libre`, o publicada sin paso de entrega y enlazada ahora como `fijo`. La activación se rechaza con
el mismo mensaje y no deja nada a medias. Como una edición publicada no se edita, la salida es
devolver el recorrido al que sus pasos cumplen o enlazar otra edición.

Al activar, la versión vigente de la **misma línea** no cuenta: esa activación la retira en la misma
transacción, y una versión retirada no obliga. Las versiones de otras líneas sí cuentan, vigentes o
en borrador.

:::caution[El caso límite: la misma edición, fija en una versión y libre en otra]

Si la misma edición está enlazada con recorrido `fijo` en una versión y `libre` en otra, las dos
mitades de la regla piden cosas contrarias a los mismos pasos —al menos uno de entrega, y ninguno—,
así que **la edición no se publica**. La regla no elige qué vínculo gana: lo dice con su propio
mensaje y quien configura decide, dejando el mismo recorrido en todas o usando otra edición.

Cambiar el recorrido de un vínculo cuya edición ya está publicada no publica nada, así que esa
escritura no pasa por la regla: se comprueba cuando la versión se **activa**, que es cuando el
vínculo empieza a valer. Una edición publicada que dos versiones de líneas distintas enlazan con
recorridos distintos tampoco deja activar la segunda.

:::

**Guardar un borrador declara su receta entera.** El guardado de una edición en borrador
(`PUT /admin/sql/ediciones_de_formato/draft/:id`) reescribe los dos lados —entrega y firma— con lo que trae la
petición: el lado que no trae pasos queda sin pasos, también cuando no los trae ninguno. El editor
envía siempre los dos, vacíos si hace falta, y así se quita el último paso de firma o de entrega.

Si la edición está enlazada **sólo** con recorrido `libre`, se guarda sin pasos, traiga lo que traiga
la petición: lo decide la misma regla, sobre los mismos vínculos. El formulario lo avisa antes con
una línea («al guardar se retiran los N pasos que esta plantilla tiene»), y si la petición traía
pasos la respuesta lo dice en su aviso. Con vínculos de las dos clases la regla no elige y se guarda
lo que llega. Una edición publicada no se guarda: es inmutable, y sus pasos sólo cambian en una
edición nueva.

## La base no deja llegar a una combinación prohibida

La regla está escrita **una vez**, en la función `combinacion_prohibida(ciclo, emision, recorrido,
edicion_id)`, que devuelve la frase de la combinación prohibida o nada. La usan los dos lados desde
los que se llega a una combinación (D-59, F40.P6.T1):

| Qué se intenta | Quién lo rechaza | Frase |
|---|---|---|
| Dar recorrido libre a un vínculo de un proceso periódico, o enlazar o mover a él uno libre (S·C·L, R·C·L) | `trg_combinacion_del_vinculo`, en `vinculos` (`BEFORE INSERT OR UPDATE OF emision, recorrido, edicion_id, edicion_de_proceso_id`) | «El proceso es periódico: lo que se entrega por periodo sigue el recorrido que traza quien configura. Dale recorrido fijo.» |
| Dar emisión única y recorrido fijo a un vínculo de un proceso permanente (S·P·F) | el mismo | «El proceso es permanente: la emisión única en él es la puerta para encargar, y su recorrido lo traza quien encarga. Dale recorrido libre, o emisión múltiple.» |
| Una S·P·L con plantilla | el mismo | «El proceso es permanente: la emisión única en él es la puerta para encargar y no lleva plantilla; quien encarga pone la suya. Quítale la plantilla, o dale emisión múltiple.» |
| Cambiar el ciclo de un proceso aún no lanzado dejando un vínculo en una combinación prohibida | `trg_ciclo_del_proceso`, en `processes` (`BEFORE UPDATE OF ciclo`) | La del vínculo que quedaría prohibido |

- **Sin plantilla, sólo la puerta.** `vinculos.edicion_id` admite vacío, y el CHECK
  `ck_vinculos_sin_plantilla_solo_la_puerta` lo deja sólo con emisión única y recorrido libre; con
  el disparador, eso es sólo en lo permanente. El único `uq_vinculos` es `NULLS NOT DISTINCT`: una
  configuración tiene una puerta como mucho.
- Los disparadores lanzan `restrict_violation`, y por HTTP salen como **409** con esa frase: el CRUD
  de `/admin` los traduce con `translateConstraintError`, y el guardado de una plantilla nueva
  (`POST /admin/sql/ediciones_de_formato/draft`), en `_vincularEnBorrador`.
- **La pantalla no deja llegar al 409.** Las tres pantallas que eligen los ejes (el modal de la
  plantilla, el panel de plantillas de una versión y el modal de la línea) agregan plantillas, así
  que nunca crean una puerta: en un proceso permanente enseñan «Única» **deshabilitada** con «En un
  proceso permanente sólo cabe la emisión múltiple.», y en uno periódico «Libre» deshabilitado con
  «En un proceso periódico el recorrido lo traza quien configura.». No calculan el ciclo: lo leen
  del campo `proceso_es_permanente`, que el servidor rellena en la fila de la versión
  (`GET /admin/sql/ediciones_de_proceso`) y en la línea (`GET /admin/sql/lineas/:id/detail`). Las
  opciones y las frases salen de `ejesDelVinculo.js` (`emisionesPara`, `recorridosPara`,
  `motivoDeLosEjes`).
- Hasta el 2026-12-10 la regla era «la emisión única sólo en lo periódico»
  (`trg_emision_unica_solo_periodico`, F36.P1.T1, reafirmada en F39.P1.T2) y no miraba el
  recorrido. D-59 la revierte en parte: la emisión única vuelve a valer en lo permanente, como puerta.
  Lo que se entrega «una sola vez» por un hecho —alta o cese en un puesto— es el frente 41.
- En las pruebas, el campo de pruebas de la emisión única es el **proceso periódico de pruebas**
  del harness (`setup/proceso_periodico.mjs`); la regla la fija
  `…_combinaciones_del_vinculo.test.mjs`.

## Un proceso es permanente o periódico, nunca las dos cosas

La regla anterior se apoya en otra, que es del proceso y no del vínculo: **un proceso es permanente
o es periódico** (D-47), y lo **declara** al crearse en `processes.ciclo` (D-58). Un proceso
**periódico** se repite por ciclos —se lanza en cada semestre, trimestre o intensivo— y lo suyo
termina con el periodo. Uno **permanente** se lanza una vez, sin periodo, y queda abierto: no pide
nada por sí solo, y cada persona emite en él cuando lo necesita.

Como el ciclo está en una sola fila, no hay dos versiones que puedan contradecirse. Lo que la base
vigila es lo que cuelga de él:

| Qué se intenta | Quién lo rechaza | Frase |
|---|---|---|
| Dar un tipo de periodo a una versión de un proceso permanente | `trg_periodos_solo_periodico`, en `periodos_de_edicion` | «El proceso es permanente: no corre por periodos y no admite un tipo de periodo.» |
| Declarar permanente un proceso cuyas versiones tienen tipos de periodo | `trg_ciclo_del_proceso`, en `processes` | «El proceso tiene tipos de periodo: quítaselos antes de hacerlo permanente.» |
| Cambiar el ciclo de un proceso que ya se lanzó (F39.P1.T3) | `trg_ciclo_del_proceso` | «El proceso ya se lanzó: su ciclo no cambia. Si cambia el ritmo, es otro proceso.» |
| Una tarea o una corrida sin periodo en un proceso periódico, o con periodo en uno permanente | `trg_tasks_periodo_segun_ciclo` y `trg_process_runs_periodo_segun_ciclo` | «El proceso es periódico: lo que se lanza en él tiene periodo.» / «El proceso es permanente: lo que se lanza en él no tiene periodo.» |

Hasta el frente 39 lo permanente era el tipo de periodo `PERM`, puesto en cada versión, y
`trg_permanente_o_periodico` impedía que las versiones de un mismo proceso se contradijeran; se
retiraron con D-58.

De esa propiedad del proceso cuelgan dos cosas de esta página: qué emisión admiten sus vínculos
(la sección anterior) y desde dónde se crea lo suyo (el lanzamiento para lo periódico, el menú de
«Bandejas» para lo permanente). El detalle de los tipos de periodo está en [El proceso](/modelo/proceso/).

## Quién mira cada eje

| Quién | Qué decide | Eje |
|---|---|---|
| El lanzamiento (`generation/taskitems.js`) | si crea el entregable | `emision` |
| El alta a mano (`GeneralTaskService`, `findAddableDeliverables`) | si la plantilla admite otra entrega | `emision` |
| El alta a mano (`GeneralTaskService`) | si es el papel de un encargo (`libre`) u otra entrega de la obligación (`fijo`) | `recorrido` |
| El panel (`UserWorkspaceRepository`), y con él la tarjeta y el detalle | si el entregable lleva serie: la marca de «una de varias» y «n de m»; sólo la obligación (múltiple y fija), no un memorando (F36.P10.T1) | `emision` y `recorrido` |
| `relacionDelEntregable` | obligación o encargo | ninguno: si tiene padre (D-59), y quién creó la fila |
| El envío (`GeneralTaskService`) | si exige y materializa el recorrido que trae quien envía | `recorrido` |
| Publicar una edición o activar una versión | si exige paso de entrega o si exige que no haya pasos | `recorrido` |
| Los dos disparadores de la emisión única | si el vínculo cabe en el proceso | `emision` (y la clase de proceso) |

:::note[Hasta el 2026-12-08 esto era una sola columna]

Los dos ejes vivían en **una** columna, un enumerado de tres valores que contestaba las dos
preguntas a la vez y sólo podía decir tres de las cuatro casillas. Se partió en dos y la columna
vieja no existe, ni en el esquema ni en el código. La historia está en
`docs/arquitecturas/modelo-emision-entregables.md`.

:::

## Qué puede unir un vínculo y qué no

:::note[Los dos ejes son del vínculo, no de la plantilla]

`emision` y `recorrido` son columnas de la tabla que **une**, no de `ediciones_de_formato`. Su único índice
único es `uq_vinculos (edicion_de_proceso_id, edicion_id)`: la misma
edición puede vincularse a varias configuraciones, y **cada vínculo lleva sus propios valores**.

O sea que una misma plantilla puede usarse con una emisión en un proceso y con otra en otro sin
necesidad de duplicarla. Es una propiedad del modelo que conviene no perder.

El entregable **sin vínculo** es el único caso deducido: nadie de la institución le trazó nada, así
que la vista `plantilla_del_entregable` lo da como `multiple` y `libre`. Son dos: el de plantilla
**personal** y el **encargo sólo con instrucciones**, que no apunta a ninguna plantilla (D-50); está
contado en [El entregable concreto](/modelo/entregable-concreto/#cómo-llega-un-entregable-a-su-plantilla).

:::

:::caution[Pero no a otro PROCESO: eso lo impide un disparador]

Lo de arriba es cierto **dentro de un proceso**: la misma edición puede estar vinculada a varias
configuraciones, de la misma línea o de varias líneas de ese proceso, y cada vínculo lleva su emisión
y su recorrido.

Lo que **no** puede es cruzar de proceso. Lo impone la base, con el disparador
`trg_vinculo_formato_un_proceso`: al vincular una edición, **todas** las configuraciones ya
vinculadas a cualquier edición de ese mismo formato tienen que pertenecer al mismo proceso. El
primer vínculo de un formato siempre pasa — no hay con qué comparar. Si se cruza, el `INSERT` muere
con un mensaje escrito para una persona, y la API lo devuelve como 400: *«El entregable "X" ya se usa
en otro proceso y no se puede vincular aquí.»*

**Y hasta el 2026-10-12 esta regla era más estricta: decía «una sola LÍNEA».** Se retiró por decisión
del dueño, y el motivo es de forma, no de comodidad: **rompía la simetría del modelo**.

El modelo declara **dos identidades al mismo nivel**, cada una con sus versiones, y un puente que une
**versión con versión**:

```
   formato   1 ──── N   ediciones_de_formato            el papel y sus versiones
   línea     1 ──── N   configuraciones      la obligación y su historia
                vinculos: edición ↔ configuración
```

La regla vieja no hablaba de eso: imponía algo **entre las dos identidades**, y en un solo sentido.
La prueba de que era la pieza asimétrica es que **su enunciado espejo es absurdo**:

| Lo que imponía | Su reflejo |
|---|---|
| «un **formato** pertenece a **una** línea» | «una **línea** pertenece a **un** formato» |
| estaba impuesto | **es falso**: una obligación produce varios entregables — el informe y su anexo |

Una regla cierta en un sentido y absurda en el otro **subordina una identidad a la otra**.

**El caso que lo destapó:** el mismo Informe de Investigación Formativa lo entregan las
Coordinaciones de **Carrera** y las de **Tecnología**, que son dos tipos de unidad y por tanto dos
líneas. Con la regla vieja había que **duplicar el formato** — justo la avería que este modelo viene
quitando —, o meter los dos ámbitos en una sola línea, y entonces no se podría retirar uno sin el
otro, porque la vigencia y el linaje son de la línea entera.

**La simetría ya no depende de que alguien se acuerde**: tres pruebas de
`backend/database/postgres_schema.test.js` comprueban que el formato no declare ninguna columna que
apunte a la obligación, que la obligación no declare ninguna que apunte al papel, y que el puente
siga uniendo versiones y no identidades. La única columna de proceso que el formato lleva es
`owner_process_id`, y sólo la llena el formato personal, que no tiene vínculo: en uno oficial el
`CHECK` la obliga a estar vacía.

:::

:::caution[Y nunca a un formato PERSONAL: eso lo impiden otros dos disparadores]

Desde el **2026-10-11** un vínculo sólo admite un entregable **oficial**. Si su
`formatos.propiedad` es `personal`, el `INSERT` muere:
*«El formato "X" es personal y no puede estar detrás de una obligación institucional. Un vínculo
sólo admite formatos oficiales.»*

**La regla en una frase:** la institución obliga con su formato, y una persona encarga con el formato
de la institución **o con el suyo** — pero un formato privado nunca está detrás de una obligación
institucional. Si lo estuviera, la institución obligaría a cientos de personas a entregar un
documento cuyo papel es de alguien, que puede cambiarlo, versionarlo o perder el acceso.

**Son dos disparadores y hacen falta los dos**, porque con uno solo la prohibición se rodea en dos
pasos: crear el formato como oficial, vincularlo, y después cambiarlo a personal — una escritura que
no toca esta tabla. Así que `trg_formato_vinculado_sigue_institucional` cierra el otro lado: un formato ya
vinculado **no puede volverse personal** sin desvincularlo primero. Uno sin vínculos sí puede, y
entonces tiene que recibir en la misma escritura su dueño y su proceso: un formato personal los
lleva siempre en su propia fila (`owner_person_id` y `owner_process_id`), y uno oficial nunca.

**Con eso el vínculo dice una sola cosa** desde el 2026-12-04: «la institución exige este formato al
lanzar». Que un formato personal pertenezca a un proceso ya no pasa por aquí.

**No lo cubre el disparador de arriba**, y no es un olvido suyo: ése compara el **proceso**, no de
quién es el formato. Son dos garantías independientes sobre la misma tabla. Hasta esa fecha la combinación
era **alcanzable y no la validaba nadie** —ni un `CHECK`, ni un disparador, ni un guardia de
JavaScript—, lo que se comprobó provocándola.

**Por qué disparadores y no un `CHECK`.** La regla cruza dos tablas: el vínculo apunta a una
**edición** y la propiedad vive en su **catálogo**, y un `CHECK` sólo ve su propia fila. Copiar
`propiedad` a `ediciones_de_formato` para exigirlo con una clave ajena compuesta sería la misma duplicación
que se acaba de quitar dos veces.

:::

## Los dos ejes viajan con el clon

Versionar una configuración copia sus
vínculos, y las dos columnas son `NOT NULL` con valor por defecto: dejarlas fuera de la copia no da
error, convierte en única y fija —en silencio— toda entrega múltiple o de recorrido libre. Como
clonar es lo que hace la actualización guiada de plantillas, cada actualización deshacía lo
configurado. Le pasó al «Proceso por defecto» en la base de dev cuando esto era una sola columna: su
vínculo original era de recorrido libre y el de la configuración activa salió con el valor por
defecto. Hoy `cloneProcessDefinitionChildren()`
(`backend/services/admin/processes/processDefinitionVersion.js`) selecciona e inserta `emision` y
`recorrido` explícitamente. Si añades una columna de datos a esta tabla, añádela también ahí.

## Las dos versiones: la del formato y la de la configuración

El vínculo une dos cosas que cambian de versión por separado: una edición del formato y una versión
de la configuración de una línea. La regla entre las dos es una sola y va en un sentido:
**un formato nuevo obliga a una versión nueva de la configuración, y no al revés.** Añadir un
documento al paquete no reedita los formatos que ya estaban.

Una versión que ya no es borrador es una foto de lo que se lanzó con ella. La base lo sostiene con
tres candados, que son disparadores para valer por cualquier vía de escritura:

| Candado | Qué impide | Disparador |
|---|---|---|
| Los vínculos sólo se tocan en borrador | crear, cambiar o borrar un vínculo de una versión vigente o retirada, y moverlo de una versión a otra | `trg_vinculo_solo_en_borrador` |
| Una edición por formato | que una versión lleve dos ediciones del mismo formato (al lanzar saldrían dos documentos por puesto) | `trg_vinculo_una_edicion_por_formato` |
| Vigente sólo con publicadas | que una versión vigente apunte a una edición en borrador o retirada | `trg_activa_solo_ediciones_de_formato_publicadas` y `trg_edicion_en_uso_sigue_publicada` |

El tercero se comprueba **al confirmar la transacción**, no en cada sentencia. Publicar una edición
exige retirar antes la anterior, así que a mitad de camino las versiones vigentes que la usaban
apuntan a una retirada; lo que se exige es que al terminar ninguna siga así.

### El arrastre: publicar mueve a todas las líneas que usan el formato

Dos líneas del mismo proceso pueden compartir un formato. Cuando se publica su edición nueva, cada
línea que tenía vigente la anterior recibe en la misma transacción su versión siguiente: una copia
de la vigente con ese entregable movido a la edición publicada, ya activa. La vigente anterior queda
retirada con su edición, y las tareas lanzadas con ella siguen con ella.

- El número de la versión arrastrada es un **parche** de la vigente (1.2.0 → 1.2.1). Así no le quita
  el número a un borrador que la línea tenga en preparación (1.3.0).
- Un borrador que apuntaba a la edición retirada pasa a la publicada sin sacar versión: un borrador
  no es una foto.
- Publican tres caminos —publicar una edición, activar una versión con plantillas en borrador y la
  actualización guiada— y los tres llaman a `arrastrarLineasALaEdicionPublicada()`
  (`backend/services/admin/processes/processDefinitionVersion.js`). Si un camino nuevo publica sin
  llamarla, el tercer candado deshace la transacción.
- Retirar a mano una edición que una versión vigente usa, sin publicar otra, se rechaza: primero se
  retira o se sustituye la versión que la usa.

La pantalla lo dice antes de hacerlo. El botón de publicar del editor de plantillas abre una
advertencia con las líneas que cambian de versión, y el resumen de «qué cambia al activar» las
lista cuando activar una versión publica plantillas. Las dos leen lo mismo:
`GET /admin/sql/ediciones_de_formato/:id/alcance-de-publicar` y el campo `arrastre` del resumen de activación.

El resumen de activación compara, plantilla por plantilla, el vínculo de la versión que se activa con el de la vigente: la versión de la edición,
la emisión y el recorrido. Una plantilla cuya emisión o cuyo recorrido cambia sale como «Cambia»
aunque su edición sea la misma, y dice de qué a qué con los rótulos de pantalla («Emisión: Múltiple →
Única»). Cada fila lleva en `cambios` los campos que difieren (`version`, `emision`, `recorrido`) con
su valor anterior y el nuevo; la comparación está en
`backend/services/admin/templates/diffDeActivacion.js`.

Guardar el borrador de una plantilla indicando una versión vigente ya no la toca: la plantilla entra
en el borrador de trabajo de esa línea, que se prepara si no existe.

## Qué cuelga del vínculo aguas abajo

El vínculo no desaparece al dispararse el proceso: cada entregable concreto de plantilla
institucional guarda de qué vínculo nació (`task_items.vinculo_id`), y esa referencia forma parte de
su identidad. El entregable de plantilla **personal** es el único que no tiene vínculo: apunta a su
edición directamente, y la vista `plantilla_del_entregable` resuelve los dos casos.
El detalle está en [El entregable concreto](/modelo/entregable-concreto/).

```mermaid
erDiagram
  ediciones_de_proceso ||--o{ vinculos : "declara que se entrega"
  ediciones_de_formato ||--o{ vinculos : "con esta edicion"
  vinculos ||--o{ task_items : "materializa"

  vinculos {
    int id PK "EL VINCULO"
    int edicion_de_proceso_id FK "que configuracion"
    int edicion_id FK "que edicion de la plantilla"
    int sort_order "orden entre los documentos del proceso"
    text emision "unica, multiple -- CHECK, default unica"
    text recorrido "fijo, libre -- CHECK, default fijo"
    timestamp created_at
  }
```
