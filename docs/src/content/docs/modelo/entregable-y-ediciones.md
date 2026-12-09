---
title: "El entregable y sus ediciones: el libro y sus impresiones"
description: "La distinción que más confusión causa en el modelo documental: el entregable es la identidad de lo que hay que producir, y la edición es la impresión concreta que trae la maqueta, los formatos y los campos."
sidebar:
  label: "5 · Entregable y ediciones"
  order: 5
---

Aquí vive la distinción que más confusión causa si no se nombra bien, así que la nombro con una
metáfora y la sostengo toda la página.

Un **entregable** (`formatos`) es el *título del libro*: «Informe de Gestión Docente». Es la
identidad de la cosa que hay que producir. No tiene formato, ni campos, ni maqueta — solo nombre
(`code`, `display_name`, `description`) y, si es un entregable personal, de quién es y a qué proceso
pertenece (`owner_person_id` y `owner_process_id`). **Quién produce su PDF no se guarda aquí**: desde el 2026-10-04 cuelga de la
**edición** (`ediciones_de_formato.generador_id`), que puede quedar vacío.

**A qué línea de proceso sirve no está escrito aquí**, y desde el 2026-10-04 tampoco en ninguna otra
columna: lo dice el **vínculo** de su edición en `vinculos`, que sabe a qué
configuración está enlazada, y la configuración sabe su proceso y su variación. Hasta esa fecha
`formatos` llevaba dos columnas con la respuesta copiada —`owner_process_id` y
`owner_variation_key`—; ninguna de las 33 consultas que leen la tabla las seleccionaba, y su único
lector en todo el sistema era un guardia que comprobaba que coincidieran con el vínculo. Se
retiraron las tres cosas.

**La excepción es el entregable personal, y es la única.** Como no puede tener vínculo, su proceso
no se puede derivar de ninguno: lo lleva escrito en `owner_process_id`, que volvió el 2026-12-04 con
otro significado. La columna retirada la llevaban todos los entregables y repetía al vínculo; ésta
la lleva sólo el que no tiene vínculo, así que no hay nada que pueda contradecirla. Está contado
más abajo, en [el ámbito](#el-ámbito-oficial-o-personal).

Lo que la base impone hoy en lugar de ese guardia es más flojo, y a propósito: **un entregable no
cruza de PROCESO**, con el disparador `trg_vinculo_formato_un_proceso`, explicado en
[El vínculo](/modelo/vinculo). Cubre más que el guardia, porque también vigila el clon, los scripts
de siembra y un `INSERT` a mano.

Hasta el **2026-10-12** la regla decía «a una sola **línea**», y se retiró porque **rompía la
simetría**: subordinaba el papel a la obligación, y su enunciado espejo —«una línea pertenece a un
formato»— es falso, porque una obligación produce varios entregables. El porqué entero está en
[El vínculo](/modelo/vinculo).

Una **edición** (`ediciones_de_formato`) es *una impresión concreta* de ese libro: la v1.0.0, la
v1.1.0. Ahí sí está todo lo material: dónde vive su paquete de archivos (`base_object_prefix`), qué
formatos ofrece (`archivos`), cuál es su huella de contenido (`content_hash`) y **quién
produce su PDF** (`generador_id`).

## Cómo se encadenan y cómo se publican

Las ediciones se encadenan: cada una sabe de cuál desciende (`parent_version_id`, una clave ajena a
la propia tabla). **Ese enlace se escribe al crear la edición y no cambia** (desde el 2026-11-30 lo
impone la base). Es lo que garantiza que la cadena no se cierre en círculo: una edición nueva
apunta a una que ya existía y a ella todavía no le apunta nadie, así que para cerrar un círculo
habría que volver a una edición vieja y cambiarle el enlace. Y tienen el mismo ciclo de tres estados que las configuraciones de proceso
—`lifecycle_state` con `draft`, `published` y `retired`— con la misma regla: **una sola publicada por
entregable**. Publicar una edición retira automáticamente la anterior.

**Cuatro cosas que la base impone**, y la primera de ellas es de hoy:

| | |
|---|---|
| **una sola publicada por entregable** | `uq_ediciones_de_formato_una_publicada`, sobre la columna generada `publicada_flag` |
| `lifecycle_state` cerrado | `CHECK` con los tres valores, y **nace en `draft`** por defecto |
| la versión no se repite | `uq_ediciones_de_formato_version (formato_id, version)` |
| la versión **tiene forma de semver** | `CHECK` de tres segmentos: `1.0.0` sí, `1.0` y `v2` no |
| **no hay «activa»** aparte del estado | `ediciones_de_formato.is_active` («Almacenamiento listo») se retiró en F25.P9.T40: repetía `lifecycle_state` y donde se apartaba mentía. Activar una configuración pide una edición **publicada** |
| una edición **no cambia de formato** | `trg_ediciones_de_formato_formato_inmutable`: `formato_id` se fija al crearla (F25.P9.T30) |

El `draft` por defecto es el que falla cerrado: un `INSERT` despistado deja una fila que el control
de activación **rechaza**, en vez de una plantilla publicada que nunca pasó por él.

### La única publicada: cómo se garantiza, y por qué hizo falta

Hasta el **2026-10-11** esta regla la imponía **sólo el código** —`_retirePriorPublishedSiblings`,
llamado desde los dos caminos de publicación—, así que un script, un `INSERT` a mano o un camino
nuevo se la saltaban sin que nada avisara. El lado del **proceso** sí tenía red
(`uq_process_definition_one_active_linea`); el de la plantilla no. Era una asimetría que nadie había
visto hasta que se buscó.

**El truco está en el `NULL`.** La columna `publicada_flag` vale `1` sólo cuando la edición está
publicada, y `NULL` en `draft` y en `retired`. Como PostgreSQL **no considera iguales dos `NULL`**,
el índice único deja convivir muchos borradores y muchas retiradas, y admite **una sola publicada**.
Es el mismo patrón que sostiene las otras catorce unicidades condicionales del esquema.

Comprobado provocándolo: publicar una segunda edición del mismo entregable responde
`duplicate key value violates unique constraint "uq_ediciones_de_formato_una_publicada"`, y un borrador nuevo
sigue entrando sin problema.

⚠️ **Esto vuelve obligatorio el orden «retirar y luego publicar»** — que ya es el que hay, medido en
los dos sitios. Lo que cambia es que un camino que publicara primero **fallaría en el acto** en vez
de dejar dos publicadas.

⚠️ **Y no dice nada sobre a qué configuración está vinculada esa edición publicada, ni a cuántas.**
Eso lo gobierna `vinculos`, y está abierto en el frente 25. Son dos garantías independientes.

:::caution[Una asimetría que conviene conocer]

La regla «una sola configuración activa por línea» **la impone la base**: `active_series_flag` es una
columna generada y `uq_process_definition_one_active_linea` la vuelve imposible de violar. La regla
«una sola edición publicada» **solo la sostiene el código** — `retirePriorPublishedSiblings()`, en
`backend/services/admin/templates/templateArtifact.js`, que retira las hermanas publicadas dentro de
la misma transacción en la que publica la nueva.

Comprobado sobre el esquema vigente: hay **ocho** columnas-bandera generadas que respaldan un índice
único parcial de este tipo —en `unit_positions`, `position_assignments`, `vacancies`, `aplications`,
`offers`, `role_assignments`, `ediciones_de_proceso` y `task_item_tenures`— y **ninguna está
en `ediciones_de_formato`**.

:::

Publicar además tiene una puerta, la **regla del recorrido**: una edición enlazada con recorrido
`fijo` necesita al menos un paso de entrega declarado, y una enlazada con recorrido `libre` no puede
declarar ninguno, porque el recorrido lo define quien envía. Si no se cumple, la publicación falla.
La regla y su caso límite están en [el vínculo](/modelo/vinculo/).

## El ámbito: oficial o personal

Un entregable declara en `propiedad` si es **institucional** (`institucional`) —de la institución— o
**personal** (`personal`), creado por alguien para su propio uso.

**Un entregable personal tiene siempre dueño y proceso; uno oficial, ninguno de los dos.** El
personal nace perteneciendo a una persona (`owner_person_id`) y a un proceso (`owner_process_id`),
y así se puede volver a usar en otro encargo de ese mismo proceso; un encargo que no extiende
ningún proceso usa el «Proceso por defecto». El oficial no es de nadie, y su proceso lo dicen sus
vínculos. Lo impone un `CHECK` de la tabla, `ck_formatos_personal_con_dueno_y_proceso`,
desde el 2026-12-04: hasta ese día nada relacionaba las columnas, y la pantalla de plantillas de
`/admin` guardaba como dueño de cada plantilla institucional a quien la creaba. Ya no lo envía, y
el servidor no lo escribe.

`owner_process_id` apunta al **proceso** y no a una versión de configuración, porque la pertenencia
de una plantilla personal sobrevive a las versiones.

**Una plantilla personal nace al encargar un trabajo**, de un archivo que sube quien encarga: él es
su dueño y el proceso del encargo es su proceso. Nace con su edición `1.0.0` ya publicada, sin
borrador, y sólo su dueño la ve y la reutiliza. No se crea ni se edita en la pantalla de plantillas
de `/admin`, que sólo crea plantillas institucionales; allí la lista el administrador, no quien
configura procesos (F25.P9.T35). Está en
[encargar con una plantilla propia](/modelo/entregable-concreto/#encargar-con-una-plantilla-propia).
Después su dueño la renombra, la retira —si algún entregable la usa, la edición pasa a `retired` y
se puede restaurar; si ninguno, se borra— en
[«Mis plantillas»](/modelo/entregable-concreto/#mis-plantillas-descargar-renombrar-retirar-y-restaurar).

Un entregable concreto llega a una plantilla personal **sin vínculo**, apuntando a su edición, y la
base exige que la tarea sea de ese mismo proceso. Una plantilla personal que ya tiene entregables no
cambia de proceso ni deja de ser personal. Está en
[el entregable concreto](/modelo/entregable-concreto/#cómo-llega-un-entregable-a-su-plantilla).

**Y desde el 2026-10-11 el ámbito decide algo más: un entregable personal NO puede estar vinculado a
una configuración de proceso.** Lo impiden dos disparadores —uno en `vinculos` y otro aquí, para que
no se rodee cambiando el ámbito después de vincular—, y está contado en
[el vínculo](/modelo/vinculo/). La frase: la institución obliga con su formato, y una persona encarga
con el formato de la institución o con el suyo; un formato privado nunca detrás de una obligación
institucional.

El ámbito no es decorativo tampoco para el flujo: **decide qué resolutores puede usar el que se
autora sobre sus ediciones**. En `institucional` se admiten `task_assignee` («el responsable del entregable»),
`cargo_in_scope` («por cargo») y `ancestor_unit_head` («la jefatura de una unidad superior»); `personal`
admite los dos primeros y `specific_person`, o sea nombrar a una persona concreta, pero no la
jefatura superior. La lista vive en `WEB_FILL_RESOLVER_TYPES_BY_SCOPE`
(`backend/services/admin/templates/workflows.js`), y por debajo el `CHECK` de
`participantes_declarados.resolver_type` admite exactamente esos cuatro valores y ninguno más.

## Los campos: qué le van a pedir a quien lo rellene

Una edición no declara campos. Quien recibe el entregable trabaja el archivo de referencia y sube
el resultado; no hay un formulario web que rellenar.

Hasta el 2026-12-03 el modal de plantilla tenía una pestaña «Campos» que escribía la lista en un
fichero del paquete. Nada la leía fuera del propio editor, y se retiró con la semilla LaTeX
(F25.P7.T16). Con ella se fueron el manifiesto de archivos protegidos del paquete y el trato
aparte de los formatos fuente.

:::caution[Aquí había una tabla, y se retiró]

Hubo un `template_artifact_fields` con una fila por campo (`field_order`, `data_key`, `field_code`,
`title`, `ui_component`, `ui_group` y una bandera de obligatoriedad). Nació para ser el esqueleto de un generador que
emitiera el Jinja2 con los tokens de firma ya colocados, uniendo `field_code` con
`participantes_declarados.slot`.

Se retiró en el frente 23 porque **ese generador no se construyó**, y la tabla se quedó sin ningún
consumidor: su único lector en todo el sistema era el código que copiaba sus filas a la versión
siguiente. Existía para copiarse a sí misma. Con ella se fue `ediciones_de_formato.schema_object_key`,
el puntero al fichero de campos del paquete.

**El día que un generador tenga que decirle a la web qué preguntar, ese contrato hará falta** — pero
será otro diseño, no esta tabla de vuelta: colgará del **generador** (uno por servicio, estable) y
no de cada edición de cada plantilla.

:::

## El generador: quién produce el PDF

El catálogo `generadores_de_documento` dice **quién produce** un documento, y una edición lo declara
en `generador_id`. **Una plantilla nace sin generador**: nadie le produce el documento, la persona
trabaja el archivo y sube el resultado. El generador aparece el día que existe un servicio que
ofrece la página web para producirlo: el administrador lo registra en el catálogo y lo asigna a la
edición, con «Asignar generador» en la fila de la plantilla (`PATCH /ediciones_de_formato/:id/generador`).
Las dos cosas son del recurso `generadores`, que sólo tiene el Administrador: quien configura
procesos no ve ni la pestaña «Generadores» ni la columna «Generador» (F25.P9.T12).

**El catálogo nace vacío.** El arranque no registra ningún generador ni sube nada al almacén.

**Un generador es siempre un servicio**: un servicio programado que devuelve el documento, al que
se llama por su `destino` (nombre de cola o URL de endpoint). La tabla no lleva columna de tipo.
La tuvo, con dos valores, junto a dos rutas del paquete LaTeX; las tres se retiraron el 2026-12-03
con la semilla, porque una columna que toma el mismo valor en todas las filas no dice nada.

Una edición puede además no tener archivos. La plantilla del «Proceso por defecto», «Documento
libre», es una edición publicada con `generador_id` vacío,
`archivos` vacío y ningún objeto en el almacén. Significa «documento libre, sin papel de
partida». El encargo sin archivo ya no apunta a ella ni a ninguna otra (D-50, 2026-12-08): viaja
sólo con sus instrucciones (`task_items.instructions`), obligatorias.
Una edición sin archivos se puede leer —su lista de campos sale vacía sin ir al almacén— y
versionar, porque no hay objetos que clonar.

:::note[De «la semilla» al catálogo de generadores]

Esta tabla se llamaba `template_seeds` y significaba otra cosa: «la semilla», el esqueleto LaTeX que
**todo** documento tenía que copiar. De ese camino sólo se construyó la copia —no hay renderizador,
ni formulario de llenado, ni editor de campos—, así que exigía escribir `.tex.j2` para definir
cualquier documento. El frente 23 lo desacopló: el llenado web lo harán servicios programados caso a
caso.

:::

:::note[El paquete LaTeX salió del sistema el 2026-12-03]

Hasta esa fecha guardar una plantilla forzaba un generador por defecto y copiaba su paquete LaTeX
dentro de cada plantilla, y el arranque subía ese paquete al almacén, lo registraba como generador
y lo volvía a publicar en cada inicio del backend. Nadie leía esas copias: lo que descarga quien
recibe el entregable es el Word, PDF, Excel o PowerPoint de referencia, y el servidor no compila
LaTeX.

Hoy el guardado ignora cualquier generador que llegue: al crear queda vacío y al editar se conserva
el que la edición tuviera. El modal de plantilla ya no pregunta por él. Con el paquete se retiraron las rutas de `/admin`
que sincronizaban el catálogo con el almacén y que servían la vista previa y la descarga de un
generador, y el botón «Sincronizar generadores». El paquete queda en
`reservado/editor-informes/informe-general/`, fuera de lo que el sistema ejecuta.

:::

```mermaid
erDiagram
  formatos ||--o{ ediciones_de_formato : "tiene ediciones"
  generadores_de_documento ||--o{ ediciones_de_formato : "produce el PDF de"
  persons ||--o{ formatos : "dueño si es personal"
  processes ||--o{ formatos : "proceso si es personal"
  ediciones_de_formato ||--o{ ediciones_de_formato : "desciende de"

  formatos {
    int id PK "EL LIBRO"
    varchar code "identificador estable, unico"
    varchar display_name "nombre visible"
    varchar description
    text propiedad "institucional, personal"
    int owner_person_id FK "solo si es personal"
    int owner_process_id FK "solo si es personal"
    timestamp created_at
  }
  ediciones_de_formato {
    int id PK "LA EDICION"
    int formato_id FK
    varchar version "1.1.0 -- CHECK de semver"
    text lifecycle_state "draft, published, retired -- nace en draft"
    varchar base_object_prefix "carpeta de su paquete"
    jsonb archivos "pdf, docx, tex"
    int generador_id FK "quien produce el PDF"
    varchar content_hash "huella del paquete"
    int parent_version_id FK "edicion de la que desciende"
    int publicada_flag "generada: 1 si publicada, NULL si no"
    timestamp created_at
  }
  generadores_de_documento {
    int id PK "EL CATALOGO DE QUIEN PRODUCE"
    varchar code
    varchar nombre
    varchar description
    varchar destino "cola o endpoint del servicio"
    smallint is_active
    timestamp created_at
  }
```
