---
title: "El recorrido del documento: quién hace cada paso"
description: "Una receta de pasos que nombran una forma de encontrar a la persona en vez de a la persona, y una ejecución que reparte turnos. Lo mismo para entregar y para firmar."
sidebar:
  label: "11 · El recorrido del documento"
  order: 11
---

Antes de que un documento quede cerrado puede tener que pasar por varias manos: quien lo redacta,
quien lo revisa, quien lo aprueba, quien lo firma. Eso es el **recorrido**.

:::note[Eran dos capítulos, y es uno]

Hasta el **2026-10-09** esto se contaba dos veces —«el flujo de entrega» y «el flujo de firma»— con
dos juegos de cuatro tablas cada uno, simétricos columna por columna. Eran el mismo mecanismo: lo
único que cambia entre entregar y firmar es **la acción que se pide**. El capítulo siguiente,
[la firma](/modelo/flujo-de-firma/), cuenta ya sólo lo que la firma tiene de propio.

:::

El recorrido se cuenta en dos mitades, y conviene no mezclarlas:

| | Qué es | Tablas |
|---|---|---|
| **La receta** | lo que alguien DECLARA que hay que hacer | `pasos_declarados` · `participantes_declarados` |
| **La ejecución** | la ronda en marcha, y a quién le tocó | `recorridos` · `turnos` |

## La receta: un paso lleva su propio origen

Un **paso** (`pasos_declarados`) tiene una `accion` —`entrega` o `firma`—, un `orden`, y un origen.
El origen son dos columnas **excluyentes**:

| Portador | Qué receta es |
|---|---|
| `edicion_id` | la receta **autorada en la edición de plantilla**, compartida por todas las configuraciones donde esté enlazada |
| `task_item_id` | la receta **definida al enviar** un entregable concreto, con recorrido `libre` |

Lo exige la base con un `CHECK` que cuenta cuántos van rellenos y pide **exactamente uno**. Ni los
dos a la vez, ni ninguno — un paso sin origen no lo encontraría nadie.

El resolutor baja **dos escalones por prioridad**: primero la receta del entregable, después la de la
edición. Si el entregable tiene la suya, manda, y la de la edición ni se mira.

:::note[Y ya no hay cabecera que buscar]

Cada lado tenía una **cabecera** (`fill_flow_templates`, `signature_flow_templates`) que le daba
nombre y de la que colgaban los pasos. De sus siete columnas sólo se leían dos —`id` e `is_active`—:
`name` se escribía y no se consultaba nunca, y `description` no la tocaba nadie. Resolver la receta
costaba dos consultas: la cabecera y luego sus pasos.

Hubo además un **tercer portador**, `vinculo_id`, y murió antes: nadie lo escribía, la puerta de
publicación lo excluía explícitamente —así que un recorrido colgado del vínculo no podía publicar
nada— y era justo lo que hacía imposible el `CHECK`, porque las filas de runtime llevaban dos
portadores a la vez.

Un vínculo sigue alcanzando su receta, pero **a través de la edición que enlaza**. Y eso tiene una
consecuencia que conviene saber: desenlazar una plantilla de una configuración **no borra su
receta**, porque la receta nunca fue del vínculo.

:::

## Cómo dice un paso a quién le toca

Un paso no nombra a una persona: nombra **una forma de encontrarla**, y la resuelve en el momento.
Eso lo declara cada **participante** (`participantes_declarados`), y un paso tiene de uno a N: la
entrega pide a una, la firma puede pedir a varias.

`resolver_type` está cerrado por `CHECK` y admite exactamente cuatro valores:

- **`task_assignee`** — el responsable del entregable, quien tenga el turno abierto en ese instante.
  Es el que sobrevive a los relevos.
- **`cargo_in_scope`** — por cargo dentro de un ámbito: «el decano de la facultad a la que pertenece
  esto».
- **`specific_person`** — una persona concreta. La base lo admite, pero el formulario sólo lo ofrece
  en plantillas de ámbito personal (*ad hoc*), no en las oficiales.
- **`ancestor_unit_head`** — la jefatura de la unidad que está **N niveles arriba** de la del
  documento: «quien dirige mi Escuela», dicho sin nombrar ni el cargo ni la Escuela. Sólo se ofrece
  en plantillas institucionales, y no al definir el recorrido en el momento de encargar.

El ámbito lo dice `unit_scope_type`, también cerrado por `CHECK`, y son **cuatro**: `unit_exact` —la
unidad escrita en el participante—, `context_exact` —la del propio documento—, `unit_type` —todas
las unidades de un tipo: «los directores de Escuela»— y `all_units`, que no acota.

**El ámbito sólo existe en un participante por cargo.** Dice dónde se busca el cargo, y los otros
tres resolutores no buscan un cargo en ningún sitio: en ellos `unit_scope_type` y `unit_id` van
vacíos. Lo impone la base con una sola restricción, `ck_participantes_ambito`, que tiene dos mitades:

| El participante es | `unit_scope_type` | Lo demás |
|---|---|---|
| `cargo_in_scope` | obligatorio | lleva cargo, y cada ámbito lleva su columna y ninguna otra: `unit_exact` la unidad, `unit_type` el tipo en `unit_type_id`, `context_exact` y `all_units` nada |
| `task_assignee`, `specific_person` o `ancestor_unit_head` | vacío | `unit_id` vacío también |

Un «por cargo» sin cargo o sin ámbito se rechaza: antes el primero se guardaba y no convocaba a
nadie. Y un ámbito en un paso que no es por cargo se rechaza igual. La columna no tiene valor por
defecto.

:::note[Antes guardaba un relleno]
`unit_scope_type` era obligatoria, así que los dos escritores dejaban un valor en todo paso que no
fuera por cargo: `unit_exact` en la entrega y `context_exact` en la firma, herencia de dos tablas que
ya no existen. La misma clase de participante quedaba escrita de dos formas, ninguna cambiaba a quién
le tocaba el paso, y ese relleno era lo que impedía exigir la forma completa. Desde F25.P5.T7 «no
aplica» se dice dejando la columna vacía.
:::

### La jefatura de arriba no lleva cargo ni ámbito

`ancestor_unit_head` no dice dónde buscar un cargo: dice **cuánto subir**. Lleva dos columnas
propias y ninguna de las del cargo:

| Columna | Qué dice |
|---|---|
| `relation_type_id` | por qué relación del organigrama se sube (`relation_unit_types`). Sólo se ofrecen y se aceptan las relaciones **de herencia** (`is_inheritance_allowed`), que son las que hacen jerarquía: hoy, la orgánica. «Es órgano de» no lo es, y por ella un órgano colegiado subiría a la jefatura de la unidad de la que es órgano |
| `niveles` | cuántos escalones, de 1 a 10 |

Se parte de la unidad del documento —la misma que usa `context_exact`— y se sube por el **árbol
vigente** (`unit_arbol_vigente`) exactamente ese número de niveles. El paso llega a quien ocupa hoy
el puesto marcado como jefatura de esa unidad (`unit_positions.is_unit_head`), si el puesto rige.

- **Exactamente el nivel N, no la cadena.** Con dos niveles firma la jefatura de dos unidades más
  arriba, no ésa y la de en medio. «Mi jefe» es una persona.
- **No se sube «hasta encontrar».** Si N niveles arriba no hay unidad, si esa unidad no tiene ningún
  puesto marcado como jefatura o si la jefatura está vacante, el paso no convoca a nadie: su turno
  queda **aparcado**, sin persona, igual que el de un cargo sin ocupante. Se ocupa solo la próxima
  vez que el recorrido se asegura y ya hay a quién llamar.
- **Sólo sube.** No hay forma de declarar «las unidades de abajo»: el informe de una Escuela vería
  cambiar sus firmantes cada vez que se creara una carrera.

Dos restricciones lo cierran en la base. `ck_participantes_subida` exige que la subida vaya
**completa y sola** —relación y niveles, sin cargo, sin unidad y sin tipo de unidad— y que en los
otros tres resolutores las dos columnas vayan vacías. `ck_participantes_niveles` pone el techo: con
un nivel exacto y acotado la consulta sube N pasos y para, haya lo que haya en el organigrama.

Para este resolutor `unit_scope_type` **no significa nada**, como tampoco para `task_assignee` ni
para `specific_person`: en los tres va vacío, y `ck_participantes_ambito` rechaza la fila que lo
lleve.

### Dónde lo ve quien es convocado desde otra unidad

Un paso puede caerle a alguien que no es de la unidad de la tarea: la jefatura de una unidad superior
recibe el entregable de una Carrera, y un «por cargo» con `unit_exact` lo manda a otra oficina. Esa
persona lo encuentra en el menú **bajo su propia unidad**, no bajo la de la tarea. En el tablero de
«Mis procesos» (`/home/procesos`) el panel se pide sin unidad, y el carril «por unidad» es el del
puesto responsable del entregable.

La unidad desde la que se convoca un turno se deduce, de lo más firme a lo más laxo: la del puesto
desde el que se convocó a la persona, que el turno anota (`turnos.puesto_id`), la unidad que el
paso declara (`participantes_declarados.unit_id`), la del puesto del convocado si hoy ocupa uno
solo, la del puesto responsable del entregable y, al final, la de la tarea (`tasks.scope_unit_id`).
El menú cuelga el proceso de esa unidad, y el panel, cuando la pantalla le pide una unidad, devuelve
las tareas que **son** de ella y las de otra unidad en las que la persona tiene un turno convocado
desde ella. Las dos consultas componen la misma expresión (`services/users/unidadQueConvoca.js`).

- **No amplía lo que se ve.** Pedir el panel con una unidad devuelve siempre un subconjunto de lo
  que devuelve sin ella, y de cada tarea sólo viajan los entregables en los que la persona
  participa. La jefatura convocada para un entregable de la tarea no recibe los demás.
- **Varios puestos y un paso sin unidad.** El turno anota desde qué puesto se convocó a la persona
  (`turnos.puesto_id`), así que quien ocupa varios puestos y es convocado como jefatura superior ve
  el proceso bajo su puesto de jefatura y no bajo los demás. Lo escribe quien materializa el turno,
  y sólo cuando el participante encuentra a la persona por un puesto y por uno solo: «por cargo» y
  «la jefatura de una unidad superior». Va vacío para el responsable del entregable, para la persona
  concreta, para el turno aparcado y cuando a la misma persona la encuentran dos puestos (no se
  elige uno); entonces rigen los escalones siguientes. El dato sólo se cree mientras la persona siga
  ocupando ese puesto, y se borra si el turno cambia de persona.

:::note[Antes el panel venía vacío]
El panel filtraba por la unidad de la tarea y el menú colgaba por la del convocado. Coinciden
mientras el convocado es de la unidad del entregable; cuando no, el proceso aparecía en el menú con
cero entregables y el turno no se podía responder desde «Mis procesos». Pasaba con los dos
resolutores que convocan fuera, no sólo con `ancestor_unit_head`.
:::

:::note[De seis resolutores a tres, de seis ámbitos a cuatro, y el criterio que los mató]

El criterio es del dueño y sigue vigente: **lo que la web no autora, no existe**.

`document_owner`, `position`, `manual_pick` y los ámbitos `context_subtree` y
`context_ancestor_type` salieron del `CHECK` cuando el `meta.yaml` —su único productor— desapareció.
Pero **sobrevivieron un año más en el código**, y eso es lo interesante: el lado de la firma guardaba
sus firmantes en un JSONB que ningún `CHECK` cubría, así que un valor retirado podía llegar por ahí
y borrar sus ramas habría dejado el paso **sin firmante y en silencio**. Era el defecto 1.19.

Con los participantes **en filas**, el valor retirado no se puede ni insertar, y las ramas se fueron.
Con ellos cayeron `unit_subtree` y `unit_type`, y `relation_type_id`, `position_id` y
`unit_type_id`, cuyos únicos lectores eran esas ramas.

**El cuarto resolutor llegó después, y por el camino contrario.** `ancestor_unit_head` no es uno de
los retirados que vuelve: entró cuando la pantalla empezó a autorarlo, con sus dos columnas
(`relation_type_id` vuelve con él, ahora con lector) y sus dos restricciones.

**`unit_type` volvió, y su retirada fue un error de medición.** Se fue con el motivo «ninguna
pantalla lo produce», y era falso: el editor de pasos ofrecía «En un tipo de unidad…» en plantillas
institucionales. Elegirlo y guardar devolvía un error, porque no quedaba columna donde dejar el
tipo. El criterio seguía siendo el bueno —lo que la web autora, existe—; lo que falló fue mirar qué
autoraba la web. `unit_subtree` sigue fuera.

:::

:::caution[Y tres columnas más que parecían funcionalidad]

| Columna | Qué se midió |
|---|---|
| `selection_mode` | sus tres valores se fueron. `auto_one` era «quédate con UNO», implementado como `ORDER BY person_id` + quedarse el primero: o sea **el id más bajo**, que no es una regla de negocio. `manual` no lo podía crear ninguna pantalla. Con los dos fuera quedaba un valor, y una columna con un valor no es una columna |
| `is_required` | sus dos valores no eran «obligatorio / opcional». Con `1` el recorrido no abre y lo dice; con `0` abría y el paso quedaba **aparcado** esperando a alguien que nadie podía resolver — un bloqueo silencioso y más tarde. Queda el comportamiento de `1` para todo paso |
| `can_reject` | **derivada y muerta**: se escribía como `orden > 1` en tres sitios y no la leía nadie. Había tres reglas para la misma idea y ninguna era la otra: la columna, el guard (que no mira ni el orden ni la columna) y el frontend (que decide por `resolver_type`). Desde D-56 la regla vuelve a ser el orden, pero calculada al servir el entregable, no guardada (ver [quién devuelve y quién rechaza](#quién-devuelve-y-quién-rechaza)) |

:::

## Cuando el documento echa a andar

Al ponerse en marcha, la receta se convierte en un **recorrido** (`recorridos`) pegado a la ronda
concreta, que lleva su estado y por qué paso va en `paso_actual`. Los turnos de **todos** los pasos
se crean al ponerse en marcha, así que tener un turno no es que te toque: aprobar, devolver o
rechazar un paso al que el recorrido aún no ha llegado lo rechaza el servidor con un 409, igual que
firmar fuera de turno. Un índice único sobre
`(document_version_id, accion)` garantiza **un solo recorrido de cada acción por ronda**.

### Quién devuelve y quién rechaza

El primer paso de la entrega **entrega**; los siguientes **revisan** lo entregado. Devolver reabre
el paso anterior y rechazar cierra el recorrido, así que las dos acciones son sólo de **quien tiene
el turno vigente de un paso de entrega posterior al primero**, con ese turno pendiente o en curso
(D-56). Quien entrega el paso 1 —también quien recibe un encargo— envía, y no puede rechazar su
propia entrega ni anular el encargo.

La regla la calcula el servidor en un solo sitio (`backend/services/documents/reglaDeRevision.js`)
y la usa dos veces: la manda con cada entregable en `actions.can_return` y `actions.can_reject`,
que es lo que lee la pantalla para ofrecer los botones y para rotular la acción principal
(«Enviar» en el paso 1, «Aprobar» en los demás); y `assertFillActionAllowed` responde **403** a
devolver o rechazar en el paso 1 aunque se pida por API. Hasta el 2026-12-09 la pantalla lo
deducía por la clase de resolutor del paso, en dos copias que no coincidían, y el servidor dejaba
hacer las dos cosas en el paso 1.

Un turno **manual sin persona** sigue operándolo cualquiera que lo vea —el mismo «auto-reclamo»
que al iniciarlo—, ahora sólo fuera del paso 1. Qué debe pasar con él está pendiente de decidir.

Cada participante del paso genera uno o varios **turnos** (`turnos`) dirigidos a una persona. Y un
turno apunta al **participante** que lo produjo, no sólo al paso: así se sabe de qué declaración
salió, que es lo que permite distinguir los tres turnos de un paso con tres firmantes.

Los estados están cerrados por `CHECK`, y son **un vocabulario** para los dos lados y los dos
niveles (ver [los vocabularios de estado](/modelo/vocabularios-de-estado/)):

| Tabla | Estados admitidos |
|---|---|
| `recorridos.estado` | `pendiente` · `en_progreso` · `completado` · `rechazado` · `cancelado` |
| `turnos.estado` | los cinco anteriores más `devuelto`, que **sólo existe en la entrega** — y un `CHECK` lo impone |

El turno guarda además `manual` —si a esa persona la eligieron a mano—, cuándo se pidió, cuándo se
notificó, cuándo se respondió y una nota de respuesta.

:::note[La acción está en las DOS tablas, y es a propósito]

`turnos` repite la `accion` de su recorrido porque **la clave ajena es compuesta**:
`(recorrido_id, accion)` referencia a `(id, accion)`. Es lo que impide que un turno diga una acción
distinta de la de su recorrido — y lo necesita el `CHECK` de `devuelto`, que tiene que poder verla.

:::

```mermaid
erDiagram
  ediciones_de_formato ||--o{ pasos_declarados : "receta autorada"
  task_items ||--o{ pasos_declarados : "receta definida al enviar"
  pasos_declarados ||--o{ participantes_declarados : "1..N participantes"
  cargos ||--o{ participantes_declarados : "por cargo en ambito"
  relation_unit_types ||--o{ participantes_declarados : "por esta relacion se sube"
  units ||--o{ participantes_declarados : "en esta unidad"
  persons ||--o{ participantes_declarados : "persona concreta"
  document_versions ||--o{ recorridos : "para esta ronda"
  recorridos ||--o{ turnos : "reparte turnos"
  participantes_declarados ||--o{ turnos : "de esta declaracion"
  persons ||--o{ turnos : "le toca a"

  pasos_declarados {
    int id PK "UN PASO"
    text accion "CHECK: entrega, firma"
    int edicion_id FK "origen 1: lo autorado"
    int task_item_id FK "origen 2: lo definido al enviar"
    int orden "posicion en el recorrido"
    varchar code "identificador estable"
    varchar nombre "nombre que escribe la persona"
    timestamp created_at
  }
  participantes_declarados {
    int id PK "QUIEN HACE EL PASO"
    int paso_id FK
    int orden "su posicion dentro del paso"
    text resolver_type "CHECK: 4 valores"
    int persona_id FK
    int cargo_id FK
    text unit_scope_type "CHECK: 4 valores; solo con cargo, vacio en los demas"
    int unit_id FK "solo en el ambito unit_exact"
    int unit_type_id FK "solo en el ambito unit_type"
    int relation_type_id FK "solo en la jefatura de arriba"
    smallint niveles "solo en la jefatura de arriba; de 1 a 10"
    varchar slot "el hueco de firma; nulo en entrega"
    timestamp created_at
  }
  recorridos {
    int id PK "LA RONDA EN MARCHA"
    int document_version_id FK "unico por ronda y accion"
    text accion "CHECK: entrega, firma"
    text estado "CHECK: 5 valores"
    int paso_actual "por que paso va"
    timestamp created_at
    timestamp updated_at
  }
  turnos {
    int id PK "A QUIEN LE TOCO"
    int recorrido_id FK "la FK es COMPUESTA con accion"
    text accion "CHECK: entrega, firma"
    int participante_id FK "de que declaracion salio"
    int persona_id FK
    int puesto_id FK "desde que puesto se la convoco"
    text estado "CHECK: 6 valores"
    smallint manual
    timestamp solicitado
    timestamp notificado
    timestamp respondido
    varchar nota_respuesta
  }
```

Lo que la **firma** añade sobre esto —el hueco en el papel y el segundo eje del resultado— está en
[el capítulo siguiente](/modelo/flujo-de-firma/).
