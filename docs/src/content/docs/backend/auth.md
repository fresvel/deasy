---
title: "Autenticación y autorización"
description: "Dos cosas que se confunden constantemente: quién eres (JWT) y qué puedes hacer (RBAC)."
sidebar:
  order: 4
---
Son **dos cosas distintas** y conviene no confundirlas nunca:

- **Autenticación** = “¿quien eres?” → JWT

- **Autorización** = “¿puedes hacer esto?” → RBAC

## Autenticación (JWT)

```mermaid
%% diagrama 05 — el login y los dos tokens que devuelve
flowchart TD
    LOGIN["POST /users/login { email, password }"]
    AUTH["AuthService.login()"]
    BCRYPT["bcrypt.compare(password, password_hash)"]
    TOKENS["Devuelve DOS tokens:"]
    ACC["access token"]
    ACC1["2 horas"]
    ACC2["en el JSON; el frontend lo guarda en localStorage"]
    REF["refresh token"]
    REF1["30 dias"]
    REF2["en una COOKIE httpOnly (el JS no puede leerla)"]

    LOGIN --> AUTH
    AUTH --> BCRYPT
    AUTH --> TOKENS
    TOKENS --> ACC
    ACC --> ACC1
    ACC1 --> ACC2
    TOKENS --> REF
    REF --> REF1
    REF1 --> REF2
```

:::tip[Por que dos tokens]

El *access token* viaja en cada petición, así que si te lo roban el daño dura poco (dos horas). El *refresh token* solo se usa para pedir uno nuevo, y al ser una cookie `httpOnly`, un script malicioso inyectado en la página **no puede leerlo** desde JavaScript. Es defensa en profundidad: dos secretos con exposiciones distintas.

:::

Detalles concretos: el access token se firma con `JWT_SECRET` y expira en `60*60*2` segundos; el refresh con `JWT_REFRESH` y expira en `60*60*24*30`. La cookie lleva `httpOnly: true` y `secure` activo salvo en modo desarrollador.

El payload del JWT es **solo `{ uid }`**. Nada de roles ni permisos dentro. Eso es deliberado: si metieras los permisos en el token, revocarle un rol a alguien no tendría efecto hasta que expirase. Aquí los permisos se resuelven **contra la base de datos en cada petición**.

La política de contrasenas vive en `backend/utils/passwordPolicy.js` (`evaluatePasswordPolicy`, exige 3 de 5 criterios) y la aplica `backend/middlewares/val_password.js`, que además *hashea en el sitio* `req.body.password` con bcrypt y salt 10 antes de llamar a `next()`.

### Se entra SÓLO por correo

Hasta el **2026-08-29** el login aceptaba también el número de documento, y la pantalla adivinaba
cuál era por si llevaba una arroba. Se quitó, y conviene saber por qué **no** fue por la razón obvia.

La consulta era incorrecta —resolvía `numero = ?` **a secas**, cuando la unicidad de un documento es
`(tipo, país, número)`, así que podía emparejar a la persona equivocada—, pero eso se arreglaba
acotándola. Lo que no se arregla es la **estabilidad**: un pasaporte se renueva **con número nuevo**,
y quien entrara con él perdería su acceso al renovarlo. Un documento es un dato que caduca; el correo
lo controla la persona y no.

De paso se fue un defecto que llevaba tiempo y no se veía: el frontend borraba del identificador todo
lo que no fuera dígito, así que el pasaporte `AB123456` viajaba como `123456` mientras el backend
esperaba `AB123456`. **El acceso por pasaporte estaba roto desde la pantalla**, y no se notaba porque
todos los documentos sembrados eran cédulas.

### «Olvidé mi correo» — y por qué pide la contraseña

`POST /users/recuperar-correo` es **público** y devuelve el correo de quien pruebe ser dueño de un
documento **con su contraseña**.

La contraseña no es un capricho: «recuérdame mi correo» y «no reveles quién está registrado» son
**opuestos**. Sin ella, cualquiera con un número de cédula —semipúblico en Ecuador— podría averiguar
si esa persona tiene cuenta. Con ella deja de ser un oráculo, y no hace falta ni limitador de
intentos ni bitácora.

:::caution[Los dos fallos son indistinguibles, también en el reloj]

«Ese documento no existe» y «esa contraseña no es» devuelven **el mismo 401 con el mismo texto**. Y
la contraseña **se compara siempre** —contra un hash señuelo si la persona no existe— porque si no,
el tiempo de respuesta delataría lo que el mensaje calla. Medido: 67 ms contra 70 ms.

:::

Quien haya olvidado **las dos cosas** no tiene camino automático: el reinicio de contraseña también
empieza pidiendo el correo. La pantalla lo dice y remite a una persona.

## El registro en tres pasos

Desde el **2026-08-31**, registrarse no termina al enviar el formulario: son **tres pasos**, y hasta
que no están los tres la cuenta no abre nada.

```
1 · Guardar la persona   →   2 · Verificar el correo   →   3 · Verificar el teléfono
    (y aceptar los dos
     documentos legales)
```

### El paso 1 exige aceptar, y la aceptación **queda registrada**

Desde el **2026-09-02** el alta no se acepta sin el consentimiento, y **se comprueba en el servidor**.

⚠️ **Antes sólo se comprobaba en el navegador.** Había una casilla en el formulario, se validaba con
JavaScript, y ahí moría: no viajaba en la petición y ninguna tabla la recibía. Es decir, **el sistema
no podía demostrar que nadie hubiera aceptado nada** — y el Art. 5 del Reglamento de la LOPDP exige
justamente poder demostrarlo.

Ahora el cuerpo del alta lleva los identificadores de los documentos aceptados, el backend comprueba
que sean **los vigentes**, y la constancia se escribe **dentro de la misma transacción** que crea a la
persona: o entran los dos, o no entra ninguno.

**Son dos documentos y dos casillas** —términos de uso y tratamiento de datos— porque el Art. 8 exige
que el consentimiento sea específico. El detalle del modelo, en
[`/modelo/organizacion/`](/modelo/organizacion/).

⚠️ **Y la lista de documentos no está escrita en la pantalla:** se dibuja una casilla por cada
documento publicado, así que publicar uno nuevo **no exige tocar el frontend**.

**El alta entrega sesión desde el paso 1**, porque los pasos 2 y 3 necesitan saber quién está
verificando. Que haya sesión **no significa que abra nada**.

### La puerta está en el backend, no en el navegador

`middlewares/exigeVerificacionCompleta.js` corta las rutas protegidas mientras falte algo, y
responde **403 diciendo qué falta** para que la pantalla lleve al paso correcto sin una segunda
consulta.

⚠️ **Un guardián del router no es una puerta.** Decide qué pantalla se pinta; quien tenga el token
llama a la API y se salta el navegador entero. En este sistema ya pasó una vez, y quedó escrito
donde dolió: *«El bloqueo era solo visual: la API los servía igual»*. El guardián de Vue existe, pero
como la mitad amable: te lleva al paso que falta en vez de dejarte con un 403 sin explicación.

⚠️ **Va SIEMPRE después de la autenticación.** Sin `req.user` el middleware no tiene a quién mirar y
dejaría pasar todo: sería una puerta pintada.

### Qué se considera verificado

| | Cuándo está hecho |
|---|---|
| **Correo** | La persona tiene **algún** correo verificado |
| **Teléfono** | La persona tiene **algún** teléfono con **algún canal** verificado |

**Basta cualquiera de los canales** —hoy Telegram o WhatsApp— y verificar uno **no** verifica
los otros: probar que un número tiene Telegram no prueba que tenga WhatsApp. Lo que los tres prueban
por igual es que **el número es tuyo**, y eso es lo único que se exige.

⚠️ **Nada de esto se guarda: se deriva.** No hay una columna `verificado` en `persons`, y no la
habrá. Una bandera almacenada puede acabar contradiciendo a las filas de las que debería salir, y
entonces hay dos verdades y ninguna forma de saber cuál manda.

### Sin correo saliente no se registra nadie

Si `SMTP_HOST` o `SMTP_FROM` faltan, el registro responde **503 antes de tocar la base**. No es
prudencia excesiva: con la verificación obligatoria, un despliegue sin correo no produce «un mensaje
perdido», produce **una persona que no puede avanzar nunca** y que además ocupa su correo y su
teléfono para siempre.

## Autorización (RBAC)

RBAC son las siglas de *Role-Based Access Control*, control de acceso basado en roles. El modelo es:

```mermaid
%% diagrama 06 — RBAC: de recursos y acciones hasta el rol asignado
flowchart TD
    RXA["resources + sus actions"] --> PERM["permissions<br/>(#quot;mi_dossier.leer#quot;, #quot;firmas.firmar#quot;, ...)"]
    PERM --> RPERM["role_permissions"]
    RPERM --> ROLES["roles"]
    ROLES --> RASG["role_assignments<br/>(persona + rol + UNIDAD)"]
    POSA["position_assignments"] -->|"derived_from_assignment_id"| RASG
    CRM["cargo_role_map"] --> POSA
```

Desde el 2026-12-01 (frente F33, decisiones D-24 y D-25) hay **tres roles** —`administrador`, `usuario` y `procesos`, con nombre visible Administrador, Usuario y Procesos— y **23 recursos, cada uno con sólo sus acciones**: **68 permisos** y **81 concesiones** en la base sembrada. Seis recursos son de **lo propio** (`mi_cuenta`, `mi_dossier`, `mis_tareas`, `mis_documentos`, `firmas`, `chat`) y diecisiete de **configuración** por área. El Usuario tiene sólo lo propio; Procesos, `procesos`, `plantillas` sin `codigo`, `lanzamientos` y la lectura de `estructura`, `puestos` y `calendario`; el Administrador, toda la configuración y **nada de lo propio** (F33.P2.T7, ampliación de D-25): sólo administra, y quien además trabaja lleva también el rol Usuario, que es el único que da lo propio. Hasta el 2026-12-01 el Administrador tenía los 68 permisos y eran 96 concesiones. El catálogo completo, con cada acción y qué protege, en [Permisos](/complemento/permisos/). Hasta esa fecha eran 13 roles y 20 recursos × 5 acciones = 100 permisos, y un mismo recurso abría lo propio y lo de todos.

**Cada rol tiene un código fijo además de su nombre**, y el sistema lo reconoce por el código: `/setup` cuenta administradores por `administrador`, `recover:admin` y el bootstrap reparten por código, y quien no tiene rol vigente recibe el de código `usuario`. Renombrar un rol no reabre la instalación ni deja a nadie sin permisos; cambiar el código lo rechaza la base (`trg_roles_codigo_fijo`). `getUserAccess` devuelve `roleCodes` junto a `roleNames` e `isAdmin` sale del código. `hasPermission` da por concedido a `isAdmin` **sólo lo que el catálogo declara**, y de ello, **nada de lo propio** (`permisosDelAdministrador()` en `config/rbacCatalog.js`, que descuenta `AMBITOS_VEDADOS`). Hasta F33.P4.T4 valía por cualquier `recurso.accion` no propio, también las que no existen: el administrador creaba y borraba en tablas de `ejecucion`, que sólo declara `leer` y `editar`. `getUserAccess` le añade esos permisos a `permissions` (al final, sin duplicar), así que la lista que recibe el frontend ya es la **efectiva**. Una cuenta con sólo el rol Administrador no tiene espacio de trabajo, y sobre su propia cuenta entra como sobre la de cualquiera, por `personas.<acción>`. **Ninguna ruta decide por rol** (F33.P2.T4): ni por nombre ni por código, sólo por permiso. `requireAnyRole`, `hasAnyRole` y las listas de roles que abrían rutas (las «elevadas» de lectura y escritura, la de gestión y la del administrador) se retiraron el 2026-12-01, y con ellas el comodín `manage`: `can(recurso, acción)` sólo acepta el permiso exacto, porque el catálogo ya declara cada acción.

Dos sutilezas importantes:

1.  **Los roles se asignan en una unidad, pero valen en todo el sistema.** La tabla `role_assignments` lleva `unit_id` y un `max_depth` (hasta qué profundidad del subárbol se heredaría el rol), y ninguno de los dos interviene al calcular permisos: tener el rol Procesos en una facultad deja configurar procesos en toda la universidad. El ámbito por unidad es una fase propia de F33 (D-23).

2.  **Un cargo podría dar un rol solo, y hoy ninguno lo da.** La tabla `cargo_role_map` diría “el cargo X otorga el rol Y”, y un **trigger de PostgreSQL** (`trg_position_assignments_after_insert`) crearía esas asignaciones con `source=’derived’` al ocupar el puesto y las revocaría al dejarlo. Desde el 2026-12-01 la siembra la deja **vacía** (F33.P2.T3): hasta entonces todo docente recibía por su cargo el rol de ejecutor y con él leía tablas enteras. El trigger sigue, y además **reasigna los entregables abiertos** al nuevo ocupante.

Los middlewares están en `backend/middlewares/rbac.js`:

| **Middleware**                    | **Que comprueba**                                                                                |
|:----------------------------------|:-------------------------------------------------------------------------------------------------|
| `loadAccessContext`               | Carga roles y permisos en `req.auth` / `req.access`; 401 si el usuario no existe o esta inactivo |
| `requirePermissions(reqs, {all})` | Que tenga el permiso (OR por defecto, AND con `{all:true}`)                                      |
| `requireRouteUserAccess({...})`   | **Lo propio o lo de otro**, con la regla única `puedeSobrePersona`: el **dueño** (id de cuenta en `:id`) con su permiso propio, **o** el permiso de configuración que cubre lo de otros. Sin escape por rol |
| `requireCedulaAccess({...})`      | La misma regla, reconociendo al dueño por **número de documento**. Sólo lo usa el expediente     |
| `requirePersonAccess({...})`      | La misma regla, reconociendo al dueño por **id de persona**. La foto y el escaneo entran por aquí |
| `requireDossierAccess(action)`    | Azucar sintáctico sobre `requireCedulaAccess` con `resource: "mi_dossier"`                       |
| `requireSqlAdminPermission(...)`  | Deduce el recurso desde `req.params.table` y la acción desde el método HTTP. **Una tabla del editor sin recurso queda cerrada** |
| `requirePerfilDeGestion`          | Que quien llama tenga **perfil de gestión** (`tienePerfilDeGestion` de `config/rbacPolicy.js`). Va **antes** de `requireSqlAdminPermission` en `/admin/sql/:tabla`, en los cuatro métodos, y es la única puerta de `/admin/sql/meta` y `/admin/sql/stats/operation`: el rol `usuario` recibe 403: sólo tiene recursos propios |

:::note[Lo propio y lo de otra persona: una sola regla (2026-12-01)]

Los cuatro middlewares de lo propio sólo se distinguen en **cómo reconocen al dueño** en la URL; la decisión es una función, `puedeSobrePersona` (`middlewares/rbac.js`): pasa el dueño con su permiso propio (`mis_tareas.leer`), o quien tenga el permiso de **configuración** que cubre lo de otros. Qué permiso cubre cada uno lo dice una sola tabla, `PERMISO_SOBRE_OTRO` (`config/rbacCatalog.js`):

| Lo propio | Lo de otro |
|---|---|
| `mis_tareas.leer`, `mis_documentos.leer`, `firmas.leer` | `ejecucion.leer` |
| `mis_tareas.crear`, `mis_tareas.editar` | **ninguno**: sólo el dueño (desde F33.P2.T6) |
| `mi_cuenta.leer` / `editar` (menú, foto) | `personas.leer` / `editar` |
| `mi_dossier.<acción>` | `personas.<acción>` |

El escaneo del documento de identidad declara el suyo en la ruta: el titular, por `mi_cuenta`; el de otro, por `datos_sensibles.leer` / `editar`. Un permiso propio sin equivalente (el chat, las escrituras del trabajo) declara una ruta **sólo del dueño**: no se abre a nadie sobre lo ajeno. Un permiso que no existe o un «ajeno» que no sea de configuración **falla al declarar la ruta**, no al llamarla. Hoy esos permisos de configuración sólo los tiene el Administrador (decisión 9 de F33.P1.T6). Hasta esa fecha cada middleware llevaba su propia lista de roles «elevados», y tres rutas de la foto y el escaneo pasaban la suya a mano.

**Ver no es actuar (F33.P2.T6, ampliación de D-25).** El espacio de trabajo de otra persona —centro documental, bandeja de firmas, envíos, recibidos, panel del proceso y el entregable con sus anexos, observaciones, relevos, archivo y plantilla— lo **lee** quien tenga `ejecucion.leer` (hoy, el Administrador), y **nadie escribe en él en nombre de otro**: subir, observar, resolver, anexar o borrar un anexo, reiniciar el flujo, crear una tarea o lanzar un proceso son sólo del dueño, porque `mis_tareas.crear` y `mis_tareas.editar` ya no tienen equivalente ajeno. Las escrituras de la cuenta y del expediente sí lo conservan (`personas.*`): administrar personas no es actuar en su trabajo. El relevo de un entregable atascado sigue siendo del jefe de unidad, por `/tarea/supervised-stuck`.

La lectura se comprueba dos veces con la misma regla: en la ruta y en el controlador, que es quien decide de quién son las filas. La función es `accesoAlTrabajoDe(req, { propio })` (`middlewares/rbac.js`): devuelve `puedeLeer` (`puedeSobrePersona` sobre la persona de la URL) y `puedeOperar`, que es **ser el dueño** y no sale de ningún permiso. Lo que la pantalla lee como «puedo operar» sale de ahí: quien mira lo de otro recibe las observaciones sin poder añadir ni resolver, y el panel con cada `can_*` que opera en falso (`soloLectura`, en `user_controler.primitives.js`; quedan abiertas la descarga de la plantilla y la vista del recorrido de firma, que sólo leen). Hasta el 2026-12-01 el controlador exigía ser la persona de la URL también para leer, y el Administrador, que pasaba la puerta, recibía 403. Lo fija `rbac.test.mjs` (claves `f33_*` y `f33_t6_*`).

:::

:::note[La API de administración es sólo para la gestión (2026-12-01)]

Hasta esa fecha `/admin/sql/:tabla` servía tablas enteras al rol del usuario, porque `requireSqlAdminPermission` sólo mira el recurso de la tabla y ese rol compartía recursos con la gestión para trabajar con lo suyo. Ahora la ruta exige además el perfil de gestión —y desde F33.P2.T4 también `/admin/sql/meta` y `/admin/sql/stats/operation`, que hasta entonces miraban una lista de códigos de rol—, y desde F33.P2.T2 **se deduce de los permisos**: lo tiene quien tiene algún permiso sobre un recurso de configuración (Procesos y Administrador). El Usuario sólo tiene recursos propios y no entra. La condición vive en una sola función, `tienePerfilDeGestion`. Dentro, cada tabla pide además su recurso: el gestor (Procesos) no lee `tasks`, `turnos` ni `document_versions`, que son `ejecucion`, sólo del Administrador.

Lo único que el usuario leía de esa API eran tres catálogos para los filtros de firmante; ahora tienen ruta propia en `/sign/signer-filters` ([la firma](/datos/firmas-y-dominios/)).

:::

:::caution[Por que existe requireDossierAccess]

Por un **IDOR** real y cerrado. IDOR (*Insecure Direct Object Reference*) es el fallo donde cambiando un identificador en la URL accedes a datos que no son tuyos. Aquí el guard miraba *la tarea* en vez de *el entregable*, y un docente podia descargar el documento de otro.

:::

:::danger[Una tabla sin recurso NO cae a ningún permiso por defecto]

Hasta el 2026-09-10, `resolveTableResource` devolvía `process_definitions` para toda tabla que no estuviera en `TABLE_RESOURCE_MAP`. Diecinueve tablas —`documentos_identidad`, `emails`, `telefonos`, `direcciones` y todos los catálogos— quedaron así bajo el permiso de **procesos**: el gestor de procesos podía editar cédulas, y el de talento humano, que gestiona personas, ni siquiera podía leerlas. Se midió con un `PUT` de cuerpo vacío, que responde 400 si la petición pasó el guard y 403 si no.

Ahora una tabla sin recurso **resuelve a `null` y se niega**, y `config/rbacCatalog.test.js` exige que toda tabla de `sqlTables.js` tenga el suyo. El frontend ya no lleva su propia copia del mapa: `/admin/sql/meta` devuelve cada tabla con su `resource`, y sólo las que quien pregunta puede leer.

:::

**Dos recursos son sensibles** —`datos_sensibles` y `datos_pago`, con `sensible: true` en el catálogo— y tienen reglas propias: sólo los tiene el Administrador, y cada lectura ajena y cada escritura queda en `accesos_sensibles`. Quién los lee y cómo es el rastro, en [Permisos](/complemento/permisos/).

El catalogo canonico esta en `backend/config/rbacCatalog.js` y es la **fuente de verdad**, no la base. Llega a la base por dos caminos, y no hacen lo mismo:

| Camino | Cuándo | Qué hace con lo que ya hay |
|---|---|---|
| `seedBaseRbacCatalog` (`SystemBootstrapService.js`) | `POST /system/bootstrap/initialize` —`409` si ya está instalado— y `npm run recover:admin` | **Reescribe y borra**: borra los roles, recursos, acciones, permisos y concesiones que el catálogo ya no tiene (con sus asignaciones y su mapa cargo-rol), borra y vuelve a escribir `role_permissions` de cada rol, y reactiva y renombra recursos, acciones y permisos. Un rol que ya existe **conserva su nombre**: se reconoce por el código |
| `sincronizarCatalogoRbac` (`services/system/sincronizarCatalogoRbac.js`) | **Cada arranque del backend** | **Añade**, y sólo concede lo que acaba de crear. Lo único que borra son las concesiones **vedadas** (al Administrador, lo propio) |

Los dos sacan el código y la descripción de cada permiso de la misma lista, `PERMISSION_CATALOG`, así que un permiso llegado al arrancar es idéntico al sembrado al instalar.

:::caution[Al arrancar se AÑADE — sólo se concede lo recién creado y sólo se retira lo vedado]
Aquí ponía «NO se resiembra en cada arranque», y hasta el 2026-09-10 era verdad: el catálogo sólo llegaba a la base al instalar o al recuperar el admin. En una base ya instalada, los cuatro recursos de ese día (`datos_sensibles`, `datos_pago`, `catalogos`, `bitacora_sensible`) no llegaban nunca, y como una tabla sin permiso queda cerrada, sus tablas se quedaban **inaccesibles para todos menos el administrador**.

Ahora cada arranque, en **una sola transacción**:

1. Inserta los roles (por código), recursos, acciones y permisos del catálogo que falten (`ON CONFLICT DO NOTHING`). **No actualiza nada**: un permiso desactivado sigue desactivado y un nombre cambiado a mano se queda.
2. Concede según `ROLE_PERMISSION_MATRIX` **sólo lo que acaba de crear**: a un rol nuevo, su paquete entero; a uno que ya existía, sólo los permisos nuevos. Un permiso que ya existía no se vuelve a conceder: si un rol no lo tiene, es que alguien se lo quitó.
3. **No se apaga si no hay roles** (desde F33.P2.T2): en una base virgen siembra los tres roles y el catálogo entero. La instalación sigue abierta igual, porque `/setup` la da por hecha cuando hay un administrador asignado, no cuando hay roles. Medido el 2026-12-01 tras un reseteo: `3 rol(es), 23 recurso(s), 11 accion(es), 68 permiso(s) y 96 concesion(es)` (con la matriz de entonces; hoy son 81), y `/setup` siguió en modo `bootstrap`.
4. **Retira lo vedado** (desde F33.P2.T7). `AMBITOS_VEDADOS` (`config/rbacCatalog.js`) dice qué ámbito no puede tener un rol: el Administrador, ninguno de lo propio. Cada arranque borra de `role_permissions` esas concesiones si las encuentra, vengan de una base sembrada antes de la regla o de una concesión hecha a mano en `/admin`. Es lo único que borra, y lo lee antes: sobre una base al día no escribe nada. Medido el 2026-12-01 en la pila de desarrollo, sembrada con la matriz anterior: `0 permiso(s) y 0 concesion(es) nuevos, 15 concesion(es) vedada(s) retirada(s)`, y el Administrador quedó en 53.

La transacción no es un adorno. Sin ella, un fallo entre crear un permiso y concederlo lo dejaría creado y sin conceder **para siempre**, porque en el arranque siguiente ya «existiría» y la regla 2 lo daría por quitado a mano.

**Si falla, el backend arranca igual** y lo dice en el log (`CATALOGO RBAC SIN SINCRONIZAR`). Es a propósito, porque el fallo cae del lado seguro: lo nuevo sigue cerrado y nadie ve de más. Si todo va bien, el log dice `Catalogo RBAC al dia` o `Catalogo RBAC sincronizado: …`.

Medido el 2026-09-10 en una base con cuatro recursos borrados a mano: al reiniciar volvieron, con las mismas concesiones que siembra el bootstrap; un permiso preexistente quitado a un rol no volvió, y un segundo reinicio no cambió nada. Las mismas garantías, con el catálogo nuevo, las fija `sincronizarCatalogoRbac.test.js`.

**Lo que el arranque NO propaga**, y sigue siendo del bootstrap o de `recover:admin`:

- dar o quitar a un rol un permiso **que ya existe** (cambiar la matriz de un recurso viejo);
- renombrar o redescribir roles, recursos, acciones y permisos;
- borrar lo que el catálogo ya no tiene.

Y hay un caso que no puede distinguir: un permiso **borrado** de `permissions` —no quitado a un rol, borrado— es igual que uno que nunca existió, así que vuelve con sus concesiones.
:::
