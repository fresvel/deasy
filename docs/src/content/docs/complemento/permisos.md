---
title: "Permisos: qué puede hacer cada quien"
description: "Las ocho tablas del RBAC con todos sus campos: cada recurso con sus acciones da los permisos, los permisos se agrupan en tres roles con código fijo, y el rol se asigna a una persona en una unidad. De los permisos salen los tres perfiles de la interfaz (espacio de usuario, gestión de procesos, gestión del sistema), qué ve cada cuenta y por qué la API de administración exige el de gestión. Con dos hallazgos: la unidad no gobierna nada y max_depth no lo lee nadie."
sidebar:
  label: "5 · Permisos"
  order: 5
---

Ocho tablas y **50 columnas** que contestan una sola pregunta: *¿esta persona puede hacer esto?* Es
la familia de la que depende todo lo demás — sin ella no se firma, no se aprueba y no se ve un
expediente.

La explicación en prosa, con los middlewares y el IDOR que la moldeó, está en
[Autenticación y autorización](/backend/auth/). **Aquí van las tablas**, campo a campo, que es lo que
esa página no tiene. Qué perfil sale de esos permisos y qué pantallas ve cada cuenta está en
[§6](#6--los-tres-perfiles-qué-ve-cada-cuenta).

## La cadena, en una frase

> **Un recurso con una de sus acciones da un permiso · los permisos se agrupan en un rol · el rol se
> le da a una persona en una unidad.**

Hay además un atajo que daría roles sin darlos a mano —**un cargo puede otorgar un rol solo**, con un
trigger—, y desde el 2026-12-01 **está vacío**: ningún cargo da rol (ver [§4](#4--el-atajo-el-cargo-que-otorga-rol)).

## Mínimo privilegio: tres roles y un catálogo nuevo (2026-12-01)

Hasta el 2026-12-01 había **13 roles, 20 recursos × 5 acciones = 100 permisos y 272 concesiones**, y
un mismo recurso (`documents`, `process_execution`, `signature_flows`) abría a la vez lo propio y lo
de todos. El dueño decidió borrarlo todo y empezar por el mínimo privilegio (decisiones D-24 y D-25
del frente F33). El bootstrap **borra** los roles, recursos, permisos y concesiones que el catálogo ya
no tiene; la fuente única es `backend/config/rbacCatalog.js`.

Cómo se añade un rol cuando haga falta un área nueva —dónde se declara, cómo llega a una base ya
instalada, cómo se asigna y qué pruebas cambian— está en la guía
[Crear un rol](/guias/crear-un-rol/).

## 1 · De qué se puede hacer algo: recursos y acciones

`resources` y `actions` son dos catálogos gemelos —`id · code · name · description · is_active ·
created_at · updated_at`, idénticos—, y `permissions` los cruza. **Ya no es el producto cartesiano:
cada recurso declara sólo sus acciones**, y la siembra crea sólo esos permisos.

Medido en la base sembrada el 2026-12-04: **24 recursos, 10 acciones, 71 permisos**. Las acciones son
`leer` · `crear` · `editar` · `borrar` · `firmar` · `pedir` · `escribir` · `vincular` ·
`redactar` · `publicar`. Los recursos son de dos clases:

**Lo propio** (6). El trabajo de quien llama; el servicio filtra por él.

| Recurso | Acciones | Qué protege |
|---|---|---|
| `mi_cuenta` | leer, editar | `/users/me`, el menú, la foto y el escaneo del documento propios |
| `mi_dossier` | leer, crear, editar, borrar | El expediente propio (`/dossier/:cedula/*`) |
| `mis_tareas` | leer, crear, editar | El panel, las tareas, los entregables (`task-items/*`), el llenado (`/sign/fill-requests/*`) y las plantillas propias (`plantillas-personales/*`: leer para verlas y descargarlas, editar para renombrarlas, retirarlas y restaurarlas) |
| `mis_documentos` | leer | El centro documental propio y `/sign/download` |
| `firmas` | leer, firmar, pedir | Firmar, validar, el lote, el centro de firmas, el recorrido y los certificados propios |
| `chat` | leer, escribir | Las conversaciones en las que se participa |

**La configuración, por área** (18). Cada área será un rol propio (D-23).

| Recurso | Acciones | Tablas del editor de `/admin` |
|---|---|---|
| `procesos` | leer, crear, editar, borrar | 7: procesos, líneas, configuraciones, vigencias, relaciones, equivalencias |
| `plantillas` | leer, crear, editar, borrar | 4: ediciones, vínculos, pasos y participantes declarados |
| `generadores` | leer, crear, editar, borrar | `generadores_de_documento`, la columna `ediciones_de_formato.generador_id` y asignarlo a una plantilla. Sólo el Administrador (D-41, F25.P9.T12) |
| `lanzamientos` | leer, crear | `process_runs`; lanzar y generar tareas |
| `ejecucion` | leer, editar | 8: lo de **todos**: tareas, entregables, tenencias, recorridos, turnos, versiones, subidas y firmas |
| `estructura` | leer, crear, editar, borrar | 11: unidades, tipos, relaciones, vigencias, equivalencias y actos |
| `correcciones` | leer, crear | `correcciones_de_estructura` |
| `puestos` | leer, crear, editar, borrar | `cargos`, `unit_positions`, `position_assignments` |
| `personas` | leer, crear, editar, borrar | 6: personas, correos, teléfonos, canales, direcciones y certificados |
| `datos_sensibles` | leer, editar | `documentos_identidad`, `persona_autoidentificacion` |
| `datos_pago` | leer, editar | Ninguna todavía: la reserva de las cuentas bancarias |
| `bitacora` | leer | `accesos_sensibles` |
| `empleo` | leer, crear, editar, borrar | 8 de vacantes y contratos |
| `seguridad` | leer, crear, editar, borrar | 8 del RBAC |
| `calendario` | leer, crear, editar, borrar | `term_types`, `terms` |
| `catalogos` | leer, crear, editar, borrar | 15: geografía, vocabularios, visas, estados de firma, la institución |
| `canales` | leer, vincular | El estado de los canales y el código de vinculación |
| `documentos_legales` | leer, redactar, publicar | Los textos legales |

Las 78 tablas del editor tienen recurso, y ninguna uno propio: el editor de `/admin` no mira de quién
es la fila.

:::caution[Acciones que NO son una gradación]
En **`canales`**, `leer` enseña si los canales están vivos y **`vincular` enseña el código de
vinculación de WhatsApp**: quien lo escanea decide **qué cuenta de WhatsApp *es* el canal de la
institución**. En **`documentos_legales`**, quien `redacta` no `publica`: publicar sella el texto diez
años con retención COMPLIANCE. `plantillas` tuvo una acción más, la de descargar y volver a subir las
fuentes LaTeX de una plantilla, hasta el 2026-12-03: se retiró con el editor de código (F25.P7.T12).
:::

**Ya no hay comodín.** La acción `manage` desapareció con el catálogo viejo. `RbacService` reconoce
al administrador por el **código** de su rol (`isAdmin`) y le da los **56 permisos que el catálogo
declara** para los recursos de configuración, aunque alguien se los quite al rol en la base; **ni uno
más**: una acción que su recurso no declara —`ejecucion.crear`, `ejecucion.borrar`,
`datos_sensibles.crear`— no la tiene nadie, tampoco él (F33.P4.T4; hasta entonces `isAdmin` valía por
cualquier acción). Esos permisos llegan en la lista `permissions` del login y de `/users/me`, que es
la que lee el frontend. **Lo propio no**: desde F33.P2.T7 su rol no tiene ningún permiso de lo propio
e `isAdmin` no los abre; lo propio lo da sólo el rol Usuario.

:::note[Una unicidad declarada dos veces]
`permissions` lleva **dos** índices únicos: `uq_permissions_resource_action` sobre
`(resource_id, action_id)` y `uq_permissions_code` sobre `code`. Son redundantes — `code` se deriva
de recurso y acción (`"mi_dossier.leer"`), así que si el par es único el código también lo es.

No hace daño y hay un argumento a favor: el `code` es lo que viaja por el código de la aplicación
(`requirePermissions("firmas.leer")`), y protegerlo directamente evita que un seed mal escrito meta
dos filas con el mismo texto y distinto par. Se anota porque es el único caso del esquema donde la
misma regla se declara por dos caminos.
:::

## 2 · Qué se agrupa: roles y sus permisos

`roles` es la tabla más pequeña del esquema —**cinco columnas**: `id`, **`code`** único, `name`
único, `description`, `is_active`— y ni siquiera lleva `created_at`.

**El código es fijo y el nombre no.** El sistema reconoce a sus roles por el código: `/setup` cuenta
administradores por `administrador`, quien no tiene rol vigente recibe el de código `usuario`, y el
bootstrap reparte por código. Así, **renombrar un rol en `/admin` no reabre la instalación ni deja a
nadie sin permisos**. Un disparador (`trg_roles_codigo_fijo`) rechaza cambiar el código, y el editor
de `/admin` lo enseña de sólo lectura. Hasta el 2026-12-01 `/setup` contaba administradores por el
texto `AdminSistema`.

`role_permissions` es la tabla-join, con `uq_role_permissions (role_id, permission_id)`. En la base
sembrada son **84 filas** repartidas en 3 roles (medido el 2026-12-04, con `generadores` aparte):

| Código | Nombre | Permisos | Qué tiene |
|---|---|:--:|---|
| `administrador` | Administrador | **56** | Toda la configuración (los 18 recursos con todas sus acciones) y nada de lo propio |
| `usuario` | Usuario | 15 | Sólo lo propio: `mi_cuenta`, `mi_dossier`, `mis_tareas`, `mis_documentos`, `firmas`, `chat` |
| `procesos` | Procesos | 13 | `procesos` y `plantillas`, `lanzamientos`, y `leer` de `estructura`, `puestos` y `calendario` |

Cuatro lecturas que importan para revisar el modelo:

- **El Administrador sólo administra** (F33.P2.T7, ampliación de D-25). Hasta el 2026-12-01 tenía los
  68 permisos, lo propio incluido. Ahora quien administra y además trabaja lleva también el rol
  Usuario: `admin@domain.com` tiene los dos y conserva su espacio. Una cuenta con sólo Administrador
  (la que crea `/setup` si se responde que no a «Esta cuenta también es de un usuario») entra a
  `/admin` y no tiene tareas, expediente, firmas ni chat propios. El arranque retira esas concesiones
  de una base sembrada antes (`AMBITOS_VEDADOS`, ver [Autenticación](/backend/auth/)).

- **Procesos configura y no ejecuta.** Su trabajo propio (expediente, tareas, firmas) lo hace con su
  rol de Usuario: el gestor de los datos de ejemplo lleva los dos. Tampoco lee personas —elegir a
  alguien no es leer su ficha— ni ve lo de otros. Para elegir a la persona concreta de una plantilla
  usa el mismo buscador mínimo con el que el Usuario pide firmas, `GET /sign/signer-candidates`
  (`firmas.pedir` o `plantillas.crear`/`editar`): nombre, correo, cargo y unidad, nada más
  ([el buscador de firmantes](/datos/firmas-y-dominios/#el-buscador-de-firmantes)).
- **Ver lo de otra persona es sólo del Administrador**: `ejecucion.leer` (tareas, entregables,
  documentos y firmas de otro), `personas.<acción>` (su cuenta, su foto y su expediente) y
  `datos_sensibles.leer`/`editar` (el escaneo de su documento). Lo propio va siempre por los
  recursos `mi_*`/`mis_*`, **sin escape por rol**: desde F33.P2.T4 una sola regla,
  `puedeSobrePersona`, deja pasar al dueño con su permiso propio o a quien tenga el de configuración
  que lo cubre, según la tabla `PERMISO_SOBRE_OTRO` ([el detalle](/backend/auth/)).
- **Ver no es actuar** (ampliación de D-25, 2026-12-01; código en F33.P2.T6). Sobre el *trabajo* de
  otra persona —centro documental, bandeja de firmas, envíos, recibidos, entregables con sus anexos y
  observaciones— el Administrador **sólo lee**. Subir, observar, resolver, anexar, reiniciar o crear
  tareas en nombre de otro no lo abre ningún permiso, ni siquiera al Administrador: en
  `PERMISO_SOBRE_OTRO`, `mis_tareas.crear` y `mis_tareas.editar` no tienen equivalente ajeno (hasta
  ese día los dos daban `ejecucion.editar`). La cuenta y el expediente sí conservan sus escrituras
  ajenas por `personas`: administrar a una persona no es actuar en su trabajo. El relevo de un
  entregable atascado sigue siendo del jefe de unidad, por el organigrama y sin recurso (decisión 8).
- **Tener perfil de gestión se deduce de los permisos**: lo tiene quien tiene algún recurso de
  configuración (`tienePerfilDeGestion`). Es lo que abre `/admin/sql/:tabla`, `/admin/sql/meta` y
  `/admin/sql/stats/operation`; el Usuario no lo tiene. `meta` devuelve además sólo las tablas que
  quien pregunta puede leer.
- **El chat pide `chat.leer` para leer y abrir un hilo y `chat.escribir` para publicar**, además de
  ser participante de la conversación ([la conversación](/complemento/conversacion/)).

## 3 · A quién y dónde: las asignaciones

`role_assignments` es la tabla con más carga del RBAC, y la única con `CHECK`:

```
source  →  manual · derived
```

`manual` es la que pone un gestor; `derived` la que crea el trigger a partir del cargo. En la base
sembrada (2026-12-01), **45 manuales y ninguna derivada**: 43 `usuario`, 1 `administrador` y 1
`procesos`.

Lleva vigencia propia (`start_date` / `end_date`), la marca de revocación (`revoked_at`,
`revoked_reason`) y **`derived_from_assignment_id`**, que apunta a la ocupación de puesto que la
originó — así, al dejar el puesto, se sabe exactamente qué roles hay que revocar.

Su invariante la impone la base con el idioma habitual: `current_flag` es **generada** (`1` si
`is_current = 1`, `NULL` si no) y `uq_role_assignment_current` es única sobre
`(person_id, role_id, unit_id, source, current_flag)`. En cristiano: **la misma persona no puede
tener dos veces vigente el mismo rol en la misma unidad por la misma vía** — pero sí puede tenerlo
una vez como `manual` y otra como `derived`, porque `source` entra en la clave. Eso es deliberado:
si dejas el puesto que te lo derivaba, conservas el que te dieron a mano.

## 4 · El atajo: el cargo que otorga rol

`cargo_role_map` son **dos claves ajenas y nada más** —`cargo_id`, `role_id`, con
`uq_cargo_role_map` sobre el par—. Diría cosas como *«el cargo X otorga el rol Y»*. **Desde el
2026-12-01 la siembra no pone ninguna fila**: ningún cargo da rol. Hasta entonces Docente daba el rol
de ejecutor y Coordinador, Director y Jefe daban roles de gestión, y con ellos todo docente leía por
`/admin/sql` tablas enteras de tareas y versiones. Tampoco el bootstrap reparte ya un rol de ejecutor
a mano: cada persona de los datos de ejemplo recibe sólo el rol `usuario`.

La tabla y su trigger siguen, para quien quiera que un cargo dé un rol de área.

**Quien lo aplica no es el código: es un trigger.**
`trg_position_assignments_after_insert` crea las asignaciones con `source = 'derived'` cuando alguien
ocupa el puesto, y su gemelo de `UPDATE` las revoca cuando lo deja. Ese mismo trigger reasigna además
los entregables abiertos, cosa que se cuenta en
[Quién lo debe](/modelo/tenencias-y-relevo/).

Que viva en la base y no en JavaScript es a propósito: hay cinco caminos que insertan ocupaciones, y
parchear los cinco es exactamente como se pierde uno.

---

## 5 · Lo sensible: quién lo ve y quién lo vio

Dos recursos llevan `sensible: true` en el catálogo, y la marca no es decorativa: sus accesos van a
la bitácora, cuyo `CHECK` sobre `accesos_sensibles.recurso` nombra estos dos códigos.

| Recurso | Qué protege | Leen | Escriben |
|---|---|---|---|
| **`datos_sensibles`** | `documentos_identidad` (entera) y `persona_autoidentificacion`; después, la salud y las cargas familiares | Administrador | Administrador |
| **`datos_pago`** | Las cuentas bancarias (reserva: aún no protege tablas) | Administrador | Administrador |
| `catalogos` | Geografía, vocabularios de persona, categorías de visa, estados de firma e `instituciones` | Administrador | Administrador |
| `bitacora` | `accesos_sensibles` | Administrador | Nadie desde `/admin` |
| `correcciones` | `correcciones_de_estructura` | Administrador | Nadie desde `/admin`: sólo el camino de correcciones |

**Por qué son sensibles.** La LOPDP nombra literalmente, en su Art. 4, «etnia, identidad de género,
identidad cultural, […] condición migratoria, orientación sexual, salud», y el Art. 25 hace
**categorías especiales** de los datos sensibles, los de niñas, niños y adolescentes, los de salud y
los de discapacidad. La visa trae la condición migratoria —el catálogo incluye «Solicitante de
protección internacional»—, y por eso `documentos_identidad` va **entera**: el editor no separa filas
por tipo, y hoy sólo el Administrador necesita hojear cédulas en `/admin`.

**La cuenta bancaria no es un dato sensible para la ley, y aun así va aparte.** Lo peligroso no es que
se lea sino que se **cambie**: es el blanco del desvío de nómina, y el aviso I-091818-PSA del IC3 (FBI)
nombra a la educación entre los sectores más afectados. En ese fraude el atacante ya tiene la
contraseña —y oculta los avisos del correo—, así que el control que funciona es una confirmación
humana: una cuenta nueva o cambiada quedará pendiente hasta que la confirme quien administre los pagos.

Las dos reglas:

1. **`usuario` no los tiene, aunque el titular sí ve y edita lo suyo.** El editor de `/admin` no mira
   de quién es la fila: `datos_sensibles.leer` en `usuario` sería leer los de todos. Lo propio va por
   `/users/me`, que ya comprueba que eres tú.
2. **Cada lectura ajena y cada escritura queda en `accesos_sensibles`.**

### La bitácora

`accesos_sensibles` apunta quién (`actor_person_id`) accedió a lo de quién (`titular_person_id`), en
qué tabla y registro, con qué acción y cuándo. **Lo que el titular lee de sí mismo no se apunta**: la
pregunta que responde es *quién vio lo de esta persona*. Una página de 50 filas son hasta 50 entradas.

**Por dónde entra una escritura, y todas quedan:** el editor de `/admin`; el perfil del titular
(`PATCH /users/me`: su documento, su género y su etnia); el alta del registro; y el escaneo del
documento, que también puede subir o bajar el Administrador. En los cuatro la
entrada va en la misma transacción que el cambio. Lo que el titular **cambia** de sí mismo sí se apunta
—a diferencia de lo que lee—: un cambio es un hecho que hay que poder reconstruir, y en el desvío de
nómina quien cambia la cuenta entra con las credenciales del titular. Hasta el 2026-09-10 sólo apuntaba
el editor de `/admin`, aunque el esquema prometía «toda escritura». **No se apunta la semilla del
sistema** —el bootstrap y los datos de ejemplo—: ahí no escribe ninguna persona.

- **Sólo admite altas.** Un trigger rechaza `UPDATE` y `DELETE`, y el editor rechaza el alta a mano
  con un 403, también al Administrador: una entrada fabricada tendría aspecto de verdadera.
- **Sin claves ajenas**, como `consentimientos`: la evidencia tiene que sobrevivir a la persona.
- **De una escritura guarda los nombres de los campos, nunca los valores.** Copiar ahí la discapacidad
  de alguien haría de la bitácora otra copia del dato, y esta la lee quien vigila.
- **Una lectura se apunta antes de devolver las filas**: si la bitácora falla, no sale nada.
- **Una escritura se apunta dentro de su propia transacción**: si la entrada no se puede escribir, el
  cambio se deshace. No queda ninguna escritura confirmada sobre una tabla sensible sin su entrada.
  Hasta el 2026-09-10 se apuntaba *después* de confirmar, y el hueco no era teórico: cambiar sólo la
  fecha de emisión de una cédula quedaba guardado, respondía 400 y no dejaba entrada, porque el titular
  se buscaba en el cuerpo de la petición y no en la fila. Ahora sale de la fila de la base; al borrar,
  se lee con `FOR UPDATE` antes del `DELETE`, en la misma transacción.

:::caution[No la exige la ley con ese nombre]
El «registro de actividades de tratamiento» del Art. 38 del Reglamento es **otra cosa**: el inventario
de fines, destinatarios y plazos. La bitácora es una medida técnica que se apoya en el **Art. 41.4** de
la Ley, que manda considerar el *«acceso no autorizado o exceso de autorización»*. Sin rastro, un
exceso de autorización no se puede ni detectar — y al construirla apareció uno: diecinueve tablas sin
recurso que caían al permiso de procesos. Está contado en [Autenticación](/backend/auth/).
:::

## 6 · Los tres perfiles: qué ve cada cuenta

Los roles dicen qué permisos tiene una persona; la interfaz no pregunta por ningún rol. Mira la
lista de permisos que manda el backend y deduce de ella **tres perfiles** (D-21), en
`frontend/src/core/utils/accessControl.js`:

| Perfil | Función | Lo tiene quien… | Abre |
|---|---|---|---|
| Espacio de usuario | `tieneEspacioDeUsuario` | tiene algún permiso de lo propio (`mi_*`, `mis_*`, `firmas`, `chat`), de cualquier acción | `/home`, `/home/documentos`, `/home/firmas`, `/home/plantillas`, `/perfil` y sus hijas |
| Gestión de procesos | `gestionaProcesos` | es administrador, o puede **escribir** (cualquier acción que no sea `leer`) en `procesos`, `plantillas` o `lanzamientos` | `/procesos` |
| Gestión del sistema | `gestionaElSistema` | es administrador, o puede escribir en algún recurso de configuración que no sea de procesos | `/admin` |

Leer no da perfil de gestión en la interfaz: el rol Procesos lee `estructura`, `puestos` y
`calendario` para configurar, y eso no le abre `/admin`. Cómo se calcula cada función y cómo la usa
el router está en [El frontend](/frontend/#el-router-y-sus-guards).

### Las tres cuentas de ejemplo

Los perfiles salen de sumar los roles que tiene la cuenta. Con los tres roles de hoy:

| Cuenta | Roles | Espacio de usuario | Gestión de procesos | Gestión del sistema | Entra a |
|---|---|:--:|:--:|:--:|---|
| `usuario@domain.com` | Usuario | sí | no | no | `/home` |
| `gestor@domain.com` | Procesos + Usuario | sí | sí | no | `/home` |
| `admin@domain.com` | Administrador + Usuario | sí | sí | sí | `/home` |
| Sólo administradora | Administrador | **no** | sí | sí | `/admin` |

La última es la que crea `/setup` cuando, sin datos de ejemplo, se responde que no a «Esta cuenta
también es de un usuario». Como el Administrador no tiene nada de lo propio, esa cuenta no tiene
tareas, expediente, firmas ni chat: entra a `/admin` y el router la devuelve allí si pide `/home` o
`/perfil`. La ruta de entrada tras el login la da `getDefaultAuthenticatedRoute`: `/home` si hay
espacio de usuario; si no, `/admin`; si no, `/procesos`; sin ninguno, `/logout`.

### Qué ve cada perfil

**La cabecera** no lleva menú de navegación desde F33.P3.T6 (D-26): el logo (lleva a `/home`), el
acceso rápido a **Firmas** (sólo con espacio de usuario y `firmas.leer`), las **notificaciones**
(todas las cuentas) y el **menú de la cuenta**, con «Mi perfil» sólo para quien tiene espacio de
usuario y `mi_dossier.leer`, y «Cerrar sesión» para todas.

**El aside** es uno solo en todas las pantallas (`frontend/src/layouts/menus/navegacion.js`, D-26),
con cuatro grupos estables. Cada grupo sale si la cuenta tiene el perfil que abre su ruta, cada
entrada si tiene el permiso que abre su destino, y un grupo sin entradas no aparece:

| Grupo | Entradas | Usuario | Gestor | Admin | Sólo admin |
|---|---|:--:|:--:|:--:|:--:|
| Mi espacio | Mis procesos · Bandejas · Firmas · Centro documental | sí | sí | sí | no |
| Mi perfil | Las seis secciones del dossier | sí | sí | sí | no |
| Gestión de procesos | Los grupos de tablas que la cuenta edita: Procesos y Tareas | no | sí | **no** | no |
| Gestión del sistema | Institución · Procesos · Tareas · Documentos · Usuarios · Contratos · Seguridad | no | no | sí | sí |

Los grupos sólo llevan secciones, no su portada: `/home` se abre con el logo y `/perfil` con «Mi
perfil» del menú de la cuenta.

**`/home`** es igual para las tres cuentas que tienen espacio de usuario: la pestaña Inicio enseña
sólo lo pendiente (firmas, entregas, lo recibido en las bandejas, las obligaciones de varias entregas que aún no tienen ninguna y completar el dossier), cada cosa con su
acción, y la pestaña Resumen las estadísticas. «Entregas pendientes» abre «Mis procesos» (`/home/procesos`, D-57): cuenta los entregables del tablero en los que **a la persona** le toca el paso por el que va su recorrido (`entregas_pendientes` del menú). Hasta el 2026-12-09 abría el Centro documental filtrado; el centro es ahora el archivo de lo cerrado ([el centro documental](/frontend/#el-centro-documental-el-archivo-de-lo-cerrado)). Las tarjetas de Mis procesos, Centro de
firmas, Centro documental y Mi dossier se retiraron de la portada porque repetían el aside
(F32.P4.T8). «Mis procesos» es su propia página, `/home/procesos`: el tablero con lo vivo que espera por la
persona, sea una obligación, un memorando que le toca o un encargo recibido (D-60); lo que se crea a
mano y lo enviado está en «Bandejas», `/home/bandejas`
([cómo se reparte](/frontend/#lo-que-una-persona-tiene-entre-manos-tres-naturalezas-dos-pantallas)). Junto a lo pendiente hay un panel «Accesos» con una tarjeta, «Mis plantillas», que
abre `/home/plantillas`: las plantillas que la persona creó al encargar
([descargar, renombrar, retirar y restaurar](/modelo/entregable-concreto/#mis-plantillas-descargar-renombrar-retirar-y-restaurar)).
La tarjeta «Continuar proceso» y la vista de un solo proceso que abría (con sus «Dependencias de la
configuración») se retiraron (F25.P10.T17, D-51). **`/perfil`** es el expediente propio y los cargos; no cambia con el perfil.

**`/admin`** es del Administrador, que gestiona todo desde ahí (ampliación de D-26, F33.P3.T9). Lleva
los siete grupos, y en cada sección dos columnas: **a la izquierda las tablas que edita una
persona** (las que la cuenta puede crear, editar o borrar) y **a la derecha las que escribe el
sistema** (tareas y sus tenencias, versiones y sus subidas, recorridos, turnos, firmas y la bitácora
`accesos_sensibles`), que basta con poder leer porque nadie las escribe a mano.

**`/procesos`** es la misma pantalla con otro ámbito, y sólo para quien gestiona procesos **sin**
administrar el sistema: hoy, el gestor. Enseña sólo lo que esa cuenta edita, sin la columna de lo que
escribe el sistema, en tres secciones posibles (Procesos, Tareas, Documentos). Al gestor le quedan
Procesos y Tareas: Documentos no tiene ninguna tabla que él escriba, y si escribe su URL la pantalla
vuelve a la portada de `/procesos` (F33.P4.T4).

**Las redirecciones** (`frontend/src/core/router/index.js`), que nunca dejan a nadie ante una puerta
cerrada:

| Quién pide | Qué | Va a |
|---|---|---|
| Quien gestiona el sistema | `/procesos/<sección>` | `/admin/<sección>`, con lo mismo |
| Quien sólo gestiona procesos | `/admin/procesos`, `/admin/tareas` o `/admin/documentos` | `/procesos/<sección>` |
| Cualquiera | Una ruta cuyo perfil no tiene | Su ruta de entrada: el usuario y el gestor, `/home`; la cuenta sólo administradora, `/admin` |

### Por qué la API de administración exige el perfil de gestión

El editor genérico (`/admin/sql/:tabla`) decide por el **recurso de la tabla**, y ese recurso no
separa «lo mío» de «lo de todos»: el editor no mira de quién es la fila. Hasta el 2026-12-01 eso era
una fuga medida (D-21): el rol del usuario compartía recursos con la gestión para trabajar con lo
suyo (`documents`, `process_execution`), y con ellos la API le servía tablas **enteras** de tareas,
turnos y versiones; como el cargo Docente daba un rol de ejecutor, cualquier docente las leía. El
bloqueo de la pantalla era sólo visual.

F32.P1 lo cerró en el backend con `requirePerfilDeGestion` (`backend/middlewares/rbac.js`): corta a
quien no tiene perfil de gestión **antes** de mirar la tabla, el método o el cuerpo. Va delante de
`requireSqlAdminPermission` en los cuatro métodos de `/admin/sql/:tabla`, y es la puerta de
`/admin/sql/meta` y `/admin/sql/stats/operation`. Antes se hizo una cosa: el único uso de esa API
desde una pantalla del usuario (los filtros de firmante del multifirmador) pasó a
`GET /sign/signer-filters`, de sólo lectura, con el permiso de firma (F32.P1.T2).

Quien no tiene el perfil recibe **403** con «La API de administracion es solo para perfiles de
gestion.». Lo tiene quien tiene algún permiso de un recurso de configuración (`tienePerfilDeGestion`,
`backend/config/rbacPolicy.js`), sea de la acción que sea: Procesos y Administrador sí, Usuario no.
Pasada esa puerta, cada tabla pide su permiso: el gestor no lee `tasks`, `turnos` ni
`document_versions`, que son `ejecucion`, y `meta` le devuelve sólo las tablas que puede leer. La
tabla completa de middlewares está en [Autenticación y autorización](/backend/auth/).

La regla del backend (cualquier permiso de configuración) es más ancha que la del menú (escribir):
la API deja leer por debajo las tablas que una pantalla de configuración necesita para sus
desplegables, aunque el menú no las enseñe.

### Tres reglas que no se ven a simple vista

- **El Administrador sólo tiene las acciones que el catálogo declara, y nada de lo propio.**
  `isAdmin` le concede `permisosDelAdministrador()`: los permisos de configuración que existen. Una
  acción que su recurso no declara (`ejecucion.crear`, `ejecucion.borrar`) no la tiene nadie, y lo
  propio sólo lo da el rol Usuario (ampliaciones de D-25; [§1](#1--de-qué-se-puede-hacer-algo-recursos-y-acciones)).
- **Ver el trabajo de otro no es actuar en su nombre.** Con `ejecucion.leer` el Administrador lee el
  centro documental, la bandeja de firmas y los entregables de otra persona; subir, observar,
  resolver, anexar, reiniciar o crear tareas por ella no lo abre ningún permiso, a nadie
  ([§2](#2--qué-se-agrupa-roles-y-sus-permisos)).
- **Nadie da de alta ni borra un documento de identidad ajeno.** `datos_sensibles` declara sólo
  `leer` y `editar`: el Administrador puede leer y corregir el de otra persona, y cada acceso queda en
  la bitácora ([§5](#5--lo-sensible-quién-lo-ve-y-quién-lo-vio)).

Para añadir un rol de área y que sus pantallas aparezcan solas, la guía es
[Crear un rol](/guias/crear-un-rol/).

## Dos cosas que el modelo dice y el código no hace

Aquí es donde esta página deja de describir y empieza a avisar. Las dos están **medidas contra el
código**, no deducidas.

:::danger[1 · La unidad del rol no gobierna nada: los roles son GLOBALES]

`role_assignments.unit_id` es `NOT NULL` y `RbacService` lo carga en cada rol. Pero
**`backend/middlewares/rbac.js` no menciona la palabra `unit` ni una sola vez** —comprobado: cero
ocurrencias en todo el fichero—, y `requirePermissions` decide mirando **sólo** si la cadena del
permiso está en el conjunto plano de la persona.

La consecuencia es concreta: **tener el rol Procesos en la Facultad de Ingeniería te deja configurar
procesos en toda la universidad.** La unidad se guarda, se enseña y no se comprueba. El ámbito por
unidad es una fase propia del frente F33 (D-23).

⚠️ [Autenticación y autorización](/backend/auth/) afirma lo contrario —*«Los roles son contextuales a
una unidad»*—. Como
intención del modelo es correcto; **como descripción del comportamiento actual, no**.
:::

:::danger[2 · `max_depth` se escribe y no lo lee nadie]

`role_assignments.max_depth` es `INT NOT NULL` y significa *hasta qué profundidad del subárbol
organizativo se hereda el rol*. Lo **escriben** cuatro sitios —el bootstrap, el trigger, el catálogo
genérico y el editor de tablas— y **no lo lee ninguno**: no aparece en `RbacService`, ni en los
middlewares, ni en ninguna consulta de autorización.

No hay ningún recorrido recursivo del organigrama en la resolución de permisos. La herencia por
subárbol que la columna promete **no ocurre**, lo cual es coherente con el punto anterior: si la
unidad no se comprueba, la profundidad tampoco puede.
:::

:::caution[Y una tabla que no usa nadie]
`role_assignment_relation_types` —que ataría una asignación a un tipo de relación de unidad, para
decir *«este rol se hereda por la vía orgánica pero no por la funcional»*— tiene **cero filas** en la
base sembrada y **ninguna consulta** en el backend. Sólo existe en el editor genérico de tablas.

Es la pieza que haría falta para que los dos avisos de arriba tuvieran sentido, y está vacía. Junto
con las cinco de contratación, son las tablas del esquema que describen algo que no se hizo.
:::

## Los diagramas

Van en **dos**: la definición del permiso, que es estática, y la asignación, que es la que se mueve.

### 1 · Cómo se define un permiso

```mermaid
erDiagram
  resources ||--o{ permissions : "sobre que"
  actions ||--o{ permissions : "que se hace"
  permissions ||--o{ role_permissions : "se agrupa en"
  roles ||--o{ role_permissions : "los tiene"

  resources {
    int id PK
    varchar code "mi_dossier, procesos, firmas... 23 en total"
    varchar name
    varchar description
    smallint is_active
    timestamp created_at
    timestamp updated_at
  }

  actions {
    int id PK
    varchar code "leer, crear, editar, borrar, firmar... 10"
    varchar name
    varchar description
    smallint is_active
    timestamp created_at
    timestamp updated_at
  }

  permissions {
    int id PK
    int resource_id FK
    int action_id FK
    varchar code "UNICO: 'mi_dossier.leer'. Lo que viaja por el codigo"
    varchar description
    smallint is_active
    timestamp created_at
    timestamp updated_at
  }

  role_permissions {
    int id PK
    int role_id FK
    int permission_id FK
  }

  roles {
    int id PK
    varchar code "UNICO y FIJO: administrador, usuario, procesos"
    varchar name "UNICO. Lo que se ve; se puede cambiar"
    varchar description
    smallint is_active
  }
```

### 2 · Cómo se asigna, y de dónde puede venir sola

```mermaid
erDiagram
  persons ||--o{ role_assignments : "la tiene"
  roles ||--o{ role_assignments : "que rol"
  units ||--o{ role_assignments : "en que unidad SE GUARDA"
  position_assignments ||--o{ role_assignments : "si es derivada, de que ocupacion"
  cargos ||--o{ cargo_role_map : "el cargo otorgaria (VACIA)"
  roles ||--o{ cargo_role_map : "este rol"
  role_assignments ||--o{ role_assignment_relation_types : "SIN USO: 0 filas"
  relation_unit_types ||--o{ role_assignment_relation_types : "por que via se heredaria"

  role_assignments {
    int id PK
    int person_id FK
    int role_id FK
    int unit_id FK "se guarda y NO se comprueba: los roles son globales"
    text source "manual o derived"
    int derived_from_assignment_id FK "la ocupacion que lo origino"
    int max_depth "profundidad de herencia. NADIE LA LEE"
    date start_date
    date end_date "nula si no caduca"
    smallint is_current
    smallint current_flag "GENERADA: 1 si is_current=1, NULL si no"
    timestamp assigned_at
    timestamp revoked_at
    varchar revoked_reason
  }

  cargo_role_map {
    int id PK
    int role_id FK
    int cargo_id FK
  }

  role_assignment_relation_types {
    int id PK
    int relation_type_id FK
    int role_assignment_id FK
  }
```

:::note[El repliegue silencioso]
Si una persona **no tiene ninguna asignación vigente**, `RbacService` no la deja sin permisos: le
devuelve el rol de código `usuario` —lo busca por el código, no por el nombre— con
`source: "fallback"`. Es lo que evita que alguien recién creado se
quede sin poder ver su propia ficha — pero conviene saberlo al depurar, porque un usuario **sin
ningún rol en la base** se comporta como si tuviera el rol `usuario`.
:::
