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
| «Requerimiento docente» | periódico (Semestre) | una por carrera, para su coordinación: «Coordinación de Tecnologías de la Información» y «Coordinación de Sistemas de Información» | emisión `multiple` y recorrido `fijo`, plantilla «Requerimiento docente» | entrega la coordinación de la carrera; revisa la dirección de la unidad de arriba (la jefatura un nivel arriba, por la relación orgánica); firman las dos, coordinación y dirección | no en la siembra; sí en la actividad de ejemplo, en el semestre de ejemplo |
| «Informe de gestión docente» | periódico (Semestre) | una por carrera, para sus docentes: «Docentes de Tecnologías de la Información» y «Docentes de Sistemas de Información» | emisión `unica` y recorrido `fijo`, plantilla «Informe de gestión docente» | entrega el docente; revisa la coordinación de su carrera; firman los dos, docente y coordinación | no en la siembra; sí en la actividad de ejemplo, en el semestre de ejemplo |
| «Memorando» | permanente | una, para cualquier cargo en todas las unidades | emisión `multiple` y recorrido `libre`, plantilla «Memorando» | lo traza quien envía, cada vez | sí, sin periodo |
| «Oficio» | permanente | una, para cualquier cargo en todas las unidades | emisión `multiple` y recorrido `libre`, plantilla «Oficio» | lo traza quien envía, cada vez | sí, sin periodo |

El «Requerimiento docente» es el ejemplo de la emisión múltiple de recorrido fijo: la obligación
llega a la coordinación de la carrera, que envía un requerimiento por cada docente que quiere
contratar; al enviar no elige plantilla ni recorrido, y cada envío sale en su tarjeta como «1 de 2»,
«2 de 2».

La siembra deja los dos periódicos **vigentes y sin lanzar**: lanzar un proceso en un semestre es un
acto de quien gestiona, y es lo que crea las obligaciones de ese periodo. Los lanza, como lo haría el
gestor, la actividad de ejemplo de abajo. Para eso se siembra también el
periodo «Semestre 2026-2 (ejemplo)», del 2026-09-01 al 2027-02-28, con fechas fijas para que los
goldens no cambien cada día. Al lanzar el informe nace un entregable por docente; al lanzar el
requerimiento no nace ninguno, porque una emisión `multiple` no crea entregables al lanzarse: la
tarea queda abierta y la coordinación hace el primer envío. Los dos permanentes se lanzan en la
siembra, porque lo permanente no espera a nadie.

Ninguna de las cuatro plantillas trae archivo: la siembra de los procesos no sube nada al almacén. `npm run seed:dev`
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

## La actividad de ejemplo

Con los procesos configurados y nada en marcha, «Mis procesos», «Bandejas» y el centro documental
salían vacíos tras un reinicio. Por eso `/setup`, con «Usar datos de ejemplo», pide además
`preconfig.actividad_de_ejemplo`, y el bootstrap siembra **lo que unos días de uso habrían dejado**
(`services/system/actividadDeEjemplo.js`).

**No escribe filas a mano.** Cada paso entra por la función que llama el endpoint de la pantalla:
lanzar (`launchProcessDefinitionInTerm`), crear una entrega o encargar (`createGeneralTaskForUser`),
iniciar, enviar y rechazar (`updateFillRequestStatus`), subir el archivo
(`subirArchivoDelEntregable`) y firmar (`firmarPdf`, del dominio de firmas). Pasa por los mismos
disparadores, transiciones de estado, bitácora de subidas y turnos que un usuario. El archivo que se
sube es un PDF de una página que se genera en el momento (`pdfDeEjemplo.js`) con los marcadores de
firma de quienes firman, porque el marcador de una persona del organigrama de ejemplo es su cédula.

Todo en **Tecnologías de la Información** (`E055`), salvo los lanzamientos, que son en las dos carreras:

| Quién | Qué | En qué estado queda | Dónde se ve |
|---|---|---|---|
| gestor | lanza «Informe de gestión docente» y «Requerimiento docente» en las dos carreras, en «Semestre 2026-2 (ejemplo)» | un informe por docente (16) y la tarea del requerimiento abierta en cada carrera | «Mis procesos» de cada docente y de cada coordinación |
| coordinador.ti | requerimiento «Prof. Pérez» | por iniciar | su «Mis procesos», tira de «Requerimiento docente» |
| coordinador.ti | requerimiento «Prof. Quiñónez» | entregado, espera la revisión de la dirección | su «Mis procesos»; el de director.ehic, con el turno de revisión |
| coordinador.ti | requerimiento «Prof. Andrade» | en elaboración, con su archivo subido y sin enviar | su «Mis procesos» |
| docente.ti02 | su informe de gestión | entregado, espera la revisión de coordinador.ti | «Mis procesos» de los dos |
| docente.ti03 | su informe de gestión | **rechazado** por coordinador.ti, con nota | centro documental de los dos, pestaña de rechazados |
| docente.ti04 | su informe de gestión | revisado, **firmado de verdad** por el docente y por coordinador.ti con sus certificados de prueba, y terminado | centro documental de los dos, pestaña de terminados |
| coordinador.ti → docente.ti02 | encargo libre «Actualizar el sílabo de Redes de Computadoras» | recibido, sin empezar | «Bandejas» › «Encargo» de los dos |
| coordinador.ti → docente.ti02 | encargo «Evidencias de tutorías», desde la tarjeta del informe de docente.ti02 | recibido, sin empezar | «Bandejas» › «Encargo», carril de la tarea; y el detalle del informe |
| coordinador.ti → docente.ti05 | encargo libre «Acta de la reunión de área», sin firma | terminado | centro documental de los dos |
| coordinador.ti → docente.ti06 | memorando «Convocatoria a la reunión de cierre de semestre» | enviado, espera a quien lo recibe | «Bandejas» › «Memorando» de los dos |
| coordinador.ti → docente.ti07 | oficio «Solicitud de laboratorio para prácticas» | enviado, espera a quien lo recibe | «Bandejas» › «Oficio» de los dos |

Tres cosas de su forma:

- **Es una capa aparte, y el harness no la siembra.** El harness de caracterización usa el mismo
  bootstrap (`tests/characterization/setup/bootstrap_system.mjs`) y fija ids; lanzar en la siembra
  los desplazó y rompió 27 casos el 2026-12-08. El harness manda la misma preconfiguración que
  `/setup` **menos** `actividad_de_ejemplo`, y sus pruebas crean su propia actividad.
- **Va después del commit y de los certificados**, por lo mismo que ellos: sube al almacén y firma, y
  eso no se deshace con un rollback. No tumba la instalación: si un paso falla se detiene, lo deja en
  el registro y la respuesta del bootstrap trae `actividad_de_ejemplo` con lo que hizo (`hecho`), la
  firma (`firma.firmado` y, si no, `firma.motivo`) y dónde paró (`error`).
- **La firma necesita el firmador.** Si no responde, el informe de docente.ti04 se queda esperando
  la firma, como le pasaría a una persona, y el centro documental sigue teniendo un terminado: el
  acta, que no lleva firma. Nunca se marca un documento como firmado sin firmarlo.

Las fechas del semestre de ejemplo son fijas: una instalación posterior al 2027-02-28 lanza en un
semestre ya cerrado.

1. **Crea un proceso** llamado «Proceso por defecto» (`processes`). Es el cajón para las tareas que no
   pertenecen a ningún proceso formal: «hazme el informe de este evento».
2. **Le da su LÍNEA** (`lineas`): la obligación en sí, con los dos ejes juntos. La del «Proceso por
   defecto» es *«cualquier cargo, en todas las unidades»* —`cargo_id` vacío y
   `unit_scope_type = 'all_units'` **en su línea**—, porque un memo lo escribe quien lo necesita
   donde lo necesita. La regla que el arranque crea no declara alcance ninguno desde el 2026-10-14:
   lo hereda de la obligación.
   Aquí se sembraba antes una **serie**, que se retiró el 2026-10-11: el porqué está en
   [el proceso](/modelo/proceso/).

3. **Le da una configuración activa** (`ediciones_de_proceso`, versión `1.0.0`, con
   `status = 'active'`), que es la versión concreta de sus reglas.
4. **Crea el entregable y su primera edición publicada** (`formatos` + `ediciones_de_formato` con
   `lifecycle_state = 'published'`). Aquí aparece la distinción que gobierna todo lo documental: el
   entregable es el *título del libro*, la edición es *una impresión concreta* de ese libro. El
   entregable se llama «Documento libre» y su edición nace sin
   generador (`generador_id` vacío), sin archivos (`archivos` vacío) y sin objetos en el
   almacén. Significa «documento libre, sin papel de partida». Desde el 2026-12-08 el encargo
   sólo con instrucciones ya **no** apunta a ella (D-50), y el alta heredada desde una tarjeta, que
   la instanciaba en tareas de otros procesos, se fundió en «Encargar». La siguen usando la siembra
   de desarrollo (`backend/scripts/seed_dev_rich.mjs`, que forkea su edición) y el harness de
   caracterización; como papel de un encargo sólo se alcanza por la API, eligiendo ese vínculo
   desde una tarea del Proceso por defecto.
5. **Vincula la configuración con esa edición** (`vinculos`) con emisión
   `multiple` y recorrido **`libre`**: quien lo use define sobre la marcha quién entrega y quién firma. Por eso este paso
   **no siembra ningún flujo**.
6. **No crea ningún periodo.** El proceso nace con `ciclo = 'permanente'` (D-58), así que su
   configuración no lleva tipo de periodo y sus tareas no tienen periodo; el reparto es la política
   `all_matches` de su línea —que nace sin acotar, `all_units`—, para que el proceso pueda dispararse
   en cualquier momento y para cualquiera. Hasta el frente 39 este paso creaba el periodo
   «Permanente» (tipo `PERM`) y se lo daba como tipo de periodo.

Si esos seis pasos te resultan claros, el resto de estas páginas es el detalle de cada uno.

:::note[La siembra no escribe en el almacén ni registra generadores]

La siembra sólo escribe filas. El catálogo `generadores_de_documento` nace vacío: un generador es un
servicio que el administrador registra cuando existe el primero. Todos los pasos son idempotentes,
así que repetir el arranque sobre lo ya sembrado no duplica nada.

Hasta el 2026-12-03 el arranque registraba un generador LaTeX y subía su paquete al almacén. Ese
paquete está hoy en `reservado/editor-informes/` y nada del sistema lo lee.

:::
