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
    RXA["resources x actions"] --> PERM["permissions<br/>(#quot;dossier.read#quot;, #quot;signature_flows.update#quot;, ...)"]
    PERM --> RPERM["role_permissions"]
    RPERM --> ROLES["roles"]
    ROLES --> RASG["role_assignments<br/>(persona + rol + UNIDAD)"]
    POSA["position_assignments"] -->|"derived_from_assignment_id"| RASG
    CRM["cargo_role_map"] --> POSA
```

Veinte recursos (`account`, `dossier`, `security`, `people`, `units`, `academic_terms`, `process_definitions`, `process_execution`, `templates`, `documents`, `fill_flows`, `signature_flows`, `contracts`, `channels`, `legal_documents`, `datos_sensibles`, `datos_pago`, `catalogos`, `bitacora_sensible`, `correcciones_estructura`) por cinco acciones (`read`, `create`, `update`, `delete`, `manage`) dan **100 permisos**, y hay **13 roles** — medido en la base sembrada el 2026-09-10. Aquí ponía «trece recursos» y «70 permisos», que ni siquiera cuadraban entre sí: trece por cinco son 65.

Dos sutilezas importantes:

1.  **Los roles son contextuales a una unidad.** Puedes ser `GestorProcesos` en la Facultad de Ingeniería y nadie en el resto de la universidad. La tabla `role_assignments` lleva `unit_id` y un `max_depth`: hasta que profundidad del subarbol organizativo se hereda el rol.

2.  **Hay roles derivados automáticamente del puesto.** La tabla `cargo_role_map` dice, por ejemplo, “el cargo DOCENTE otorga el rol GestorEjecucionProcesos”. Y un **trigger de PostgreSQL** (`trg_position_assignments_after_insert`) crea esas asignaciones con `source=’derived’` cuando alguien ocupa el puesto, y las revoca cuando lo deja. Ese mismo trigger **reasigna los entregables abiertos** al nuevo ocupante.

Los middlewares están en `backend/middlewares/rbac.js`:

| **Middleware**                    | **Que comprueba**                                                                                |
|:----------------------------------|:-------------------------------------------------------------------------------------------------|
| `loadAccessContext`               | Carga roles y permisos en `req.auth` / `req.access`; 401 si el usuario no existe o esta inactivo |
| `requirePermissions(reqs, {all})` | Que tenga el permiso (OR por defecto, AND con `{all:true}`)                                      |
| `requireAnyRole(roles)`           | Que tenga alguno de los roles indicados                                                          |
| `requireRouteUserAccess({...})`   | Que sea **el dueno** del recurso **o** tenga rol elevado, *y* además el permiso                  |
| `requireCedulaAccess({...})`      | Igual, comparando por **número de documento**. Sólo lo usa el expediente                        |
| `requirePersonAccess({...})`      | Igual, comparando por **id de persona**. La foto y el escaneo entran por aquí                   |
| `requireDossierAccess(action)`    | Azucar sintáctico sobre el anterior con `resource: "dossier"`                                    |
| `requireSqlAdminPermission(...)`  | Deduce el recurso desde `req.params.table` y la acción desde el método HTTP. **Una tabla del editor sin recurso queda cerrada** |
| `requirePerfilDeGestion`          | Que quien llama tenga **perfil de gestión** (`tienePerfilDeGestion` de `config/rbacPolicy.js`). Va **antes** de `requireSqlAdminPermission` en `/admin/sql/:tabla`, en los cuatro métodos: el rol `Usuario` recibe 403 aunque tenga permisos sobre recursos que comparte con la gestión |

:::note[La API de administración es sólo para la gestión (2026-12-01)]

Hasta esa fecha `/admin/sql/:tabla` servía tablas enteras al rol `Usuario`, porque `requireSqlAdminPermission` sólo mira el recurso de la tabla y `Usuario` tiene, por ejemplo, `documents.create` y `process_execution.create` para trabajar con lo suyo. Ahora la ruta exige además el perfil de gestión. Por decisión del dueño, de momento ese perfil lo tienen el administrador y los gestores de procesos (`AdminSistema`, `GestorProcesos`, `GestorPlantillas`, `GestorDocumental`, `GestorFirmas`). `GestorEjecucionProcesos` **no** cuenta: es el rol del ejecutor, que todo docente recibe por su cargo, y con él cualquier docente leía esas tablas enteras. La condición vive en una sola función, `tienePerfilDeGestion`, que pasará a deducirse de permisos.

Lo único que el usuario leía de esa API eran tres catálogos para los filtros de firmante; ahora tienen ruta propia en `/sign/signer-filters` ([la firma](/datos/firmas-y-dominios/)).

:::

:::caution[Por que existe requireDossierAccess]

Por un **IDOR** real y cerrado. IDOR (*Insecure Direct Object Reference*) es el fallo donde cambiando un identificador en la URL accedes a datos que no son tuyos. Aquí el guard miraba *la tarea* en vez de *el entregable*, y un docente podia descargar el documento de otro.

:::

:::danger[Una tabla sin recurso NO cae a ningún permiso por defecto]

Hasta el 2026-09-10, `resolveTableResource` devolvía `process_definitions` para toda tabla que no estuviera en `TABLE_RESOURCE_MAP`. Diecinueve tablas —`documentos_identidad`, `emails`, `telefonos`, `direcciones` y todos los catálogos— quedaron así bajo el permiso de **procesos**: `GestorProcesos` podía editar cédulas, y `GestorTalentoHumano`, que gestiona personas, ni siquiera podía leerlas. Se midió con un `PUT` de cuerpo vacío, que responde 400 si la petición pasó el guard y 403 si no.

Ahora una tabla sin recurso **resuelve a `null` y se niega**, y `config/rbacCatalog.test.js` exige que toda tabla de `sqlTables.js` tenga el suyo. El frontend ya no lleva su propia copia del mapa: `/admin/sql/meta` devuelve cada tabla con su `resource`, y sólo las que quien pregunta puede leer.

:::

**Dos recursos son sensibles** —`datos_sensibles` y `datos_pago`, con `sensible: true` en el catálogo— y tienen reglas propias: `Auditor` no los recibe, `Usuario` tampoco, y cada lectura ajena y cada escritura queda en `accesos_sensibles`. Quién los lee y cómo es el rastro, en [Permisos](/complemento/permisos/).

El catalogo canonico esta en `backend/config/rbacCatalog.js` (352 líneas) y es la **fuente de verdad**, no la base. Llega a la base por dos caminos, y no hacen lo mismo:

| Camino | Cuándo | Qué hace con lo que ya hay |
|---|---|---|
| `seedBaseRbacCatalog` (`SystemBootstrapService.js`) | `POST /system/bootstrap/initialize` —`409` si ya está instalado— y `npm run recover:admin` | **Reescribe**: borra y vuelve a escribir `role_permissions` de cada rol, y reactiva y renombra recursos, acciones y permisos |
| `sincronizarCatalogoRbac` (`services/system/sincronizarCatalogoRbac.js`) | **Cada arranque del backend** | **Sólo añade**, y sólo concede lo que acaba de crear |

Los dos sacan el código y la descripción de cada permiso de la misma lista, `PERMISSION_CATALOG`, así que un permiso llegado al arrancar es idéntico al sembrado al instalar.

:::caution[Al arrancar sólo se AÑADE — y sólo se concede lo recién creado]
Aquí ponía «NO se resiembra en cada arranque», y hasta el 2026-09-10 era verdad: el catálogo sólo llegaba a la base al instalar o al recuperar el admin. En una base ya instalada, los cuatro recursos de ese día (`datos_sensibles`, `datos_pago`, `catalogos`, `bitacora_sensible`) no llegaban nunca, y como una tabla sin permiso queda cerrada, sus tablas se quedaban **inaccesibles para todos menos `AdminSistema`**.

Ahora cada arranque, en **una sola transacción**:

1. Inserta los recursos, acciones y permisos del catálogo que falten (`ON CONFLICT DO NOTHING`). **No actualiza ni borra nada**: un permiso desactivado sigue desactivado y un nombre cambiado a mano se queda.
2. Concede según `ROLE_PERMISSION_MATRIX` **sólo los permisos que acaba de crear**. Un permiso que ya existía no se vuelve a conceder: si un rol no lo tiene, es que alguien se lo quitó.
3. Si no hay roles, no hace nada: una base virgen la siembra el bootstrap.

La transacción no es un adorno. Sin ella, un fallo entre crear un permiso y concederlo lo dejaría creado y sin conceder **para siempre**, porque en el arranque siguiente ya «existiría» y la regla 2 lo daría por quitado a mano.

**Si falla, el backend arranca igual** y lo dice en el log (`CATALOGO RBAC SIN SINCRONIZAR`). Es a propósito, porque el fallo cae del lado seguro: lo nuevo sigue cerrado y nadie ve de más. Si todo va bien, el log dice `Catalogo RBAC al dia` o `Catalogo RBAC sincronizado: …`.

Medido en una base con los cuatro recursos borrados a mano: al reiniciar volvieron 4 recursos, 20 permisos y 34 concesiones, las mismas que siembra el bootstrap. Un permiso preexistente quitado a un rol (`people.read` de `GestorFirmas`) no volvió, y un segundo reinicio no cambió nada.

**Lo que el arranque NO propaga**, y sigue siendo del bootstrap o de `recover:admin`:

- dar o quitar a un rol un permiso **que ya existe** (cambiar la matriz de un recurso viejo);
- renombrar o redescribir recursos, acciones y permisos;
- crear un **rol** nuevo: sus concesiones se saltan mientras el rol no exista.

Y hay un caso que no puede distinguir: un permiso **borrado** de `permissions` —no quitado a un rol, borrado— es igual que uno que nunca existió, así que vuelve con sus concesiones.
:::
