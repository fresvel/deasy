---
title: "El proceso: qué se hace, y en qué versión de sus reglas"
description: "Un proceso es solo un nombre. Las reglas viven en la configuración, que no se edita: se versiona. Y todo ocurre dentro de un periodo."
sidebar:
  label: "3 · El proceso"
  order: 3
---

Un **proceso** (`processes`) es apenas un nombre: «Evaluación docente», «Informe semestral». No
contiene reglas. Puede colgar de otro proceso, formando un árbol: de cuál, y desde cuándo, lo dice
`process_relations` (ver [De qué proceso cuelga](#de-qué-proceso-cuelga-y-desde-cuándo)).

Las reglas viven un piso más abajo, en la **configuración** (`ediciones_de_proceso`). Y aquí
está la primera decisión de diseño importante: **una configuración no se edita, se versiona**. Cuando
cambian las reglas nace una versión nueva y la anterior se retira. La retirada no se borra: se queda
como registro de cómo se hacían las cosas entonces.

Cada configuración tiene tres estados, cerrados por un `CHECK`: `draft` mientras se prepara, `active`
cuando rige, y `retired` cuando la sustituyó otra. **Solo puede haber una activa por línea**, y de
nuevo es la base quien lo garantiza: la columna generada `active_series_flag` más el índice único
`uq_process_definition_one_active_linea` sobre `(linea_id, active_series_flag)` lo hacen imposible.

:::caution[Dónde se impone cada mitad de «no se edita, se versiona»]

Son dos mecanismos distintos, y conviene no confundirlos.

**La base** impone la unicidad de la activa (índice), y **un trigger**
(`trg_ediciones_de_proceso_before_update`) impide pasar a `active` una configuración que no
tenga al menos una regla de alcance activa *y* un tipo de periodo activo — con mensaje de error en
español.

**El servicio** impone la inmutabilidad: `ensureDraftDefinitionContext` rechaza tocar las reglas, los
vínculos a plantilla o los tipos de periodo de una configuración que no esté en `draft`. Eso no está
en el esquema, así que una escritura directa a la base sí podría saltárselo.

:::

## Las dos coordenadas de una configuración

Una configuración no se identifica solo por su proceso. Lleva dos coordenadas más, y cada una
responde a una pregunta distinta:

- **La línea** (`lineas`) — **de quién es la obligación y dónde vive**, los dos ejes juntos. Es la
  identidad de la configuración.
- **La vigencia** (`effective_from`, obligatoria, y `effective_to`, opcional) — desde cuándo rige y
  hasta cuándo. Es historia y la escribe la base, no una persona: al crear un borrador sin fecha
  pone la de ese día (o el inicio de su línea, si la línea empieza después), al activarlo la vuelve
  a poner con el día de la activación y al retirarlo pone el día del retiro. Lo hace el disparador
  `trg_fechas_de_la_version`; ni el asistente ni el modal de la línea mandan fecha.
- **La nota** (`description`) — qué cambió en esta versión. Nace vacía: no se copia de la anterior.

Junto a ellas va `version`, la etiqueta de versión de las reglas (`1.0.0` en la que siembra
el arranque). **La pareja `(línea, versión)` es única.**

Y **esa pareja es también su nombre**: la configuración no tiene columna de nombre. Se compone al
leerla —«*Informe de Gestión Docente · 1.0.0*»— con una función del esquema,
`nombre_configuracion(nombre de la línea, versión)`, igual que su proceso se lee de la línea.

:::note[Aquí hubo una columna `name`, y era una copia caducada]

Hasta el **2026-10-14** el nombre era una columna, escrita con el valor de `lineas.nombre`. Fallaba
por los dos lados:

- **No distinguía.** Dos configuraciones de la misma línea tenían el **mismo** nombre. En la base
  sembrada, la `1.0.0` y la `1.1.0` de la línea del «Proceso por defecto» decían las dos *«Proceso
  por defecto»*: la columna que servía para nombrar no servía para identificar.
- **Se quedaba atrás.** Renombrar la línea no actualizaba sus configuraciones. Había una rutina de
  resincronización, pero colgaba del único disparador que ya no podía cambiar nada —renombrar el
  **proceso**, cuando el nombre pasó a ser el de la línea— y **no existía ningún gancho de
  `lineas`**. Se provocó en el navegador antes de quitarla: las dos configuraciones se quedaron con
  el nombre viejo.

Con la columna se fueron **tres** sitios que la reparaban (la rutina, el gancho del renombrado y una
reescritura en cada guardado), y la ambigüedad desapareció sola al derivar la identidad entera. El
detalle medido está en el frente 25 del plan.

:::

:::note[Aquí había una tercera coordenada, y era una copia]

Hasta el **2026-10-11** había una «variación»: una etiqueta de texto en la configuración, con valor
`general` por defecto, y la identidad era el trío *(proceso, variación, versión)*. Esa etiqueta era
**una copia** del `code` de la serie, arrastrada por un gancho del CRUD que **no era transaccional** —
y los dos índices únicos de la tabla estaban **sobre la copia**, no sobre el dato. Peor: el arranque
usaba dos constantes para una sola cosa, así que en una base recién sembrada **todas** las
configuraciones tenían la etiqueta distinta de su origen.

Hoy la identidad es la **línea**, que es una columna y un `id`. El detalle medido está en el frente
25 del plan.

:::

:::note[La LÍNEA sustituyó a la serie, y por qué]

El **2026-10-11** la tabla **`lineas`** ocupó el sitio de la serie y de la variación. No es un
sinónimo: una línea lleva **los dos ejes a la vez** —`cargo_id` (el quién) y el
alcance (el dónde: `unit_scope_type` con `all_units`, `unit_type` o `unit_exact`)— mientras la serie admite **uno
o el otro**, nunca los dos.

Y desde el **2026-10-15** lleva también `recipient_policy`, el **tercer estado del quién**: un
`cargo_id` sabe decir «este cargo» y «cualquiera», y no sabe decir **«el que manda aquí»** —porque el
cargo de la jefatura varía por tipo de unidad—. Vivía en una tabla aparte; está contado en
[el reparto](/modelo/reparto/).

**Y eso era la causa de un problema real.** Los cargos del catálogo son genéricos —`Coordinador`,
`Docente`, `Director`…: no existe «Coordinador de Carrera»—, así que una obligación como *«el Informe
de Investigación Formativa de los Coordinadores de Carrera»* necesita cargo **y** tipo de unidad. Al
no caber en la serie, el otro eje había que ponerlo en la regla de reparto — y se podía elegir cuál
iba dónde. Las dos formas pasan, significan cosas distintas y en pantalla se ven iguales: **la
variación estaba partida en dos tablas**.

La línea trae además dos cosas que hoy no se pueden expresar:

- **Nombre propio.** El de la serie se derivaba con `slugify(cargo.name)`, así que renombrar un cargo
  disparaba dos cascadas.
- **Linaje y vigencia** (`linea_anterior_id`, `effective_from`/`effective_to`), que contestan *«¿cambió
  de manos esta obligación?»*. Hoy no se puede saber: la serie se elige **en cada versión**, así que
  «v1 por Coordinador, v2 por Director» es escribible y produce una historia falsa. Suceder a una
  línea **obliga a haberla retirado antes**, y lo impone la base. El enlace a la línea anterior **sí
  se puede corregir** —es el único linaje que escribe una persona—, y la base sólo rechaza el cambio
  que cerraría un círculo: «El cambio cerraría un círculo: «A» ya viene de «B»».

  Dos cosas que el linaje **permite a propósito**, y que el formulario de líneas avisa sin bloquear:
  que la línea anterior **ya tenga otra sucesora** —una obligación que se parte en dos— y que la
  línea anterior **sea de otro proceso** —una obligación que cambia de proceso—. La segunda es la
  única forma de escribir ese hecho, porque el proceso de una línea no cambia una vez creada. El
  buscador de «Sucede a la línea» enseña el proceso de cada línea, para no elegir a ciegas. La
  fusión —dos líneas que se juntan en una— no se puede declarar con una sola columna.

El arranque siembra la del «Proceso por defecto» —`cargo_id` vacío,
`recipient_policy = 'all_matches'` y `unit_scope_type = 'all_units'`, porque un memo lo escribe quien
lo necesita donde lo necesita—, y
con la serie se fueron **seis mecanismos**: el eje único y su `CHECK`, el `code` derivado, las dos
cascadas no transaccionales que se disparaban al renombrar un cargo, el recompositor de nombres y la
copia `variation_key`. El detalle medido está en el frente 25 del plan.

:::

## Cómo se ve en la pantalla: el nodo es la línea

En el mapa de procesos de `/admin` **el nodo es la línea**, no la configuración. Una persona reconoce
«el informe del coordinador de carrera»; no reconoce «la 1.1.0». Hasta el **2026-12-02** el mapa
dibujaba un nodo por cada fila de `ediciones_de_proceso`: la línea del «Proceso por defecto»
salía dos veces —una por versión— y una línea sin ninguna versión no salía.

La configuración se ve **dentro** del nodo, como lo que es: **la versión** de la línea. El nodo dice
quién debe y dónde **sólo si la línea lo acota** («Docente», «Unidades de tipo Carrera»): «cualquier
cargo · todas las unidades» es no acotar nada y no se escribe. En el pie van cuántos entregables tiene y la versión que rige («v1.2.0»). La que
se prepara va en una pastilla en la esquina del nodo («v1.3.0»), como las observaciones de una
unidad en el organigrama; pulsarla abre el borrador. Las retiradas no son nodos: se consultan en el
modal. Una línea que obliga y no tiene versión vigente se avisa en ámbar, porque no reparte nada.

El «+» del nodo **agrega un entregable**. Como lo que una línea entrega sólo cambia en su versión
siguiente, abre el modal en esa versión —la prepara si no existe— con el cursor en el buscador de
plantillas.

De la línea cuelgan sus **entregables**: los vínculos de la versión que se muestra —la vigente y, si
no hay, el borrador—. Y la **sucesión** (`linea_anterior_id`) se dibuja como una flecha distinta, en
otro color y por debajo de la fila, sólo entre dos líneas que se estén viendo; cruza de un proceso a
otro cuando la obligación cambió de proceso.

El modal de la línea tiene **dos pestañas**: «Qué entrega», que es a lo que se viene, e «Historial». Quien gestiona no piensa «voy a preparar
la versión siguiente», piensa «quiero cambiar lo que entrega esta línea», y el modal sigue ese orden:

| Parte | Qué dice | Qué se puede hacer |
|---|---|---|
| **Cabecera** | Quién debe y dónde, desde cuándo obliga, a quién sucede y quién la sucede, y el número de la versión que rige | **Renombrarla** y **Retirar línea**. El quién y el dónde no se cambian: si la obligación pasa a otras manos, se retira y otra línea la sucede |
| **Qué entrega** | Los vínculos de la versión vigente, con la edición, la emisión y el recorrido de cada uno, y en qué tipos de periodo corre | **Lanzar**, y **Cambiar lo que entrega** |
| **Historial** (segunda pestaña) | Las versiones retiradas, cada una con lo que entregaba | Sólo se leen |

**Retirar línea** abre otro modal encima, en tres pasos: qué pasa, desde cuándo y confirmar. Hace
en una sola operación lo que a mano no se podía, y en el único orden que la base admite:

1. descarta la versión en preparación, si la hay, con sus vínculos;
2. retira la versión que rige, con la fecha elegida;
3. pone esa fecha de fin a la línea.

La fecha es el **último día en que la línea obliga**. No puede ser anterior al inicio de la línea,
al de la versión que rige ni al fin de una versión ya retirada. Lo ya lanzado no se toca, y una
línea retirada no vuelve a regir.

**El día puede ser futuro**, que es como se deroga casi siempre una obligación. Entonces el paso 2
cambia: la versión que rige recibe esa fecha de fin pero sigue `active`, y la línea y ella rigen
hasta ese día, incluido. El borrador se descarta igual, al pulsar.

- Las consultas que preguntan qué rige hoy (el menú de la persona) comparan la fecha de fin con el
  día, así que dejan de ver la línea al día siguiente sin que nadie escriba nada.
- El estado lo cambia una tarea del backend, `VencimientosDeVersiones`: al arrancar y cada hora pasa
  a `retired` las versiones que siguen `active` con el último día ya pasado, sin tocar la fecha. No
  lleva lista de pendientes —lo deduce—, así que se repara sola y repetirla no hace nada. Hay un
  desfase de hasta una hora entre que pasa el día y el estado cambia.
- Una línea con el retiro ya fechado no ofrece «Retirar línea» otra vez: la fecha no se cambia ni se
  quita desde el modal.
- Con el día de hoy o uno pasado, la versión queda retirada en el acto y la línea deja de repartir
  ese mismo día, como antes.

«Cambiar lo que entrega» vuelve editable esa misma vista sobre el borrador —que se prepara como copia
de la vigente si no existía— y una franja dice que lo que rige no cambia hasta activar. Ahí se agregan
o quitan entregables, se eligen los periodos y se **activa**: entonces la vigente se retira. Se puede
volver sin perder lo hecho, y el modal avisa de que hay cambios en preparación.

Antes de activar, la pantalla dice qué le falta al borrador —al menos un entregable y un tipo de
periodo, que son las dos condiciones del trigger de activación— y qué cambia respecto de la vigente.

En la pantalla la palabra es **«versión»**. «Configuración» queda como el nombre de la tabla y de
su listado en la administración.

## El tiempo: periodos y tipos de periodo

**Un proceso declara su ciclo al crearse** (`processes.ciclo`, D-58): **periódico**, si corre por
periodos, o **permanente**, si está siempre disponible y no espera a que empiece un periodo. No tiene
valor por defecto: quien crea el proceso lo elige, y un proceso no puede quedar permanente por olvido.
Una vez lanzado, el ciclo **no cambia** (`trg_ciclo_del_proceso`): si cambia el ritmo, es otro
proceso.

Lo periódico ocurre dentro de un **periodo** (`terms`): «Semestre 2026-1». Cada periodo es de un
**tipo** (`term_types`), y una versión de un proceso periódico declara en qué tipos de periodo corre
(`periodos_de_edicion`, una fila por tipo). El esquema siembra tres tipos:

| Código | Nombre | Para qué |
|---|---|---|
| `SEM` | Semestre | Periodo académico semestral |
| `TRI` | Trimestre | Periodo académico trimestral |
| `INT` | Intensivo | Periodo académico intensivo |

**Lo permanente no tiene periodo.** Sus versiones no llevan tipo de periodo —la base rechaza uno con
`trg_periodos_solo_periodico`— y sus tareas y corridas tienen `term_id` vacío; las de un proceso
periódico, en cambio, lo llevan siempre. Las dos mitades las imponen `trg_tasks_periodo_segun_ciclo`
y `trg_process_runs_periodo_segun_ciclo`. Que un proceso sea permanente se pregunta en un solo sitio,
`proceso_es_permanente(proceso)`, que lee `ciclo`: de eso depende que lo suyo vaya al tablero de «Mis
procesos» o a su bandeja en «Bandejas» (`/home/bandejas`); la regla está en
[El vínculo](/modelo/vinculo/#un-proceso-es-permanente-o-periódico-nunca-las-dos-cosas) y las
pantallas en [el frontend](/frontend/#lo-que-una-persona-tiene-entre-manos-tres-naturalezas-dos-pantallas).

El ciclo limita además los **ejes** de sus vínculos (D-59): en un proceso periódico el recorrido es
fijo, y en uno permanente la emisión única es la puerta para encargar, libre y sin plantilla. Valen
cinco combinaciones. `trg_ciclo_del_proceso` lo rechaza por el lado del proceso y
`trg_combinacion_del_vinculo` por el del vínculo, con la misma función `combinacion_prohibida`; está
contado en [El vínculo](/modelo/vinculo/#la-base-no-deja-llegar-a-una-combinación-prohibida).

**El periodo es pertenencia, no la fuente de las fechas** (D-52): dice a qué ciclo pertenece una
tarea, y sus fechas son las de la tarea y las de cada entregable (`tasks.start_date`, `end_date`;
`task_items.start_date`, `end_date`). Lo permanente y el encargo libre no tienen periodo y llevan las
fechas de cada envío: un permanente lanzado empieza el día del lanzamiento y no tiene fin. Al
encargar se eligen las dos: la de inicio, que por defecto es hoy, y la de vencimiento, que es opcional
y no puede ser anterior a la de inicio. Sin vencimiento el encargo queda sin fecha de fin (`end_date`
vacío en la tarea y en el entregable): no vence nunca, que no es lo mismo que vencer el día en que
empieza.

:::note[Lo que hubo antes]

Hasta el frente 39 (D-58) lo permanente era un **cuarto tipo de periodo**, `PERM`, con un periodo
«Permanente» de 1900 a 9999 que existía sólo para que una tarea permanente tuviera a qué pertenecer.
Se ponía en cada versión, así que una propiedad del proceso se repetía por versión y hacía falta un
disparador (`trg_permanente_o_periodico`) para que dos versiones no se contradijeran. Se retiraron
los tres. Tampoco existe ya el tipo «Custom» (`CUS`): era el periodo que cada encargo libre se
inventaba para tener fechas, y se retiró cuando las fechas pasaron a ser de la tarea (D-52). No existe
un tipo anual.

:::

Un detalle del esquema que sorprende al consultarlo: `terms.name` es **único** y `end_date` es
**obligatoria**. No hay periodos sin final; lo que no termina no tiene periodo.

## Un proceso no está «activo»: tiene vidas

Desde el 2026-11-23 `processes` **no tiene `is_active`**. Tenía una bandera sin fecha, y apagarla no
decía cuándo dejó de existir el proceso, quién lo decidió ni con qué papel. Su vigencia vive en
**`process_vigencias`**, con **una fila por cada vez que el proceso ha regido**: puede regir,
suprimirse y volver a regir, y el hueco entre dos vidas queda a la vista.

De las dos fechas de un periodo —`vigente_desde` y `vigente_hasta`— **se lee** el estado:

| Estado | Cuándo | Qué significa |
|---|---|---|
| `borrador` | el proceso no tiene **ninguna** vida | Está registrado; todavía no existe oficialmente |
| `programado` | su vida aún no empieza | Tiene fecha y origen; todavía no rige |
| `vigente` | el inicio se cumplió y el fin no | Rige |
| `suprimido` | su última vida terminó | Dejó de regir. **El proceso se queda**, con todo lo que colgó de él, y se puede reactivar |

El estado **no se guarda**: depende del día en que se pregunta. Lo calcula la base con
`estado_de_vigencia(desde, hasta)` sobre el periodo que cuenta hoy —el que rige; si no hay, el
próximo; si tampoco, el último—, que es lo que da la vista `process_vigencia_actual`. Y `proceso_rige(id)`
es la única forma de preguntar si un proceso rige. La API lo devuelve como `estado`, y la pantalla
lo pinta como una pastilla.

Cinco reglas, y las cinco las impone la base:

- **Un proceso nace en borrador**, sin ninguna vida. Ponerlo en vigor es un paso aparte: abrirle una.
- **El periodo es semiabierto.** `vigente_hasta` es el primer día en que **ya no** rige.
- **La fecha de fin lleva su origen**, y un acto de fin no cuelga de una vida abierta.
- **El origen decide si hace falta un acto.** Una `reorganizacion` lo exige; la `carga_inicial` —lo
  que el sistema trae al instalarse— no. El acto está contado en
  [La organización](/modelo/organizacion/#el-papel-que-ordena-un-cambio--actos).
- **Dos vidas del mismo proceso no se solapan.** Lo impide una restricción de exclusión por rango de
  fechas, que pide la extensión btree_gist de PostgreSQL —la única del esquema—. Una vida abierta llega hasta el infinito,
  así que tampoco se puede abrir otra sin cerrar la anterior.

Las tres primeras son `CHECK`; como la fecha, el origen y el acto están en la misma fila, ninguna
necesita un disparador.

Lo que la persona ve en el menú son sólo los procesos **vigentes**. Un borrador se puede configurar
igual: el asistente lo ofrece, porque un proceso se arma antes de ponerlo en vigor. Pero si se activa
y se lanza la versión de un proceso que no rige, los entregables se emiten y nadie los ve en su menú
hasta que el proceso se pone en vigor: por eso el modal de activar y los dos de lanzar (el de un
periodo y el de la fila de una versión) lo avisan, sin impedirlo —preparar lo que empezará a regir
más adelante es legítimo—.

:::note[Por qué una tabla y no dos fechas en el proceso]
El primer intento, unas horas antes, guardaba las dos fechas en la fila del proceso. Admitía una sola
vida —reactivar habría sido crear otro proceso, que perdía la historia del anterior— y no se podía
repetir en las unidades: el acto apunta a la unidad que lo emite, la unidad apuntaría al acto que la
creó, y dos tablas que se apuntan una a otra no tienen orden en que crearse. Una tabla de periodos,
creada después de las dos, apunta a ambas sin círculo.
:::

:::caution[Lo que todavía no hace]
Esto vale para los tres nodos de la estructura: procesos, **unidades** y **puestos**.

### Qué sucede a un proceso que se suprime

Un proceso que se suprime puede **fundirse** con otro o **partirse** en varios, y eso se escribe en
`process_equivalencias`: una fila por cada sucesor de la vida que termina. Tiene la misma forma y las
mismas reglas que la de las unidades y los puestos
([La organización](/modelo/organizacion/#qué-sucede-a-lo-que-se-suprime)): el antecesor es una vida y
no el proceso, el sucesor tiene que regir ese día o después, y la fecha y el acto son los del fin de
esa vida.

### De qué proceso cuelga, y desde cuándo

Hasta el **2026-11-23** el padre de un proceso era una columna de `processes`. Una columna dice de
quién cuelga **hoy** y nada más: no dice de quién colgó ayer, y con fechas futuras «el padre actual»
depende del día y no se puede guardar. Ahora vive en **`process_relations`**, una fila por periodo,
con **la misma forma y las mismas reglas que la relación entre unidades**
([La organización](/modelo/organizacion/#de-quién-depende-una-unidad-y-desde-cuándo)): dos periodos
del mismo proceso no coinciden, una relación empieza cuando sus dos procesos ya rigen, la que ya
rige no se cambia ni se borra —se le pone fin y se abre otra—, la vida del proceso arrastra a su
relación, y ninguna relación cierra un ciclo: un proceso no acaba dependiendo de sí mismo, lo
escriba quien lo escriba.

Sus dos vistas son `process_arbol_vigente` (lo que rige hoy; la raíz es el proceso sin relación
vigente) y `process_relacion_actual` (lo que dibuja el mapa de procesos).

En la pantalla, mover un proceso cuya relación ya rige pregunta **desde cuándo** y con qué origen;
uno en borrador se mueve sin más. Y si el cambio tiene fecha futura, el modal lo dice: lo que se ve
es el padre de hoy.

### Qué se puede borrar

**Sólo lo que aún no ha regido.** La regla está puesta en la vida, y con eso alcanza para el nodo:

| | ¿Se borra? |
|---|---|
| Un nodo en **borrador** (sin vidas) | Sí |
| Una vida **programada** (empieza en el futuro) | Sí: se descarta entera, y el nodo vuelve a borrador |
| Una vida que **ya empezó** | No. Se le pone fecha de fin |
| Un nodo con alguna vida | No, mientras la tenga — y una vida empezada no se puede quitar |

Así que un nodo que rigió alguna vez no se borra nunca: se suprime. Y borrar un proceso tampoco se
lleva ya sus líneas, que es de donde cuelga su archivo. Tampoco está construido que la base impida **borrar** un
proceso que ya ha regido, ni la corrección con permiso propio: el origen `correccion` existe en el
vocabulario, pero la pantalla aún no lo ofrece.
:::

## El diagrama

```mermaid
erDiagram
  processes ||--o{ lineas : "tiene obligaciones"
  processes ||--o{ processes : "puede colgar de otro"
  processes ||--o{ process_vigencias : "sus vidas"
  processes ||--o{ process_relations : "padre"
  processes ||--o{ process_relations : "hijo"
  process_vigencias ||--o{ process_equivalencias : "la vida que termina"
  processes ||--o{ process_equivalencias : "lo sucede"
  lineas ||--o{ ediciones_de_proceso : "LA IDENTIDAD de una configuracion"
  lineas ||--o{ lineas : "EL LINAJE: sucede a otra"
  unit_types ||--o{ lineas : "el DONDE por tipo"
  units ||--o{ lineas : "el DONDE, una unidad"
  cargos ||--o{ lineas : "el QUIEN"
  ediciones_de_proceso ||--o{ periodos_de_edicion : "corre en estos tipos de periodo"
  term_types ||--o{ periodos_de_edicion : "tipo de periodo"
  term_types ||--o{ terms : "clasifica"

  processes {
    int id PK
    varchar name "Evaluacion docente"
    varchar slug "unico"
    text ciclo "periodico, permanente"
    timestamp created_at
  }
  process_relations {
    int id PK "UN PERIODO de dependencia"
    int parent_process_id FK
    int child_process_id FK
    date vigente_desde "desde cuando rige, vacio en un borrador"
    date vigente_hasta "primer dia en que ya no rige"
    text inicio_origen "carga_inicial, reorganizacion, correccion"
    int inicio_acto_id FK "el acto que la abrio"
    text fin_origen "carga_inicial, reorganizacion, correccion"
    int fin_acto_id FK "el acto que la cerro"
    timestamp created_at
    timestamp updated_at
  }
  process_equivalencias {
    int id PK "UN SUCESOR de una vida que termina"
    int antecesor_vigencia_id FK "la vida, no el proceso"
    int sucesor_process_id FK
    int registrado_por_person_id FK "lo escribe el sistema"
    timestamp created_at
  }
  process_vigencias {
    int id PK "UNA VIDA del proceso"
    int process_id FK
    date vigente_desde "desde cuando rige"
    date vigente_hasta "primer dia en que ya no rige"
    text inicio_origen "carga_inicial, reorganizacion, correccion"
    int inicio_acto_id FK "el acto que lo puso en vigor"
    text fin_origen "carga_inicial, reorganizacion, correccion"
    int fin_acto_id FK "el acto que lo suprimio"
    timestamp created_at
  }
  lineas {
    int id PK "LA OBLIGACION"
    int process_id FK
    varchar nombre "escrito por una persona"
    int cargo_id FK "el QUIEN; vacio = cualquier cargo"
    text recipient_policy "all_matches, unit_head"
    text unit_scope_type "all_units, unit_type, unit_exact"
    int unit_type_id FK "el DONDE, si es por tipo"
    int unit_id FK "el DONDE, si es una unidad"
    text unit_naturaleza "solo con all_units: jerarquica o colegiado; vacio = todas"
    int linea_anterior_id FK "EL LINAJE"
    date effective_from
    date effective_to
    timestamp created_at
  }
  ediciones_de_proceso {
    int id PK "LA CONFIGURACION"
    int linea_id FK "LA IDENTIDAD: la linea a la que pertenece, y de donde sale su proceso"
    varchar version "1.0.0"
    varchar description
    text status "draft, active, retired"
    smallint active_series_flag "generada, una sola activa por linea"
    date effective_from "obligatoria"
    date effective_to
    timestamp created_at
  }
  periodos_de_edicion {
    int id PK
    int edicion_de_proceso_id FK
    int term_type_id FK
    smallint is_active
    timestamp created_at
  }
  term_types {
    int id PK
    varchar code "SEM, TRI, INT"
    varchar name "Semestre, Trimestre, Intensivo"
    varchar description
    smallint is_active
    timestamp created_at
    timestamp updated_at
  }
  terms {
    int id PK "EL PERIODO"
    varchar name "Semestre 2026-1 (unico)"
    int term_type_id FK
    date start_date
    date end_date "obligatoria"
    smallint is_active
  }
```
