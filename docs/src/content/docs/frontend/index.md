---
title: "El frontend: estructura, estado y HTTP"
description: "Modular por dominio, sin Pinia ni Vuex, y cómo se habla con la API."
sidebar:
  order: 0
---
**Vue 3 + Vite 8 + vue-router 5 + Tailwind v4 + Vitest**, sin TypeScript. **240 ficheros** en `src/`: 129 `.vue`, 93 `.js` —23 de ellos tests— y **18 `.css`** — el CSS no es un fichero, es un sistema de diseño repartido en 18 modulos por familia dentro de `shared/styles/`, encadenados por `index.css`, que es lo unico que importa `main.js`. **El orden de esos `@import` es parte del diseno y no es alfabetico**: en CSS dos reglas de la misma especificidad se resuelven por orden de aparicion, asi que el orden importa. (Aqui ponia que «`overrides.css` va el ultimo»: **ese fichero no existe**, comprobado el 2026-08-26. Los 18 modulos son otros; el que va al final hoy es `misc.css`.)

## Organización: modular por dominio

```mermaid
%% diagrama 11 — el arbol de src/ del frontend, modular por dominio
flowchart LR
  src["src/"]

  src --> core["core/<br/>infraestructura transversal<br/>(router, httpClient, apiConfig, accessControl)"]
  src --> layouts["layouts/<br/>esqueletos de pagina<br/>(AppWorkspaceShell, headers, menus)"]
  src --> modules["modules/<br/>LOS DOMINIOS"]
  src --> shared["shared/<br/>componentes y utilidades reutilizables"]

  modules --> admin["admin/ (~80 ficheros)<br/>panel de administracion + grafos"]
  modules --> home["home/ (26)<br/>bandeja de tareas y entregables"]
  modules --> perfil["perfil/ (28)<br/>el dossier del usuario"]
  modules --> firmas["firmas/ (8)<br/>firma de PDFs"]
  modules --> auth["auth/ (8)<br/>login, registro, bootstrap"]
  modules --> dossier["dossier/ (1)<br/>solo el servicio"]
  modules --> procesos["procesos/ (1)<br/>solo los conteos de operación"]
```

:::note[Lo que NO existe]

No hay carpeta `src/assets/` (los estaticos viven en `frontend/public/`), ni `src/views/` ni `src/components/` de nivel raiz: todo esta bajo `modules/` y `shared/`. Y el **chat no es un modulo**: vive como widget compartido en `shared/components/widgets/WorkspaceChatLauncher.vue`.

:::

## El arranque

`src/main.js` tiene **317 bytes** y hace lo mínimo: crea la app, registra globalmente un único componente (`font-awesome-icon`), importa los dos CSS globales, marca el entorno local en un atributo del DOM, y monta el router.

`App.vue` solo tiene dos cosas: un `<router-view :key="route.fullPath">` y un `SessionExpiryModal` global gobernado por `useSessionMonitor`.

Sobre Vite: no hay `server.proxy` — el proxy es nginx, externo. El alias `@` apunta a `src`. Y de Tailwind v4 **no hay `tailwind.config.js` ni `postcss.config.js`**: se usa el plugin de Vite mas directivas dentro del propio CSS. El `@import "tailwindcss"` vive en `shared/styles/tokens.css`, que es tambien donde se declara la paleta con `@theme` — en v4 el tema **es** CSS. (Este parrafo apuntaba a `shared/styles/tailwind.css`, que no existe.)

## Estado: no hay Pinia ni Vuex

Esto sorprende viniendo de cualquier tutorial de Vue. El patron real es de tres capas:

1.  **Composables que poseen su propio estado.** Una función `useXxx()` declara sus `ref` y los devuelve. Ejemplo: `useFlowBuilder.js` tiene seis `ref` propios y solo recibe tres dependencias inyectadas. Los comentarios documentan una migración deliberada desde el antipatron “recibir refs ajenos y escribirlos”.

2.  **La sesión vive en `localStorage`**: la clave `token` (el JWT) y `user` (el usuario serializado como JSON). Las escribe `AuthService.js` y las limpia `clearAuthData()` de `core/utils/tokenUtils.js`.

3.  **Eventos del `window` como bus informal**: `"dossier-updated"`, `"workspace-chat:context-updated"`, `"workspace-chat:open-process"`.

:::caution[Consecuencia real que hay que conocer]

Como el usuario esta en `localStorage` y no en un store reactivo, **los cambios de sesión no propagan por Vue**. De ahi el truco `<router-view :key="route.fullPath">` en `App.vue`, que fuerza a remontar el componente entero en cada navegación.

:::

## El armazón: `AppWorkspaceShell`

Las nueve pantallas del espacio de trabajo (`/home`, `/home/procesos`, `/home/bandejas`, `/home/documentos`, `/home/firmas`, `/home/plantillas`, `/perfil`, `/admin` y `/procesos`) se pintan dentro de `layouts/workspace/AppWorkspaceShell.vue`. Desde el 2026-12-01 el shell hace él solo todo lo que no es de la pantalla: la vista le pasa la foto, el nombre y el subtítulo, y rellena la cabecera (`#header`) y el contenido.

- **El aside.** Una sola definición, `layouts/menus/navegacion.js`, con cuatro grupos estables: *Mi espacio*, *Mi perfil*, *Gestión de procesos* y *Gestión del sistema*. Firmas no es un grupo: es una entrada de *Mi espacio* (Mis procesos · Bandejas · Firmas · Centro documental) que abre la página de firmas, `/home/firmas`, cuyas tarjetas son su menú. «Mis procesos» abre `/home/procesos` (antes `/home?section=processes`, que sigue llevando allí) y «Bandejas», `/home/bandejas`. «Mis plantillas» (`/home/plantillas`) no tiene entrada en el aside: se llega por su tarjeta de la portada de `/home`. Los grupos sólo llevan secciones, no su portada: `/home` se abre con el logo y `/perfil` (el dossier y, debajo, los cargos) con «Mi perfil» del menú de la cuenta. *Mi perfil* lleva las seis secciones del dossier (Formación · Experiencia · Referencias · Capacitación · Certificación · Investigación). Cada entrada sale si la cuenta tiene el permiso que abre su destino (`puede` de `accessControl.js`), cada grupo si tiene el perfil que abre su ruta, y un grupo sin entradas no aparece. Los dos de gestión enseñan los grupos de tablas de su ámbito que la cuenta puede escribir (en el del sistema cuenta también la trazabilidad que lee), con la misma lista que la pantalla de gestión (`modules/admin/gruposDeGestion.js`). *Gestión del sistema* lleva los siete grupos (Institución · Procesos · Tareas · Documentos · Usuarios · Contratos · Seguridad); *Gestión de procesos* sólo sale a quien gestiona procesos **sin** administrar el sistema (F33.P3.T9). Está abierto el grupo de la pantalla en curso y los demás plegados. Ninguna vista rellena el aside: el slot `#sidebar` ya no existe.
- **La barra superior no lleva menú.** Tiene el logo (enlace a `/home`), el botón que abre el aside (sólo en móvil, F33.P3.T15: en escritorio el aside se pliega con un clic fuera y se despliega al pasar el ratón), el acceso rápido a Firmas (un icono, sólo con `firmas.leer`), las notificaciones y el menú de la cuenta. Hasta el 2026-12-01 llevaba además Inicio · Procesos · Documentos · Firmas · Sistema, que repetía los destinos del aside.
- **Las anclas.** Ninguna entrada del aside es un ancla. Al llegar con un `#`, el shell se desplaza a él: lo usan las anclas viejas de `/home/firmas` y el botón de Firmas cuando ya estás en esa página.
- **El chat, la firma y las notificaciones.** El shell monta `WorkspaceChatLauncher` si la cuenta tiene `chat.leer`, lleva al centro de firmas desde el botón de la barra y abre la campana. Lo hacía cada vista por su lado, y dos de las seis no tenían chat.
- **La barra lateral** es estado del shell (`useWorkspaceChrome`): en escritorio (desde 1280 px) arranca abierta, un clic fuera la pliega a la columna de iconos (88 px) y pasar el ratón o el foco la despliega encima del contenido; en móvil cerrada, la abre el botón de la cabecera y la cierran el velo o un cambio de pantalla.

## Lo que una persona tiene entre manos: tres naturalezas, dos pantallas

Todo lo que una persona tiene que entregar, lo que pide y lo que le piden es un **entregable**: un
documento que se debe, con su responsable y su estado. Los entregables son de tres naturalezas, y
de cuál sea depende en qué pantalla salen:

| Naturaleza | Qué es | Ejemplo de la siembra | Dónde sale |
|---|---|---|---|
| **Obligación** | Lo que un proceso periódico pide a un cargo. Tiene periodo y termina. Puede entregarse una vez (emisión única) o varias (emisión múltiple) | «Informe de gestión docente» (una vez por docente y semestre) y «Requerimiento docente» (uno por cada docente que la coordinación quiere contratar) | El tablero **«Mis procesos»**, `/home/procesos` |
| **Encargo** | Lo que una persona pide a otra cuando quiere, trazando ella quién lo elabora y quién lo firma | «Hazme el informe de este evento» | La bandeja **«Encargo»** de **«Bandejas»**, `/home/bandejas/encargo` |
| **Lo permanente** | Lo que se emite en un proceso permanente: no espera a ningún periodo y el proceso nunca se da por terminado; lo que avanza y termina es cada emisión | «Memorando» y «Oficio» | La bandeja de ese proceso en **«Bandejas»**, `/home/bandejas/proceso-<id>` |

El reparto lo hace el servidor en un solo sitio, `destinoDelEntregable`
(`backend/services/users/relacionDelEntregable.js`), y no nombra ningún proceso (D-55). Mira estas
cosas, y se queda con la primera que se cumple:

1. Si es un **encargo** —un entregable con padre, `source_task_item_id` (D-59)—, va a la bandeja
   «Encargo», salga de donde salga.
2. Si no, y su proceso es **permanente**, va a la bandeja de ese proceso.
3. Todo lo demás es del tablero.

Un memorando es de recorrido libre y lo crea una persona, como un encargo, pero no sale de ningún
entregable: va a la bandeja de «Memorando». Hasta el 2026-12-10 el encargo se adivinaba por esa
forma, y por eso lo permanente tenía que mirarse antes. De dónde salen la
emisión y el recorrido está en [El vínculo](/modelo/vinculo/).

En el menú lateral las dos pantallas son las dos primeras entradas de *Mi espacio*: «Mis procesos»
y «Bandejas», con el mismo permiso: el de leer las tareas propias. La portada de `/home` (Inicio) no las repite
como tarjetas de acceso; lo que enseña en «Acciones pendientes» es lo que espera por la persona,
con su cifra, y sólo cuando la hay:

| Tarjeta de Inicio | Qué cuenta | A dónde lleva |
|---|---|---|
| «Firmas pendientes» | Documentos que esperan la firma de la persona | El centro de firmas |
| «Entregas pendientes» | Entregables del tablero en los que le toca su paso de entrega (`entregas_pendientes` del menú) | El tablero, `/home/procesos` |
| «Recibidos en bandejas» | Lo recibido en sus bandejas —un encargo, o algo de un proceso permanente— que ahora espera por ella | Esa bandeja si es una sola; si son varias, `/home/bandejas` |
| «Obligaciones sin entregas» | Obligaciones de emisión múltiple en las que aún no ha creado ninguna entrega | El tablero |

## «Mis procesos»: el tablero de la persona

`/home/procesos` reúne en una sola pantalla **lo vivo que espera por la persona** (D-60), de todos
sus procesos, unidades y cargos y sea del ciclo que sea: la obligación del periodo, la emisión de un
proceso permanente que le toca llenar o firmar y el encargo que recibió; y, unos días, lo que se le
cerró. La pinta
`HomeView`, porque las acciones de cada tarjeta (iniciar, subir, enviar a firma, el chat) viven
allí. De arriba abajo:

1. **Sin pestañas ni botón de crear** (D-55). Lo que se crea a mano se crea en otro sitio: un encargo,
   en [«Bandejas»](#bandejas-lo-que-se-inicia-cuando-uno-quiere) o desde el detalle de una tarjeta;
   otra entrega de una obligación, en [la tira de arriba](#las-obligaciones-de-varias-entregas).
   El campo `relacion` de cada entregable del panel (`relacionDelEntregable`: `obligacion`,
   `encargo_recibido`, `encargo_enviado`) sigue viajando, pero el tablero no reparte por él: qué
   entra lo decide `lugarEnElTablero` (abajo). En un encargo `assigned_person_id` es el de quien lo
   pide, así que el encargo que la persona recibió cuenta como suyo por su lado (`lado: recibido`).

   Hasta el 2026-12-08 el tablero tenía tres pestañas —Obligaciones, Encargos recibidos, Encargos
   enviados— y el botón «Nueva tarea».
2. **Filtros**: unidad y cargo, de selección múltiple e **independientes**. Los cargos son simbólicos
   y se combinan entre unidades (se puede ser Docente en dos Carreras y Coordinador en una), así que
   ninguno de los dos cuelga del otro. Salen del puesto responsable del entregable
   (`responsible_unit_label`, `responsible_cargo_name`). Además, el año y el modo de los carriles.
3. **El tablero**: cinco columnas por estado de la tarjeta (`getDeliverableCardState`: Por iniciar,
   Por entregar, En firma, En espera, Terminado) y una fila (carril) por unidad, por cargo o ninguna.

   **La columna la decide de quién es el turno** (F25.P9.T42 y T43): primero «Terminado», que es
   lo **cerrado**: terminado o rechazado, con su estado en la tarjeta («Terminado» o «Rechazado»).
   Lo dice el servidor en `cierre`, con la misma regla que llena el centro documental
   (`cierreDelEntregableSql`, F36.P6.T13); antes el cliente miraba sólo el estado del documento, y un
   rechazado —que lo deja en «Observado»— caía en «En espera» con «Responsable no resuelto». Después
   lo que te toca a ti («En firma» si te toca firmar, «Por iniciar» o «Por entregar» si te toca tu paso de entrega o aprobarlo); y todo lo que
   espera el turno de otra persona va a «En espera», que es el «Aún no te toca» de D-43. Antes bastaba
   con que existiera cualquier turno de firma para quedarse en «En firma», también al terminar.
   Cada tarjeta dice debajo del nombre de qué proceso es y, si no es tuya, de quién (F25.P12.T7).

   **Qué entra en cada columna** (D-60, F42.P2.T1; `lugarEnElTablero` en
   `frontend/src/modules/home/composables/tableroMisProcesos.js`):

   | Columna | Qué tiene |
   |---|---|
   | Por iniciar · Por entregar · En firma | lo que le toca a la persona **ahora**, sea lo que sea |
   | En espera | lo suyo que ahora le toca a otra persona —lo que tiene a su cargo y el encargo que recibió—, con la línea «Es tuyo: ahora le toca a otra persona»; y lo que le llegará después, porque tiene un turno en un paso que aún no llega: «Te llega después, en un paso de entrega» (o «de firma») |
   | Terminado | lo cerrado en los últimos 14 días (`DIAS_EN_TERMINADO`) que era suyo o en lo que participó; lo anterior está sólo en el centro documental |
   | Fuera del tablero | lo ajeno donde ya hizo su parte, y lo que la persona **envió** —un memorando suyo, un encargo que hizo— mientras espera a otros, aunque vuelva a ella en un paso posterior. Lo encargado desde una obligación se sigue en el modal de esa obligación, y lo enviado desde un menú, en su «Enviados» |

   Los datos los da el panel en cada entregable: `participation.has_future_fill` y
   `has_future_signature` (un turno de la persona, sin responder, en un recorrido vivo y de un paso
   posterior al actual) y `document.cerrado_el`, con la regla del centro documental. Los turnos de
   firma se crean al pasar a firma, así que antes de eso quien sólo firma no ve aún que le llegará.

**El tablero ya no es sólo de lo periódico** (D-60, que revisa D-55). Hasta el 2026-12-10 ni lo de
un proceso permanente ni ningún encargo salían en él: estaban sólo en
[«Bandejas»](#bandejas-lo-que-se-inicia-cuando-uno-quiere). Ahora el servidor sigue marcando cada
entregable con `destinoDelEntregable` (`bandeja`, `lado`), pero esa marca ya no aparta nada del
tablero: sólo dice qué envió la persona. Lo que carga:

- de lo que reparte el menú, los procesos periódicos; un permanente del menú no se carga, porque
  sin entregables suyos no tiene nada que enseñar (`procesosDelTablero`);
- y `con_entregables`, que trae también las configuraciones permanentes y las de los encargos: todas
  aquellas donde la persona tiene algo que puede ir al tablero. Una en la que sólo tiene lo que envió
  y espera a otros no entra (`configuracionesDelTablero`).

Encargar desde el detalle de una tarjeta del tablero sigue existiendo, sólo en una que no esté en
una bandeja. La cifra «Procesos» de la pestaña Resumen de `/home` cuenta sólo lo periódico.
Mientras F42.P2.T4 no retire «Recibidos» de las bandejas, lo recibido sale también allí.

Qué procesos carga el tablero es la unión de los del menú (`/users/:id/menu`, por las reglas de
`lineas`) y de `con_entregables`, la lista que el mismo menú devuelve con los procesos donde la
persona ya tiene un entregable y cuyo panel puede abrir (una tarea que pueda ver). Tener un puesto
vigente no es condición: quien no tiene cargo y participa en un entregable periódico lo ve en el
tablero y lo trabaja (D-44), y quien recibe un encargo sin tener cargo también lo ve ahí; lo único
que el panel le niega es lanzar el proceso. Sin la segunda, un proceso que la regla no alcanza pero que sí le dejó un entregable no salía
en ninguna parte. El filtro importa: quien recibe un encargo figura en él antes de que quien lo pide
lo inicie, pero no tiene turno ni tarea hasta entonces, y su panel responde 404. Si aun así falla
un panel, el tablero se queda con los demás. El panel de cada proceso se pide sin unidad, que es el
conjunto más amplio (ver [dónde lo ve quien es convocado desde otra unidad](/modelo/flujo-de-entrega/#dónde-lo-ve-quien-es-convocado-desde-otra-unidad)).

Cada tarjeta (`DeliverableCard`) lleva sólo lo esencial: el
nombre, quién la tiene ahora y para cuándo, la barra de estado en el color del estado y los
botones, que son ilustraciones de la colección (iniciar, subir, firmar, abrir, aprobar, descargar,
plantilla, ver PDF y chat). El botón grande sigue a la columna: «Iniciar» sólo en «Por iniciar»,
que es donde el turno es tuyo; en «En espera» y en «Terminado» es «Abrir», que abre el detalle
(F36.P6.T12: antes una tarjeta sin iniciar enseñaba «Iniciar» deshabilitado a quien esperaba el
turno de otra persona). La unidad, el plazo, los anexos, el recorrido y las instrucciones están
en el detalle, que se abre pulsando la tarjeta.

### El detalle de una tarjeta

El detalle (el modal `deliverableWorkspaceModal` de `HomeView`) abre con la cabecera del estado y
una línea de datos (F36.P5.T2):

- **La cabecera** lleva la imagen y el nombre de la columna del tablero en la que está la tarjeta
  («Por iniciar», «Por entregar», «En firma», «En espera», «Terminado»): la misma cascada
  (`getDeliverableCardState`) y la misma imagen que la cabecera de la columna, así que un rechazado
  lleva la de «Terminado». Debajo, el nombre del entregable, sin la versión del documento. Un solo
  botón de cerrar, la ✕ de la cabecera.
- **Una línea** con el proceso —«Encargo libre» si lo es, como su tarjeta (F36.P10.T2)—, la unidad
  y el plazo («Hasta el …» o «Sin vencimiento»). El plazo
  es el del entregable (`task_items.end_date`), el mismo que dice su tarjeta: hasta F36.P5.T13 caía
  a la fecha de fin de la tarea y un encargo sin vencimiento decía «Hasta el …» en el detalle. Sustituye
  a las tres pastillas («Acceso», «Entregable», «Documento») y a los cuatro datos con borde
  (responsable, proceso, unidad, periodo).

Tiene hasta cuatro pestañas: **General**, **Recorrido**, **Anexos** e **Historial** (F36.P5.T6), y
abre siempre en General. «Recorrido» sólo sale si hay algo que enseñar: un recorrido de entrega con
pasos o turnos, o uno de firma.

**General** lleva, de arriba abajo:

- **«Qué te toca»**: una frase y **una sola acción principal**, en este orden: Iniciar (si el turno
  es tuyo), Firmar, Enviar o Aprobar (con el archivo ya subido), Subir el archivo, o Ver el
  recorrido. Si no te toca nada, la frase dice quién lo tiene; si está cerrado, «Está terminado» o
  «Está rechazado: no queda nada por hacer.».
  - **Iniciar sólo se ofrece a quien tiene el turno**, y sólo como acción principal: a quien no lo
    tiene no le sale ni aquí ni en la tarjeta (F36.P6.T12).
- **Lo que hace distinto su naturaleza** (F36.P5.T8), en un bloque con filas de imagen de 40 px y
  texto en dos líneas (`DeliverableNaturaleza`, armado por `naturalezaDelEntregable.js`). Qué es
  cada entregable no lo decide la pantalla: lo marca el servidor (D-48, D-54, D-55).
  - **Una de varias entregas** (obligación de emisión múltiple: emisión múltiple y recorrido fijo, en
    el tablero; p. ej. «Requerimiento docente»; un memorando o un oficio, múltiples pero de recorrido
    libre, no la llevan, F36.P10.T1): la
    marca de «una de varias», «Entrega n de m de la misma obligación» y una fila por cada hermana
    —las otras entregas de la misma tarea y vínculo que la persona ve, que son las que trajo su
    panel—, con la imagen y el nombre de su columna, su «n de m» y, si no es suya, de quién. El botón
    de la fila abre su detalle. «n de m» lo cuenta el servidor sobre toda la serie
    (`serie_posicion`, `serie_total`), así que puede haber más entregas que hermanas listadas. Qué
    lleva serie también lo decide él (`UserWorkspaceRepository`): la pantalla la pinta cuando llega y
    no la deduce de `emision`.
  - **Encargo** (`encargo_origen`): «Encargo libre» o «De una tarea de «proceso»», y «De: … · Para:
    …» (quien lo creó, `created_by_person_name`, y quien elabora, los pasos de entrega). Si salió de
    una tarjeta y ésta está cargada (`source_task_item_id`), un botón abre su detalle.
  - **Lo de un proceso permanente** (memorando, oficio; `bandeja` sin `encargo_origen`): «De: … ·
    Para: …» y el recorrido en una línea, «Elabora … → firma …» («· sin firma» si no lleva).
    Quién firma es el firmante declarado en el paso (`firmantes` de `pasos_firma`: la persona o el
    cargo) o, si se resuelve al abrir el turno, el nombre del paso. En «Para» no sale quien lo
    envía, aunque elabore el paso 1 (F36.P10.T4): son los demás pasos de entrega y, si no queda
    ninguno, los firmantes. En la línea del recorrido sí sale, porque elabora.
  - **Una emisión única** no lleva bloque.
- **«Instrucciones»**, si quien encargó escribió alguna (D-42).
- **«Otras acciones»** (F36.P5.T3): lo que no es la acción principal, como botones-imagen
  (`AppBotonImagen`, sin rótulo: lo dicen el `aria-label` y el `title`) en tres grupos separados
  por una raya:
  - **utilidades**: cambiar el archivo, el chat, ver y descargar el PDF, la plantilla y Encargar.
    Cambiar el archivo es de quien entrega: quien revisa no lo ve, ni aquí ni en la tarjeta.
    Encargar sólo sale en el detalle abierto desde el tablero, no desde una bandeja (el sujeto lleva
    la `bandeja` que manda el servidor);
  - **revisión**: Devolver y Rechazar, sólo para quien tiene el turno vigente de un paso de entrega
    **posterior al primero**: el primero entrega y los siguientes revisan. La pantalla no lo deduce:
    lee `actions.can_return` y `actions.can_reject`, que el servidor calcula con la regla de
    `reglaDeRevision.js` y que también le hacen responder 403 si se pide por API (D-56, ver
    [quién devuelve y quién rechaza](/modelo/flujo-de-entrega/#quién-devuelve-y-quién-rechaza)).
    El rótulo Enviar o Aprobar de la acción principal lee el mismo dato;
  - **Reiniciar**, aparte a la derecha y con el tono de peligro, sólo si el servidor lo permite
    (la acción de reiniciar de `actions`). Pide confirmación: cancela el intento y crea una versión nueva del
    documento que vuelve al principio del recorrido. El servidor sólo lo permite a quien tiene el
    turno vigente y si hay algo que rehacer (F36.P10.T3): un turno de entrega o de firma ya
    respondido, o un archivo subido en la ronda —el documento o un anexo—. Quien recibe un encargo
    no lo ve antes de haberlo iniciado y subido algo.

Las otras tres pestañas:

- **Recorrido** (`DeliverableRecorridoTab`) junta lo que hasta el 2026-12-09 eran dos pestañas,
  «Entrega» y «Firmas»: una sola línea de pasos, primero los de entrega y después los de firma, en el
  orden en que ocurren, y debajo las observaciones de cada tramo. Sus datos —las observaciones y el
  recorrido de firma— se piden al abrir la pestaña, no al abrir el detalle. Quien no participa en la
  firma (quien revisa la entrega) ve «Sin acceso» en la parte de la firma, no un error.
- **Anexos**: los del entregable, con su cifra en la pestaña.
- **Historial** sigue aparte: no es la historia de los pasos sino la de los responsables (por qué
  el entregable cambió de manos), casi siempre vacía, y pide sus datos sólo al abrirse.

**El mismo detalle, de sólo lectura**, se abre desde el
[centro documental](#el-centro-documental-el-archivo-de-lo-cerrado) para lo que ya se cerró
(`DetalleDeLoCerrado.vue`): las mismas pestañas y los mismos componentes, sin «Qué te toca» ni
«Otras acciones». Ver lo que cambia en esa sección.

El tablero es la única vista de los procesos en `/home`. La tarjeta «Continuar proceso» de la
portada abría, sin cambiar de ruta, la vista de un solo proceso: la lista de sus entregables con
filtros y la caja «Agregar entregable» (réplicas y envíos), o un panel de envíos y recibidos si el
proceso era enrutado. Se retiraron las dos (F25.P10.T17, D-51); lo que haga falta de ellas se
diseñará desde cero.

### Las obligaciones de varias entregas

Una obligación de **emisión múltiple y recorrido fijo** (D-48, D-54) es una emisión única que se
entrega n veces: quien configura le pone su plantilla y sus pasos, y quien responde de ella envía
tantas entregas como necesite —la coordinación de carrera, un requerimiento por docente—. Es una
obligación del tablero, no un encargo ni una bandeja.

Al lanzarse crea la tarea y **ningún entregable**, y el tablero pinta entregables. Por eso la
obligación llega aparte, en el mismo menú (`/users/:id/menu`, clave `emisiones_multiples`,
`services/users/emisionesMultiplesDeLaPersona.js`): una fila por tarea lanzada y vínculo, con
`source_task_id` y `vinculo_id` —con qué se crea la entrega—, su nombre, su proceso, su unidad, el
periodo y el plazo de la tarea (`start_date`, `end_date`) y `entregas`, cuántas lleva —contadas como
la serie de la tarjeta: misma tarea y mismo vínculo—. Sólo trae lo de procesos periódicos, y sólo donde la línea
alcanza a un puesto de la persona en la unidad de la tarea, el mismo criterio que `crear` en una
bandeja. Lo permanente no entra: se emite desde su bandeja.

`HomeView` las pinta encima del tablero con `ObligacionesMultiples` (filas de
`filasDeObligaciones`, `composables/obligacionesMultiples.js`): la marca de «una de varias», el
nombre, cuántas entregas lleva («Sin entregas», «3 entregas»), su proceso, su unidad, su periodo y
hasta cuándo, y el botón **«Nueva entrega»**. Con cero entregas es lo único que enseña la
obligación, y el aviso «No tienes obligaciones por ahora.» no sale; con n, cada entrega es su
tarjeta de siempre, con la marca y «n de m» en su propia línea —encima de quién la tiene y la
fecha, que solas ocupan la fila—, y la acción sigue a la vista.

«Nueva entrega» abre el formulario de `GeneralTaskModal` con el vínculo de esa obligación
(`recorrido: 'fijo'`), con el título «Nueva entrega» y el botón «Crear entrega»: pide sólo una **etiqueta** para distinguir la entrega —el nombre del
docente—. No se elige plantilla, destinatario ni recorrido, y las fechas son las de la tarea. Lo
crea `crearOtraEntrega` (`services/tasks/GeneralTaskService.js`, `POST /users/:id/general-tasks` con
`source_task_id` y `vinculo_id`), y el entregable nace en «Por iniciar», de quien lo crea. El
servidor aplica al crear la misma regla con la que el menú decide a quién ofrecerla: a quien la
línea no le reparte la obligación le responde 403.

En la portada de `/home`, las obligaciones que aún no tienen ninguna entrega salen como
«Obligaciones sin entregas», con su cifra, y llevan al tablero: «Entregas pendientes» no las puede
contar porque todavía no hay documento.

## «Bandejas»: lo que se inicia cuando uno quiere

`/home/bandejas` (D-55) reúne lo que una persona inicia cuando quiere, con una tarjeta de menú por
cosa (`AppNavCard`, como las de Inicio): **«Encargo»** y una por cada **proceso permanente** al que
tiene acceso. La pinta `HomeView` con `BandejasPanel`, por lo mismo que el tablero: los modales de
crear y del entregable viven ahí.

Qué tarjetas hay lo dice el servidor, en el mismo menú (`/users/:id/menu`, clave `bandejas`,
`services/users/bandejasDeLaPersona.js`). Cada bandeja trae:

| Clave | Qué es |
|---|---|
| `clave` | `encargo`, o `proceso-<id>` |
| `encargo` | `true` en la de los encargos. El cliente la rotula «Encargo» por esta marca: no conoce el nombre ni el slug del proceso que los aloja |
| `nombre` | El del proceso permanente (nulo en la de encargos) |
| `definiciones` | Las configuraciones cuyo panel carga la bandeja |
| `recibidos_pendientes` | Lo recibido que **ahora espera por la persona**: es la cifra de la tarjeta |
| `crear` | En un proceso permanente, lo que la persona puede emitir: cada vínculo de emisión múltiple en la tarea de cada unidad donde la línea alcanza a un puesto suyo |

- La bandeja «Encargo» existe siempre que exista el proceso que aloja los encargos libres, tenga o
  no algo dentro. Ese proceso es permanente, pero no tiene tarjeta propia: la suya es «Encargo».
- Un proceso permanente tiene tarjeta si una línea suya alcanza a un puesto de la persona o si la
  persona ya participa en algo de él. Tener puesto no es condición: quien recibe algo sin tener
  cargo tiene su bandeja.
- «Espera por la persona» es un turno suyo sin responder en el paso por el que va la entrega, o un
  turno de firma suyo con el documento ya en firma (`services/users/esperaPorLaPersona.js`, la
  misma pregunta que el centro de firmas). Con `soloEntrega` mira sólo la entrega: es la cifra de
  «Entregas pendientes» de Inicio, que el menú da en `entregas_pendientes` contando lo del tablero.

Pulsar una tarjeta abre su bandeja, `/home/bandejas/<clave>`, que tiene arriba su acción de crear:
«Encargar» en la de encargos (el encargo libre) y «Nuevo: …» por cada cosa que se puede emitir en
un proceso permanente. Las dos abren el mismo formulario (`GeneralTaskModal`, `useGeneralTask`). El
formulario se titula como el botón que lo abrió: «Nuevo: Memorando» pide trazar el recorrido en ese
momento si el del vínculo es libre; si es fijo se titula «Nueva entrega» y no lo pregunta.

### «Encargar»: una acción, un formulario

Pedir algo a otra persona es una sola acción (D-50), con dos entradas que abren el mismo
formulario y llegan al mismo camino del servidor:

| Desde | De qué cuelga el encargo | Dónde se ve |
|---|---|---|
| La bandeja «Encargo», botón **«Encargar»** | De la puerta del puesto desde el que se encarga (D-59) | «Enviados» de «Encargo», carril «Encargos libres» |
| El detalle de una tarjeta del tablero, botón **«Encargar»** | Del entregable de esa tarjeta (`source_task_item_id`), en su tarea | «Enviados» de «Encargo», carril «De una tarea de «proceso»» |

En los dos casos quien lo recibe lo ve en «Recibidos» de su bandeja «Encargo». El formulario pide
lo mismo en tres pasos: el **documento** (título y papel: sólo instrucciones, un archivo que se
sube y queda como plantilla propia o una plantilla propia ya subida), el **recorrido** (quién
elabora y quién firma) y el **destino y plazo** (las dos fechas). En el encargo libre el último paso
dice además **desde qué puesto** se encarga: «Se encarga desde Coordinador · Carrera de …
(principal).» Si la persona ocupa más de un puesto, un selector «Desde el puesto» lo deja cambiar,
con el principal elegido de entrada; el menú trae la lista en `puestos`
(`puestosParaEncargar`, `services/users/UserMenuService.js`), el principal primero. El cliente no
manda ningún modo: de qué cuelga lo dice el entregable de origen o, sin él, el puesto.

El botón «Encargar» del detalle sólo sale en una tarjeta del tablero. Lo que ya está en una bandeja
—un encargo, o lo de un proceso permanente— no lo ofrece. Hasta el 2026-12-08 ese botón se llamaba
«Agregar entregable» y era un camino aparte: creaba un entregable de recorrido fijo, asignado a
quien lo pulsaba y sin destinatario.

La tarjeta de un encargo dice su origen bajo el nombre: «Encargo libre», o el nombre del proceso de
la tarea de la que sale (`encargo_origen`, que manda el servidor). No dice el nombre del proceso
que aloja los encargos libres, y tampoco lo dicen la línea de su detalle (abierto o cerrado:
`getDeliverableProcessLabel`) ni «Mis plantillas», cuyas filas dicen «Encargo libre» por la marca
`encargo_libre` que manda el servidor (F36.P10.T2). Tampoco la columna «Proceso» del centro
documental ni la de la lista de firmas de `/home/firmas`, con sus filtros y su búsqueda: sus filas
llevan la misma marca `encargo_libre`. Ni el título del chat de proceso abierto desde un encargo
libre, que el servidor escribe «Encargo libre · unidad» (F36.P10.T6). Esas marcas hablan de un
proceso y salen de `esDelProcesoDeEncargos`, por su id; la de la bandeja (`encargo_origen`) habla de
un entregable y sale de la tarea de la puerta (D-59). En la pantalla las lee
`procesoQueSeLee` (`modules/home/composables/encargoLibre.js`). Lo que sale de una tarea de otro
proceso no es libre y sigue nombrando su proceso.

**Las dos fechas.** Un encargo lleva las suyas, que no salen de ningún periodo (D-52): la **fecha
de inicio**, que por defecto es hoy, y la **fecha de vencimiento**, que es opcional y no puede ser
anterior a la de inicio. Sin vencimiento el encargo queda sin fecha de fin, y la tarjeta lo dice:
«sin vencimiento». La regla está en `composables/fechasDelEncargo.js` y el servidor la repite.

**Lo que no es un encargo.** La otra entrega de una obligación de emisión múltiple y recorrido
fijo (D-48) —la coordinación que envía un requerimiento por docente— no elige destinatario, papel ni
recorrido, y sus fechas son las de la tarea. Usa el mismo formulario reducido a una etiqueta, el
servidor la atiende por su propia función (`crearOtraEntrega`) y tiene dos entradas, según la clase
de proceso: en uno periódico, el botón «Nueva entrega» de
[la tira del tablero](#las-obligaciones-de-varias-entregas), y la entrega se queda en el tablero; en
uno permanente, «Nuevo: …» en la bandeja de ese proceso.

### La bandeja de cada tarjeta

`/home/bandejas/<clave>` enseña dos pestañas, **«Recibidos»** y **«Enviados»**, y debajo el mismo
tablero de columnas por estado que «Mis procesos» (`TableroDeEntregables`, con la `DeliverableCard`
de siempre y su detalle): cada entregable está en la columna de lo que toca hacer.

A qué bandeja va cada entregable lo decide el servidor en un solo sitio, `destinoDelEntregable`
(`services/users/relacionDelEntregable.js`), y el panel lo escribe en cada entregable:

| Clave del entregable | Qué dice |
|---|---|
| `bandeja` | `encargo`, `proceso-<id>`, o `null` si es del tablero |
| `lado` | `enviado` si lo creó la persona, `recibido` si lo creó otra |
| `encargo_origen` | En la bandeja «Encargo»: `libre` si vive en la tarea de una puerta, o `tarea` si salió de un entregable de otro proceso |
| `espera_por_mi` | Si ahora le toca a la persona |

La regla no nombra ningún proceso (D-55, D-59): todo encargo —un entregable con padre— va a
«Encargo», sea el libre o el que cuelga de un entregable de otro proceso; lo demás de un proceso
permanente va a la bandeja de ese proceso; el resto es del tablero. El encargo es `libre` si vive en
la tarea de una puerta (la consulta lo trae como `en_tarea_de_puerta`, que no sale al cliente), y
`tarea` si no.

- La bandeja «Encargo» lleva **el origen a la vista**, en carriles: «Encargos libres» y «De una
  tarea de «…»», con el nombre del proceso de esa tarea. La de un proceso permanente no tiene carriles.
- La cifra de «Recibidos» es lo que espera por la persona, la misma de la tarjeta; la de «Enviados»,
  lo que sigue en curso. Se abre en «Recibidos», salvo que sólo haya enviados; `?lado=enviado` lo fija.
- Tras crear algo, la bandeja se recarga y pasa a «Enviados».
- Quien recibe un encargo sin tener cargo (D-44) lo ve aquí, en «Recibidos» de «Encargo».
- La portada de `/home` avisa de lo recibido: la tarjeta «Recibidos en bandejas» de «Acciones
  pendientes», con la suma de `recibidos_pendientes`. Con una sola bandeja con algo pendiente abre
  ésa; con varias, la página de tarjetas.

## El centro documental: el archivo de lo cerrado

`/home/documentos` (D-57) es el **archivo** de la persona: los documentos que ya se cerraron. Lo vivo
no sale aquí: se atiende en «Mis procesos» y «Bandejas», y lo que espera una firma, en «Firmas».
Así cada documento en curso tiene una sola entrada, y lo cerrado tiene sitio cuando deja de verse en
la columna «Terminado» del tablero, a los 14 días.

| Pestaña | Qué hay |
|---|---|
| «Terminados» | Lo entregado y, si llevaba firma, firmado: el documento llegó a «Final». Sin pasos de firma llega al aprobarse la entrega |
| «Rechazados» | Lo que rechazó quien revisa o quien firma: un recorrido de la última versión está en `rechazado` |

- **Quién lo ve:** quien participó —lo tiene, o tuvo un turno de entrega o de firma— y quien lo
  pidió —quien creó el encargo—. Es el mismo predicado que decide quién abre el documento
  (`services/documents/DeliverableAccessService.js`): el archivo no enseña nada que la persona no
  pudiera ya abrir. Ver lo de toda una unidad sería otro permiso.
- **De dónde sale:** `GET /users/:id/document-center` (`getUserDocumentCenterRows`) devuelve sólo lo
  cerrado, cada documento con `cierre` (`terminado` o `rechazado`) y `cerrado_el`, la última vez que
  se movió un recorrido de esa versión. Qué es cerrado lo escribe una sola vez
  `services/users/cierreDelEntregable.js`, y el panel de «Mis procesos» lo da en el mismo campo:
  lo cerrado está aquí y, sus primeros 14 días, también en la columna «Terminado» del tablero. Ya no da
  contadores de pendientes.
- **La pantalla:** una tabla con las dos pestañas y su cifra (como las de «Bandejas»), la búsqueda
  y los filtros de año, tipo de periodo, unidad y proceso, y en cada fila «Ver detalle», «Ver PDF» y
  «Descargar». La cifra de cada pestaña sigue a los filtros.
- **El detalle es de sólo lectura** (`DetalleDeLoCerrado.vue`): las mismas pestañas que el del
  tablero —General, Recorrido, Anexos, Historial, con «Recorrido» sólo si hay recorrido— sin «Qué
  te toca» ni «Otras acciones». La cabecera dice cómo se cerró, «Terminado» o «Rechazado», con su
  imagen; la línea de datos lleva el periodo en vez del plazo; y General abre con «Cómo se cerró»
  —la fecha y, si se rechazó, que el motivo está en «Recorrido»— y los botones Ver PDF y
  Descargar. El entregable se
  pide al panel de su configuración con `solo_lectura=1`, que apaga en el servidor todo `can_*`
  (`soloLectura`, lo mismo que ve quien mira el trabajo de otra persona); los anexos se ven y se
  descargan, no se suben ni se borran, y las observaciones no se añaden ni se resuelven.
- **«Atascados», una tercera pestaña sólo para jefaturas** (F36.P9.T7): la supervisión de los
  entregables abiertos de sus unidades que no tienen responsable o cuyo titular dejó el puesto, con
  «Reasignar» y «Rehacer el recorrido» (`SupervisorStuckPanel.vue`). Es trabajo vivo y no archivo,
  así que no va encima de la tabla; sale sólo a quien encabeza alguna unidad, con su cifra, y en ella
  la búsqueda y los filtros del archivo no se ven. Su sitio es provisional: el dueño la dejó aquí
  «por ahora». La carga la hace `useSupervision` para que la página sepa si la pestaña existe.
- Hasta el 2026-12-09 el centro listaba lo vivo y lo cerrado juntos, con un filtro «Pendiente»
  que usaba el aviso «Entregas pendientes» de Inicio; el aviso abre ahora «Mis procesos».

## La capa HTTP

`src/core/services/httpClient.js` es una instancia *propia* de axios (no el singleton global; el comentario del fichero lo documenta como corrección de un bug de orden de imports) con **un solo interceptor de request**, que anade `Authorization: Bearer <localStorage.token>` si no viene ya puesta.

:::caution[No hay interceptor de response]

Es decir, **no hay refresh automático ante un 401**. El refresh es manual y explícito: `useSessionMonitor.js` hace polling cada 60 segundos y, cinco minutos antes de que expire el JWT, abre `SessionExpiryModal.vue`, que llama a `/users/refresh-token` con `withCredentials: true` (para que viaje la cookie `refreshToken`). Si falla, cierra sesión.

:::

Las URLs se construyen en `src/core/config/apiConfig.js`, que expone un objeto `API_ROUTES` con unas 110 entradas (unas son cadenas, otras funciones):

``` javascript
const API_PORT = import.meta.env.VITE_API_PORT || "3030";
const RAW_API_BASE_URL = String(import.meta.env.VITE_API_BASE_URL || "").trim();
const API_BASE_URL = RAW_API_BASE_URL || `${protocol}//${hostname}:${API_PORT}`;
export const API_PREFIX = `${NORMALIZED_API_BASE_URL}/deasy/v1`;   // -> "/api/deasy/v1"
```

Regla documentada en el propio fichero: *“en `frontend/src` no se importa `axios` a pelo”*. Y no se fija `baseURL` a propósito: todas las llamadas pasan la URL completa construida desde `apiConfig`.

Hay **24 ficheros** que hablan con `httpClient`, casi todos clases con métodos asincronos sobre `httpClient`. El mas grande es `core/services/ProcessDefinitionPanelService.js` (16,5 KB).

## El router y sus guards

Todo en **un solo fichero**: `src/core/router/index.js`. Doce rutas de primer nivel mas ocho hijas bajo `/perfil`. **Sin lazy-loading**: todas las vistas se importan estaticamente (el `import()` diferido solo se usa para los dos grafos de admin).

El `router.beforeEach` hace, en este orden:

1.  Consulta el estado de bootstrap del sistema (¿esta instalado?). Si el modo no es `normal`, limpia la sesión y fuerza `/setup`. Si la llamada falla, avisa por consola y **deja pasar** (que el backend este caido no bloquea el enrutado).

2.  Si no hay token válido y la ruta es privada, limpia la sesión y va a `/`.

3.  Comprueba las tres puertas, que son los tres perfiles de `core/utils/accessControl.js`: `meta.requiresUserSpace` (`tieneEspacioDeUsuario`), `meta.requiresProcessManagementAccess` (`gestionaProcesos`) y `meta.requiresAdminAccess` (`gestionaElSistema`). Quien llama a una puerta que no le toca va a **su** ruta de entrada (`getDefaultAuthenticatedRoute`), no a una fija.

:::note[/admin y /procesos son la misma vista]

Las dos rutas montan `AdminView` con un ámbito distinto (`props: { ambito }`, `AMBITOS_DE_GESTION` de `gruposDeGestion.js`). Desde F33.P3.T9 el Administrador gestiona **todo** desde `/admin`, y `/procesos` es de quien configura procesos sin administrar el sistema:

- **`/admin`** (ámbito `sistema`) enseña los siete grupos, en este orden: Institución, Procesos, Tareas, Documentos, Usuarios, Contratos y Seguridad. Cada sección tiene dos columnas: a la **izquierda**, lo que edita una persona (las tablas que no son de trazabilidad y que la cuenta puede **escribir**, `tablasEditables`); a la **derecha**, «Trazabilidad y soporte», lo que escribe el sistema (`TRACEABILITY_TABLES` de `accessControl.js`) de las categorías de **esa** sección y que la cuenta puede **leer** (`tablasDelSistema`): `task_items` y `task_item_tenures` en Tareas; `document_versions`, `document_version_uploads`, `document_signatures`, `recorridos` y `turnos` en Documentos; `accesos_sensibles` en Seguridad. Una sección sin derecha va en una columna centrada. La portada no lleva trazabilidad.
- **`/procesos`** (ámbito `procesos`) enseña Procesos, Tareas y Documentos, y sólo lo que la cuenta **escribe** (regla 2 de D-21): con el rol Procesos, las tablas de `procesos`, `plantillas` y `lanzamientos`, y las del recorrido declarado (`pasos_declarados`, `participantes_declarados`). Sin trazabilidad. Su portada enseña las categorías de los tres grupos y el mapa.

El menú sale en las dos de la categoría que declara el backend. Un grupo sin tablas visibles no aparece, y si se pide por URL (`/procesos/documentos` con el rol Procesos) la vista vuelve a la portada de su ámbito (`seccionSinContenido`). Una tabla que la cuenta no puede leer tampoco se pide para la etiqueta de una clave ajena: la celda enseña el id (`useAdminFkLabels`), como cuando la petición falla. Las tablas que sólo se leen siguen llegando al editor por debajo (`all-tables`), para los desplegables de clave ajena.

A `/procesos` se entra si se puede **escribir** en `procesos`, `plantillas` o `lanzamientos` (`gestionaProcesos`); a `/admin`, si se puede escribir en algún recurso de configuración que no sea de procesos (`gestionaElSistema`). Ninguna de las dos mira un rol (F33.P3.T1). El guard desvía además según la cuenta (`rutaDeGestion` en `core/router/index.js`): a quien administra el sistema, `/procesos/…` lo lleva a `/admin/…` con la misma sección; a quien sólo gestiona procesos, las URLs viejas `/admin/procesos|tareas|documentos/…` lo llevan a `/procesos/…`. Cada desvío exige lo contrario del otro, así que no hay bucle.

:::

:::tip[Por que se usa meta y no nombres de ruta]

Porque vue-router **hereda el `meta` a las rutas hijas**. `/perfil` tiene siete hijas (el inicio, `formacion`, `experiencia`, `referencias`, `capacitacion`, `certificacion` e `investigacion`). Marcando solo el padre con `requiresUserSpace: true`, las siete quedan protegidas automáticamente. (Los certificados de firma fueron otra hija hasta el 2026-12-01; hoy son un modal.) Si se comprobara por nombre de ruta, habría que acordarse de anadir cada hija nueva a una lista.

:::

Las rutas públicas son `/`, `/register`, `/recover-password` y `/setup`. La ruta `/logout` no tiene componente: solo un `beforeEnter` que llama al backend, limpia y devuelve `/`.

⚠️ **`/terminos` estuvo en esta lista y se retiró el 2026-09-03**, con la vista que servía. Leía un `public/terms.md` estático que el backend no podía ver, así que **el texto que se enseñaba y la huella que se guardaba venían de sitios distintos**. Hoy los textos legales los sirve el backend desde el almacén y se aceptan en el propio registro, cada uno con su casilla.

:::note[Coste a tener en cuenta]

El guard hace una petición HTTP (el estado de bootstrap) antes de *cada* navegación, sin cache.

:::

`src/core/utils/accessControl.js` es un **espejo declarado** de `RbacService.js` del backend, y desde F33.P3.T1 no nombra ningún rol. Tiene una sola definición, `puede(recurso, accion)`: el permiso `recurso.accion` está en la lista de la cuenta. La lista la manda el backend ya **efectiva**: al administrador le añade lo que `isAdmin` le concede, que son las acciones que el catálogo declara para la configuración (F33.P4.T4). El frontend no tiene catálogo, así que no mira `isAdmin` para conceder: hasta entonces lo hacía y enseñaba «Agregar», «Editar» y «Eliminar» en tablas de `ejecucion`, que sólo declara `leer` y `editar`. `isAdmin` sigue abriendo `/admin` y `/procesos` (`gestionaElSistema`, `gestionaProcesos`). No hay comodín `recurso.manage`. De los permisos salen los tres perfiles:

| Perfil | Función | Criterio |
|---|---|---|
| Espacio de usuario (`/home`, `/perfil`) | `tieneEspacioDeUsuario` | algún permiso sobre un recurso de lo propio (los de `ambito: "propio"` en `backend/config/rbacCatalog.js`: la cuenta, el expediente, las tareas, los documentos, las firmas y el chat propios), de cualquier acción |
| Gestión de procesos (`/procesos`) | `gestionaProcesos` | escribir (cualquier acción que no sea `leer`) en `procesos`, `plantillas` o `lanzamientos` |
| Gestión del sistema (`/admin`) | `gestionaElSistema` | escribir en algún recurso de configuración que no sea de procesos |

`perfilesDe(user)` devuelve los tres de una vez. La ruta de entrada tras iniciar sesión es `/home` si hay espacio de usuario (también el administrador que es usuario); si no, `/admin`, luego `/procesos` (el sistema va antes: quien lo administra gestiona todo desde `/admin`), y sin ninguno, `/logout`. Las tablas de `/admin` y `/procesos` resuelven su recurso con el que manda el backend en `/admin/sql/meta`.

:::caution[El RBAC del frontend es solo cosmetico]

Sirve para *ocultar botones* y no ensenar opciones que van a fallar. La autorización real la hace **siempre** el backend. Nunca confies en un control de acceso que corre en el navegador del usuario: es código que el usuario controla.

:::
