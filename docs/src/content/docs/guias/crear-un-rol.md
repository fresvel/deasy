---
title: Crear un rol
description: Cómo se añade un rol cuando la institución necesita que alguien gestione un área nueva — dónde se declara, qué permisos lleva, cómo llega a una base ya instalada, cómo se asigna a una persona y qué pruebas cambian.
sidebar:
  order: 2
---

Un **rol** es un paquete fijo de permisos con un nombre. Quien recibe el rol recibe el paquete entero;
no hay forma de darle a una persona la mitad de un rol. Por eso, cuando hace falta que alguien gestione
un área que hoy sólo gestiona el Administrador —las personas, los puestos, el empleo—, la respuesta no
es ampliar un rol que ya existe: **un área nueva es un rol nuevo** (decisión D-23 del frente F33,
2026-12-01). Se eligió así porque, para una institución, quién puede tocar personas o procesos tiene
que poder leerse en una lista y no calcularse.

Hoy hay tres roles. Qué puede cada uno, recurso por recurso, está en
[Permisos](/complemento/permisos/); esta guía da por leída esa página.

| Código | Nombre | Para qué |
|---|---|---|
| `administrador` | Administrador | Todo el sistema |
| `usuario` | Usuario | Su propio trabajo: cuenta, expediente, tareas, documentos, firmas y chat |
| `procesos` | Procesos | Configura procesos, plantillas y lanzamientos; no ejecuta |

## Antes de empezar: el código y el nombre

Cada rol tiene dos identificadores, y hacen trabajos distintos.

- El **nombre** (`Procesos`) es lo que ve la gente. Se puede cambiar en `/admin` cuando se quiera.
- El **código** (`procesos`) es lo que lee el programa. **No cambia nunca**: el disparador
  `trg_roles_codigo_fijo` rechaza el `UPDATE` (`backend/database/postgres_schema.sql:4853`).

El sistema reconoce sus roles por el código y no por el nombre por una razón medida: hasta el
2026-12-01 `/setup` contaba administradores buscando el texto `AdminSistema`, así que renombrar el rol
reabría la instalación. Hoy el rol base que recibe quien no tiene ninguno se busca por código
(`backend/services/auth/RbacService.js:65`), y el administrador también (`isAdmin`, en la línea 92 del
mismo fichero). `isAdmin` abre la configuración pero no lo propio (F33.P2.T7), y de la configuración sólo las acciones que el catálogo declara (F33.P4.T4).

Un rol de área **no necesita que nadie lo reconozca por su código**. Las rutas deciden por permiso, no
por rol, así que un rol nuevo funciona por lo que se le concede. Las tres constantes de código
(`ADMIN_ROLE_CODE`, `BASE_ROLE_CODE`, `PROCESOS_ROLE_CODE`) las usan el bootstrap, para dar los roles
de la instalación y de los datos de ejemplo, y `RbacService`, para reconocer al administrador, dar el
rol base y ordenar los roles de una persona. No añadas una constante para el rol nuevo salvo que
algún sitio tenga que reconocerlo, y si lo tiene, probablemente debería mirar un permiso.

## 1 · Decidir el paquete

Antes de escribir código, el paquete tiene que estar decidido por el dueño del sistema y registrado como
decisión en el plan, igual que D-25 registró el de los tres roles de hoy. Para proponerlo:

1. **Elige recursos de configuración, no de lo propio.** El catálogo separa dos clases de recurso
   (`ambito` en `backend/config/rbacCatalog.js:57` y siguientes). *Lo propio* (`mi_cuenta`,
   `mi_dossier`, `mis_tareas`, `mis_documentos`, `firmas`, `chat`) es el trabajo de quien llama y ya lo
   da el rol Usuario; *la configuración* (`personas`, `puestos`, `empleo`…) es lo de todos, por área.
   Un rol de área lleva sólo recursos de configuración. Quien lo tenga hará su trabajo personal con su
   rol de Usuario, como hace hoy quien tiene Procesos.
2. **Elige acciones, no recursos enteros.** Cada recurso declara sólo sus acciones (`personas`: leer,
   crear, editar, borrar; `canales`: leer, vincular). Concede las que el área necesita: Procesos, por
   ejemplo, tiene `estructura`, `puestos` y `calendario` sólo para leer.
3. **Mira qué abre cada permiso además de su tabla.** Algunos permisos de configuración abren también
   lo de otra persona: la tabla `PERMISO_SOBRE_OTRO` (`backend/config/rbacCatalog.js:190`) dice, por
   ejemplo, que `personas.leer` deja leer la cuenta y el expediente de cualquiera. Hoy ese acceso es
   sólo del Administrador por decisión expresa (decisión 9 de D-25), y una prueba lo vigila. Si el rol
   nuevo necesita uno de esos permisos, es otra decisión del dueño, no un detalle de implementación.
4. **Los dos recursos sensibles, `datos_sensibles` y `datos_pago`, son sólo del Administrador.** Sus
   accesos van a la bitácora y una prueba lo comprueba.

Si el área necesita proteger algo que ningún recurso cubre, hace falta además un recurso nuevo: se
añade a `RESOURCE_CATALOG` con su `ambito` y sus acciones, y sus tablas del editor a `TABLE_RESOURCE_MAP`
(`backend/config/rbacCatalog.js:203`). La interfaz no lleva copia de ese mapa: lo lee de
`/admin/sql/meta`.

## 2 · Declararlo en el catálogo

El catálogo de `backend/config/rbacCatalog.js` es la única fuente; nada se siembra a mano. Un rol nuevo
son dos entradas:

```js
// ROLE_CATALOG (línea 23): el código fijo, el nombre que se ve y para qué sirve.
{ code: "talento_humano", name: "Talento humano", description: "Gestiona puestos y empleo." },

// ROLE_PERMISSION_MATRIX (línea 157): el paquete, recurso por recurso.
talento_humano: {
  puestos: ["leer", "crear", "editar", "borrar"],
  empleo: ["leer", "crear", "editar", "borrar"],
  estructura: ["leer"]
},
```

El ejemplo es ilustrativo: ningún rol «Talento humano» está decidido.

El código va en minúsculas y con guion bajo, como los tres de hoy, porque se escribe una vez y no se
puede corregir después.

## 3 · Cómo llega a una base que ya existe

Hay dos caminos por los que el catálogo llega a la base, y se comportan distinto a propósito.

**El arranque del backend añade, y sólo retira lo vedado.** En cada arranque, `sincronizarCatalogoRbac`
(`backend/services/system/sincronizarCatalogoRbac.js`, llamada desde `backend/index.js:335`) inserta
los roles, recursos, acciones y permisos que falten, y concede **sólo lo que acaba de crear**: a un rol
recién creado, su paquete entero. Por eso, para que el rol nuevo exista en una base instalada, basta
con reiniciar el backend; el registro lo dice con una línea `Catalogo RBAC sincronizado: 1 rol(es)…`.

Esa misma regla tiene una consecuencia que conviene saber antes de tocar el paquete de un rol que ya
existe. Si mañana añades a un rol un permiso que **ya existía** en la base, el arranque no se lo
concede: no puede distinguir «nunca lo tuvo» de «alguien se lo quitó a mano», y no devuelve lo que un
administrador retiró. Ese permiso se concede en `/admin` (tabla «Permisos por rol») o con el camino
siguiente.

Lo único que el arranque borra son las concesiones **vedadas**: `AMBITOS_VEDADOS`
(`backend/config/rbacCatalog.js`) dice qué ámbito no puede tener un rol, y hoy veda lo propio al
Administrador (F33.P2.T7). Si el rol nuevo no debe tener nunca una clase de recursos, se declara ahí,
no sólo en la matriz: la matriz dice qué se concede, y `AMBITOS_VEDADOS`, qué no se tolera.

**El bootstrap reescribe y poda.** `seedBaseRbacCatalog`
(`backend/services/system/SystemBootstrapService.js:285`) corre al instalar (`/setup`) y al recuperar
el administrador (`npm run recover:admin`). Primero llama a `borrarLoRetirado` (línea 257), que borra
los roles, permisos, recursos y acciones que el catálogo ya no tiene, con sus concesiones, sus
asignaciones y su fila en el mapa cargo–rol. Después deja el paquete de cada rol del catálogo
exactamente como dice la matriz, deshaciendo lo cambiado a mano. Retirar un rol del catálogo, por
tanto, sólo lo borra de una base existente cuando pasa por aquí; el arranque sólo borra lo vedado.

## 4 · Asignarlo a una persona

El rol se da en `/admin/seguridad`, tabla «Asignaciones de rol» (`role_assignments`): persona, rol y
unidad, con origen `manual`. La unidad es obligatoria, pero **hoy no limita nada**: el rol vale en todo
el sistema hasta que la fase F33.P6 haga que valga sólo en su unidad (D-23). Una asignación lleva su
vigencia (`start_date`, `end_date`) y se revoca cerrándola, no borrándola.

Un rol también podría darse solo, por ocupar un puesto: la tabla `cargo_role_map` dice «el cargo X
otorga el rol Y», y un disparador sobre `position_assignments` crea y revoca la asignación con origen
`derived`. **La tabla existe y está vacía**, y el bootstrap no siembra ninguna fila
(`backend/services/system/genericCatalog.js:71`). Hasta el 2026-12-01 el cargo Docente daba un rol de
ejecutor y Coordinador, Director y Jefe daban roles de gestión; con ellos todo docente leía tablas
enteras por `/admin/sql`. El dueño decidió conservarla vacía (F33.P1.T5): ningún cargo da rol hasta
que él lo decida para un rol concreto, y ese día el rol entrará y saldrá con la ocupación del puesto.

## 5 · Qué ve la persona

En el backend no hay nada más que hacer. Tener algún permiso de configuración convierte a la persona
en perfil de gestión (`tienePerfilDeGestion`, `backend/config/rbacPolicy.js:55`), lo que le abre el
editor de `/admin/sql`, y `/admin/sql/meta` le devuelve sólo las tablas que puede leer.

En la interfaz, el menú lateral es uno solo hecho de grupos estables, y cada grupo y cada entrada
aparece sólo a quien tiene el permiso que la abre (D-26). Un rol nuevo, por tanto, no obliga a tocar
pantallas: sus entradas aparecen por sus permisos. Si el área necesita un grupo propio del menú, se
añade a esa definición única (`frontend/src/layouts/menus/navegacion.js`) con el permiso de cada
entrada. Qué perfil le da el rol nuevo y qué pantallas abre cada perfil está en
[Permisos: los tres perfiles](/complemento/permisos/#6--los-tres-perfiles-qué-ve-cada-cuenta).

## 6 · Las pruebas

Las pruebas del catálogo fijan los tres roles y sus cifras, así que un rol nuevo las pone en rojo. Es
lo que se busca: cambiarlas es declarar el cambio.

| Prueba | Qué cambia |
|---|---|
| `backend/config/rbacCatalog.test.js` | «tiene tres roles…» pasa a cuatro; el recuento de concesiones por rol suma el nuevo; «hoy solo el Administrador tiene los permisos que abren lo ajeno» falla si el paquete lleva uno de ellos, y eso sólo se cambia con decisión |
| `backend/services/system/sincronizarCatalogoRbac.test.js` | Se recorre con el catálogo, sin cifras escritas; añade un caso si el rol tiene una regla propia |
| `backend/middlewares/rbac.test.js` | Si el rol abre una ruta nueva, el caso que lo demuestra y el que lo niega |
| `backend/tests/characterization/` | `__snapshots__/auth.json` guarda los roles y permisos de las cuentas de referencia; cambia si alguna recibe el rol nuevo, y los 403/200 de las rutas que el rol abra, en `flows/rbac.test.mjs` |

Corre las unitarias y la caracterización como dice [Pruebas](/testing/), y antes reinicia el backend
para que el arranque siembre el rol.

## 7 · La documentación, en el mismo commit

Un rol nuevo cambia lo que el sitio describe: añade su fila a la tabla de roles de
[Permisos](/complemento/permisos/) y recuenta permisos y concesiones. Hoy son **23 recursos, 68
permisos y 81 concesiones**: 53 del Administrador, 15 del Usuario y 13 de Procesos.
