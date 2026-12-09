---
title: "Qué formato puede ir con qué configuración"
description: "Las cinco preguntas con las que nació el frente 25, lo que se decidió en cada una y lo que se descartó, con su razón."
sidebar:
  label: "Formato y configuración"
  order: 17
---

El frente 25 se abrió el 2026-10-09 con una observación del dueño sobre la pareja que forman una
**configuración de proceso** (la versión de un proceso, con su línea) y un **formato** (el papel, con
sus ediciones). El modelo dejaba juntar casi cualquier pareja y no decía qué pasaba con una cuando
cambiaba la otra. Se escribieron cinco preguntas, de la A a la E, y cada una se cerró con una
decisión del dueño que vive en su ficha (`docs/planes/deasy/decisiones/`). Esta página las reúne.

| | Pregunta | Ficha | Lo que quedó |
|---|---|---|---|
| A | ¿Qué pareja de configuración y formato es legal? | D-16 | cualquiera dentro del mismo proceso |
| B | ¿Qué obliga a qué entre las dos versiones? | D-18 y D-28 | formato nuevo obliga a configuración nueva |
| C | ¿El formato personal dice algo que el origen del entregable no diga? | D-15 | sí: son dos ejes y se quedan los dos |
| D | ¿Qué se hace con la copia `variation_key`? | D-12 | la obligación pasa a tener fila propia, `lineas` |
| E | ¿La serie y el reparto dicen lo mismo? | D-14 | el reparto se retira y lo que quedaba baja a la línea |

## A · La pareja legal

**Lo decidido (D-16).** Un formato puede servir a varias líneas siempre que sean del mismo proceso.
El caso que lo pidió es el informe de Carrera y el de Tecnología: dos líneas, cada una con su
vigencia y su linaje, que usan el mismo papel. Lo impone la base con
`trg_vinculo_formato_un_proceso`, y se retiró el disparador que exigía un formato por línea.

**Lo descartado.**

- **Un formato por línea**, que era lo que había. Obligaba a copiar el papel para cada línea y su
  enunciado espejo, una línea por formato, no tiene sentido.
- **El lugar de la línea como conjunto de ámbitos.** Juntaba Carrera y Tecnología en una sola línea,
  y entonces no podían tener vigencia ni linaje por separado.
- **Medir antes el censo de parejas.** El dueño eligió la forma sin pasar por el espacio de diseño,
  así que esas dos tareas quedaron sin objeto.

## B · Las dos versiones

**Lo decidido (D-18 y D-28).** La regla es asimétrica y la impone la base. Una edición nueva del
formato obliga a una versión nueva de la configuración, y no al revés: la configuración activa es una
foto de lo que se lanza. Al publicar una edición, la versión nueva de **cada línea activa** que usa
ese formato sale en el mismo acto (el arrastre), y antes un aviso dice a qué líneas alcanza. Las
tareas ya lanzadas conservan la edición con la que nacieron. La base impone tres cosas:

1. los vínculos de una configuración que ya no es borrador no se crean, cambian ni borran
   (`trg_vinculo_solo_en_borrador`);
2. una sola edición por formato dentro de una configuración (`trg_vinculo_una_edicion_por_formato`);
3. una configuración activa sólo apunta a ediciones publicadas.

Ver [el vínculo y sus dos ejes](/modelo/vinculo/) y [entregable y ediciones](/modelo/entregable-y-ediciones/).

**Lo descartado.**

- **La contraria**, configuración nueva obliga a formato nuevo: reedita formatos que no cambiaron, y
  ningún camino del código lo hacía.
- **Las dos a la vez**: obliga a versionar siempre las dos cosas juntas.
- **Ninguna**, el vínculo sigue a la edición vigente: una tarea lanzada cambiaría de documento a
  mitad de camino.
- **Dejar rezagada la línea que no se actualizó**, con un aviso: el olvido es el caso normal.
- **No publicar mientras alguna línea siga en la edición anterior**: bloquea, porque la edición no se
  puede activar en una línea sin publicarla antes.
- **Controlarlo en el código**: sólo ve los caminos que pasan por él. Se midieron 13 caminos que
  escriben vínculos.

## C · El formato personal y el origen del entregable

**Lo decidido (D-15).** Son dos preguntas distintas y las dos se quedan. Una dice **de quién es el
papel** (institucional o personal) y la otra **de dónde vino el entregable** (lo lanzó un proceso o
lo encargó una persona). Cruzadas dan cuatro casillas:

| | Formato | Entregable | Qué se decidió |
|---|---|---|---|
| ① | institucional | lanzado | el caso de siempre |
| ② | institucional | encargado | necesaria: una obligación de la institución se puede encargar a mano con su formato |
| ③ | personal | lanzado | prohibida: un formato personal nunca va detrás de una obligación institucional (`trg_vinculo_solo_formato_institucional` y `trg_formato_vinculado_sigue_institucional`) |
| ④ | personal | encargado | abierta: es la plantilla personal |

**Lo descartado.**

- **Fundir los dos ejes en una columna.** El papel vive años y el encargo un periodo; la casilla ②
  dejaría de poder decirse.
- **Quitar el formato personal.** Cerraba la ④, que era justo lo que se buscaba.
- **Decidir ya cómo un formato personal pasa a institucional.** Parametrizar una tarea que se repite
  es crear un proceso, y eso es otro frente.

## D · La copia `variation_key`

**Lo decidido (D-12).** Quién debe un documento y dónde es una fila de `lineas`, con el cargo y el
lugar juntos. Lleva `linea_anterior_id` para decir de qué línea viene; suceder a una línea obliga a
retirarla con su fecha; y si cambia el cargo que produce el documento, es otra línea y no otra
versión. La serie, `process_definition_series`, se retiró, y con ella `variation_key`, que copiaba en
28 consultas lo que la serie ya decía. Ver [el proceso](/modelo/proceso/).

**Lo descartado.**

- **Quitar sólo la copia** y montar los índices sobre la serie: la serie seguía admitiendo un solo
  eje, cargo o tipo de unidad, y el otro había que ponerlo en la regla de reparto.
- **Un solo eje, el cargo.** Los cargos del catálogo son genéricos (Director, Coordinador), y «el
  Director» confunde al de una Escuela con el de Investigación.

## E · La serie y el reparto

La pregunta partía de una premisa falsa: la serie y la regla de reparto no estaban duplicadas, la
segunda encadenaba a la primera. Con la línea creada (D-12) sí quedó una copia: 4 de las 13 columnas
de la regla repetían su línea, y `priority` no ordenaba nada.

**Lo decidido (D-14).** La regla de reparto, `process_target_rules`, se retiró en tres pasos. Lo que
quedaba con dato, `recipient_policy` (todos los que ocupan el cargo, o sólo la jefatura), bajó a
`lineas`. Ver [el reparto](/modelo/reparto/).

**Lo descartado.**

- **Mantener la tabla** para una sola columna de dos valores que además no se combinan.
- **El puesto exacto.** Se saltaba el cargo y el ámbito; «la asistente de la Escuela X» es una línea
  de cargo Asistente en esa unidad.
- **La variación como vista de sus alcances.** Una vista no puede tener nombre, vigencia ni linaje.

## Lo que queda

**Los nombres (D-20).** Desde el frente 38 las tablas y columnas llevan su nombre nuevo: el
catálogo de formatos es `formatos` y sus versiones viven en `ediciones_de_formato`, con sus
`archivos` y su `version`; las versiones de un proceso viven en `ediciones_de_proceso`, con su
`version`, y quien apunta a una la nombra `edicion_de_proceso_id` (en el chat, `edicion_actual_id`
y `edicion_origen_id`); sus tipos de periodo están en `periodos_de_edicion`, y la columna generada
de `task_items` que une un entregable con su vínculo de lanzamiento es `vinculo_de_lanzamiento`.
Los valores también: `formatos.propiedad` es `institucional` o `personal`, y `task_items.origen` es
`lanzamiento` o `persona`. El origen dice sólo quién creó el entregable: una «nueva entrega» de una
obligación de emisión múltiple la crea una persona y no es un encargo.
