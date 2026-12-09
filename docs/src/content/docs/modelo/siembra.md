---
title: "La siembra: de qué parte un sistema vacío"
description: "Qué construye el arranque de una instalación virgen: seis eslabones que son, en miniatura, la cadena entera del modelo."
sidebar:
  label: "1 · La siembra"
  order: 1
---

Una instalación nueva de Deasy no tiene nada. El arranque no siembra datos de prueba sueltos:
**construye el ejemplo mínimo completo de la cadena entera**, y por eso es el mejor sitio para
empezar a entenderla. Hace seis cosas, en este orden, y cada una es un eslabón.

:::note[Esto no es la casilla de «datos de ejemplo»]

La siembra vive en `ensureDefaultProcess`, y la llama `initializeSystem` **siempre** — es decir, en el
`/setup` de una instalación virgen, actives o no «Usar datos de ejemplo». Ese interruptor es todo o
nada: añade el gestor, el usuario de prueba, los catálogos genéricos y el organigrama de
demostración con sus puestos y personas; sin él se crea solo la cuenta administradora, y la pantalla pregunta si esa cuenta es también de un usuario (recibe entonces el rol Usuario además del de Administrador; el administrador de ejemplo lo lleva siempre). Todo ocurre
dentro de **una sola transacción**: si algo falla, no queda medio sembrado.

Con los datos de ejemplo se siembran además **cuatro procesos, uno por caso**, todos vigentes
(`services/system/procesosDeEjemplo.js`, F36.P2.T2):

| Proceso | Naturaleza | Líneas | Vínculo | Recorrido de la plantilla | Lanzado |
|---|---|---|---|---|---|
| «Requerimiento docente» | periódico (Semestre) | una por carrera, para su coordinación: «Coordinación de Tecnologías de la Información» y «Coordinación de Sistemas de Información» | emisión `multiple` y recorrido `fijo`, plantilla «Requerimiento docente» | entrega la coordinación de la carrera; revisa la dirección de la unidad de arriba (la jefatura un nivel arriba, por la relación orgánica); firman las dos, coordinación y dirección | no: se lanza a mano en el semestre de ejemplo |
| «Informe de gestión docente» | periódico (Semestre) | una por carrera, para sus docentes: «Docentes de Tecnologías de la Información» y «Docentes de Sistemas de Información» | emisión `unica` y recorrido `fijo`, plantilla «Informe de gestión docente» | entrega el docente; revisa la coordinación de su carrera; firman los dos, docente y coordinación | no: se lanza a mano en el semestre de ejemplo |
| «Memorando» | permanente | una, para cualquier cargo en todas las unidades | emisión `multiple` y recorrido `libre`, plantilla «Memorando» | lo traza quien envía, cada vez | sí, en Permanente |
| «Oficio» | permanente | una, para cualquier cargo en todas las unidades | emisión `multiple` y recorrido `libre`, plantilla «Oficio» | lo traza quien envía, cada vez | sí, en Permanente |

El «Requerimiento docente» es el ejemplo de la emisión múltiple de recorrido fijo: la obligación
llega a la coordinación de la carrera, que envía un requerimiento por cada docente que quiere
contratar; al enviar no elige plantilla ni recorrido, y cada envío sale en su tarjeta como «1 de 2»,
«2 de 2».

Los dos periódicos **quedan vigentes y sin lanzar**: lanzar un proceso en un semestre es un acto de
quien gestiona, y es lo que crea las obligaciones de ese periodo. Para eso se siembra también el
periodo «Semestre 2026-2 (ejemplo)», del 2026-09-01 al 2027-02-28, con fechas fijas para que los
goldens no cambien cada día. Al lanzar el informe nace un entregable por docente; al lanzar el
requerimiento no nace ninguno, porque una emisión `multiple` no crea entregables al lanzarse: la
tarea queda abierta y la coordinación hace el primer envío. Los dos permanentes se lanzan en la
siembra, porque lo permanente no espera a nadie.

Ninguna de las cuatro plantillas trae archivo: la siembra no sube nada al almacén. `npm run seed:dev`
sólo añade a la persona de prueba un segundo puesto de docente; el «Informe de Gestión Docente» que
creaba ya lo trae la siembra.

Con los datos de ejemplo, además, **cada persona creada recibe un certificado de firma de prueba**
(`preconfig.certificados_de_prueba`): un PKCS#12 autofirmado, con la misma contraseña que las cuentas
de ejemplo, subido a `deasy-certificates` y marcado como predeterminado. Va **después** del commit,
porque lo que se sube al almacén no se deshace con un rollback, y no tumba el arranque si falla: la
respuesta trae cuántos se emitieron y cuántos fallaron, y lo que falte se reemite con
`npm run seed:certs`. Lo emite `dominios/identidad/services/certificadosDePrueba.js`. Al ser
autofirmados no cuelgan de ninguna raíz de `signer/trust/`, así que el firmador sólo los acepta con
«Permitir certificados no validados» activado.

:::

1. **Crea un proceso** llamado «Proceso por defecto» (`processes`). Es el cajón para las tareas que no
   pertenecen a ningún proceso formal: «hazme el informe de este evento».
2. **Le da su LÍNEA** (`lineas`): la obligación en sí, con los dos ejes juntos. La del «Proceso por
   defecto» es *«cualquier cargo, en todas las unidades»* —`cargo_id` vacío y
   `unit_scope_type = 'all_units'` **en su línea**—, porque un memo lo escribe quien lo necesita
   donde lo necesita. La regla que el arranque crea no declara alcance ninguno desde el 2026-10-14:
   lo hereda de la obligación.
   Aquí se sembraba antes una **serie**, que se retiró el 2026-10-11: el porqué está en
   [el proceso](/modelo/proceso/).

3. **Le da una configuración activa** (`process_definition_versions`, versión `1.0.0`, con
   `status = 'active'`), que es la versión concreta de sus reglas.
4. **Crea el entregable y su primera edición publicada** (`catalogo_documental` + `ediciones` con
   `lifecycle_state = 'published'`). Aquí aparece la distinción que gobierna todo lo documental: el
   entregable es el *título del libro*, la edición es *una impresión concreta* de ese libro. El
   entregable se llama «Documento libre» y su edición nace sin
   generador (`generador_id` vacío), sin archivos (`available_formats` vacío) y sin objetos en el
   almacén. Significa «documento libre, sin papel de partida». Desde el 2026-12-08 el encargo
   sólo con instrucciones ya **no** apunta a ella (D-50), y el alta heredada desde una tarjeta, que
   la instanciaba en tareas de otros procesos, se fundió en «Encargar». La siguen usando la siembra
   de desarrollo (`backend/scripts/seed_dev_rich.mjs`, que forkea su edición) y el harness de
   caracterización; como papel de un encargo sólo se alcanza por la API, eligiendo ese vínculo
   desde una tarea del Proceso por defecto.
5. **Vincula la configuración con esa edición** (`vinculos`) con emisión
   `multiple` y recorrido **`libre`**: quien lo use define sobre la marcha quién entrega y quién firma. Por eso este paso
   **no siembra ningún flujo**.
6. **Crea el periodo «Permanente»** (`terms`, del tipo `PERM`), lo declara como tipo de periodo de la
   configuración (`process_definition_period_types`) y añade una regla de reparto
   con la política `all_matches` de su línea —que nace sin acotar, `all_units`—, para que el proceso
   pueda dispararse en cualquier momento y para cualquiera.

Si esos seis pasos te resultan claros, el resto de estas páginas es el detalle de cada uno.

:::note[La siembra no escribe en el almacén ni registra generadores]

La siembra sólo escribe filas. El catálogo `generadores_de_documento` nace vacío: un generador es un
servicio que el administrador registra cuando existe el primero. Todos los pasos son idempotentes,
así que repetir el arranque sobre lo ya sembrado no duplica nada.

Hasta el 2026-12-03 el arranque registraba un generador LaTeX y subía su paquete al almacén. Ese
paquete está hoy en `reservado/editor-informes/` y nada del sistema lo lee.

:::
