---
title: "Emisión, recorrido y plantillas"
description: "La emisión y el recorrido del vínculo, y el modelo «libro y ediciones» de las plantillas."
sidebar:
  order: 2
---
Son dos columnas de `vinculos`, es decir, **del vinculo plantilla-proceso**, no de la plantilla. Es un matiz importante. `emision` define *cuántas veces* se entrega y `recorrido` define *de dónde sale el flujo* (decisión D-54):

| **Columna** | **Valor**  | **Qué significa**                                                                                                 |
|:------------|:-----------|:------------------------------------------------------------------------------------------------------------------|
| `emision`   | `unica`    | Una instancia automática al lanzar, por cada responsable que resuelvan las reglas. Es el valor por defecto          |
| `emision`   | `multiple` | **Sin fan-out automático**: las entregas las crea una persona, a mano, cada una con su etiqueta                    |
| `recorrido` | `fijo`     | El flujo (entrega y firma) lo trazó quien configura, en la plantilla; todas las entregas lo **heredan**. Por defecto |
| `recorrido` | `libre`    | **Ningún flujo en la plantilla**: lo define quien envía **al instanciar** (en tiempo de ejecución)                 |

Con el ciclo del proceso valen cinco combinaciones, y lo impone la base (D-59). Periódico, única y fijo: el «Informe de gestión docente». Periódico, múltiple y fijo: el «Requerimiento docente», uno por cada docente que la coordinación quiere contratar. Permanente, múltiple y libre: «Memorando» y «Oficio». Permanente, múltiple y fijo: se puede configurar y la siembra no trae ninguno. Permanente, única y libre: la puerta para encargar, sin plantilla. Lo periódico no admite recorrido libre. Las reglas, con sus mensajes, están en [El vínculo](/modelo/vinculo/). Hasta el 2026-12-08 esto era una sola columna de tres valores.

Truco de implementación para distinguir los flujos en la base de datos: los flujos *de plantilla* tienen `task_item_id IS NULL`; los flujos creados en tiempo de ejecución tienen `task_item_id != NULL`. Los materializa `materializeRuntimeFlowForTaskItem`.

Las entregas que añade una persona son `task_items` con `origen=’persona’`. El encargo que sale del detalle de una tarjeta queda además enlazado a ese entregable por `source_task_item_id`.

El **“Proceso por defecto”** (slug `default`, sembrado por el bootstrap) es, desde F40.P6.T2 (D-59), la **puerta para encargar**: un proceso permanente con un único vínculo **sin plantilla**, de emisión `unica` y recorrido `libre` (S·P·L). Cada puesto tiene un entregable de puerta, que se crea la primera vez que hace falta (`asegurarPuertaDelPuesto`, que lanza el Proceso por defecto sólo para ese puesto), y de él cuelgan los encargos que no salen de otro entregable —el del puesto desde el que se encarga, el principal si no se elige otro (F40.P6.T3)—: lo que una persona pide a otra sin que pertenezca a ningún proceso (por ejemplo, “haz el informe de este evento”). La puerta no se entrega: no lleva documento, no sale en el panel, en las bandejas ni en el panel del jefe, y subirle un archivo responde 409. La vista `plantilla_del_entregable` la marca con `es_puerta`. El `CLAUDE.md` insiste: **no es “memorandums”**. Hasta el 2026-12-10 era de emisión `multiple` con la plantilla «Documento libre», que se retiró; el encargo sólo con instrucciones no apunta a ninguna plantilla (D-50), y lo que se pide viaja en `task_items.instructions`.

La emisión y el recorrido de un entregable no se leen de `vinculos` directamente: los da la vista `plantilla_del_entregable`, junto con su edición. Un entregable de plantilla **personal** no tiene vínculo —apunta a su edición en `task_items.edicion_id`— y es siempre de emisión `multiple` y recorrido `libre`: quien encarga define entrega y firma al enviar. El detalle está en [el entregable concreto](/modelo/entregable-concreto/#cómo-llega-un-entregable-a-su-plantilla).

:::note[Resolutores de flujo autorables]

`task_assignee` (“Responsable del entregable”), `cargo_in_scope` (“Por cargo”) y `ancestor_unit_head` (“La jefatura de una unidad superior”, N niveles arriba de la unidad del documento) en plantillas *institucional*; en *personal*, los dos primeros y `specific_person`. `document_owner`, `position` y `manual_pick` están **retirados**: ya no son una deprecación blanda de la autoría web, sino que **salieron del `CHECK`** de `participantes_declarados.resolver_type`, que hoy solo admite esos cuatro valores.

Y desde el 2026-10-09 **no hay por dónde colarlos**: sobrevivieron un año en el código porque el lado de la firma guardaba sus firmantes en un JSONB que ningún `CHECK` cubría, y al pasarlos a filas el valor retirado no se puede ni insertar.

El criterio que los mató, y que conviene tener presente al añadir cualquier cosa a estas tablas: **lo que la web no autora, no existe**. Su único productor era el `meta.yaml`; retirado el YAML, se quedaron sin quien los escribiera.

:::

## Plantillas: el modelo “libro y ediciones”

```mermaid
%% diagrama 09 — plantillas: el generador, el libro (formatos) y sus ediciones
flowchart TD
    GEN["generadores_de_documento<br/>(quien produce el PDF: un servicio,<br/>destino; nace vacío)"]
    DEL["formatos — EL LIBRO<br/>code UNIQUE, display_name, description,<br/>propiedad (institucional / personal),<br/>owner_person_id y owner_process_id (solo si es personal)"]
    ART["ediciones_de_formato — LA EDICION<br/>version, lifecycle_state, base_object_prefix,<br/>archivos, generador_id, content_hash,<br/>parent_version_id (autorreferencial = linaje)"]

    DEL -->|"1:N"| ART
    GEN --> ART
```

Con UNIQUE sobre `(formato_id, version)`. El esquema lleva comentarios explícitos: la identidad, el scope y la persona propietaria viven en `formatos`; `ediciones_de_formato` guarda el estado, el almacenamiento y **quién produce el PDF** de cada versión.

**El proceso de una plantilla institucional no vive en ninguna de las dos** desde el 2026-10-04: a qué línea sirve una edición lo dice su **vínculo** en `vinculos`. La plantilla personal es la excepción: no puede tener vínculo, así que lleva su proceso en `owner_process_id` junto a su dueño, y un `CHECK` impone que las dos columnas estén llenas en una personal y vacías en una institucional (2026-12-04). `formatos` tuvo dos columnas con ese dato copiado —`owner_process_id` y `owner_variation_key`— y se retiraron junto con el guardia que las comparaba con el vínculo, que era su único lector. Lo que la base impone hoy es que el formato **no cruce de proceso** —`trg_vinculo_formato_un_proceso`, que no se puede saltar ni el clon, ni los scripts, ni un `INSERT` a mano—. La regla llegó a decir «a una sola línea» y se retiró el 2026-10-12 porque rompía la simetría de las dos identidades; está contado en [el vínculo](/modelo/vinculo/).

:::note[El catálogo de generadores nace vacío]

La tabla del diagrama se llamaba `template_seeds` y colgaba de `formatos`. Significaba «el esqueleto LaTeX que se copia», y era **el** mecanismo: no había camino para definir un documento sin escribir `.tex.j2`. El frente 23 le cambió el significado —pasa a ser **el servicio que produce este documento**— y movió el puntero a la edición, que es quien lo declara. Desde el 2026-12-03 el arranque no registra ningún generador ni sube ningún paquete: la tabla nace vacía, **una plantilla nace sin generador** y el administrador lo asigna cuando existe un servicio que produce el documento.

:::

:::caution[La palabra “entregable” significa dos cosas]

En `sqlTables.js` la tabla `task_items` se etiqueta “Entregables” (la *instancia* a producir). En el esquema, `formatos` es “el libro”: la *identidad de la plantilla*. Es una fuente real de confusión al leer el código; siempre hay que mirar el contexto.

:::

### El contenido: archivos en el almacén

El cuerpo de una plantilla son los archivos de su edición, guardados en el almacén y no en la base de datos. `ediciones_de_formato.archivos` dice cuáles hay. Una edición puede no tener ninguno: la plantilla del «Proceso por defecto», «Documento libre», nace publicada sin generador, sin archivos y sin objetos en el almacén. Una edición así se puede leer —su lista de campos sale vacía sin consultar el almacén— y versionar, porque no hay objetos que clonar.

**No hay `meta.yaml`**: el flujo se autora en la base, no en un YAML, desde el §0.8.

La **propiedad** se expresa por el prefijo dentro del almacén, en `base_object_prefix`: `System/...` para las plantillas curadas por el administrador, `Users/{id_de_persona}/...` para las subidas por un gestor —el id y no la cédula, porque un documento de identidad puede cambiar y la ruta de los ficheros no debe—. El pipeline de maduración documentado es:

`office` (Word/Excel/PDF subido por quien configura el proceso) ⟶ un **servicio** que ofrece la página web para producir el documento, cuando el caso es estable y recurrente

El paso intermedio que había —`jinja2`, un contrato LaTeX curado por el administrador dentro de cada plantilla— se retiró el 2026-12-03: nadie lo leía. Una plantilla sólo tiene los archivos que se suben.

:::note[El paquete LaTeX está reservado]

El paquete «informe-general» (plantillas `.tex.j2`, `schema.json`, `defaults.yaml` y su script de compilación) se movió el 2026-12-03 a `reservado/editor-informes/informe-general/`, en la raíz del repositorio. Es material para un posible editor de informes: nada del sistema lo lee, no entra en ninguna imagen y sus pruebas no corren en ninguna puerta. El servidor no compila LaTeX.

:::

### Ciclo de vida y versionado

`ediciones_de_formato.lifecycle_state` admite `draft`, `published` y `retired`, y **por defecto `draft`**: una edición nace sin publicar y hay que publicarla explícitamente. El versionado es **por linaje**: una fila nueva con `version` nuevo y `parent_version_id` apuntando a la anterior. `templateLifecycle.js` retira la versión publicada previa del mismo código al publicar, y exige que los pasos de la edición digan lo mismo que el recorrido de sus vínculos: con recorrido `fijo`, al menos un paso de entrega; con recorrido `libre`, ninguno, ni de entrega ni de firma (la regla es una, `reglaDelRecorrido.js`, y está contada en [El vínculo](/modelo/vinculo/#la-regla-del-recorrido-los-pasos-de-la-plantilla-dicen-lo-mismo-que-el-vínculo)). **Y desde el 2026-10-11 esa retirada ya no es sólo una cortesía del código**: `uq_ediciones_de_formato_una_publicada` —un único sobre la columna generada `publicada_flag`, que vale `1` sólo si está publicada y `NULL` si no— hace que la base **rechace** una segunda publicada del mismo entregable. La versión lleva además un `CHECK` de semver de tres segmentos.
