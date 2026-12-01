# Frente 32 · Cada perfil ve lo suyo: usuario, gestor y administrador

> **El control de este frente es `plan estado F32`**, no este documento. Aquí vive el razonamiento:
> lo que pidió el dueño, lo que se midió y por qué cada tarea es la que es. Las cifras de abajo son
> del **2026-12-01**; las líneas citadas pueden haberse movido desde entonces.

## 0. Para la sesión que retome esto

```bash
plan retomar F32          # por dónde va, qué se puede empezar ya
plan estado F32           # las dos tablas
```

- Se trabaja **en `develop`, con la pila A** (`bash scripts/docker-env.sh dev …`), por decisión del
  dueño del 2026-12-01: «pila A» es `develop`, sin worktree.
- Usuarios de referencia: `admin@domain.com` (AdminSistema + Usuario), `gestor@domain.com`
  (GestorProcesos + Usuario), `usuario@domain.com` (Usuario). Contraseña `Demo1234!`.
- Antes de tocar `backend/` carga el skill `deasy-backend`; antes de `frontend/`, `deasy-frontend`.
  Las preguntas `Q` del frente son del dueño: **una por turno**, con dónde mirar.
- Para verificar lo que ve cada perfil sin perder sesiones: Chrome DevTools con tres contextos
  aislados (`new_page` con `isolatedContext`), uno por cuenta.

## 1. Lo que pidió el dueño (2026-12-01, literal)

> «Veo que hay muchiiisimo que ordenar y posiblemente mucho código que eliminar. Hay que aclarar los
> accesos y separar muy bien los roles […] hoy esta todo enredado y hecho champus.»

> «Veo que de aquí: https://localhost:8443/admin quitaste en el aside lo de procesos. Quiero que mas
> bien se quite del navbar y pase al aside, tanto en admin como en gestor.»

> «1.- El admin debe tener acceso a todos los recursos con los permisos w/r, viendo las tablas con
> los datos completos. Aquí se tendrán páginas de sus menús
> 2.- El gestor de procesos debe ver los menús de las tablas que como gestor puede modificar y
> configurar
> 3.- El usuario debe tener acceso al panel de firmas, a su perfil, al centro documental. Ahora aquí
> veo un montón de elementos inútiles: https://localhost:8443/home ¿Sive de algo: mis envíos? ¿Es
> realmente necesario que tenga acceso a Mis cargos, Mis Unidades?»

Contexto inmediato: el mismo día `/admin` y `/procesos` pasaron a ser la misma vista (`AdminView`
con `ambito`), commit `9ce010a4`. Eso dejó los grupos de procesos fuera del aside de `/admin` y
«Procesos» en el menú superior; el dueño pide lo contrario: **fuera del menú superior, dentro del
aside**.

## 2. Lo que ve hoy cada cuenta (medido en el navegador)

| | usuario | gestor | admin |
|---|---|---|---|
| Menú superior | Inicio, Documentos, Firmas | + Procesos | + Procesos, Sistema |
| `/home`, tarjetas | Mis procesos, Centro de firmas, Mis envíos, Centro documental, Mi dossier, Mis cargos, Mis unidades | **las mismas 7** | **las mismas 7** |
| `/home`, aside | las mismas 7 entradas que las tarjetas | igual | igual |
| Al iniciar sesión | `/home` | `/home` | `/admin`, aunque también es usuario (`accessControl.js` `getDefaultAuthenticatedRoute`: `isAdminUser ? "/admin" : "/home"`) |
| `/procesos` | lo devuelve a `/home` | 13 tarjetas | 13 tarjetas |
| `/admin` | — | lo devuelve a `/home` | 4 grupos (Institución, Usuarios, Contratos, Seguridad) |

**`/home` no distingue roles en nada**: la ruta sólo pide `requiresUserSpace`
(`core/router/index.js:36`) y `HomeView.vue` no comprueba rol ni permiso en su plantilla.

## 3. La API de administración está abierta al usuario — es lo primero

`GET/POST/PUT/DELETE /admin/sql/:tabla` (`backend/routes/sql_admin_router.js:190-193`) pasa por
`requireSqlAdminPermission()` (`backend/middlewares/rbac.js:195-230`), que comprueba **el permiso
sobre el recurso de la tabla, no el rol**. El rol base `Usuario` tiene permisos sobre `documents`,
`fill_flows`, `signature_flows` y `process_execution` porque los necesita para SUS documentos
(`backend/config/rbacCatalog.js:234-241`), así que la API le devuelve **las tablas enteras**. Sólo
`/admin/sql/meta` y `/stats/operation` exigen un rol de gestión (`sql_admin_router.js:99-100`).

Medido con el token de `usuario@domain.com` (2026-12-01):

| Tabla | usuario | admin |
|---|---|---|
| `tasks` | 200 · 13 filas | 200 · 13 filas |
| `turnos` | 200 · 2 filas (una con `persona_id: 1`, del admin) | 2 |
| `document_versions` | 200 · 3 filas | 3 |
| `persons`, `process_definition_versions` | 403 | — |

Las filas **no se filtran por dueño**. Por el mapa de permisos podría además crear filas en las tablas
de `process_execution` (`tasks`, `task_items`, `process_runs`, `recorridos`, `turnos`…) y modificar en
las de `documents` y `signature_flows`; eso no se probó para no escribir datos.

Para reproducir, en la consola de una sesión de `usuario@domain.com`:

```js
const t = localStorage.getItem('token');
await (await fetch('/api/deasy/v1/admin/sql/tasks?limit=500', { headers: { Authorization: `Bearer ${t}` } })).json();
```

⚠️ Antes de cerrarla hay que saber **si alguna pantalla del usuario lee `/admin/sql`**. Hay al menos un
indicio: `FirmarPdf.vue` busca unidades y cargos por endpoints de admin. Si se cierra a ciegas, esa
pantalla deja de funcionar para el usuario.

## 4. Los accesos: quién decide qué, y dónde se contradicen

Predicados de `frontend/src/core/utils/accessControl.js`:

| Predicado | Regla | Lo usa |
|---|---|---|
| `canAccessAdmin` (133-137) | rol AdminSistema, GestorSeguridad o Auditor, o `security.read` | router (196), shell (181) |
| `canAccessProcessManagement` (147-159) | rol AdminSistema, Auditor o un Gestor de procesos/plantillas/ejecución/documental/firmas, o leer `process_definitions`/`templates` | router (192), shell (190) |
| `canAccessUserSpace` (171-173) | no es AdminSistema, o tiene el rol Usuario | router (188), shell |
| `isAdminUser` (161-162) | rol AdminSistema | ruta por defecto; `AdminTableManager` tiene **su propia copia** (2907) |
| `canReadAdminTable` y familia (121-131) | permiso sobre el recurso de la tabla | AdminView, AdminTableManager |

Roles en el backend: `backend/config/rbacCatalog.js` (13 roles, matriz `ROLE_PERMISSION_MATRIX`
136-242); listas `MANAGEMENT_ROLES` (245-247), `PROCESS_MANAGEMENT_ROLES` (249-256, **no la usa
nadie**), `OPERATIVE_READ/WRITE_ROLES` (258-271).

Contradicciones medidas:

1. **Nombres de rol y permisos mezclados**, en el frontend y en el backend, con listas distintas a
   cada lado (el frontend mete al Auditor en procesos; la lista del backend no).
2. **Gestores que no llegan a sus tablas**: GestorUnidades, GestorAcademico y GestorContratacion
   tienen tablas en los grupos de `/admin` (institución, contratos), pero `canAccessAdmin` no los
   deja entrar. GestorTalentoHumano entra por `security.read`.
3. **El auditor** tiene ruta a `/procesos` y **no tiene el enlace**: el elemento del menú lleva
   `hideForAuditor` (`AppWorkspaceShell.vue:208, 249`).
4. `canShowAdminNav` (`AppWorkspaceShell.vue:180-186`) **repite** `canAccessAdmin`.
5. **El prop `current-section` del shell no tiene efecto**: sólo se lee por `item.activeSections`, y
   ningún elemento lo define (`AppWorkspaceShell.vue:257-271`). En las hijas de `/perfil` ningún
   elemento del menú sale activo.
6. **La regla 2 del dueño no se cumple**: hoy el gestor ve las tablas que puede **leer**, no las que
   puede **modificar**.

## 5. La navegación: un destino, muchas puertas

| Destino | Entradas hoy |
|---|---|
| `/home/firmas` | menú superior «Firmas»; el ✍ de la cabecera (mismo destino, misma condición de visibilidad; en la propia página sólo sube arriba); aside de `/home` y de `/home/documentos`; tarjeta de inicio; estadística «Firmas»; acción «Firmas pendientes» |
| `/home/documentos` | menú «Documentos»; aside; tarjeta; estadística; acciones «Entregas pendientes» y «Centro documental» |
| `/perfil` | menú del usuario; aside «Mi dossier»; tarjeta; estadística; acciones «Completar dossier» y «Cuenta al día» |

- **El aside de `/home` es un espejo de las tarjetas** (`HomeSidebar.vue:71-79`, el propio código
  lo llama «Espejo»).
- **Enlaces muertos**: en `/home/documentos` el aside manda Mis procesos, Mis envíos, Mis cargos y
  Mis unidades a `/home?section=…` (`DocumentCenterView.vue:268-275`), y `HomeView` no lee
  `route.query`: caen en la portada sin abrir nada.
- **«Mis procesos» y «Procesos»** conviven con nombres casi iguales y significan cosas distintas
  (el trabajo del usuario frente a la gestión).
- En la página de firmas, «Turnos recibidos» y «Bandeja de pendientes» abren **el mismo modal**
  (`FirmarPdf.vue:867-886`), y el aside los repite.

## 6. La portada del usuario (`/home`)

`HomeView.vue` tiene **4974 líneas** (plantilla 1-1934, script 1936-4974).

**Las tres entradas que el dueño pregunta:**

| | Qué es | ¿Está en otro sitio? | Veredicto medido |
|---|---|---|---|
| **Mis envíos** | Modal de sólo lectura con lo que el usuario mandó a recorrido (`HomeView.vue:1303-1351`, `GET /users/:id/my-sends`) | Sí: dentro de cada proceso de recorrido, en `RoutedProcessPanel` (pestañas Mis envíos y Recibidos, con botón de crear), mismo endpoint | **No sirve así**: sin acciones, su chip de estado sale **siempre vacío** (lee `s.status`, el backend manda `document_status`) y cada fila dice «Recorrido · futura implementación» (1339) |
| **Mis cargos** | Pestaña por cargo → unidades con su tipo de puesto (295-380) | Sus procesos son los mismos de «Mis procesos» | **Sobra como entrada**. Lo único propio es el **tipo de puesto** (real, simbólico, promoción), que no se ve en ningún otro sitio |
| **Mis unidades** | Pestaña por unidad → sus procesos (230-292) | Subconjunto del primer nivel de «Mis procesos» | **Sobra** |

Un usuario **sin puestos** recibe listas vacías de `buildUserMenu`
(`backend/services/users/UserMenuService.js:567-569`): Mis procesos, Mis cargos y Mis unidades le
salen vacías.

**Lo que es de gestión y está en la portada de todos**: la tarjeta «Dependencias de la configuración»
(reglas, periodos, paquetes; 682-722) se pinta a cualquiera en un proceso normal, sin condición.

**Código que no se ejecuta nunca** (comprobado con grep):

| Bloque | Líneas | Por qué no se ejecuta |
|---|---|---|
| Modal «Crear tarea manual» + su script | ~729-947, 2833, 3330-3360, 3708-3747, 3870-3882 | `showTaskLaunchModal` sólo se pone a `false`: no hay quien lo abra |
| Modales «Recorrido de entrega» y «Recorrido de firma» | 1353-1540, 1542-1725 | Sus únicos abridores son ramas de `handleDeliverableFutureAction` (4323, 4331) a las que ninguna llamada llega; también la de `upload_deliverable` (4316). `signatureFlowState` sí se usa en la pestaña «Firmas» |
| La sección «Mis envíos» dentro del proceso | 591-606 | `v-if="isRoutedProcess"` dentro del `v-else` de `isRoutedProcess` |
| `showNavMenu` | 2030, 4968-4970 | nunca se pone a `true` |
| Restos del desplegable de grupo | 2068-2069, 2822-2825 | no hay desplegable |
| Banderas de carga sin lectura | 2123-2131 | `documentCenterLoading`, `homeDossierLoading`, `homeSignatureLoading` |
| Campos que nadie lee | 2554-2564, 2638-2776 | `icon`, `tone`, `meta`… de estadísticas y acciones |
| Casos de `navigateTo()` | 3897-3916 | las 4 llamadas pasan `'perfil'` |

## 7. El código que se repite

| Qué | Copias | Dónde (muestra) |
|---|---|---|
| Usuario, foto y nombre del usuario actual | 5 vistas, **3 comportamientos** | HomeView 2007, 2312, 3793 · PerfilView 125-168 · AdminView 299-310 (**foto fija: en `/admin` y `/procesos` sale siempre el avatar por defecto**) · DocumentCenterView 209 · SignatureCenterView 91 |
| `signatureMarker` | 2 | PerfilView 135-142 · FirmarPdf 1100-1104 |
| El «1280» del menú, que `useWorkspaceChrome` dice haber retirado | 3 | HomeView 2033-2041, 2922 · PerfilView 258-267 · AppWorkspaceSidebar 113 |
| Cableado del shell (`@sign`, `@notify`, `@menu-toggle`…) | 5 vistas | `@sign → home-signatures` 4 veces |
| Asides hechos a mano | 4 implementaciones | HomeSidebar · SignatureSidebar · PerfilView 23-73 · AdminView 21-110 (4 copias del mismo botón dentro) |
| Descargar un blob | ~12 | HomeView 4237 · HomeSignatureEntry 476 · useDeliverableFilePreview 48 · AdminTableManager 2883, 2946 · FirmarPdf 2325, 2613 · … |
| `SIGN/download?path=` con `fetch` a mano | 4 | HomeView 4251 · FirmarPdf 1528, 2588, 2606 |
| Formatear fechas | 6 | homeView.helpers 17, 31 · HomeSignatureEntry 403 · WorkspaceChatLauncher 676 · UserCertificatesPanel 346 · RoutedProcessPanel 167 |
| `getFileNameFromPath` redefinido | 1 | HomeSignatureEntry 459, que ya existe en `shared/utils/filePath.js:11` |
| Modales del multifirmador casi iguales | 2 | HomeSignatureEntry 39-104 y 207-282 |
| `FirmarPdf` (2750 líneas) montado | 6 veces | HomeSignatureEntry ×4 · HomeView 1043, 1711 |
| Rejilla de entregables idéntica | 2 | HomeView 166-221 y 640-675 |
| Aprobar / devolver / rechazar | 3 | HomeView 1200-1202, 1474-1523, 1884-1927 |
| Recuento del dossier, con nombres de clave distintos | 2 | HomeView 2537-2575 · PerfilView 186-205 |
| El dossier se pide | 3 | HomeView 3404 · PerfilView 190 · useDossierSection 85 |
| `WorkspaceChatLauncher` montado por vista | 3 de 5 | falta en documentos y firmas: iría en el shell |

**Sin uso** (comprobado): `shared/components/forms/AppCheckMenu.vue` (sólo su test) · la rama no
compacta de `UserProfile.vue` (~33-80) · las props del shell `currentSection` (sin efecto),
`showSidebarSignatureDetails`, `activeHash`, `inactiveHashes`, `inactiveRouteNames` · `showLogo` de
`AppWorkspaceSidebar` · el evento `refresh-home` de `HomeSignatureEntry` · la prop `refreshable` de
`UserCertificatesPanel`.

Ficheros más grandes: `HomeView.vue` 4974 · `AdminTableManager.vue` 4198 · `FirmarPdf.vue` 2750 ·
`UnitGraphView.vue` 2156 · `ProcessGraphView.vue` 1647 · `MultiSignerPanel.vue` 1298.

## 8. A dónde se quiere llegar (propuesta, sujeta a las preguntas del frente)

| Perfil | Menú superior | Aside | Portada |
|---|---|---|---|
| **Usuario** | Inicio, Documentos, Firmas; el perfil en su menú | su trabajo: sus procesos y entregables | lo que tiene pendiente (firmar, entregar, continuar), sin repetir enlaces del menú |
| **Gestor** | lo mismo | + la gestión de procesos, **sólo con las tablas que puede modificar** | la del usuario |
| **Admin** | lo mismo + la entrada a la gestión del sistema | Sistema **y** Procesos, **todas las tablas, lectura y escritura** | la del usuario |

- Un perfil se deduce de **permisos**, no de nombres de rol, con **una** definición que el frontend y
  el backend comparten (D-21).
- «Procesos» sale del menú superior y vive en el aside de gestión (D-22).
- Cada destino tiene **una** entrada principal; las tarjetas de la portada dicen lo pendiente, no
  repiten el menú.

## 9. Lo que este frente NO hace

- No parte `AdminTableManager.vue` ni `FirmarPdf.vue`: son frentes propios. Aquí sólo se quita lo que
  ellos duplican hacia fuera (descargas, modales del multifirmador).
- No toca los permisos de cada rol en `rbacCatalog.js` salvo lo que haga falta para que la definición
  de perfil sea una sola; la matriz rol × recurso es del frente de seguridad.
