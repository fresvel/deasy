# Frente 25 · Qué pareja (configuración, plantilla) es legal — y qué es una plantilla sin proceso

> **Estado**: 🟡 **14 de 26 vivas** — 33 filas en el control y **7 fuera**:
> `P2` y `P17` descartadas · `A1`, `A2`, `E1` y `E2` **sin objeto** (el trabajo las contestó por
> otra vía) · `P11` se fue al [frente 26](./ciclos-en-los-grafos-2026-10.md).
> Contado con script sobre la tabla, no a ojo · abierto el **2026-10-09**.
> **Abierto por una observación del dueño** que corrige al frente 23.

**Nació como análisis puro y ya no lo es.** Son **cinco** preguntas de modelo (`A`…`E`) cuyo
entregable es lo medido y el espacio de diseño, para que el dueño decida en `Z`; más los **cambios
`P`**, que salen de decisiones ya tomadas. `P1` y `P7` están **hechos** (2026-10-11); el resto espera
a que las preguntas se contesten, porque pueden hacer desaparecer columnas enteras.

## 0-bis · DECISIONES YA TOMADAS por el dueño (2026-10-09 / 10-11)

**Esto no es análisis: está decidido y se ejecuta.** Se separa del control de tareas a propósito,
porque el frente nació como análisis y **todas** salieron de la conversación. Cada una con la
frase del dueño que la fija.

⚠️ **Aquí ponía «estas siete» y ya eran catorce.** La cifra se escribió el 2026-10-09 y no se
recontó al añadir las siguientes, que es el mismo fallo que el §0 documenta dos párrafos más abajo
—el denominador no se recorta ni se deja caducar— cometido en el párrafo que lo precede. Se quita la
cifra del texto: la tabla se cuenta sola.

| # | Decisión | Cómo lo dijo |
|---|---|---|
| **1** | **Los dos caminos se quedan**: `official` y `ad_hoc` son necesarios | *«necesitamos los dos caminos»* |
| **2** | **La regla es asimétrica a propósito**, y el sentido inverso hay que controlarlo | *«creo que la regla sí debe ser asimétrica y el sentido inverso debe controlarse de la mejor manera»* |
| **3** | **Ese control va en el MODELO**, no en el código | *«creo que debemos implementar este control en el modelo»* |
| **4** | **Índice de «una sola edición publicada por formato»**, con columna generada + único parcial | se midió que es seguro —el código ya retira antes de publicar en los dos sitios— y no se objetó |
| **5** | `catalogo_documental` → **`formatos`** | *«retomar la idea de formatos»* |
| **6** | `available_formats` → **`archivos`** (libera la palabra «formato» para lo que de verdad nombra) | *«renombrando la columna de formatos de archivos a archivos»* |
| **7** | `storage_version` → **`version`** · `process_definition_versions` → **`ediciones_de_proceso`** | *«de acuerdo el cambio de nombres propuesto»* |
| **8** | **La línea tendrá fila: se elige `P2-bis`** (tabla `lineas`) frente a sólo quitar la copia | *«quedemos con P2bis y veamos esa valoración con vínculos»* |
| **9** | **`C` cambia de forma**: deja de ser «¿debe existir `ad_hoc`?» y pasa a la prueba falsable de abajo | *«de acuerdo, debemos valorar la nueva pregunta»* |
| **10** | **La línea lleva `linea_anterior_id`**, el linaje que resuelve la reorganización | *«sí, agreguemos»* |
| **11** | **`linea_anterior_id` OBLIGA a retirar** la línea anterior, con su `effective_to` | *«sí debería obligar a retirar»* |
| **12** | **Si cambia el cargo que produce el documento, es otra LÍNEA** — no otra versión | *«si se va a otro cargo sería otra línea y debería serlo»* (70 % firme; el 30 % de duda lo resuelve el linaje de la decisión 10) |
| **13** | **`lineas` sustituye a `process_definition_series`** | *«de acuerdo a mi criterio la línea la sustituye»* |
| **14** | **NO se permiten ciclos** en `linea_anterior_id` — **ni en `processes.parent_id`** | *«no debería permitir ciclos (en procesos tampoco)»* |
| **15** | **La casilla ② es NECESARIA**: una obligación institucional se puede encargar a mano con el formato de la institución | *«estaríamos hablando más bien de una extensión/reasignación»* — y la evaluación de mundo real la confirmó |
| **16** | **La casilla ③ NO se permite**: un formato personal nunca detrás de una obligación institucional | *«esto no debe ser permitido»* |
| **17** | **La casilla ④ se implementa**: encargar con un formato propio. La vía de adopción se decide después | *«esta implementación era la que buscaba»* · *«la adopción se definiría después»* |
| **18** | **La matriz NO colapsa**: los dos ejes se quedan, porque son el **papel** y el **encargo**, con vidas distintas | sale de su propia pregunta: *«si esa también se bloquea entonces hay un colapso… que podría simplificarse»* — y se midió que no |
| **21** | **LA VIGENCIA SE REPARTE POR NIVELES, y sale del comportamiento de una institución, no del esquema**: la **obligación** se deroga con fecha y **no tiene interruptor**; la **norma** tiene estado *y* vigencia, porque aprobar y entrar en vigor son dos actos; el **reparto** no tiene ni una cosa ni la otra, porque si cambia, es otra versión de la norma. Y la norma que se aplica a un periodo es **la que estaba vigente cuando el periodo EMPEZÓ**, no la que lo solape | *«me gusta la propuesta»* |
| **20** | **`trg_pdt_linea_unica` SE RETIRA**: un formato sirve a varias líneas **del mismo proceso**. Rompía la simetría de las dos identidades, y su enunciado espejo es absurdo | *«ya no me interesa esa restricción»* · y antes, eligiendo el límite: *«2»* |
| **19** | **Los cuatro valores se renombran**, porque describen el modo y no la cosa: `origin_kind`→**`origen`** `(lanzamiento, encargo)` y `template_scope`→**`propiedad`** `(institucional, personal)` | *«evalúa si esos 4 nombres/etiquetas de la matriz pueden mejorarse por algo más entendible»* |

⚠️ **LA DECISIÓN 14 ES MÁS GRANDE QUE ESTE FRENTE, y eso se midió el 2026-10-11.** El esquema tiene
**CINCO claves ajenas autorreferenciales y CERO protección de ciclos**:

| Tabla | Columna |
|---|---|
| `processes` | `parent_id` |
| `ediciones` | `parent_version_id` |
| `process_runs` | `source_run_id` |
| `task_items` | `source_task_item_id` |
| `chat_messages` | `reply_to_message_id` |

**Y el ciclo se crea sin resistencia.** Provocado en una transacción revertida: dos procesos
apuntándose mutuamente, insertados sin un solo error. Y `processes.parent_id` está expuesto en
`/admin` como un campo `number` libre, así que **un humano puede teclear el ciclo a mano**.

✅ **DECIDIDO el 2026-10-11: frente propio.** *«Para los ciclos frente propio»* → el
**[frente 26](./ciclos-en-los-grafos-2026-10.md)**. De aquí sale `P11`, y lo único que queda en este
frente es que **`lineas.linea_anterior_id` nazca ya protegido** cuando la tabla se cree.

⚠️ **Y DOS COSAS QUE ESTE AVISO DECÍA Y LA MEDICIÓN DESMINTIÓ**, las dos mías, corregidas al abrir el
frente 26:

| Decía | Lo medido |
|---|---|
| «**cero** protección de ciclos» | **cero en el esquema**, sí — pero hay **dos guardias en código**: `wouldCreateProcessCycle` para `processes` y `existeCaminoEntreUnidades` para el organigrama. Lo que comparten es el defecto: `WITH RECURSIVE … UNION ALL` sin `CYCLE` ni límite, o sea **se cuelgan si el ciclo ya existe** |
| «**nada recorre** esas cadenas de forma recursiva, comprobado» | hay **cinco** CTEs `WITH RECURSIVE` en el backend, y una de ellas es justo el guardia. La comprobación que escribí buscaba lectores de la columna, no recorridos del grafo |
| «**cinco** claves ajenas autorreferenciales» | **seis grafos**: el censo por `conrelid = confrelid` **no ve `unit_relations`**, que es una tabla de aristas. Buscar «la columna que apunta a su tabla» encuentra los árboles y se le escapan los grafos |

⚠️ **Y LA DECISIÓN 8 ESTÁ ATADA A LA PREGUNTA `A`, hay que decidirlas juntas.** Si la línea tiene
fila, `vinculos` **podría** apuntar a la línea en vez de a la versión, y eso contestaría `A` sin
disparador: sería una clave ajena. **Pero diría lo contrario de lo que el dueño corrigió** —que una
edición sirve a una *versión* de variación, no a una variación—. Así que dar fila a la línea **no
implica** mover el vínculo: son dos cosas y la segunda sigue abierta.

⚠️ **El orden importa y el renombrado va ÚLTIMO.** Renombrar es barato; renombrar dos veces, no. Las
decisiones 5, 6 y 7 se ejecutan **cuando el modelo ya no vaya a cambiar de forma** — o sea después de
`C` y `D`, que pueden hacer desaparecer columnas enteras (`template_scope`, `owner_person_id`,
`variation_key`). Consagrar un nombre para algo que puede morir es trabajo tirado.

⚠️ **Y DOS NOMBRES QUE NO SE PUEDEN USAR, medido:** `alcance` y `ambito` están en la lista de nombres
muertos de `doc-modelo-excepciones.json`, **reservados por el frente 18** para el expediente
relacional (el «ámbito» de un título, que es otro significado de la misma palabra). Así que
`process_target_rules` **no** puede pasar a `alcances`: hay que buscar otro —`destinatarios`,
`cobertura`, `a_quien_alcanza`—. Comprobado el 2026-10-11, junto con que `formatos`, `archivos`,
`moldes`, `configuraciones`, `variaciones`, `lineas` y `ediciones_de_proceso` **están libres**.

## 0 · Control de ejecución

⚠️ **DOS PREFIJOS, Y AQUÍ ESTÁ QUÉ SIGNIFICA CADA UNO.** Se mezclaron en la conversación sin
explicarlos y el dueño lo señaló; la norma de esta carpeta lo prohíbe expresamente («no mezcles dos
numeraciones en el mismo mensaje»):

| Prefijo | Qué es | Ejemplo |
|---|---|---|
| **letra + número** (`A1`, `D2`…) | **una PREGUNTA que hay que contestar.** La letra es la pregunta, el número su tarea: `1` mide, `2` enumera el espacio de diseño | `C1` = medir qué es hoy `ad_hoc` |
| **`P` + número** (`P1`…`P7`) | **un CAMBIO que hay que ejecutar.** Sale de una pregunta ya contestada o de una decisión del dueño | `P1` = el índice de una sola publicada |
| **`Z`** | la decisión final del dueño sobre las cinco preguntas | |

⚠️ **QUÉ ESTÁ HECHO Y QUÉ ESPERA A QUÉ.** `P1` y `P7` se ejecutaron el 2026-10-11 porque no
dependían de ninguna pregunta abierta: `P1` sale de una decisión del dueño y `P7` es un `CHECK` sobre
una columna cuya forma ya la daba por supuesta el código. **La pregunta `C` quedó contestada el mismo
día** —`C1`, `C2` y con ellas `P3`— y de ella salieron `P13`…`P16`. El resto **espera a que una
pregunta se conteste**, y cuál es se ve de un tirón:

| Cambio | Espera a |
|---|---|
| ~~**`P2-bis`** la línea tiene fila~~ | ✅ **`D1` contestada** el 2026-10-11 (§7). Se ejecuta con `P8`, que es la misma tabla — y **ojo**, sigue sin depender de `A`: dar fila a la línea no implica mover el vínculo a ella |
| ~~**`P3`** ¿sobreviven `template_scope` y `owner_person_id`?~~ | ✅ **contestada**: la prueba falsable encontró el caso, sobreviven las dos |
| ~~**`P13`** prohibir la casilla ③~~ | ✅ **hecha** el 2026-10-11, con dos disparadores |
| **`P14`** abrir la casilla ④ | **`P13`** |
| **`P15`** renombrar los cuatro valores · **`P16`** atar `propiedad` al dueño | **`P6`**, el renombrado completo |
| **`P4`** imponer la dirección que falta | **`A`**: no se puede imponer una regla sin saber qué pareja es legal |
| **`P5`** renombrar `process_target_rules` | **`E`**: si la serie y el alcance solapan, puede que una de las dos no exista |
| **`P6`** el renombrado completo | **`P2-bis` + `P3` + `P5`**, porque las tres pueden hacer desaparecer columnas |

⚠️ **Y UN AVISO SOBRE CÓMO SE CUENTA ESTO.** El 2026-10-11 se enseñó «**2 de 2** ejecutables», y el
dueño lo cazó: la palabra «ejecutables» **estrechaba el denominador de 7 a 2** para que cuadrara.
Eso es lo contrario de lo que pide el §6 de la norma de esta carpeta —*el denominador se recuenta,
no se recorta*—. Y el mismo día, en el mismo fichero, **se volvió a fallar al escribir el aviso**: la
cabecera decía «el denominador vivo es 17» cuando son **18**. La conclusión práctica no es «tener más
cuidado»: es **contar la tabla con un script antes de enseñar la cifra**, que es lo que se hizo para
corregirla. Peor: cinco de los siete cambios **no estaban en esta tabla**, sólo en la
conversación, así que el plan mentía por omisión. Están todos aquí desde entonces. **Si un cambio no
tiene fila, no existe.**

⚠️ **`Z` se llamaba `D` el 2026-10-09** y hubo que renombrarla: al entrar las preguntas `D` y `E` el
identificador colisionaba. Se hace constar en vez de borrarlo, porque la norma dice que un
identificador no se renumera — y éste se renumeró a los dos días, antes de que nadie lo citara en un
commit. Si ves un `D` suelto en un texto de ese día, habla de la decisión, no de `variation_key`.

| Tarea | Qué entrega | Estado | Evidencia | Fecha |
|---|---|:--:|---|---|
| **A1** | **El censo real de parejas**: qué combinaciones existen hoy y cuáles deja pasar el disparador | ⛔ | **SIN OBJETO**: preguntaba «¿línea, versión↔versión, o una activa por línea?» y **la decisión 20 lo contestó por otra vía** — el límite es el **proceso**. Lo que mediría hoy es el disparador nuevo, ya provocado en `admin_crud` | 2026-10-12 |
| **A2** | **El espacio de diseño de la regla de pertenencia** | ⛔ | **SIN OBJETO**: el dueño eligió la forma directamente (decisión 20), sin pasar por el espacio de diseño | 2026-10-12 |
| **B1** | **Qué obliga a qué, medido**: los caminos que crean o mueven un `vinculo` (clon, CRUD genérico, asistente, bootstrap, scripts) y, para cada uno, qué hace con la versión de la plantilla y con la de la configuración | ⬜ | | |
| **B2** | **El espacio de diseño de las dos direcciones**: qué significaría imponer «plantilla nueva → configuración nueva», la contraria, las dos, o ninguna; y qué se rompe en cada caso | ⬜ | | |
| **C1** | **Qué es hoy `ad_hoc`, medido**: cuántos caminos lo crean, de qué configuración cuelga, qué línea le toca, y qué hace el disparador con dos plantillas `ad_hoc` de personas distintas | ✅ | **cero caminos lo crean**; las cuatro casillas de la matriz probadas en transacciones revertidas: ① `task_items` 4-5, ② `task_items` 1 y el **100 %** de lo ad-hoc, ③ **alcanzable y nadie la valida** (provocada), ④ inalcanzable. §0-quater | 2026-10-11 |
| **C2** | **El espacio de diseño de `ad_hoc`**: si sigue existiendo, con qué pertenencia, y qué pasa con el «Proceso por defecto» en cada opción | ✅ | la matriz 2×2 con las cuatro casillas analizadas y la evaluación de mundo real de la ②; el «Proceso por defecto» **es** la ② (`getActiveGeneralDefinition` toma el vínculo de una configuración `official`). Decisiones 15-18 | 2026-10-11 |
| **D1** | **El censo de lo que depende de `variation_key`**: cuántas consultas filtran o agrupan por ella, y qué `JOIN` necesitarían si se retira | ✅ | **§7**, medido con script: **130 ocurrencias en 36 ficheros** de código (el censo viejo decía 156/43 y contaba la documentación). **28 sentencias SQL**: 8 filtran · 4 escriben · 2 ordenan · 14 sólo la devuelven. **Coste neto: 10 consultas necesitan un `JOIN` nuevo; las otras 18 se simplifican o cambian uno que ya pagan.** Y el hallazgo: **dos índices ÚNICOS están sobre la copia**, que arrastra un gancho **no transaccional** — y la copia **ya está derivada en el 100 % de las filas** | 2026-10-11 |
| **D2** | **El espacio de diseño**: quitar la copia (índices sobre `series_id`) **frente a** dar fila a la línea (tabla `lineas`). El dueño ya se inclinó por la segunda; falta medir el coste | ✅ | el dueño eligió **`P2-bis`** el 2026-10-11 tras ver el modelo (§0-ter), y `D1` trajo **el coste que faltaba** (§7): 10 `JOIN` nuevos como techo, contra 18 consultas que se simplifican, 3 índices que pierden una columna y una cascada no transaccional que desaparece | 2026-10-11 |
| **E1** | **Medir el solapamiento serie ↔ alcance** | ⛔ | **SIN OBJETO**: **la serie ya no existe** (`P9`). El solapamiento que queda —línea ↔ regla— está medido en §8: 4 de las 13 columnas de la regla son copia de la línea | 2026-10-12 |
| **E2** | **El espacio de diseño**: si la variación es una **vista** de sus alcances y no una tabla | ⛔ | **CONTESTADA POR EL TRABAJO**: `P8` la hizo **una tabla** (`lineas`), con nombre propio, vigencia y linaje — una vista no podría tener ninguna de las tres | 2026-10-12 |
| **P1** | **Una sola edición publicada por entregable, garantizado por la BASE** | ✅ | `publicada_flag` + `uq_ediciones_una_publicada`; provocado: rechaza la segunda publicada y deja pasar un borrador; 320/320 char sin mover un golden; 4 puertas de documentación | 2026-10-11 |
| **P7** | **La versión de una edición tiene forma de semver**, impuesto por la base | ✅ | `CHECK (storage_version ~ '^[0-9]+\.[0-9]+\.[0-9]+$')`; provocado con `'v2'` y con `'1.0'`, rechaza las dos | 2026-10-11 |
| **P2** | ⛔ **DESCARTADA** · quitar `variation_key` dejando los índices sobre `series_id`, sin tabla nueva. La sustituye `P2-bis` | ⛔ | el dueño eligió dar fila a la línea: *«quedemos con P2bis»* | 2026-10-11 |
| **P2-bis** | **La línea tiene fila**: `process_definition_versions` apunta a ella con **una** columna, los dos únicos bajan de tres columnas a dos y `variation_key` desaparece | ✅ | **28 sentencias movidas** (8 filtros → `WHERE linea_id = ?`, 4 escrituras, 2 ordenaciones, 14 lecturas que ahora traen `lin.nombre`), **34 ocurrencias del frontend**, los 3 índices y la fachada de `/admin`. Se fue también la cascada **no transaccional** que arrastraba la copia y el **segundo constante** del bootstrap. 320/320 char con el **golden movido**, que es la prueba: `variation_key` fuera, `linea_id` + `linea_nombre` dentro. 894/894 + 495/495 unitarios, 5 puertas del backend, 31 del frontend, 5 de documentación. ⚠️ **Verificado en el navegador, y la verificación se corrigió sola**: el nodo del lienzo enseña `seriesLabel` —la SERIE— y nunca enseñó `variation_key`, así que **no cambió**; el nombre de la línea sólo sale en el cajón de detalle. Y ahí **tampoco se nota todavía**, porque la línea no tiene nombre propio: `resolveLineaDeSerie` la bautiza con el de la configuración. **Eso lo cierra `P9`** | 2026-10-11 |
| **P3** | **Decidir si `template_scope` y `owner_person_id` sobreviven** en `formatos`, según la prueba falsable de `C` | ✅ | **sobreviven las dos**: la prueba **encontró el caso** —la ② es `user_added` + `official`, o sea los dos ejes toman valores independientes— así que no son una copia de `origin_kind`. Cambian de nombre (decisión 19), no de existencia | 2026-10-11 |
| **P4** | **Imponer en el modelo la dirección que falta** entre los dos ejes de versión (decisiones 2 y 3 del dueño) | ⬜ | | |
| **P5** | **Renombrar `process_target_rules`** a algo que **no sea `alcances`** —`destinatarios`, `cobertura`, `a_quien_alcanza`—, porque `alcance` y `ambito` están reservados por el frente 18 | ⬜ | | |
| **P6** | **El renombrado completo**: `catalogo_documental`→`formatos`, `available_formats`→`archivos`, `storage_version`→`version`, `process_definition_versions`→`ediciones_de_proceso` | ⬜ | | |
| **P8** | **La tabla `lineas`**, con los dos ejes (`cargo_id` + `unit_scope_type`/`unit_type_id`/`unit_id`), nombre propio, vigencia y `linea_anterior_id`; `process_definition_versions.linea_id` en lugar de `(process_id, series_id, variation_key)`; los dos únicos bajan a dos columnas | ✅ | la tabla con sus **8 garantías provocadas** una por una (el alcance y su columna van juntos ×2, la identidad con `NULLS NOT DISTINCT`, suceder a una vigente, retirar-y-suceder, la autosucesión, la vigencia al revés, y los dos ejes juntos); `linea_id` **`NOT NULL`** con su índice; el arranque siembra la línea. Construirla **corrigió dos veces el croquis del plan** (§0-ter). Cerrada con `P2-bis`, que es su otra mitad. ⚠️ **El aviso de «la forma quedó corta» SE CAE** (2026-10-12): decía que el ámbito tenía que ser un **conjunto** y que lo arreglaría `P17`, y `P17` está **descartada**. La sustituyó `P20`: Carrera y Tecnología son **dos líneas que comparten papel**, cada una con su vigencia y su linaje. El ámbito se queda como **una** columna | 2026-10-11 |
| **P9** | **Retira `process_definition_series`** y sus seis mecanismos (el `XOR`, el `code` derivado, las dos cascadas, `variation_key` y su hook) | ✅ | la tabla, `series_id` y los **seis mecanismos** fuera; `lineas` entra en el editor genérico y en RBAC; el asistente pide **nombre + cargo + alcance** en vez de una serie. **73 ocurrencias en 30 ficheros**, no 65 en 21. 320/320 char con **9 goldens movidos** (y 7 claves huérfanas retiradas a mano, porque capturar añade y no borra), 888/888 + 495/495 unitarios, 5 puertas del backend, 31 del frontend, 5 de documentación, los dos builds. **Verificado en el navegador**: el nodo del grafo dice el nombre de la línea donde decía «General», y el asistente pide los dos ejes | 2026-10-11 |
| **P10** | **LA REGLA SE QUEDA SÓLO CON EL AFINADO** (§13). Pierde `cargo_id`, `unit_scope_type`, `unit_type_id` y `unit_id` —**copia de la línea**, un residuo de cuando la regla era la declaración— y `priority`, que **no ordenaba nada**. De **10 columnas a 5**. Conserva `recipient_policy` y `position_id`, que dicen lo que un cargo **no puede**: «el que manda aquí» —porque el cargo de la jefatura varía por tipo de unidad— y «esta plaza» | ✅ | Lo demostró el **comportamiento**, no los datos: `procesosDeLaUnidad.js` tenía **dos consultas del mismo módulo** preguntando lo mismo a dos tablas, con dos respuestas posibles y nada que las igualara. **Dos huecos cerrados por construcción**: el **1** de §8 (`unit_id` leído y nunca usado) y el clon, que arrastraba el ámbito **verbatim** y dejaba el reparto congelado al versionar. Entraron **dos garantías nuevas**: `ck_ptr_puesto_exacto` (la política y su puesto, en los dos sentidos, que antes sólo validaba el CRUD) y el guardia reducido comprueba por fin la **unidad** del puesto exacto. **320/320 char con 2 goldens movidos** —las columnas fuera, y el panel con prefijo `linea_`—, 887/887 backend (+1) y 495/495 frontend, 5 puertas del backend, 31 del frontend, 5 de documentación, y 5 páginas del sitio + 3 generadores en el mismo commit. ⚠️ **El censo por prefijo de alias se dejó una consulta sin alias** y la cazó char con 27 fallos (§13.10) | 2026-10-14 |
| **P11** | ⛔ **SALE DE ESTE FRENTE** · los ciclos en las claves ajenas autorreferenciales. Se abre el **[frente 26](./ciclos-en-los-grafos-2026-10.md)**, donde al medirlo resultaron ser **seis** grafos y no cinco | ⛔ | decisión del dueño: *«para los ciclos frente propio»*. Lo que queda aquí es que **`lineas.linea_anterior_id` nazca ya protegido**, lo que el frente 26 deja escrito en su §5 | 2026-10-11 |
| **P12** | **La bifurcación del linaje es DELIBERADA**: se permite que dos líneas sucedan a la misma —una obligación que se parte es real— pero crear el segundo sucesor avisa. Las **fusiones no se pueden declarar** con una sola columna, y queda dicho | ⬜ | **depende de `P8`** | |
| **P17** | ⛔ **DESCARTADA** · el DÓNDE de una línea como conjunto. La sustituye `P20`: si el formato puede servir a varias líneas del mismo proceso, Carrera y Tecnología son **dos líneas que comparten papel** —cada una con su vigencia y su linaje, que es lo que el conjunto no daba— y la línea conserva **un** ámbito | ⛔ | el dueño eligió quitar la restricción en vez de meter el conjunto. `ck_lineas_unit_scope` y `uq_lineas_identidad` se quedan como están | 2026-10-12 |
| **P20** | **Fuera `trg_pdt_linea_unica`; el límite es el PROCESO** — y la simetría de las dos identidades deja de depender de que alguien se acuerde | ✅ | `trg_vinculo_formato_un_proceso` lo sustituye, y **tres pruebas de `postgres_schema.test.js`** vigilan la simetría: el formato no declara columna hacia la obligación, la obligación no declara ninguna hacia el papel, y el puente une **versiones**, no identidades. **Provocada**: añadir `owner_process_id` a `catalogo_documental` la pone en rojo con su mensaje. 320/320 char (un golden nuevo, uno huérfano retirado), 891/891 unitarios, 5 puertas del backend, 5 de documentación, y 3 páginas del sitio en el mismo commit | 2026-10-12 |
| **P21** | **EL EJE «DÓNDE» DEL RECORRIDO, TERMINADO** (§11). El análisis cambió el diagnóstico: no es «un vocabulario desincronizado» sino **un eje sin acabar**. Más de quince casos del dueño y **todos** son `cargo` + `ámbito`; los ámbitos son **cinco** y la base soporta **tres**. Cuatro pasos: **(a)** fuera `unit_subtree` de `workflows.js`, que `P19` retiró y aquí sobrevive en dos `Set`, dos ramas y **una prueba que lo afirma falso**; **(b)** el **ámbito 4** (`unit_type`) — la columna que falta, y es la opción que la pantalla YA ofrece y la base rechaza con un **400**; **(c)** el **resolutor `ancestor_unit_head`** — la jefatura N niveles arriba por una relación declarada, **sin cargo**; **(d)** `webFillUnitScopeTypesForScope`, exportada y probada y **que no llama nadie**: engancharla o borrarla; **(e)** el **ámbito inerte**: `unit_scope_type` nullable, exigida sólo donde significa algo | 🟡 | **ANÁLISIS CERRADO** (§10, 23 apartados) **y PLAN FICHERO POR FICHERO ESCRITO** (§11), sin tocar código. Medido: el **400** provocado por API en entrega y en firma; la premisa falsa «ninguna pantalla los produce» escrita **cuatro veces**; `participantes_declarados` **sin** `unit_type_id`, así que el valor es **inalmacenable**, no sólo rechazado. Decisiones del dueño: **22** subir sí, bajar no · **23** `all_units` no se toca · el ámbito 5 **no lleva cargo** · el tipo de relación es **obligatorio** (`uq_unit_relations_child_type`). **DECISIÓN 24 TOMADA** (2026-10-13): el quinto lugar es un **resolutor** (`ancestor_unit_head`), no un ámbito — el dueño eligió **A**, con el coste medido y aceptado (13 ramas). **Nada queda pendiente de decidir: se puede ejecutar.** Cinco pasos en §11.9, y el (e) sale de una pregunta del dueño: el **ámbito inerte** sí era un defecto, y lo cierra `unit_scope_type` nullable. ✅ **PASO (a) HECHO** el 2026-10-14 (§11.11): `unit_subtree` fuera de los **dos** catálogos, de sus dos ramas y de la prueba que lo afirmaba; **dos comentarios caducados** que el censo destapó. 320/320 char **sin mover un golden** y 886/886 unitarios (+1), 5 puertas del backend, 5 de documentación | |
| **P22** | **`process_definition_versions.process_id` SE RETIRA** (§13.13). Era una copia de `lineas.process_id` que **no sostenía nadie**: `linea_id` es `NOT NULL`, así que era 100 % derivable. Y la cascada de borrado se muda a `linea_id`, que es la relación de verdad | ✅ | **PROVOCADO antes**: `process_id` del proceso B con `linea_id` del proceso A entraba sin resistencia (decía 9, su línea decía 8). **27 consultas**: 12 ya unían `lineas` y 15 pagan un `JOIN` nuevo —4 de ellas correlacionadas de conteo—. La copia **no era inofensiva**: `trg_vinculo_formato_un_proceso` la leía para decidir si un formato ya servía a otro proceso, así que comparaba el proceso **declarado**. Y la cascada: provocado que borrar una línea con configuraciones fallaba, así que sin mover `ON DELETE CASCADE` a `linea_id` borrar un proceso habría dejado de funcionar. **320/320 char con 1 golden movido**, 887/887 backend y 495/495 frontend, 5 puertas del backend, 31 del frontend, 4 de documentación, 4 páginas del sitio y los generadores. ⚠️ **Cinco roturas que sólo vio char** (§13.13): tres consultas que nombraban la columna **sin alias**, un `lin` duplicado, y un `ON` que nombraba `lineas` **antes** de unirla | 2026-10-14 |
| **P23** | **`process_definition_versions.name` SE RETIRA** (§13.16). Era una copia de `lineas.nombre`, y fallaba por los dos lados: **no distinguía** —dos configuraciones de la misma línea se llamaban igual— y **se quedaba atrás** al renombrar la línea. Hoy se deriva con la identidad entera, `nombre_configuracion(línea, versión)`, una función del esquema. Y con ella se cierra **el guardia que `P22` apagó sin que nada lo dijera** | ✅ | **PROVOCADO en el navegador las dos veces**: antes, renombrar la línea dejó a sus dos configuraciones con el nombre viejo; después, las dos lo siguen al instante. **17 lecturas en 9 ficheros**; de ellas **4 se van quitando** —las dos de `templateLifecycle` leían la columna *sólo* para volver a copiarla en el INSERT—, y **tres sitios que la reparaban** desaparecen (la rutina, el gancho de `processes.afterUpdate` y una reescritura en cada guardado). ⚠️ **El guardia apagado**: `ensureDefaultProcessSingleLinea` recibía `ctx.payload.process_id`, que `P22` sacó del catálogo, así que `pickPayload` le pasaba `undefined` y su `if (!processId) return` lo devolvía sin comprobar nada — **sin test que lo cubriera**. Ahora el proceso lo trae la línea y van **4 pruebas nuevas**. **320/320 char con 5 goldens movidos y 2 líneas retiradas**, 891/891 backend (+4) y 495/495 frontend, 5 puertas del backend, 31 del frontend, 5 de documentación, 2 páginas del sitio y los 3 generadores. ⚠️ **Dos fallos de char que parecían de comportamiento eran cascada**: un test que abortaba dejaba filas y el siguiente las contaba (§13.16) | 2026-10-14 |
| **P24** | **EL ASISTENTE DEJA DE PEDIR EL PROCESO** (§13.17). Su paso 1 declaraba **12 grupos de campo** para **tres entidades** —proceso, línea y configuración—, y el proceso podía **contradecir** a la línea elegida. Hoy el proceso **acota** el buscador de líneas, y crear un proceso o una línea abre **su propio plano** | ✅ | **Medido en pantalla**: de **5 campos visibles** en el caso común y **11** en el peor (proceso nuevo + línea nueva) a **4 siempre** —uno de ellos sólo lectura—. El `<select>` de líneas pasa a `AdminLookupField` con `suggestProvider`, que manda `filter_process_id`: **la pareja contradictoria ya no se puede formar**, porque lo que no está no se puede elegir, y el sublabel dice proceso · cargo · dónde para que no se elija a ciegas. El `__new__` del desplegable —que inyectaba **5 campos más**— y el modo «+ Nuevo» —que cambiaba el campo por un input y añadía dos— se van a sus planos. **Navegar NO era opción**: el asistente es un modal y la ruta lo destruye con el formulario a medio llenar; el plano encima es gratis porque `AppModalShell` se coloca solo. 501/501 frontend (+6), 31 puertas del frontend, el build. **Verificado en el navegador** de punta a punta: línea creada desde su plano → queda elegida → configuración creada (borrada después). ⚠️ **Dos duplicaciones que sólo vio el navegador**: la cabecera del asistente decía la versión dos veces y «Se llamará» mostraba la versión sola cuando no había línea | 2026-10-14 |
| **P25** | **`exact_position` SE RETIRA, y con ella `position_id`** (§13.18). La regla tenía **dos columnas con dato**, y una nombraba **una plaza**. Lo decidió el dueño tras la evaluación «¿tabla o campo?» | ✅ | **Tres cosas la condenaban, las tres medidas:** (1) **se saltaba la obligación** — con el puesto puesto, `getPositionsForRule` consultaba `up.id = ?` **sin cargo y sin ámbito**, que es el agujero que `P10` cerró para `unit_id`, abierto por la única columna que quedaba, y **nadie** lo validaba; (2) **no hacía falta**: «la asistente de la Escuela X» es una línea `(Asistente, unidad exacta)` —en el catálogo real ese cargo tiene **12 plazas en 12 unidades**, una por unidad, y el único cargo con varias plazas en la misma unidad es `Docente`—; (3) **era nombrar a alguien** dentro de una norma, que es la tarea ad-hoc. **Nadie la ejercitaba**: el seed, el bootstrap y los goldens sólo escriben `all_matches`. La tabla baja de **5 columnas a 4** y el `CHECK` de 3 valores a 2; se van el `FK` a `unit_positions`, el `CHECK` `ck_ptr_puesto_exacto`, el guardia `applyTargetRuleLineaConstraints` (45 líneas, lo último de `P10`) y **140 líneas de maquinaria de claves ajenas** del gestor. Un puesto deja de estar retenido por una regla: **6 dependencias → 5**. 887/887 backend, 501/501 frontend, **320/320 char** (3 líneas de golden), 5 puertas backend, 31 frontend, 5 de documentación, los dos builds. **Verificado en el navegador**: el formulario de regla es **un desplegable de dos valores**, la rejilla pierde la columna «Puesto», y el clon al versionar funciona. ⚠️ **El censo por `exact_position` dejó fuera CUATRO consultas** que sólo decían `position_id`: las cazó `test:char:run` con 34 fallos | 2026-10-15 |
| **P26** | **LA TABLA DEL REPARTO SE RETIRA; `recipient_policy` BAJA A `lineas`** (§13.19). Lo ordenó el dueño tras la evaluación: «pásalo a la línea» | ✅ | Lo que quedaba era **una columna con dos valores**, y ni siquiera se podían combinar —`unit_head` está contenido en `all_matches`—, así que varias reglas por configuración ya no distinguían nada. Y los dos valores dicen **quién**, que es lo que la obligación declara: con el cargo en una tabla y el afinado en otra, «a quién alcanza esto» se contestaba leyendo **dos filas**. Hoy es una, con `ck_lineas_jefatura_sin_cargo` impidiendo la única pareja que podía contradecirse. **Se va la tabla entera** (73 líneas de esquema), su índice, su pestaña de `/admin`, el **paso «Alcance» del asistente** (5 → 4), el panel de reglas (287 líneas), un requisito de activación (3 → 2) y la pierna del disparador que **contaba filas, no destinatarios**. El clon al versionar deja de copiar el reparto: las dos versiones comparten línea. 885/885 backend, 501/501 frontend, **317/317 char** (3 goldens tocados, 2 podados), 5 puertas backend, 31 frontend, 5 de documentación, los dos builds. **Verificado en el navegador**: la pestaña ya no está, `lineas` muestra «Destinatario», el asistente tiene 4 pasos, y por API la jefatura **con** cargo se rechaza y **sin** cargo pasa. ⚠️ **Un `required: true` de más** en el catálogo rompió el alta de líneas (*«Datos incompletos: Destinatario»*): el backend exige todo campo `required` aunque la base tenga `DEFAULT`. Lo cazó char | 2026-10-15 |
| **P18** | **LA VIGENCIA, POR NIVELES** (decisión 21, §9). Cuatro cosas: **(a)** la vigencia de la línea **detiene la ejecución**; **(b)** la norma que aplica a un periodo es la vigente **al empezarlo**, no la que lo solape; **(c)** la vigencia de una norma **cabe dentro** de la de su obligación, impuesto por la base; **(d)** la regla pierde `is_active`, `effective_from` y `effective_to` — tres columnas | ✅ | ⚠️ **REESCRITA el 2026-10-12.** Decía «una sola vigencia, la de la línea», y **era falso**: la de la configuración NO está duplicada con `status`. El generador la compara contra el **periodo** y el menú contra **hoy** — dos significados para las mismas columnas, que es lo que hizo fallar el análisis. Cierra los huecos **2 y 3** del §8. **Hecha**: tres columnas fuera del esquema, del editor genérico, del validador, de la siembra, del arranque y del formulario; `trg_norma_dentro_de_su_obligacion` y `trg_linea_no_recorta_sus_normas` imponen la contención; el generador filtra por la vigencia de la línea y compara contra `term.start_date`. 320/320 char con **2 goldens movidos y nada más** —seis líneas, las tres columnas en `list_process_target_rules` y en `panel_usuario`—, 885/885 + 495/495 unitarios, 5 puertas del backend, 31 del frontend, 5 de documentación, y tres páginas del sitio en el mismo commit. **Verificado en el navegador** (ver abajo) | 2026-10-12 |
| **P19** | **`unit_subtree` se retira** de `process_target_rules` | ✅ | el `CHECK` baja de 4 valores a 3, y con el valor se van **dos CTE recursivas sin protección de ciclos** (dos de los seis grafos del frente 26) y **dos consultas por petición**: `getOrgTreeRows` del menú y `getOrgChildrenMap` del panel traían el organigrama entero para resolverlo. Y la tubería muerta detrás: `createUnitSubtreeResolver` en dos sitios. **320/320 char sin mover un golden** —cero filas lo usaban—, 885/885 unitarios (−6: cuatro pruebas del resolutor y tres del menú se van con él, una de ellas **la única prueba de ciclos del repositorio**, cuya materia pasa al frente 26), 495/495 de frontend, 5 puertas del backend, 31 del frontend, 5 de documentación | 2026-10-12 |
| **P13** | **La casilla ③ queda PROHIBIDA por el modelo** (decisión 16): un `vinculo` no puede apuntar a una edición cuyo formato sea **personal** | ✅ | **DOS** disparadores, porque con uno solo se rodea en dos pasos: `trg_vinculo_solo_formato_oficial` y `trg_formato_vinculado_sigue_oficial`. Provocados los **cinco** casos: ③ rechazada · ① pasa · el rodeo (`UPDATE` a `ad_hoc` de un formato vinculado) rechazado · un formato **sin** vincular sí puede volverse personal —lo necesita `P14`— · un `UPDATE` que sólo mueve `sort_order` pasa sin pagar el JOIN. **320/320 char sin mover un golden**, 894/894 unitarios, 5 puertas del backend, 4 de documentación, y dos páginas del sitio en el mismo commit | 2026-10-11 |
| **P14** | **La casilla ④ se abre** (decisión 17): el camino que crea un formato **personal** y encarga con él. **La vía de adopción —cómo un formato personal pasa a institucional— se decide aparte**, y es otro frente: parametrizar una tarea que se repite *es* crear un proceso | ⬜ | ✅ **`P13` hecha, así que está desbloqueada.** Y la prohibición ya deja sitio: un formato **sin vínculos** sí puede ser personal, comprobado al provocarla | |
| **P15** | **Los cuatro valores se renombran** (decisión 19): `task_items.origin_kind`→`origen` `(lanzamiento, encargo)` y `catalogo_documental.template_scope`→`propiedad` `(institucional, personal)`. **191 ocurrencias en 54 ficheros contados aparte**; toca la fachada de `sqlTables.js` y **dos columnas generadas** que leen `origin_kind` | ⬜ | **va con `P6`**, el renombrado completo, por la misma razón: renombrar dos veces cuesta el doble | |
| **P16** | **Atar `propiedad` a `owner_person_id`**, que hoy **nada relaciona**: un formato `official` puede tener dueño y uno `ad_hoc` puede no tenerlo. Si la implicación se impone, `propiedad` puede ser una **columna generada** y deja de haber dos verdades | ⬜ | **depende de `P15`** | |
| **Z** | **La decisión del dueño sobre las cinco preguntas**, registrada aquí con su porqué y con lo que se descarta y por qué | ⬜ | | |

⚠️ **A1, B1 y C1 son MEDICIÓN; A2, B2 y C2 son ESPACIO DE DISEÑO; D es decisión.** No se mezclan, y
el orden importa: medir qué **hace** el modelo no dice qué **debe** hacer — lo dijo el dueño al abrir
el frente, y es el motivo de que las seis primeras tareas no propongan nada.

---

## 0-ter · EL MODELO AL QUE SE LLEGÓ (2026-10-11)

**Esto es el resultado del análisis, y cambia la forma del frente.** Lo que sigue no es una propuesta
entre varias: es a lo que se llegó midiendo, con las decisiones del dueño ya tomadas encima.

### La raíz del enredo, medida

El dueño lo planteó así: *«llegábamos a lo mismo desde dos lugares y eso provoca confusión en el
usuario final»*. Y al medirlo, **la causa no era la que yo creía**.

**Lo que NO era:** la serie y la regla no están duplicadas. `applyTargetRuleSeriesConstraints`
**encadena** las dos, y lo impone: si la serie fija un cargo, el de la regla se **siembra** si falta y
se **rechaza** si difiere (*«El cargo de la regla debe coincidir con el cargo de la serie»*); si la
serie fija un tipo de unidad, el alcance de la regla queda **forzado** a ese tipo (*«El alcance de la
regla lo fija la serie; no puede cambiarse»*). La pregunta `E` tal como se escribió el 2026-10-09
**partía de una premisa falsa** y queda corregida.

**Lo que SÍ es:** la serie admite **un eje O el otro, nunca los dos**, y la base lo impone:

```js
if (source_type === "unit_type" && candidate.cargo_id)     throw «no admite cargo»
if (source_type === "cargo"     && candidate.unit_type_id) throw «no admite tipo de unidad»
```

**Y los cargos son genéricos.** Medido en el catálogo: `Coordinador` · `Docente` · `Responsable` ·
`Director` · `Prorrector` · `Asistente` · `Jefe`. **No existe «Coordinador de Carrera» ni «Director
de Investigación»**: el «de Carrera» sale de en qué unidad está el puesto (`unit_positions` → `units`
→ `unit_types`), no del cargo.

Así que **ninguno de los cuatro casos del dueño cabe en un solo eje**:

| Lo que se quiere | Hace falta | ¿Cabe en una serie? |
|---|---|---|
| IF de los **Coordinadores de Carrera** | `Coordinador` **+** tipo `Carrera` | ⛔ |
| IF de los **Directores de Escuela** | `Director` **+** tipo `Escuela` | ⛔ |
| IF de la **Dirección de Investigación** | `Director` **+** esa **unidad concreta** | ⛔ (y la serie no admite `unit`) |
| IF de los **Docentes de una Carrera** | `Docente` **+** tipo `Carrera` | ⛔ |

> **De ahí salen las dos formas de llegar a lo mismo: como la serie acepta un solo eje, el otro hay
> que ponerlo en la regla — y puedes elegir cuál va dónde.** `(Coordinador en la serie, Carrera en la
> regla)` o `(Carrera en la serie, Coordinador en la regla)`. Las dos pasan, significan cosas
> ligeramente distintas y al usuario le parecen iguales. **La variación está partida en dos tablas.**

⚠️ **Y dos correcciones a lo que se dijo por el camino, las dos mías:** llamé «hueco» a que la serie
no admita una unidad concreta —y el hueco real es que falta la **pareja**—; y recomendé que el eje
fuera **sólo el cargo**, lo que el catálogo de cargos genéricos **demuele**: `cargo = Director`
confundiría al Director de Escuela con el de Investigación, que es justo el ejemplo del dueño.

### El modelo

```
processes  1 ──── N  lineas  1 ──── N  ediciones_de_proceso
```

| Tabla | Qué es | Único |
|---|---|---|
| **`lineas`** | la **obligación**: qué documento, de quién, y dónde | `(process_id, cargo_id, ambito_tipo_id, ambito_unidad_id)` |
| **`ediciones_de_proceso`** | su **historia**: las versiones de esa obligación | `(linea_id, definition_version)` y `(linea_id, activa_flag)` |

```
lineas
  id
  process_id         ──► processes      «Informe de Investigación Formativa»
  cargo_id           ──► cargos         «Coordinador»                 ◄── el QUIÉN
  ambito_tipo_id     ──► unit_types     «Carrera»                     ◄── el DÓNDE
  ambito_unidad_id   ──► units          (alternativo a lo anterior)       estructural
  nombre             «IF · Coordinadores de Carrera»                  ◄── la etiqueta
  linea_anterior_id  ──► lineas         ◄── el LINAJE
  effective_from / effective_to
  CHECK num_nonnulls(ambito_tipo_id, ambito_unidad_id) = 1
```

⚠️ **ESE CROQUIS SE QUEDÓ CORTO EN DOS COSAS, y las dos las descubrió `P8` al construirlo
(2026-10-11). Se deja tal cual y se corrige aquí, porque es donde está el aprendizaje:**

| Lo que decía el croquis | Lo que la base pide |
|---|---|
| `CHECK num_nonnulls(ambito_tipo_id, ambito_unidad_id) = 1` | **haría ilegal el único caso que existe.** La única serie de una base sembrada es `source_type = 'default'` —el «sin variación» de los memos—, que no tiene ni cargo ni tipo de unidad. Hoy es el **100 %** de lo que hay. El alcance se **nombra**: `unit_scope_type` con `all_units` (el DEFAULT), `unit_type` o `unit_exact` |
| columnas `ambito_tipo_id` / `ambito_unidad_id` | **`ambito` NO SE PUEDE USAR**: está en los nombres muertos de `doc-modelo-excepciones.json`, **reservado por el frente 18**. El `CLAUDE.md` de la raíz lo dice con esas palabras y el croquis lo ignoró. Los nombres correctos **ya existían en el esquema**: `process_target_rules` nombra este mismo concepto `unit_scope_type` + `unit_type_id` + `unit_id`, igual que `participantes_declarados`. Mismo concepto, mismo nombre |

⚠️ **Y cómo se cazó, que es lo que importa:** `check-doc-modelo.mjs --update` **amplió la excepción de
`ambito` con las cinco páginas nuevas** en vez de quejarse. O sea que el gate se habría callado
tapando el choque, que es exactamente lo que la norma prohíbe. **Cuando `--update` toca la lista de
EXCEPCIONES y no sólo las huellas, para y mira qué acabas de hacer.**

Y una tercera, que el croquis no decía y la tabla sí necesita: **`NULLS NOT DISTINCT` en el único.**
En PostgreSQL `NULL <> NULL`, así que un único corriente dejaría crear **dos** líneas «sin variación»
del mismo proceso. Disponible desde PostgreSQL 15; aquí corre **17.10**.

**La cardinalidad ya está decidida en el modelo de hoy y no se invierte:** `series_id` es una sola
columna `NOT NULL` en la versión, o sea **una versión pertenece a UNA línea y una línea tiene MUCHAS
versiones**. Eso da la simetría completa con el lado del documento:

```
formatos  1 ──── N  ediciones              el documento y sus versiones
lineas    1 ──── N  ediciones_de_proceso    la obligación y su historia
```

⚠️ **`vinculos` sigue apuntando a la VERSIÓN, no a la línea.** Lo corrigió el dueño y sigue en pie:
una edición de plantilla sirve a una *versión de variación*, no a una variación.

### Lo que parecía una pérdida y es la mayor ganancia

Se presentó como coste: *«"la versión 2 de esta configuración va a otro cargo" deja de poder
expresarse»*. **Medido, hoy eso se puede hacer y produce una historia FALSA.**

`series_id` se elige **en cada versión** (`resolveProcessDefinitionSeries` la pide al crearla), así
que se puede escribir:

```
Informe de IF
  v1 · series = Coordinador     ← lo hacían los coordinadores
  v2 · series = Director        ← ahora los directores
```

Y el resultado es que *«la configuración del Informe de IF»* tiene dos versiones que **obligan a
gente distinta**, sin que nada diga que hubo un traspaso: hay que comparar las series de cada versión
a mano. **Peor:** el número de versión se calcula **por línea**
(`WHERE process_id = ? AND variation_key = ?`), así que esa `v2` es la **primera** versión de la línea
del Director… numerada 2. El contador y la realidad dejan de coincidir y nada lo impide.

Con el modelo nuevo eso **no se puede escribir**, y en su lugar queda el hecho declarado:

| Pregunta | Hoy | Con el modelo |
|---|---|---|
| ¿quién producía este informe en 2026? | mirar la serie de la versión vigente entonces | la línea lo dice, con su vigencia |
| ¿cambió de manos alguna vez? | **no se sabe sin comparar versiones** | `linea_anterior_id` lo declara |
| ¿cuántas versiones ha tenido la obligación de los coordinadores? | el contador miente si alguien cambió la serie | exacto: las de esa línea |
| ¿es el mismo documento? | ambiguo | **no**: son dos líneas, y una sucede a la otra |

**Es la misma idea que el frente 9 aplicó a las personas** —`task_item_tenures`, «una fila por turno,
con desde y hasta cuándo»— pero un nivel más arriba: **el relevo de la OBLIGACIÓN, no el del
responsable.**

### Lo que muere con esto

| | Por qué |
|---|---|
| `process_definition_series` | era «(cargo XOR tipo) + un `code` derivado». `lineas` lleva los dos ejes y nombre propio. **65 ocurrencias en 21 ficheros**, 11 de ellos del frontend |
| `source_type` y su `XOR` | el eje único **era la causa** de las dos formas |
| `code` derivado por `slugify(cargo.name)` | la línea tiene nombre escrito |
| `variation_key` | la línea tiene `id` |
| `resolveProcessDefinitionSeriesIdentity` | no hay identidad que derivar |
| `refreshSeriesNamesOnRename` ×2 + `refreshProcessDefinitionVersionNames` | **dos cascadas no transaccionales** que se disparaban al renombrar un cargo |

**Seis mecanismos.** Y la cadena de tres copias —`cargos.name` → `series.code` → `variation_key`— se
queda en una sola verdad.

## 0-quater · LA MATRIZ DE LOS DOS EJES, y por qué los cuatro nombres cambian (2026-10-11)

**Esto cierra la prueba falsable de `C`**, y el resultado es que la prueba **encontró el caso**: los
dos ejes son distinciones distintas y las dos columnas se quedan. Lo que no se queda son sus nombres.

### Los dos ejes, y qué clasifica cada uno

```
el FORMATO vive años          ← un formato, sus versiones, su linaje     ¿de quién es el papel?
el ENCARGO vive un periodo    ← un entregable, su recorrido, su cierre   ¿de dónde vino la obligación?
```

| Dónde | Columna | Valores | ¿La escribe alguien? |
|---|---|---|---|
| **el entregable** | `task_items.origin_kind` | `process_defined` / `user_added` | **SÍ**, los dos caminos de `GeneralTaskService` |
| **el formato** | `catalogo_documental.template_scope` | `official` / `ad_hoc` | **NO**: ningún camino escribe `ad_hoc` jamás |

### Las cuatro casillas, probadas una por una

Probado el 2026-10-11 **en transacciones revertidas**, sin tocar datos:

| | `official` | `ad_hoc` |
|---|---|---|
| **`process_defined`** | ✅ **①** existe — `task_items` 4 y 5 de la semilla | ⛔ **③** **ALCANZABLE Y NADIE LA VALIDA** |
| **`user_added`** | ✅ **②** existe — `task_items` 1, y es el **100 %** de lo ad-hoc de hoy | ⬜ **④** **inalcanzable**: ningún camino crea un formato `ad_hoc` |

**La ③ se provocó**: se insertó un `catalogo_documental` con `template_scope='ad_hoc'`, su `edicion`, y
un `vinculo` de esa edición a una configuración **institucional**. Pasó sin un solo error — ni `CHECK`,
ni disparador, ni guardia. `trg_pdt_linea_unica` comprueba la **línea**, no la propiedad del formato.

**La ② es el único camino ad-hoc que funciona**, y eso lo decide `GeneralTaskService`:
`getActiveGeneralDefinition` toma el `vinculo_id` de la **configuración activa del «Proceso por
defecto»**, cuyo formato es `official`. Así que hoy toda tarea ad-hoc es `user_added` + `official`.

### Por qué la ② hace falta en el mundo real

La alternativa era *«quien encarga algo siempre debe subir la plantilla con la que encarga»*. **El
problema no es la fricción, es el efecto de segundo orden: bloquear la ② no elimina el uso del
formato institucional fuera del lanzamiento — lo obliga a pasar por una COPIA.**

| Caso | Qué pasa si la ② está bloqueada |
|---|---|
| **La carrera creada tarde.** El Informe de IF se lanzó en marzo; en abril nace una carrera y su coordinador nunca recibió la tarea | el Director **sube una copia del formato institucional como suyo**. A partir de ahí hay **dos papeles** que dicen ser el Informe de IF, y cuando el catálogo saque la v1.1 la copia no se entera |
| **El acta que ya existe.** *«Para este convenio necesito un Acta de Reunión, la oficial»* | se sube **otra acta**. Y otra el mes siguiente. El catálogo deja de ser la fuente del formato |
| **La pregunta que nadie podrá responder.** *«¿Cuántos documentos se han producido con el Informe de IF?»* | hay que buscar entre N copias privadas con nombres distintos |

**Y la reformulación del dueño es la correcta: la ② no es «una tarea suelta», es EXTENDER una
obligación institucional a un caso que el lanzamiento no cubrió.**

| El lanzamiento cubre | La realidad trae |
|---|---|
| lo **planificado**: las unidades que existían, los cargos ocupados, el periodo abierto | la unidad nueva, el puesto que se llenó tarde, el caso imprevisto, la entrega que hay que repetir |

Un sistema que sólo permite obligar **por lanzamiento** obliga a mentir para cubrir lo imprevisto: o
relanzas el proceso entero para una persona, o duplicas el papel.

### Por qué la matriz NO colapsa

La hipótesis del dueño: si se bloquean ② y ③, queda `official ⟺ process_defined` y
`ad_hoc ⟺ user_added`, y una columna sobra. **El razonamiento es correcto; la premisa no se sostiene,
por dos medidas:**

1. **La ② es el único camino ad-hoc que existe.** Bloquearla rompe lo que hoy funciona: el entregable
   1 de la semilla, «Mis envíos», `GeneralTaskService` entero. No es una capacidad teórica que se
   pueda cerrar.
2. **Y aun abriendo la ④, siguen haciendo falta las dos**, porque un formato institucional sirve a
   **miles** de encargos, unos lanzados y otros pedidos a mano. Si el formato llevara pegado «esto se
   lanza» o «esto se pide», estaríamos metiendo una propiedad del **encargo** dentro del **papel** —
   y el papel tendría que duplicarse cada vez que cambia el modo de encargarlo. **Es exactamente el
   error que `owner_process_id` cometía, y que el frente 23 ya quitó.**

**La regla sale en una frase, y es la decisión 16:**

> **Un formato personal nunca puede estar detrás de una obligación institucional.**
> Todo lo demás vale: la institución obliga con su formato, y una persona encarga con el formato de la
> institución **o con el suyo**.

### Y los cuatro nombres son el defecto, con prueba

El dueño preguntó si `user_added` y `ad_hoc` son lo mismo. **No lo son** —la ② sería una
contradicción y es el 100 % de lo real— **pero la pantalla YA los confundió**, y está en el código:

```
AdminDraftArtifactModal.vue:114
  {{ isAdHoc ? "De usuario (ad-hoc)" : "De proceso (oficial)" }}
```

**El eje del formato rotulado con las palabras del eje del encargo.** Quien escribió ese rótulo leyó
`ad_hoc` y entendió «lo hizo un usuario». Y `AdminPresentationService.js:84` traduce
`{ official: "Oficial", ad_hoc: "Ad hoc" }` — **uno de los dos no se traduce**, se deja en latín.

| | Qué falla, medido |
|---|---|
| **`scope` significa otra cosa** | `template_scope` no dice *alcance*, dice *de quién es*. Y `alcance`/`ambito` están **reservados por el frente 18**, así que ni traducirlo literalmente se puede |
| **`ad_hoc` es latín** | ni castellano ni inglés; no significa nada para quien usa el sistema |
| **los cuatro describen el MODO, no la COSA** | «definido por proceso», «añadido por usuario», «oficial», «ad hoc»: los cuatro cuentan *cómo apareció*, ninguno dice *qué se clasifica* |
| **el precedente ya está en el esquema** | **`emails.tipo IN ('personal','institucional')`** — la misma distinción, ya en castellano. No hay que inventar nada |
| **y nada ata `owner_person_id` a `template_scope`** | no hay `CHECK`: hoy un formato `official` puede tener dueño y uno `ad_hoc` puede no tenerlo |

**La prueba de que un nombre es mejor no es estética, y se puede comprobar: una buena pareja de
nombres hace que la casilla ilegal se lea sola como ilegal.**

| | Cómo se lee la ③ |
|---|---|
| **Hoy** | «`process_defined` + `ad_hoc`» → **suena razonable**. Por eso la casilla era alcanzable y nadie lo notó en meses |
| **Con los nombres nuevos** | «lanzamiento + personal» → *la institución obliga a cientos de personas con el papel privado de alguien*. **Se lee mal sin que nadie lo explique** |

| Eje | Qué clasifica | Hoy | **Decisión 19** |
|---|---|---|---|
| **el encargo** (`task_items`) | de dónde viene la obligación | `origin_kind ∈ (process_defined, user_added)` | **`origen ∈ (lanzamiento, encargo)`** |
| **el formato** (`formatos`) | de quién es el papel | `template_scope ∈ (official, ad_hoc)` | **`propiedad ∈ (institucional, personal)`** |

«lanzamiento» ya es la palabra del repositorio (`process_runs`, «al lanzar») y «encargo» es la del
dueño. Ninguna se inventa. Y con ellas **ningún valor se repite entre ejes**, que es justo lo que hoy
no pasa:

| | **institucional** | **personal** |
|---|---|---|
| **lanzamiento** | ✅ **①** la institución obliga con su formato | ⛔ **③** la institución obliga con el formato de alguien |
| **encargo** | ✅ **②** alguien encarga con el formato de la institución | ✅ **④** alguien encarga con el suyo |

⚠️ **Coste del renombrado, contado:** `template_scope` 50 ocurrencias en 22 ficheros · `ad_hoc` 55 en
18 · `origin_kind` 42 en 26 · `user_added` 22 en 17 · `process_defined` 22 en 12. Y **dos trampas**:
`sqlTables.js` expone `template_scope` como campo de `ediciones` **por fachada** (`confusiones.md` §4),
así que el renombrado toca el JOIN y no sólo la columna; y `origin_kind` **gobierna dos columnas
generadas** (`process_definition_template_key`, `responsible_position_key`), que se anulan cuando vale
`user_added` — renombrar el valor obliga a reescribir las dos expresiones generadas.

---

## 1 · Por qué, en una frase

El frente 23 cerró con esta frase del dueño, y se implementó:

> *«Una versión de plantilla debería servir a solo una variación de proceso. Si hago un cambio a la
> versión de plantilla eso debería llevar a una nueva definición de proceso.»*

Y el **2026-10-09** el propio dueño la corrigió:

> *«Creo que una versión de plantilla no sirve a una sola variación de proceso sino a una **versión de
> variación de proceso**.»*

**Tenía razón, y el modelo le da la razón a medias** — que es justamente el problema. Lo que hay hoy
es un enlace **versión↔versión** con una restricción de **línea**, y las dos cosas no son lo mismo.

---

## 2 · Lo que YA está medido (2026-10-09)

Esto no hace falta volver a medirlo; es el punto de partida.

### 2.1 El enlace apunta a una VERSIÓN; la restricción compara la LÍNEA

| | |
|---|---|
| `vinculos.process_definition_id` → | `process_definition_versions` — una **versión** |
| Único de `vinculos` | `(process_definition_id, edicion_id)` — **la pareja**, no la edición sola |
| Lo que compara `trg_pdt_linea_unica` | `(process_id, series_id)` — la **línea** |

Y el disparador lo dice de sí mismo:

> *«EL ENTREGABLE, no la edición. La regla es del libro: sus ediciones son la v1 y la v2 de la misma
> cosa, y lo que no puede partirse entre dos líneas es la cosa.»*

**Consecuencia: una edición PUEDE estar vinculada a varias versiones de la misma variación.** No es
teoría — `cloneProcessDefinitionChildren` lo hace, y su propio comentario lo explica:

> *«Copia el MISMO `edicion_id` a una definición nueva de la MISMA línea, así que un único sobre esa
> columna sola lo rechazaba.»*

Esa es la razón de que `F1.1` del frente 23 **no** se pudiera hacer con el índice único que su plan
proponía, y de que acabara siendo un disparador. El plan registró el cambio de mecanismo; **no
registró que eso cambiaba la regla**.

### 2.2 Ninguna de las dos direcciones está impuesta

| Dirección | ¿La impone algo? |
|---|---|
| plantilla nueva → configuración nueva | **No.** El disparador sólo rechaza el cruce de línea. Vincular la v1.1 a la **misma** configuración pasa |
| configuración nueva → plantilla nueva | **No, y es lo contrario**: el clon reutiliza la misma edición a propósito |

### 2.3 Hay dos ejes de versión y nada dice cómo se cruzan

```
configuración:   v1 ─── v2 ─── v3        (process_definition_versions)
plantilla:       v1.0 ─ v1.1              (ediciones)
                  ╲   ╳   ╱
            cualquier pareja de la misma línea es legal hoy
```

### 2.4 `ad_hoc` existe, está implementado, y su pertenencia no está clara

`catalogo_documental.template_scope` admite `official` | `ad_hoc`, y el esquema distingue:

> *«`owner_person_id` SE QUEDA, y no es lo mismo: es la persona dueña de un entregable `ad_hoc` —el
> que alguien crea **para sí, fuera de toda configuración**—, no la línea de proceso a la que sirve.»*

**Y no es un vestigio.** Medido en el código, no en los datos:

| | |
|---|---|
| `templateLifecycle.js:1753` | lo escribe, con su propio prefijo de MinIO |
| `workflows.js:52-55, 576` | le abre un resolutor extra (`specific_person`) que `official` no tiene |
| `AdminDraftArtifactModal.vue:681-683` | su etiqueta y el gateado de opciones |
| `ProcessGraphView.vue:846` | versionar sólo está disponible para `ad_hoc` |

⚠️ **En la base de dev hay 0 `ad_hoc` y 1 `official`, y eso NO prueba nada**: los datos de dev son
fixtures. La pregunta se contesta sobre el modelo y el código.

**La tensión, dicha entera:** una plantilla `ad_hoc` es **de una persona**, pero para existir tiene
que colgar de una configuración, y la que le dan es la del **«Proceso por defecto»** — un centinela
que existe precisamente para lo que no tiene proceso. Si su línea es la del centinela, entonces
**todas las plantillas propias de todo el mundo comparten línea**, y el disparador las juzga juntas.
Eso es `C1`, y **está sin medir a propósito**.

---

## 3 · Las tres preguntas, con lo que se sabe y lo que no

### A · ¿Qué pareja (configuración, plantilla) es legal?

| | |
|---|---|
| **Se sabe** | hoy es cualquiera de la misma línea; el enlace es a una versión y la guarda compara la línea |
| **No se sabe** | si la intención era línea, versión↔versión, o «una activa por línea» |
| **Lo que lo contesta** | `A1` (qué deja pasar hoy) + `A2` (qué opciones hay) + la decisión |

⚠️ **Y ojo con el impulso de apretar la regla.** Si se pasa a versión↔versión estricto, **el clon de
configuraciones deja de funcionar** tal como está: copia la misma edición a propósito. Esa es la
medida que `A2` tiene que traer, no una opinión.

### B · ¿Qué obliga a qué, entre los dos ejes de versión?

| | |
|---|---|
| **Se sabe** | ninguna de las dos direcciones está impuesta, y el clon va en contra de una de ellas |
| **No se sabe** | si la frase original del dueño era una regla a imponer o una descripción de la intención |
| **Lo que lo contesta** | `B1` (qué hace cada camino) + `B2` (qué significaría imponer cada dirección) |

### C · ¿`ad_hoc` dice algo que `origin_kind` no diga ya? — **LA PRUEBA FALSABLE**

**Reformulada el 2026-10-11, y el mérito es del dueño**: *«lo que debemos analizar bien es si es un
proceso o es una tarea a la que se le carga una plantilla»*. Al medirlo, **el modelo ya tenía la
respuesta escrita en otra tabla**:

```sql
task_items.origin_kind TEXT CHECK (origin_kind IN ('process_defined','user_added'))
```

| Dónde | Columna | Valores | ¿La escribe alguien? |
|---|---|---|---|
| **el entregable** | `task_items.origin_kind` | `process_defined` / `user_added` | **SÍ**: los dos caminos de alta de `GeneralTaskService` (líneas 285 y 447) |
| **la plantilla** | `catalogo_documental.template_scope` | `official` / `ad_hoc` | **NO**: ningún camino escribe `ad_hoc` jamás |

Y la del entregable no es decorativa: **dos columnas generadas dependen de ella** y se anulan cuando
es `user_added` —`process_definition_template_key` y `responsible_position_key`—, o sea que el modelo
**ya sabe** que un entregable añadido por una persona no cuelga de un vínculo ni de un puesto
predefinido.

**La prueba, y por eso es falsable y no una preferencia:**

> **Encontrar UN caso que `origin_kind = 'user_added'` no pueda expresar y `template_scope = 'ad_hoc'`
> sí.**

- **Si existe** → son dos distinciones distintas y las dos columnas se quedan.
- **Si no existe** → `template_scope` y `owner_person_id` son **el `owner_process_id` del frente 23
  otra vez**: una copia mal colocada de algo que vive un nivel más abajo, y se retiran. La
  distinción se queda donde funciona: en la tarea.

✅ **CONTESTADA el 2026-10-11, y el caso EXISTE: la casilla ②.** `task_items` 1 es `user_added` **+**
`official`, o sea los dos ejes toman valores independientes sobre la misma fila — y no es un caso de
laboratorio: es el **100 %** de lo ad-hoc que funciona hoy. **Las dos columnas se quedan**, y lo que
cambia son sus nombres. La matriz completa, la evaluación de mundo real y el análisis de los cuatro
nombres están en **§0-quater**.

⚠️ **Y eso cambia también la pregunta 4a del dueño** («¿cómo pasar de `ad_hoc` a `official`?»). Si la
distinción es de la tarea, promover no es «ascender una plantilla»: es **parametrizar una tarea que
se repite**, que es exactamente *crear un proceso*. La pregunta deja de ser de plantillas y pasa a
ser del motor de procesos.

### C-viejo · ¿Qué es una plantilla que no es de ningún proceso?

| | |
|---|---|
| **Se sabe** | `ad_hoc` existe, está implementado en los dos lados, y su dueño es una persona |
| **No se sabe** | de qué línea es cuando cuelga del Proceso por defecto, ni qué hace el disparador con dos de personas distintas |
| **Lo que lo contesta** | `C1` (medirlo) + `C2` (si sigue existiendo y con qué pertenencia) |

---

## 4 · Lo que este frente NO hace

- ⚠️ **«No cambia código ni esquema» DEJÓ DE SER CIERTO el 2026-10-11**, y se deja escrito en vez de
  borrarlo: `P1` y `P7` tocaron `postgres_schema.sql`. El frente nació como análisis y dejó de serlo
  en cuanto el dueño fijó decisiones. Lo que **sigue** siendo cierto es que las tareas `A1`…`E2` sólo
  miden y enumeran.
- **No elige por el dueño.** `A2`, `B2` y `C2` entregan el espacio de diseño **completo**, con el
  coste de cada opción y lo que cada una rompe. La elección es `D`.
- **No toca datos.** `A1` y `C1` prueban en SQL **dentro de transacciones revertidas**.
- **No retira `ad_hoc`.** Si de `C2` saliera que debe morir, eso es otro frente: retirar una
  capacidad del producto no es reordenar un modelo.

---

## 5 · Qué bloquea este frente, y qué NO

**Bloquea la decisión 2 de `F7.0`** del [frente 22](./mapa-modulos-2026-10.md) —¿`plantillas` y
`procesos` son un dominio o dos?— y con ella el tramo `plantillas` de `F7.5`.

El 2026-10-09 se midió que la respuesta de hoy es **dos**, y el argumento decisivo resultó ser que
`ad_hoc` existe: si una plantilla puede ser de una persona y de ningún proceso, `plantillas` no cabe
dentro de `procesos`. **Ese argumento dependía de la pregunta `C`, y `C` se contestó el 2026-10-11.**

✅ **La condición se levanta, y la respuesta es DOS DOMINIOS.** La prueba falsable encontró el caso
—la casilla ②, `user_added` + `official`— así que el formato y el encargo son ejes independientes: un
formato existe y se versiona **sin** que ninguna configuración lo reclame, y con la decisión 17 habrá
además formatos **personales**. Un `plantillas` metido dentro de `procesos` no podría expresar eso.

⚠️ **Y eso DESBLOQUEA el tramo `plantillas` de `F7.5`**, que llevaba esperando aquí. Lo que sigue
bloqueado es la **forma** de las tablas —`P2-bis`, `P8`…`P10`, `P13`…`P16`—, no a qué dominio
pertenecen: mover el código no depende de cómo se llamen las columnas.

⚠️ **NO bloquea `F7.5` entera.** El tramo `tareas` —9 tablas repartidas, el más grande— no depende de
nada de aquí. Si este frente tarda, hay trabajo que avanzar al lado.

---

## 6 · Lo que corrige del frente 23

El [frente 23](./plantillas-y-entregables-2026-10.md) está **cerrado y bien cerrado**: sus nueve
tareas hicieron lo que decían. Lo que hay que corregir es **una frase**, no el trabajo:

> «una versión de plantilla sirve a una sola variación de proceso»

Es cierta al nivel de la **línea** y falsa si se lee como «una sola versión de configuración». El
propio plan registró que el índice único se descartó por el clon; lo que no registró es que ese
cambio de mecanismo **cambiaba el alcance de la regla**. Se anota allí cuando `D` esté decidida — no
antes, para no dejar dos versiones de la misma afirmación en dos sitios.


---

## 7 · `D1` · El censo de `variation_key`, medido (2026-10-11)

**El entregable de `D1`**: cuántas consultas dependen de ella, qué hace cada una, y qué `JOIN`
necesitaría si se retira. Medido con script sobre el repositorio, no a ojo.

⚠️ **Y la primera corrección es del censo anterior.** El 2026-10-09 se dijo «**156 ocurrencias en 43
ficheros**». Esa cifra **contaba la documentación y los artefactos generados** (`.dbml`, `dist/`, los
planes). En **código** son **130 en 36 ficheros**, y el reparto importa más que el total:

| Dónde | Ocurrencias | Ficheros |
|---|---|---|
| `backend/database/postgres_schema.sql` | 22 (16 de ellas en prosa) | 1 |
| Backend (servicios, dominios, config, scripts) | **63** | 12 |
| Frontend | **34** | 17 |
| Pruebas y arneses | 11 | 6 |

### Las 28 sentencias SQL, y qué le pide cada una

| Qué hace con ella | Sentencias | ¿Ya traen `series_id` o el `JOIN` a la serie? | Qué pasa al retirarla |
|---|:--:|:--:|---|
| **La FILTRA o AGRUPA** | **8** | **0 de 8** | `WHERE process_id = ? AND variation_key = ?` → **`WHERE linea_id = ?`**. **Sin `JOIN` nuevo**, y pierden una columna y un parámetro |
| **La ESCRIBE** | **4** | **4 de 4** | se cae la columna de la lista: `(process_id, series_id, variation_key, …)` → `(linea_id, …)` |
| **ORDENA por ella** | **2** | **2 de 2** | `ORDER BY l.nombre` — el `JOIN` se **cambia**, no se añade: ya pagan el de la serie |
| **SÓLO LA DEVUELVE** | **14** | 4 de 14 | las 4 cambian de `JOIN`; **las otras 10 necesitan uno nuevo** a `lineas` si la pantalla tiene que seguir enseñando la variación |

**El coste neto, que es la respuesta a `D1`: 10 consultas necesitan un `JOIN` que hoy no tienen. Las
otras 18 se simplifican o cambian un `JOIN` que ya pagan.**

⚠️ **Y 10 es el TECHO, no el suelo.** Esas 10 la devuelven **como rótulo**, y el frontend ya no se lo
cree: en **7 sitios** escribe ``row.variation_key || `Variación ${row.series_id}` `` —o sea *«usa la etiqueta y, si
no hay, el id de la línea»*—. Si lo que la pantalla necesita es el **nombre** de la línea, ese `JOIN`
compra algo que hoy no existe; si le basta un identificador, `linea_id` ya viaja en la fila y **no
hace falta ningún `JOIN`**. Eso lo decide `P8`, no `D1`.

### Los tres índices están sobre la COPIA, y dos son ÚNICOS

| Índice | Hoy | Con la línea |
|---|---|---|
| `uq_process_definition_versions_series` | ÚNICO `(process_id, variation_key, definition_version)` | ÚNICO `(linea_id, definition_version)` — **3 columnas a 2** |
| `uq_process_definition_one_active_series` | ÚNICO `(process_id, variation_key, active_series_flag)` | ÚNICO `(linea_id, active_series_flag)` — **3 a 2** |
| `idx_process_definition_versions_status` | `(process_id, variation_key, status, effective_from)` | `(linea_id, status, effective_from)` — **4 a 3** |

⚠️ **Esto no es cosmética, y es EL hallazgo de `D1`: la unicidad de «una versión por línea» y de «una
sola activa por línea» está impuesta SOBRE UNA COPIA**, no sobre el dato. Y la copia la arrastra un
gancho que **lo dice de sí mismo en su propio comentario**:

```
// Si la identidad cambió, arrastra el `variation_key` de todas sus configuraciones y regenera
// sus nombres. No es transaccional (no lo era antes).
async afterUpdate(ctx) { … UPDATE process_definition_versions SET variation_key = ? WHERE series_id = ? … }
```

Renombrar una serie dispara un `UPDATE` masivo **fuera de transacción** sobre la columna que sostiene
dos índices únicos. Si se queda a medias, los dos únicos quedan vigilando etiquetas viejas.

### Y la copia YA está derivada — en el 100 % de las filas

El esquema avisaba de que el bootstrap usa **dos constantes para una sola cosa**
(`DEFAULT_SERIES_CODE = "default"` y `DEFAULT_VARIATION = "general"`) y decía que esa configuración
era *«la ÚNICA fila del sistema con `variation_key <> series.code`»*. Medido en la pila B el
2026-10-11, sobre una base recién sembrada:

| `pdv.id` | `variation_key` | `series.code` | |
|---|---|---|---|
| 1 | `general` | `default` | **deriva** |
| 6 | `general` | `default` | **deriva** |

**Las dos configuraciones que existen tienen la copia desincronizada de su origen.** No es «una fila
excepcional»: es el 100 % de lo que hay. La frase del esquema era cierta cuando se escribió y hoy
engaña — deja de importar con `P8`, que es cuando la columna desaparece.

### Lo que el frontend hace con ella

34 ocurrencias en 17 ficheros, y **ninguna la usa como dato**:

| Uso | Sitios | Qué pasa con la línea |
|---|:--:|---|
| **Rótulo** (`Variación {{ … }}`, `label: "Variación"`, `|| "—"`) | 9 | pasa a ser el **nombre** de la línea, escrito, no un `slug` derivado |
| **Respaldo al id** (``|| `Variación ${row.series_id}` ``) | 7 | **desaparece**: la línea siempre tiene nombre |
| **Filtro** (buscador de claves ajenas y filtro en línea de la tabla) | 5 | filtra por `linea_id`, que es lo que identifica |
| **La terna de identidad**, escrita a mano en dos sitios | 2 | `["process_id", "variation_key", "definition_version"]` → `["linea_id", "definition_version"]` |
| Resto (reinicios, paso de datos) | 11 | mecánico |

⚠️ **Los 7 respaldos son la prueba de que la pantalla ya sabe que la identidad es la línea y no la
etiqueta.** ``row.variation_key || `Variación ${row.series_id}` `` dice literalmente *«usa la copia; si está
vacía, usa el id del dato»*.

### Y la fachada del editor genérico

`config/sqlTables.js` la expone como campo **de sólo lectura** con la etiqueta «Codigo de serie» —no
«Variación»— y la mete en `searchFields`. O sea que **el editor genérico ya la trata como etiqueta
derivada**: se puede buscar por ella, no se puede escribir.

### Conclusión de `D1`, sin elegir

| | |
|---|---|
| **Lo que cuesta** | **10 consultas** necesitan un `JOIN` nuevo a `lineas` — y sólo si la pantalla necesita el **nombre** |
| **Lo que ahorra** | 8 consultas pierden una columna y un parámetro · 4 inserciones pierden una columna · 3 índices pierden una columna cada uno · **2 índices únicos dejan de depender de una copia** · 7 respaldos del frontend desaparecen · 1 cascada no transaccional desaparece |
| **Lo que arregla** | la unicidad de «una versión por línea» deja de vigilar una etiqueta que **hoy está derivada en todas las filas** |

**Y con esto `P2-bis` queda desbloqueada**, que era lo único que esperaba a `D1`.

---

## 8 · `P10` · La regla, columna por columna (análisis, 2026-10-12)

**Qué le queda a `process_target_rules` ahora que la línea es dueña del QUIÉN y del DÓNDE.** Son
**13 columnas**, y el reparto no es el que el plan suponía: no hay dos grupos (lo que sube y lo que
se queda), hay **cuatro**.

### Las 13, con lo que decide cada una

| Columna | Qué decide | ¿La línea ya lo dice? | |
|---|---|---|---|
| `id` · `created_at` | — | — | se quedan |
| `process_definition_id` | de qué configuración es | — | **es el vínculo**: se queda |
| `cargo_id` | el QUIÉN | **sí** | **copia**: `applyTargetRuleLineaConstraints` la **siembra** si falta y la **rechaza** si difiere |
| `unit_type_id` | el DÓNDE por tipo | **sí** | **copia**, sembrada y blindada igual |
| `unit_scope_type` | el DÓNDE | **3 de sus 4 valores** | `all_units`, `unit_type` y `unit_exact` son de la línea; **`unit_subtree` no** |
| `unit_id` | qué unidad | **sí** (`unit_exact`) | copia **salvo** cuando refina con `unit_subtree` |
| `position_id` | un puesto concreto | no | **se queda** — es más fino que un cargo |
| `recipient_policy` | **cómo** se reparte: `all_matches` · `unit_head` · `exact_position` | no | **se queda** — es el CÓMO |
| `priority` | orden entre reglas de la misma configuración | no | se queda **si puede haber más de una** |
| `is_active` | si cuenta | no | se queda |
| `effective_from` · `effective_to` | **cuándo** | la línea **también** tiene vigencia | **ver el hueco 2** |

**Resumen: 4 columnas son copia de la línea** (`cargo_id`, `unit_type_id`, y `unit_scope_type`/`unit_id`
en tres de sus cuatro combinaciones). **4 son suyas de verdad** (`position_id`, `recipient_policy`,
`priority`, `is_active`). Y la vigencia está duplicada dos veces.

### Quién escribe una regla, medido

Sólo **tres** caminos: el **clon** de configuraciones (`processDefinitionVersion.js:360`), el
**arranque** (`SystemBootstrapService.js:958`) y el **CRUD genérico**, que pasa por
`applyTargetRuleLineaConstraints` en `beforeCreate` y en `beforeUpdate`. Así que la copia **está
sostenida por un guardia**, que es exactamente la forma de `variation_key`: una copia, más un
guardia cuyo trabajo es comprobar que coincide con su origen.

### Tres huecos que el análisis destapó

⚠️ **HUECO 1 · Una línea de UNA UNIDAD CONCRETA no restringe a su regla.**
`applyTargetRuleLineaConstraints` sólo impone `cargo_id` y `unit_type_id`. Lee `l.unit_id` en su
`SELECT` y **no lo usa nunca**. O sea que una línea «Informe de IF · Dirección de Investigación»
—el tercer caso del dueño, el que la serie *no podía ni expresar*— admite una regla que apunte a
**otra unidad**, o a **todas**, sin que nada se queje. El eje que más costó conseguir es el que no
se propaga.

⚠️ **HUECO 2 · Hay TRES vigencias apiladas y nada las relaciona.**

```
lineas.effective_from / effective_to                      ¿desde cuándo existe la obligación?
process_definition_versions.effective_from / effective_to ¿desde cuándo rige esta versión?
process_target_rules.effective_from / effective_to        ¿desde cuándo reparte así?
```

Cada una se filtra **por separado** (`pdv.effective_from <= CURDATE()` **y** `ptr.effective_from <=
CURDATE()`), y **ninguna comprobación exige que la de dentro quepa en la de fuera**. Una regla puede
estar vigente mientras su configuración no lo está, y una configuración mientras su línea está
retirada.

⚠️ **HUECO 3 · Retirar una línea NO DETIENE NADA.** El generador
(`getActiveAutomaticDefinitions`) filtra por `pdv.status = 'active'` y por la vigencia de la
**configuración**; no toca `lineas`. Así que poner `effective_to` a una línea sólo impide **crear
configuraciones nuevas** sobre ella (`resolveLinea` lo rechaza) y la saca de los selectores — las que
ya están activas **siguen generando tareas**. Hoy la vigencia de la línea es **declarativa**.

### El espacio de diseño, sin elegir

| | Qué hace | Qué gana | Qué cuesta |
|---|---|---|---|
| **A · La regla se queda con el CÓMO y el CUÁNDO** (lo que el plan suponía) | se van `cargo_id` y `unit_type_id`; `unit_scope_type` se recorta a `hereda` \| `unit_subtree`; `unit_id` sólo para el refinamiento | la copia desaparece y con ella su guardia; la regla pasa de 13 columnas a 9 | hay que recalcular los dos resolutores (`getPositionsForRule` y `resolveRuleScope`) para que lean el eje de la línea y lo refinen |
| **B · La regla se disuelve en la configuración** | 1 regla por configuración —es lo que hay en la base sembrada— así que sus 4 columnas propias podrían ser columnas de `process_definition_versions` | una tabla menos y una vigencia menos | mata `priority`, que sólo existe para ordenar **varias** reglas. Hay que medir si alguna vez hacen falta dos |
| **C · Dejarla** | nada | nada | la copia y su guardia se quedan, y los tres huecos también |

**Lo que no depende de cuál se elija:** los **huecos 1 y 3** son defectos hoy, con la A, la B o la C.

### 8-bis · La reevaluación del dueño, y lo que invalida (2026-10-12)

El dueño trajo tres cosas. La tercera **tira parte del análisis de arriba y parte del modelo**.

#### 1 · `unit_subtree` — qué se pierde, de verdad

**Ya se estaba deprecando, y la mitad del trabajo está hecha**: `participantes_declarados.unit_scope_type`
admite hoy **tres** valores (`unit_exact`, `context_exact`, `all_units`) y `unit_subtree` **ya no está
ahí**. Sólo sobrevive en `process_target_rules`.

| Medido | |
|---|---|
| Filas que lo usan | **0** |
| Pantallas que lo ofrecen | **2** («Unidad y descendientes», «Esta unidad y sus dependientes») |
| Profundidad real del organigrama | **5 niveles** (2 · 4 · 1 · 5 · 2 unidades) — un subárbol **no** es lo mismo que un tipo |
| Cómo se resuelve | una CTE recursiva **sin protección de ciclos** — ver frente 26 |

**Y hay un argumento que no es de uso sino de forma: un subárbol es INCOMPATIBLE con la premisa de
la línea.** Una línea es *«un documento, de un cargo, en un sitio»*. Un subárbol **cruza tipos de
unidad**: «la Escuela de Ingeniería y sus descendientes» son una Escuela **y** sus Carreras, y el
cargo que produce el documento no es el mismo en las dos —Director en una, Coordinador en otra—. O
sea que `unit_subtree` sólo funciona **sin cargo**, y entonces no es una obligación: es una difusión.

**Lo que se pierde:** *«que lo entreguen todas las unidades que cuelgan de X, incluidas las que se
creen mañana»*. Ese caso **no está en ninguno de los cuatro ejemplos del dueño**, que siempre son
cargo + tipo o una unidad concreta. Y lo que sí hace falta —varias unidades a la vez— lo resuelve
mejor el punto 3.

#### 2 · Las tres vigencias: sí, una sola. Y lo medido dice CUÁL

El dueño propone quedarse con una. De acuerdo, y la medición responde cuál **sin que sea cuestión de
gusto**: hay que mirar qué consume cada una y qué puede terminar de forma independiente.

| Vigencia | Quién la consume | ¿Puede algo terminar ahí por su cuenta? |
|---|---|---|
| `lineas` | `resolveLinea` y los selectores. **Nada en ejecución** (hueco 3) | **SÍ**: la obligación termina, y `linea_anterior_id` **exige** su `effective_to` para que otra la suceda (decisión 11). Es el único consumidor **estructural** de las tres |
| `process_definition_versions` | el generador, junto con `status` | **NO por su cuenta**: `status = 'retired'` ya lo dice, y `retireActiveDefinitionsInLinea` escribe **las dos**. Dos mecanismos para una pregunta |
| `process_target_rules` | dos consultas de lectura (el menú y el espacio de trabajo). Es `NULL` en las dos filas que existen | **NO**: si cambia cómo se reparte, eso es **otra versión de la configuración**, no una regla que caduca |

**Conclusión del análisis: la que sobrevive es la de la LÍNEA**, no la del nivel más bajo — y es al
revés de lo que sugería la pregunta por un motivo concreto: *es la única que algo necesita*. La
configuración se queda con `status`, que ya contesta su pregunta; la regla pierde la suya.

⚠️ **Y eso convierte el hueco 3 en obligatorio, no opcional.** Si la vigencia de la línea es la
única, **tiene que detener la ejecución**: hoy el generador no mira `lineas`, así que retirar una
línea no para nada. Dejar una sola vigencia y que además sea la declarativa sería peor que tener
tres.

#### 3 · «El IF puede ir a las Coordinaciones de Carrera Y de Tecnología» — esto rompe el modelo

**`Carrera` y `Tecnología` son dos tipos de unidad distintos** (medido: ids 7 y 8 del catálogo). Y
la línea, tal como la construí en `P8`, tiene **UN** `unit_type_id`. Así que esa obligación, hoy,
serían **dos líneas**.

**Y dos líneas no pueden compartir plantilla.** Lo impide `trg_pdt_linea_unica`, que es de este mismo
frente: *«todas las definiciones ya vinculadas a cualquier edición de ese mismo entregable tienen que
compartir la línea»*. O sea que con dos líneas **habría que duplicar el formato**, que es exactamente
la avería que el frente 25 lleva tres días quitando.

> **La conclusión es que el DÓNDE de una línea tiene que ser un CONJUNTO, no una columna.** La línea
> es «IF · Coordinadores de Carrera y Tecnología»: **un** documento, **un** cargo, **varios** sitios.

Eso invalida dos cosas de lo ya escrito:

| Lo que dice hoy | Por qué deja de valer |
|---|---|
| `lineas.unit_scope_type` + `unit_type_id` \| `unit_id`, con `ck_lineas_unit_scope` | un ámbito **único** por línea |
| `uq_lineas_identidad (process_id, cargo_id, unit_scope_type, unit_type_id, unit_id)` | la identidad no puede ser una tupla de columnas si el ámbito es un conjunto |

**Y reordena A/B/C.** Con el conjunto en la línea, `cargo_id`, `unit_scope_type`, `unit_type_id` y
`unit_id` de la regla pasan a ser **copia entera**, no parcial: la opción **A deja de ser un recorte
y pasa a ser una retirada**. Lo único que le queda a la regla es el **CÓMO** —`recipient_policy`,
`position_id`— y el orden.

**La pregunta que esto abre, y que decide la forma:** si la línea lleva un conjunto de ámbitos,
¿puede el **cómo** variar dentro de ese conjunto? *«En Carrera lo entrega el Coordinador; en
Tecnología, el Jefe»* son **dos cargos** y por tanto dos líneas. Pero *«en Carrera va a todos los
que encajen y en Tecnología sólo al que encabeza la unidad»* son dos `recipient_policy` para **una**
línea — y eso decide si la regla sobrevive como «una fila por ámbito» o desaparece.

---

## 9 · `P18` · La vigencia por niveles (propuesta aprobada, 2026-10-12)

**El dueño pidió una propuesta sacada del comportamiento de instituciones reales, no del esquema.**
Lo que sigue es esa propuesta, y lo que la justifica son cuatro observaciones, no una medición del
código.

### Lo que hacen las instituciones

| | Consecuencia para el modelo |
|---|---|
| **1 · Una obligación no se apaga: se DEROGA, con fecha y casi siempre a futuro.** Nadie dice «desactivo el Informe de IF»; dicen «desde el próximo periodo ya no se entrega», y eso queda en una resolución | la obligación lleva **fechas** y **no** lleva interruptor. Un interruptor pierde justo lo que alguien preguntará en dos años: **cuándo** dejó de deberse |
| **2 · Aprobar y entrar en vigor son DOS actos.** Un reglamento se aprueba en noviembre y rige desde enero; en medio existe, está firmado, y no obliga a nadie | la norma lleva **estado** (¿aprobada?) **y** vigencia (¿desde cuándo?). No son lo mismo y las dos hacen falta |
| **3 · El corte real no es el día: es el PERIODO.** Se dice «hasta 2026-2», no «hasta el 14 de noviembre». Y un periodo que empezó bajo una norma **termina bajo esa norma** | la norma que aplica a un periodo es **la vigente al EMPEZARLO** |
| **4 · El reparto no tiene vida propia.** «Desde marzo también las Tecnologías» no es encender una regla: es que **cambió la norma**, y una reforma se aprueba entera | la regla **no lleva ni estado ni vigencia**: nace y muere con su versión |

### La forma

```
LA OBLIGACIÓN     lineas             vigencia (desde/hasta) · SIN interruptor
LA NORMA          configuraciones    estado (borrador/aprobada/sustituida) + vigencia
EL REPARTO        reglas             NADA
```

### Qué cambia

| | Hoy | Con la propuesta |
|---|---|---|
| Retirar una línea | **no para nada** — el generador no mira `lineas` | detiene la generación |
| La regla | `is_active` **+** dos fechas opcionales | **ninguna de las tres** |
| Contención | nadie la exige | la vigencia de una norma **cabe dentro** de la de su obligación |
| Qué norma rige un periodo | la que lo **solape** —una que entra el último día del semestre generaría ese semestre entero— | la vigente **al empezarlo** |

**Tres columnas menos, un filtro nuevo, un disparador y un cambio de comparación.**

### Lo que deja fuera a propósito

⚠️ **No permite relanzar un periodo pasado con la norma que regía entonces.** El historial está —las
versiones sustituidas conservan su ventana— pero el generador sólo mira la vigente. Es defendible
—relanzar el pasado es raro y auditarlo sólo necesita leer—, y lo que cambia es que **pasa de ser un
accidente a ser una decisión escrita**.

⚠️ **Y un caso que esta forma no cubre:** *«este año excepcionalmente las Tecnologías no entregan»*.
Con la propuesta eso son **dos versiones** de la norma —una que excluye y otra que restituye— en vez
de apagar una regla. El precio se acepta porque una excepción institucional **es** un acto que
merece quedar escrito; es lo único de la propuesta que se decidió con duda.

### Lo que costó, y lo que ninguna puerta vio (2026-10-12)

**Quitar una columna tiene más sitios de los que una búsqueda de texto encuentra.** Las tres se
fueron del esquema, del backend, del frontend, del validador, de la siembra y del arranque, y las
cinco puertas del backend quedaron en verde — y aun así quedaban **tres** restos, cada uno
encontrado por un instrumento distinto:

| Resto | Quién lo encontró | Por qué no lo vio una puerta |
|---|---|---|
| `trg_pdv_before_update_fn()` seguía contando `process_target_rules WHERE is_active = 1` | **el log de PostgreSQL** | es **PL/pgSQL dentro del esquema**, no una plantilla de JavaScript. `check:sql-aliases` y `check:sql-comments` miran el código; nadie mira el cuerpo de una función de disparador |
| la columna «Activo» de la tabla del panel de reglas | **el navegador** | vivía en `AdminTableManagerConfig.js` como `{ name: "is_active", label: "Activo" }`, lejos del componente. Pintaba un guion en todas las filas |
| tres claves muertas al hidratar el formulario de regla | el mismo barrido del anterior | `buildRulePayload` ya no las mandaba, así que **no rompían nada**: eran basura silenciosa |

⚠️ **Y el disparador engañaba al depurar.** El error llegaba al cliente como
`column "is_active" does not exist`, **sin nombre de tabla y sin contexto**, colgado de un
`UPDATE process_definition_versions SET status = 'active'` que no menciona la columna. Buscarlo en
el backend no daba nada porque no estaba en el backend. Lo que lo resolvió fue
`stack.sh b logs postgres`, donde PostgreSQL sí dice `CONTEXT: PL/pgSQL function
trg_pdv_before_update_fn() line 7`.

⚠️ **Y una trampa del harness que costó una vuelta entera:** `npm run test:char` **no resetea**, y
una corrida anterior que murió a medias deja residuo. Volver a lanzarlo sin reset dio **49 fallos**
—entre ellos el `guided-update` entero, por un borrador colado en el primer `vinculos` de la
lista— que **no eran del cambio**. La corrida que vale es `test:char:run`.

## 10 · `P21` · El ámbito de un participante del recorrido (análisis, 2026-10-13)

**La ficha estaba mal planteada y la primera propuesta era peor.** Decía que sobraba un valor
(`unit_type`) y proponía quitarlo de la pantalla. El dueño la tumbó con tres casos reales, y al
medirlos el hallazgo es el contrario: **falta un valor, y el que falta existía y se borró.**

### 10.1 · Qué guarda cada tabla, y qué NO está mezclado

| Nivel | Tablas | Qué dice |
|---|---|---|
| **La receta** | `pasos_declarados` + `participantes_declarados` | quién tendrá que hacer qué, en abstracto |
| **La ejecución** | `tareas.recorridos` + `tareas.turnos` | qué está pasando con un documento concreto: estado, paso actual y **la persona ya resuelta** |

⚠️ **La receta tiene DOS orígenes y eso NO es mezclar declaración con ejecución**: `edicion_id` (la
receta escrita en una plantilla) o `task_item_id` (la receta definida a mano para un documento
suelto, el `routed`). **Las dos son recetas.** La ejecución vive aparte, con su propia tabla y su
propio estado, y nunca ha compartido fila con ninguna de las dos.

⚠️ **Y la pregunta del dueño —«¿antes estaban separados y los mezclamos?»— tiene respuesta medida:
NO.** `fill_flow_templates` y `signature_flow_templates`, las tablas que el frente 24 sustituyó, ya
llevaban `task_item_id` y `edicion_id` con **el mismo `CHECK` de `num_nonnulls(...) = 1`**. La
convivencia de los dos orígenes es anterior; lo que el frente 24 fusionó fue **entrega con firma** y
**cabecera con pasos**, de ocho tablas a dos. No se está dando ninguna vuelta en círculo.

### 10.2 · Los casos del dueño, pasados por el modelo

| | Caso | ¿Hoy? |
|---|---|---|
| **A** | IF por carrera · firma el **coordinador de la carrera** | ✅ `context_exact` |
| **B** | …revisa el **Director de la Escuela a la que la carrera pertenece** | ❌ **no hay forma** |
| **B** | …aprueba el **Director de Investigación** | ✅ `unit_exact` sobre esa unidad |
| **C** | entrega cada **docente**, revisa **su coordinador**, aprueba el **Director de la Escuela** | ✅ ✅ ❌ (el mismo hueco) |
| **D** | el **Coordinador de Enseñanza-Aprendizaje** revisa los informes **de cada Escuela** | ❌ **el mismo hueco** |

**Un solo hueco, repetido tres veces: no se puede decir «sube por el organigrama».**

### 10.3 · El valor que falta EXISTÍA, y se borró por el motivo equivocado

Se llamaba **`context_ancestor_type`** y hacía exactamente eso: subía por `unit_relations` desde la
unidad del documento hasta encontrar una del **tipo** declarado, y buscaba el cargo allí. Su consulta
recursiva está en el historial (`94c56c41^`), igual que la columna `relation_type_id` que llevaba el
paso para decir **por qué relación** subir.

Se retiró el **2026-08-11** con este motivo literal: *«lo que la web no autora, no existe. El
`meta.yaml` era el ÚNICO sitio del que podían salir … `context_subtree` y `context_ancestor_type`»*.
O sea: **se quitó porque ninguna pantalla lo ofrecía, no porque no hiciera falta** — y a la vez se
dejó en la pantalla `unit_type`, que la base no puede guardar. Se retiró lo que servía y se conservó
lo roto.

### 10.4 · Dos correcciones del dueño, registradas

⚠️ **1 · El argumento de «una unidad nueva añadiría un firmante a un documento circulante» era
FALSO para subir.** Lo corrigió el dueño: *«si se añade una unidad del mismo tipo no firmaría un
documento circulante, debería entregar su documento y firmarlo»*. Es así: el reparto crea **un
documento por unidad**, de modo que cuando el recorrido se resuelve **ya hay una sola unidad**. Por
eso «todas las unidades de tipo T» no significa nada dentro de un recorrido, y «el antepasado de tipo
T» sí: sigue hablando de **este** documento.

⚠️ **Pero el argumento SÍ vale para bajar**, y es lo que separa los dos sentidos: un antepasado es
**una** unidad y no cambia al crecer el organigrama; los descendientes son **N** y sí cambian. Crear
una carrera nueva no toca el informe de otra carrera, pero **sí cambiaría los firmantes del informe
de su Escuela** si éstos se derivaran hacia abajo.

⚠️ **2 · No se ha quitado nada.** La propuesta de retirar la opción del desplegable no se ejecutó;
se retiró ella.

### 10.5 · Subir por TIPO o por NÚMERO DE NIVELES — medido

| | Por tipo | Por niveles |
|---|---|---|
| Caso B (doc. de Carrera → Escuela) | ✅ | ✅ sube 1 |
| Caso D (doc. de Escuela → Coordinación) | ✅ | ✅ sube 1 |
| **La MISMA plantilla sirviendo a Carreras y a Escuelas, revisada por la Coordinación** | ✅ una declaración | ❌ **imposible**: haría falta que un número valiera 2 y 1 a la vez |
| Se inserta un nivel intermedio (p. ej. un Departamento) | ✅ sigue encontrando la Escuela | ❌ **se rompe en silencio**: «sube 1» aterriza en el Departamento |
| El tipo buscado no está en la rama | encuentra **nada** → error de autoría visible | aterriza en **lo que haya**, del tipo que sea → persona equivocada, sin aviso |

Medido en la institución sembrada: la Coordinación de Aprendizaje y Enseñanza está a **1 nivel** de
una Escuela y a **2** de una Carrera. **El mismo antepasado, a dos profundidades** — y una
configuración puede tener varias reglas, así que una sola plantilla ya puede servir a las dos.

**Un tipo dice qué quieres; un número de niveles describe la forma que el organigrama tiene hoy.**

### 10.6 · El tipo de relación

`unit_relations` admite varias relaciones y `relation_unit_types` es un catálogo editable — con
**una sola fila hoy** (`org`, Orgánica). Todo el backend la fija a mano (`rt.code = 'org'`) salvo el
visor del organigrama, que la recibe como parámetro con `org` por defecto. El paso viejo llevaba
`relation_type_id` y **nunca se escribió: 0 filas**.

⚠️ `relation_unit_types.is_inheritance_allowed` **no lo lee nadie**: lo escribe la siembra y ahí
muere.

### 10.7 · `all_units` — el tercer valor, sin caso

El dueño: *«no veo un uso o aplicación del tercero en el mundo real»*. Medido, le sobra razón a medias:

- **Cero filas** lo usan hoy.
- Su único productor es el editor de runtime, que lo deriva cuando se elige un cargo **sin** unidad.
- No significa «una persona», significa **«no filtres»**: con el cargo `Director` encuentra **7**
  (5 Escuelas + 2 Direcciones); con `Prorrector`, 1. Funciona por accidente cuando el cargo es único.

### 10.8 · Órganos colegiados

El dueño descarta forzar una unidad por órgano y apunta a *«hacerlo desde procesos… asignando
personas/cargos específicos al proceso»*. Medido: **hoy eso no existe.** Un proceso no tiene lista de
firmantes; lo más cercano es `process_target_rules.position_id`, que dice **quién lo hace**, no quién
firma. Y `specific_person` existe como resolutor en la base, pero **la pantalla sólo lo ofrece en
plantillas personales**: una plantilla institucional no puede nombrar a nadie. Queda como pregunta
abierta, no como parte de `P21`.

### 10.9 · Las TRES cosas, y las DOS que comparten tabla

| | Qué es | Dónde vive |
|---|---|---|
| **1 · Receta de PLANTILLA** | «en el IF por carrera firma el coordinador», escrito una vez | `pasos_declarados` con **`edicion_id`** |
| **2 · Receta de DOCUMENTO SUELTO** | los firmantes elegidos a mano al crear un `routed` | `pasos_declarados` con **`task_item_id`** |
| **3 · EJECUCIÓN** | qué está pasando: estado, paso actual y **la persona ya resuelta** | `tareas.recorridos` + `tareas.turnos` |

**1 y 2 comparten tabla. 3 no, y nunca lo hizo.**

⚠️ **`P21` NO toca ese reparto.** Se midió porque el dueño preguntó si se estaba dando una vuelta en
círculo —y no—, pero el defecto que `P21` persigue es otro: **falta el ámbito que sube por el
organigrama**. Lo único mejorable de la convivencia de 1 y 2 es que la clase de receta se deduzca de
«cuál de dos columnas no es nula» en vez de decirse en una palabra; eso es una columna generada, no
una tabla nueva, y **no entra aquí**.

### 10.10 · Dos decisiones del dueño (2026-10-13)

| | Decisión | Cómo lo dijo |
|---|---|---|
| **22** | **SUBIR sí, BAJAR no.** El recorrido podrá nombrar al antepasado; no a los descendientes. Un antepasado es **una** unidad y no cambia al crecer el organigrama; los descendientes son **N** y sí: el informe de una Escuela vería cambiar sus firmantes al crear una carrera | *«De acuerdo en subir sí y bajar no»* |
| **23** | **`all_units` NO se toca hoy.** Tiene un uso real que el análisis no había visto: **los procesos por defecto, tipo memorando**, donde el cargo no se acota a propósito. Queda por **afinar**, no por retirar | *«lo de all_units creo que dejé/usaba para los por defecto como memos. Creo que no conviene tocar hoy pero sí ver si se puede afinar»* |
| **24** | **EL QUINTO LUGAR ES UN RESOLUTOR, NO UN ÁMBITO** (opción **A** de §11.2). «La jefatura N niveles arriba» no lleva cargo, así que no cabe en el eje DÓNDE, que existe para decir **dónde se busca un cargo**. El eje QUIÉN pasa de tres valores a **cuatro** y el eje DÓNDE se queda en cuatro, todos con cargo. **Coste medido y aceptado**: 13 puntos de decisión del código crecen una rama (9 en backend, 4 en el formulario) | *«2.- A»* | 2026-10-13 |

### 10.11 · El colapso de tipos anidados — medido, y la implementación vieja lo resolvía MAL

El dueño preguntó si puede haber una Dirección colgando de otra Dirección, o una Coordinación de otra
Coordinación. **Puede, y nada lo impide.** Provocado en una transacción revertida: una Dirección bajo
la Dirección de Investigación y una Escuela bajo una Escuela **entran las dos sin resistencia**.

| Qué podría impedirlo | ¿Existe? |
|---|---|
| Una restricción en `unit_relations` | ❌ sólo hay *un padre por tipo de relación* |
| Un disparador | ❌ sólo el de `updated_at` |
| Un catálogo de parejas (tipo padre → tipo hijo) permitidas | ❌ **no existe**: `unit_types` es nombre y poco más |
| Validación al crear desde el organigrama | ❌ `createUnitWithParent` comprueba que el tipo exista, no cuál es |

⚠️ **Y lo que de verdad importa: la implementación vieja de `context_ancestor_type` devolvía TODOS
los antepasados de ese tipo, no el más cercano.** Su consulta terminaba en
`up.unit_id IN (SELECT id FROM ancestor_units WHERE unit_type_id = ?)` — sin orden y sin límite. Con
dos Direcciones anidadas habría convocado **a las dos**, en silencio. Restaurarla tal cual sería
restaurar también ese fallo.

**La salida, y por qué no es prohibir el anidamiento:**

1. **La regla se declara «el antepasado de tipo T MÁS CERCANO».** Un `ORDER BY` por profundidad y uno
   solo. Es determinista por construcción y además es lo que la frase quiere decir: *el mío*. Si
   alguien necesita «la Dirección General, no la adjunta», para eso está `unit_exact`.
2. **Prohibir que un tipo cuelgue de sí mismo sería modelar la comodidad del resolutor como si fuera
   una regla de la institución**, y es falso: una Dirección General con direcciones adjuntas existe.
3. **Y el colapso que el dueño temía —«coordinaciones (carrera) hijas de coordinaciones»— se evita
   declarando el dato como lo que la unidad ES, no como se llama quien la dirige.** Una Carrera es una
   Carrera aunque la dirija un Coordinador; la siembra actual ya lo hace bien (los tipos `Carrera` y
   `Coordinación` son distintos). Eso es guía de modelado, no una restricción que la base deba imponer.

### 10.12 · DEUDA anotada · la clase de receta se deduce, no se dice

`pasos_declarados` lleva dos orígenes excluyentes (`edicion_id` = receta de plantilla ·
`task_item_id` = receta de un documento suelto). Es **correcto** —las dos son recetas, y leerlas con
el mismo código es lo que evita los dos lectores que ya costaron ocho tablas— pero **la clase se
averigua mirando cuál de dos columnas no es nula**, y eso se lee mal en todas las consultas que la
tocan.

**Lo que la cerraría**: una columna generada que diga la clase en una palabra. No parte la tabla, no
cambia comportamiento. **Fuera de `P21`**, a propósito: mezclarla haría dos cambios en el mismo
sitio y ninguno medible por separado.

### 10.13 · Cómo está de verdad «el Director de la Escuela» (medido, 2026-10-13)

El dueño: *«sólo existe el tipo escuela y sólo existe el cargo director y la unidad… creo que sólo
podría haber una Dirección de Escuela, ya me perdí»*. Son **cinco** piezas y conviene no juntarlas:

| | Qué es | Cuántas hoy |
|---|---|---|
| `cargos` | el catálogo **genérico**: Coordinador, Docente, Responsable, Director, Prorrector, Asistente, Jefe. **Un cargo no pertenece a ninguna unidad** | 7 |
| `unit_types` | Sistema, Prorrectorado, Dirección, Jefatura, Coordinación, Escuela, Carrera, Tecnología, Sede | 9 |
| `units` | las unidades concretas, cada una con **un** tipo | 14 |
| **`unit_positions`** | **el PUESTO: donde cargo y unidad convergen** — `(unidad, cargo, nº de plaza)` | 26 |
| `position_assignments` | quién ocupa cada puesto hoy | — |

**Así que «Director de Escuela» no es un puesto: son CINCO**, uno por Escuela. Lo que resuelve a una
persona es *(cargo, unidad)*, y la unidad la pone el documento.

Dos unicidades, y sólo una es la que el dueño recordaba:

| Índice | Qué garantiza |
|---|---|
| `uq_unit_cargo_slot (unit_id, cargo_id, slot_no)` | **NO** impide varios puestos del mismo cargo en una unidad — por eso `Docente` tiene 8 plazas en cada Carrera |
| **`uq_unit_head (unit_id, head_flag)`** | **sólo UNA jefatura por unidad**, impuesto por la base |

Y las 12 unidades con puestos tienen **exactamente una jefatura**, con el cargo que corresponde a su
tipo: Carrera→Coordinador · Escuela→Director · Dirección→Director · Jefatura→Jefe ·
Prorrectorado→Prorrector.

⚠️ **Y una corrección: mi ejemplo de «dos Direcciones de Escuela anidadas» mezclaba dos cosas.** Lo
que provoqué fue una unidad de tipo `Dirección` bajo otra de tipo `Dirección` —que en una universidad
sí existe (una Dirección General con adjuntas)—. **Una Escuela dentro de una Escuela no es real**, y
el dueño tiene razón en no reconocerla. Lo que la medición dice es que **el modelo no distingue**: no
impide ninguna de las dos.

### 10.14 · LOS DOS EJES CONVERGEN EN EL PUESTO — la idea del dueño, medida

> *«Existen dos ejes: cargos y tipos de unidad y estos convergen justo en la unidad. ¿Hay manera de
> que eso se pueda aprovechar para resolver nuestro problema en lugar de que sea nuestra desventaja?»*

**Sí, y los datos lo confirman.** La declaración deja de ser un procedimiento («sube hasta el tipo
Escuela y coge al Director») y pasa a nombrar un **puesto tipo**: **`(cargo, tipo de unidad)`** —
*«el Director de Escuela»*, *«el Coordinador de Carrera»*, que es como se dice en la institución.

La resolución es una sola frase: **busca ese puesto empezando por la unidad del documento y subiendo
por su rama.**

| Medición | Resultado |
|---|---|
| ¿El par `(cargo, tipo)` se repite en alguna rama de la institución? | **0 colisiones** |
| ¿El tipo **solo** se repite en alguna rama? | 0 también — pero es más frágil: basta una Escuela dentro de una Escuela |
| ¿Hace falta decir «sube»? | **No.** Subir es la consecuencia de no encontrarlo en casa |
| ¿Puede desbordarse? | **No.** El tipo es parte de la llave: `(Director, Escuela)` no puede resolver en una Coordinación |

**Los casos del dueño con esta regla:**

| Caso | Se declara | Resuelve |
|---|---|---|
| A · IF por carrera | `(Coordinador, Carrera)` | en **la propia unidad** del documento (nivel 0) |
| B · revisión | `(Director, Escuela)` | la Carrera no lo tiene → sube → la Escuela sí |
| B · aprobación | **unidad concreta**: Dirección de Investigación | ⚠️ con el par daría el Director de Docencia, que está antes en la rama. Aquí la unidad **se nombra**, y para eso está `unit_exact` |
| C · aprobación | `(Director, Escuela)` | igual que B |
| D · revisión del informe de una Escuela | `(Coordinador, Coordinación)` | la Escuela no lo tiene → sube → la Coordinación de Aprendizaje y Enseñanza sí |

⚠️ **Y esto NO es el valor viejo con otro nombre, aunque se le parece mucho.** `context_ancestor_type`
ya llevaba `(cargo, unit_type_id)` y ya arrancaba en la propia unidad. Lo que le faltaba era el
significado —se declaraba como «ámbito», no como puesto— y le sobraba un fallo: **devolvía todos los
antepasados que casaran, sin orden ni límite**. El par con nombre arregla lo segundo por construcción
y hace lo primero decible.

⚠️ **Tercera vía abierta por la misma medición: la JEFATURA.** Como `uq_unit_head` ya garantiza una
sola jefatura por unidad, `(jefatura, tipo de unidad)` —*«la jefatura de la Escuela»*— nombra a una
persona **sin depender de cómo se llame el cargo**, y sobrevive a que mañana una Escuela la dirija un
Decano. Pierde precisión si lo que quieres es un cargo que **no** es la jefatura (el Secretario de la
Escuela). Es una decisión, no un detalle.

### 10.15 · OCHO casos reales del dueño, y el hueco se reduce a UNO (2026-10-13)

El dueño pidió mirar modelos de la vida real. El catálogo de referencia son los **Workflow Resource
Patterns** (Russell, van der Aalst, ter Hofstede y Edmond, CAiSE 2005), y de sus ~43 patrones tres
describen cómo se nombra a quien firma: **1 · distribución directa** (se nombra el recurso),
**2 · por rol**, y **10 · distribución organizacional** («según su posición en la organización y su
relación con otros recursos»). Que el 10 exista **aparte** del 2 es el dato: la literatura ya
reconoce que *«un rol»* y *«el superior de alguien»* no se expresan igual.

**Los ocho casos que el dueño ha ido dando, puestos en una tabla, dicen algo más fuerte: TODOS son
`(cargo, unidad)`. Lo único que cambia es de dónde sale la unidad.**

| Caso | Quién firma | Cargo | De qué unidad | ¿Hoy? |
|---|---|---|---|---|
| IIP por docente · firma | el docente | — | — (`task_assignee`) | ✅ |
| IIP por docente · revisa | el coordinador de carrera | Coordinador | **la del documento** | ✅ `context_exact` |
| IIP por docente · aprueba | el director de investigación | Director | **nombrada** (Dir. de Investigación) | ✅ `unit_exact` |
| IIP por carrera · firma | el coordinador de carrera | Coordinador | **la del documento** | ✅ |
| IIP por carrera · revisa | el director de **su** escuela | Director | **la superior** | ❌ |
| IIP por carrera · aprueba | dirección de investigación | Director | **nombrada** | ✅ |
| Titulación · firma | el director de escuela | Director | **la del documento** | ✅ |
| Titulación · revisa | el **responsable de titulación** | Responsable | **nombrada** (Dir. de Docencia) | ✅ |
| Titulación · aprueba | la dirección de docencia | Director | **nombrada** | ✅ |
| IF por carrera · firma | el coordinador de carrera | Coordinador | **la del documento** | ✅ |
| Informe de escuela · revisa | el coordinador de Enseñanza-Aprendizaje | Coordinador | **la superior** | ❌ |
| **«la secretaria de una unidad»** | la secretaria | Secretaria | **la del documento** | ✅ |

**Tres formas de determinar la unidad, y sólo falta una:**

| | Cómo se determina la unidad | Patrón | ¿Existe? |
|---|---|---|---|
| **la del documento** | la que trae el entregable | 2 + contexto | ✅ `context_exact` |
| **una nombrada** | escrita en la declaración | **1 · directa** | ✅ `unit_exact` |
| **la superior** | de la que depende la del documento | **10 · organizacional** | ❌ **el único hueco** |

### 10.16 · Y el hueco es UN ESCALÓN, no un recorrido

⚠️ **Medido sobre los ocho casos: los tres que necesitan jerarquía necesitan EXACTAMENTE UN
ESCALÓN.** Carrera→Escuela, Escuela→Coordinación. **Ninguno pide dos**, y la razón es clara en los
propios ejemplos: cuando el firmante está más arriba, el dueño **lo nombra** («dirección de
investigación», «dirección de docencia») en vez de describir un camino.

Eso disuelve de golpe las tres discusiones que llevábamos:

| Lo que se discutía | Por qué deja de existir |
|---|---|
| ¿subir **por tipo** o **por niveles**? | ni una cosa ni otra: **un escalón**, sin tipo y sin número |
| el colapso de tipos anidados | no hay tipo que buscar: no se busca, **se sigue una arista** |
| «el más cercano» es vago | no hay varios candidatos entre los que elegir el más cercano |

**Y la base ya lo garantiza**: `uq_unit_relations_child_type (child_unit_id, relation_type_id)` hace
que **una unidad tenga como mucho UN padre** por tipo de relación. Con un solo tipo de relación hoy
(`org`), «la unidad superior» es una **función**, no una búsqueda. Sólo dos unidades no tienen padre
—`Raiz del sistema` y `Prorrectorado`—, que es el caso que la autoría debe avisar.

⚠️ **Y los tres patrones se conservan, que es lo que la propuesta anterior rompía.** Colapsar todo en
«la jefatura N escalones arriba» perdía el 1 y el 2 — y los ejemplos del dueño los exigen: el
**responsable de titulación** es un cargo que **no es jefatura**, en una unidad nombrada, y «la
secretaria de una unidad» es un cargo que **no es jefatura**, en la unidad del documento. Por eso el
eje «quién» tiene que seguir siendo el **cargo**, nunca la jefatura.

⚠️ `Responsable` ya está en el catálogo de cargos **con cero puestos**: es exactamente el «cargo
simbólico» que el dueño describe. No hay que inventar nada para él.

### 10.17 · El hueco se reduce a UNO, y el criterio no es la distancia: es si el padre VARÍA

El dueño corrigió uno de los tres pasos que yo daba por rotos: *«el informe de escuela lo revisa el
Coordinador de Enseñanza-Aprendizaje… **este es el coordinador en una unidad, así que se resuelve**»*.
Tiene razón, y los datos lo confirman:

| Tipo | Unidades | ¿Cuántas tienen hijas? | ¿Se puede NOMBRAR la unidad superior? |
|---|---|---|---|
| **Coordinación** | **1** | 1 — es madre de las **5** Escuelas | ✅ **sí**: siempre es la misma, se declara `unit_exact` |
| **Escuela** | **5** | 1 hoy, pero toda Escuela tendrá carreras | ❌ **no**: depende de qué carrera sea el documento |
| Dirección | 2 | 1 | ✅ sí (hoy) |

**Así que el criterio no es «cuántos escalones»: es si la unidad superior VARÍA según el documento.**

- Si **no varía** —hay una sola, como la Coordinación— se **nombra**, y eso ya funciona.
- Si **varía** —hay cinco Escuelas, cada una con sus carreras— hay que **derivarla del documento**, y eso
  es lo único que falta.

De los catorce pasos reales recogidos, **sólo uno** cae ahí: *«el Director de la Escuela a la que la
carrera pertenece»*. Y el dueño pide modelarlo **previendo que el mismo patrón aparezca en otros
sitios**: *«cosa que no pasa en otras unidades pero podría pasar»*.

⚠️ **Y esto deshace mi tabla anterior**: yo contaba tres pasos rotos y eran **uno**. Los otros dos
—«el Coordinador de E-A» y el segundo de `IF por carrera`— se declaran con lo que ya hay.

### 10.18 · Auditoría contra los 11 patrones de creación de la literatura

Fuente: Russell, van der Aalst, ter Hofstede y Edmond, *Workflow Resource Patterns* (CAiSE 2005).
Son los patrones que contestan **«¿a quién le toca esta tarea?»**. Los otros tres grupos (push, pull,
detour) son de operación, no de declaración.

| # | Patrón | Qué dice | Cómo lo cumplimos | Cómo mejorarlo |
|---|---|---|---|---|
| 1 | **Direct Allocation** | nombrar el recurso en diseño | `specific_person` (sólo plantillas personales y runtime) · y `unit_exact`+cargo, que nombra **el puesto** | ✅ ya es mejor que el patrón: nombrar el **puesto** sobrevive a una renuncia; nombrar la persona no |
| 2 | **Role-Based** | limitar a quienes tienen un rol | `cargo_in_scope` | el cargo solo es genérico (`Director` son 7 personas). El par **(cargo, tipo de unidad)** lo convierte en rol real |
| 3 | **Deferred Allocation** | diferir la identidad a runtime | `item_mode = routed` | — |
| 4 | **Authorisation** | qué recursos **pueden** ejecutar | implícito: sólo el resuelto tiene turno | no hay autorización **por paso** independiente de la resolución |
| 5 | **Separation of Duties** | dos tareas del caso a recursos **distintos** | ❌ **NADA LO IMPIDE** | ver abajo |
| 6 | **Case Handling** | todas las tareas al mismo recurso | se obtiene de hecho con `task_assignee` repetido | — |
| 7 | **Retain Familiar** | el mismo que hizo un paso previo | parcial, por el mismo camino | no se puede decir «el que firmó el paso 1» |
| 8 | **Capability-based** | por capacidades del recurso | ❌ `unit_positions.profile` existe y está **vacío en las 40 filas** | no hace falta hoy |
| 9 | **History-based** | por historial de ejecución | ❌ no existe | no hace falta |
| 10 | **Organisational** | por **posición en la organización y relación con otros recursos** | ❌ **el hueco de `P21`** | la unidad superior derivada del documento |
| 11 | **Automatic Execution** | sin recurso humano | N/A | — |

⚠️ **EL PATRÓN QUE ESTAMOS IGNORANDO Y DUELE ES EL 5, SEPARATION OF DUTIES.** Comprobado: **nada
impide que la misma persona resuelva dos pasos del mismo documento**. En un sistema de firmas eso es
el control clásico —*quien prepara no firma*, la incompatibilidad de funciones— y aquí es alcanzable:
basta que alguien ocupe dos puestos, o que dos pasos resuelvan al mismo cargo en la misma unidad.
**No es parte de `P21`, pero es un defecto mayor que `P21`.**

⚠️ Y del grupo **detour**, dos que tampoco están: **Delegation** (ceder un turno sin perder la
responsabilidad) y **Escalation** (redistribuir si nadie responde). Hoy un turno que nadie atiende se
queda quieto para siempre.

### 10.19 · La observación del dueño: la estructura se recorre en DOS direcciones

> *«Para la asignación al parecer debemos ir desde niveles superiores hacia inferiores, mientras que
> para el control de responsabilidades (firmas y tal vez entregas) vamos desde los niveles inferiores
> a superiores.»*

**Es exacto, y describe las dos mitades de este sistema:**

| | Mecanismo | Dirección | Qué produce |
|---|---|---|---|
| **Reparto** | `process_target_rules` | **de arriba hacia abajo** | **N documentos**, uno por unidad alcanzada |
| **Recorrido** | `participantes_declarados` | **de abajo hacia arriba** | **las firmas de UN documento** |

⚠️ **Y la literatura de patrones sólo modela la segunda.** Los 43 patrones contestan *«¿a quién le doy
este ítem de trabajo?»*: dan por hecho que el ítem **ya existe**. No hay un solo patrón para
*«replica esta obligación por la estructura»*, que es lo que hace el reparto. Eso aparece en los
patrones de **control de flujo** (multiple instances) pero **sin dimensión organizativa**.

En gestión la dualidad es vieja —*la autoridad se delega hacia abajo, la responsabilidad rinde hacia
arriba*— y hay trabajo académico sobre jerarquías de rendición de cuentas. **Lo que no se encuentra
dicho es la consecuencia de modelado**: que un sistema documental recorre **el mismo árbol en
sentidos opuestos según la pregunta**, y que por tanto el metamodelo necesita **dos primitivas de
recorrido distintas** — y que confundirlas es lo que ha hecho fracasar cuatro propuestas seguidas en
este mismo frente (meter `unit_type`, que es del reparto, dentro del recorrido).

**Material que este repositorio ya tiene para sostenerlo**: catorce pasos de cuatro tipos de documento
reales, medidos; un organigrama real; y el registro de los cuatro intentos fallidos con su causa.

### 10.20 · El par `(cargo, tipo)` se rompe al retipificar — medido

El dueño señaló que una Carrera **es** una «coordinación de carrera». Provocado: retipificando las dos
Carreras como `Coordinación`, el par `(cargo, tipo)` pasa de **0 colisiones a 4** dentro de la misma
rama — `(Coordinador, Coordinación)` y `(Asistente, Coordinación)` casan con dos unidades.

**El «0 colisiones» no era una propiedad del modelo: era una propiedad de cómo están tipificadas hoy
las unidades, y tipificarlas se edita desde `/admin`.** Por eso el ámbito jerárquico NO se declara
por tipo.

### 10.21 · El eje «DÓNDE», cerrado: cinco ámbitos

Más de quince casos reales del dueño, y **todos** son `cargo` + `ámbito`. El modelo de dos ejes es
correcto; lo que nunca se cerró fue la lista del segundo:

| # | Ámbito | Qué declara | Ejemplos | Estado |
|---|---|---|---|---|
| 1 | sin acotar | nada | todos los docentes · los memos | ✅ |
| 2 | la unidad del documento | nada | «su coordinador» · «la secretaria» | ✅ |
| 3 | una unidad concreta | la unidad | «el Director de Investigación» | ✅ |
| 4 | todas las de un tipo | el tipo | «todos los directores de Escuela» (actas) | ❌ falta la columna |
| 5 | **N niveles arriba** | relación + niveles | «el director de **mi** escuela» | ❌ falta entero |

⚠️ **El ámbito 4 es la opción que la pantalla YA ofrece y la base rechaza.** `P21` nunca fue «una
opción que sobra»: era **una opción sin terminar**. La propuesta inicial —quitarla— era el error de
partida.

⚠️ **Y el ámbito 5 NO lleva cargo** (corrección del dueño, 2026-10-13): *«sólo necesito ver quién es
mi jefe o el jefe de mi jefe»*. Es el ejemplo canónico del patrón 10 —*«the **Manager** of the
resource that undertook…»*— y `uq_unit_head` ya garantiza **una jefatura por unidad**. Medido: las 5
Escuelas tienen Director, las 2 Carreras Coordinador, cada tipo su jefatura. Lo que esto cierra, y
queda dicho: «la **secretaria** de mi Escuela» no sería declarable. No hay ningún caso que lo pida.

### 10.22 · El tipo de relación es OBLIGATORIO, no opcional

`uq_unit_relations_child_type (child_unit_id, relation_type_id)` ⇒ **una unidad tiene un padre POR
CADA tipo de relación**. Hoy hay uno (`org`) y por eso «subir» es único **por casualidad**. En cuanto
exista `academia`, `investigacion` o `areas_nacionales` —el dueño avisa de que vendrán—, subir sin
decir por dónde **deja de tener respuesta**. El paso viejo ya llevaba `relation_type_id`, con cero
filas, porque nadie lo autoraba.

⚠️ Y `relation_unit_types.is_inheritance_allowed` **no lo lee nadie**: lo escribe la siembra y ahí
muere. Con más relaciones a la vista, hay que decidir si significa algo.

### 10.23 · EL ORGANIGRAMA NO TIENE HISTORIA — y eso es más grande que `P21`

El dueño propone que un cambio del organigrama **genere una versión nueva de la configuración**, en
vez de parchearlo con una aserción. Es coherente con la decisión 21 (`P18`): *si el reparto cambia,
es otra versión de la norma*. Y pregunta si hay soporte de historial. **Medido: casi no.**

| Tabla | ¿Historia? |
|---|---|
| `position_assignments` | ✅ **sí**: `start_date`, `end_date`, `is_current` — quién ocupó un puesto y cuándo |
| `unit_relations` | ❌ **no**: sólo `created_at`/`updated_at`. **De quién depende una unidad no tiene historia** |
| `unit_positions` | ❌ no: `is_active`, sin fechas |
| `units` | ❌ no: `is_active`, sin fechas |

**Consecuencia, y no es menor para un sistema de firmas:** se sabe *quién* ocupaba un puesto en una
fecha, pero **no se puede reconstruir la forma del organigrama de esa fecha**. Si una Carrera cambia
de Escuela, los documentos ya firmados dejan de poder explicarse: *«¿por qué firmó éste?»* ya no
tiene respuesta reproducible.

**Esto no bloquea `P21`** —los cinco ámbitos funcionan igual— pero sin historia **la propuesta de
versionar al cambiar el organigrama no se puede implementar**: ni se detecta el cambio, ni se
reconstruye el pasado. Queda como **frente propio**, y es mayor que éste.

---

## 11 · `P21` · El plan de implementación, fichero por fichero (2026-10-13)

Esto es **lo que se toca y por qué**, escrito antes de tocar nada para que el dueño lo revise. No
hay código escrito todavía.

### 11.0 · El eje DÓNDE y el eje QUIÉN, después de la decisión 24

El análisis cerró el DÓNDE en **cinco lugares** (§10.21). Al escribir el plan apareció que el quinto
**no es del mismo eje**: los otros cuatro dicen *dónde se busca un cargo*, y el quinto no lleva cargo.
El dueño eligió la opción **A** —un resolutor propio— el 2026-10-13. Así queda el vocabulario:

**Eje QUIÉN** (`participantes_declarados.resolver_type`) · de **3 valores a 4**:

| Valor | Qué dice | Estado |
|---|---|---|
| `task_assignee` | quien debe el entregable | ✅ |
| `specific_person` | una persona nombrada (sólo plantilla personal) | ✅ |
| `cargo_in_scope` | un cargo, en un ámbito | ✅ |
| **`ancestor_unit_head`** | **la jefatura de la unidad N niveles arriba** | ❌ **nuevo** |

**Eje DÓNDE** (`participantes_declarados.unit_scope_type`) · de **3 valores a 4**, y **todos llevan cargo**:

| # | Ámbito | Qué declara | Estado |
|---|---|---|---|
| 1 | sin acotar | — | ✅ `all_units` |
| 2 | la unidad del documento | — | ✅ `context_exact` |
| 3 | una unidad concreta | la unidad | ✅ `unit_exact` |
| 4 | todas las de un tipo | el tipo | ❌ **falta `unit_type_id`** |

⚠️ **Lo que la decisión 24 gana, y conviene verlo porque no era obvio al elegir:** el eje DÓNDE queda
**homogéneo**. Antes de elegir, los cinco valores de la columna se dividían en «cuatro que acompañan a
un cargo» y «uno que no», así que la columna `cargo_id` habría tenido que ser obligatoria para cuatro
valores y prohibida para el quinto — la clase de restricción que luego nadie entiende. Con el quinto
en el otro eje, **cada eje dice una sola cosa**.

⚠️ **Y lo que cuesta:** cuatro resolutores donde el repositorio bajó de nueve a tres a propósito
(frente 24). **Medido antes de aceptarlo: 13 puntos de decisión crecen una rama** —9 en el backend y 4
en el formulario—, enumerados en §11.6 y §11.7. No es una estimación: son `switch` y cadenas de `if`
contados con `grep`.

### 11.1 · EL MODELO: un valor en cada eje, y tres columnas

`plantillas.participantes_declarados` tiene **10 columnas** y pasa a **13**.

| Columna | Tipo | Para qué | Quién la usa |
|---|---|---|---|
| `unit_type_id` | `INT NULL` → `unit_types` | el tipo de unidad | ámbito **4** de `cargo_in_scope` |
| `relation_type_id` | `INT NULL` → `relation_unit_types` | por qué relación se sube | `ancestor_unit_head` |
| `niveles` | `SMALLINT NULL` | cuántos escalones | `ancestor_unit_head` |

⚠️ **`ancestor_unit_head` NO toca `unit_scope_type`.** La columna existe para decir dónde se busca un
cargo y este resolutor no busca cargo: su unidad de partida es siempre la del documento y su destino
lo dicen `relation_type_id` + `niveles`. Dejar ahí un valor de relleno sería repetir el defecto que
el dueño señaló en §11.2(b).

### 11.2 · El ámbito INERTE — la pregunta del dueño, contestada

> *«el escritor pone `unit_exact` con la unidad vacía en todo paso de Responsable del entregable, a
> propósito. ¿Acaso es un defecto?»*

**Sí, es un defecto. Pequeño, conocido y escrito en el código** —el propio escritor lo llama
«limpieza posterior»— **pero defecto.** Y no está donde parece.

**Lo que pasa, en llano:** la columna `unit_scope_type` es **obligatoria** y sólo significa algo para
**uno** de los resolutores. Para los otros dos hay que poner algo de todas formas, así que el escritor
pone el valor que ponían las tablas viejas: `unit_exact` en entrega, `context_exact` en firma. **Dos
valores distintos para la misma nada**, y por un motivo que ya caducó: reproducir el defecto de dos
tablas que el frente 24 borró.

**Y se ve en los datos.** Las dos únicas filas de la pila B, las dos del mismo resolutor:

| `resolver_type` | `unit_scope_type` | unidad | cargo |
|---|---|:--:|:--:|
| `specific_person` | `context_exact` | — | — |
| `specific_person` | `unit_exact` | — | — |

Misma clase de participante, **dos ámbitos distintos, y las dos resuelven idéntico**. Eso es la
definición de una columna que no significa nada ahí.

**El daño real es que impide una garantía.** Lo natural sería un `CHECK` como el de `lineas`: cada
ámbito con su columna y ninguna otra. Pero mientras un paso de `task_assignee` lleve `unit_exact` sin
unidad, **ese `CHECK` rechazaría todo paso de entrega del repositorio**. O sea: el valor de relleno
**compra la retrocompatibilidad con dos tablas que ya no existen y paga con la restricción que
protegería al ámbito 3.**

**Lo que lo cierra, y es una línea de esquema:** `unit_scope_type` pasa a **`NULL`** y se exige
—`NOT NULL`— sólo cuando el resolutor es `cargo_in_scope`. Entonces «no aplica» se dice con `NULL`,
que es lo que `NULL` significa, y el `CHECK` completo se puede imponer sin excepciones.

Entra como **paso (e) de `P21`**, al final y no al principio, por un motivo: mueve las filas
existentes y los dos escritores, y es el único paso del plan que **no** hace falta para los dos
lugares nuevos. Si rompe algo, rompe solo.

### 11.3 · LAS RESTRICCIONES

```
-- 1 · coherencia del ambito, donde el ambito significa algo
CONSTRAINT ck_participantes_ambito CHECK (
  resolver_type <> 'cargo_in_scope'
  OR (cargo_id IS NOT NULL AND (
        (unit_scope_type = 'all_units'     AND unit_id IS NULL     AND unit_type_id IS NULL)
     OR (unit_scope_type = 'context_exact' AND unit_id IS NULL     AND unit_type_id IS NULL)
     OR (unit_scope_type = 'unit_exact'    AND unit_id IS NOT NULL AND unit_type_id IS NULL)
     OR (unit_scope_type = 'unit_type'     AND unit_id IS NULL     AND unit_type_id IS NOT NULL)
  ))
),
-- 2 · el tipo de unidad no aparece en ningun otro sitio
CONSTRAINT ck_participantes_tipo_solo_su_ambito CHECK (
  unit_type_id IS NULL OR (resolver_type = 'cargo_in_scope' AND unit_scope_type = 'unit_type')
),
-- 3 · la subida va completa, y SOLO en su resolutor
CONSTRAINT ck_participantes_subida CHECK (
  CASE WHEN resolver_type = 'ancestor_unit_head'
       THEN relation_type_id IS NOT NULL AND niveles IS NOT NULL
            AND cargo_id IS NULL AND unit_id IS NULL AND unit_type_id IS NULL
       ELSE relation_type_id IS NULL AND niveles IS NULL
  END
),
-- 4 · el techo de la subida
CONSTRAINT ck_participantes_niveles CHECK (niveles IS NULL OR niveles BETWEEN 1 AND 10)
```

⚠️ **El techo de `niveles` no es decorativo, y es la ventaja de «N niveles» sobre «sube hasta
encontrar».** `unit_relations` es uno de los seis grafos **sin protección de ciclos** del frente 26.
Con un nivel exacto un ciclo no cuelga la consulta: sube N pasos y para. Con «sube hasta encontrar el
cargo», sí.

⚠️ **Y la primera restricción exige `cargo_id`, donde hoy no se exige.** Un participante
`cargo_in_scope` **sin cargo** es legal en la base y el resolutor devuelve lista vacía: nadie firma, y
en silencio. Pasa a rechazo. Es un arreglo que viene de regalo, y por eso se declara en vez de dejarlo
pasar.

### 11.4 · LA CONSULTA DE `ancestor_unit_head`

```sql
WITH RECURSIVE arriba AS (
  SELECT ur.parent_unit_id AS unit_id, 1 AS nivel
    FROM unit_relations ur
   WHERE ur.child_unit_id = ? AND ur.relation_type_id = ?
  UNION ALL
  SELECT ur.parent_unit_id, a.nivel + 1
    FROM arriba a
   INNER JOIN unit_relations ur
      ON ur.child_unit_id = a.unit_id AND ur.relation_type_id = ?
   WHERE a.nivel < ?
)
SELECT DISTINCT pa.person_id
  FROM arriba a
 INNER JOIN unit_positions up
    ON up.unit_id = a.unit_id AND up.is_unit_head = 1 AND up.is_active = 1
 INNER JOIN position_assignments pa
    ON pa.position_id = up.id AND pa.is_current = 1
 WHERE a.nivel = ? AND pa.person_id IS NOT NULL
 ORDER BY pa.person_id ASC
```

Tres cosas la hacen determinista, y cada una se apoya en algo ya medido:

| | Qué garantiza | Quién lo garantiza |
|---|---|---|
| **un padre por nivel** | la CTE no se bifurca | `uq_unit_relations_child_type (child_unit_id, relation_type_id)` |
| **una jefatura por unidad** | no hay que elegir entre varias personas | `uq_unit_head (unit_id, head_flag)` |
| **`nivel = ?`, no `<=`** | «mi jefe» es **uno**, no la cadena | la corrección del dueño |

La unidad de partida es `context.scope_unit_id`, que **ya viaja en el contexto**
(`getDocumentVersionFillContext`: `COALESCE(ti.target_unit_id, up_item.unit_id, t.scope_unit_id)`).
**No hace falta traer ni un dato nuevo**, y eso lo hace más barato que el `unit_subtree` que `P19`
retiró: aquél traía el organigrama entero en dos consultas por petición.

### 11.5 · FICHERO POR FICHERO · el esquema

| Fichero | Qué se toca |
|---|---|
| `backend/database/postgres_schema.sql` | las **3 columnas**, sus 2 claves ajenas, el `CHECK` de `resolver_type` de 3 valores a 4, el de `unit_scope_type` de 3 a 4, las **4 restricciones** de §11.3, y un índice `(unit_scope_type, unit_type_id)` |
| `backend/database/postgres_schema.test.js` **línea 302** | `assert.doesNotMatch(sinProsa, /unit_subtree\|unit_type_id/)` **se cae**: afirma que la columna no existe y va a existir. Se sustituye por su contraria y por una que exija los dos vocabularios y las 4 restricciones |
| `scripts/docs/dominios.json` | **no se toca**: no hay tabla nueva |

### 11.6 · FICHERO POR FICHERO · el backend

**Los 9 puntos de decisión del backend**, que son el coste de la decisión 24:

| Fichero · línea | Qué es | Qué se le añade |
|---|---|---|
| `generation/assignees.js` **83** | **el resolutor**, 3 `case` | el `case` nuevo, con la CTE de §11.4 |
| `templates/workflows.js` **145** | `buildStepResolver` | emitir `relation_type_id` + `niveles` |
| `templates/workflows.js` **555 · 563** | `checkResolverRefs` | que el tipo de relación exista y `niveles` esté en rango |
| `templates/workflows.js` **590 · 656** | validación de pasos | el resolutor nuevo es legal en plantilla institucional |
| `templates/flowRows.js` **109** | **la inversa**: lee la receta para reabrir el editor | emitir las dos columnas |
| `identidad/.../user_controler.primitives.js` **169** | **el rótulo que la persona VE** | el `case` nuevo |
| `plantillas/datos/recetaDelRecorrido.js` **27** | `RESOLUTORES`, el vocabulario del escritor | el cuarto valor, y leer las dos columnas en **las dos convenciones de nombre** |

Y los que cambian sin crecer una rama:

| Fichero | Qué se toca |
|---|---|
| `generation/primitives.js` | `resolveScopeForStep` devuelve `unitTypeId`. ⚠️ **Y hay que borrar un comentario que deja de ser verdad**: las líneas 15-19 explican por qué ya no lo devuelve |
| `generation/queries.js` **184** | **no se toca**: el contexto ya trae `scope_unit_id`, que es todo lo que necesita la subida |
| `config/sqlTables.js` **1234 y 1240** | la fachada de `/admin`: los dos desplegables, de 3 opciones a 4 |
| `templates/workflows.js` **47-48 · 61-88** | los `Set` del vocabulario web: entra el resolutor, y **sale `unit_subtree`**, que `P19` retiró y aquí sobrevive |
| `templates/workflows.js` **149-156 · 532** | las dos ramas de `unit_subtree`, fuera |
| `services/admin/crud/validation.js` **111-160** | ⚠️ **NO SE TOCA**: es `process_target_rules`, el **reparto**. Mismo nombre de columna, otra tabla |

⚠️ **`user_controler.primitives.js` no estaba en la primera versión de este plan, y es el que más se
nota.** `buildFillStepDisplayLabel` es el rótulo que la persona lee en la pantalla de un paso. Si se
añade un resolutor y no se toca, el paso aparece como **«Responsable no resuelto»** — nada falla, nada
avisa, y el usuario ve un error que no existe. Y al abrirlo aparece otra cosa: **de sus siete ramas,
tres son valores RETIRADOS** (`document_owner`, `position`, `manual_pick`). Son rótulos de un
vocabulario que la base ya rechaza.

⚠️ **`flowRows.js` es el otro que se olvida.** Es lo que vuelve a pintar lo guardado. Si no emite las
columnas nuevas, el usuario declara «el jefe de mi escuela», guarda, reabre el editor y ve el valor
por defecto. **La declaración se pierde en silencio.**

⚠️ **`webFillUnitScopeTypesForScope` está exportada, probada y no la llama nadie** (§10). O se engancha
a la validación del endpoint —que es lo que su nombre promete— o se borra. **Dejarla no vale**: una
lista de valores permitidos que nadie consulta es una puerta que no cierra.

### 11.7 · FICHERO POR FICHERO · el frontend

**Los 4 puntos de decisión**, todos en `AdminDraftArtifactModal.vue`:

| Línea | Qué es |
|---|---|
| **931** | el rótulo del resolutor |
| **972-973** | el traductor del valor de la base al del formulario |
| **977 · 1211** | los dos manejadores del desplegable «Quién» (entrega y firma) |

Y el resto:

| Qué | Dónde |
|---|---|
| El desplegable «Quién», de 3 opciones a 4 | **líneas 328-332 y 480-484** |
| Las dos `<option value="unit_type">` **dejan de mentir** | **343 y 485** |
| Dos campos nuevos —relación y niveles— cuando el resolutor es la subida | junto a los bloques de **346-370 y 488-512** |
| Al cambiar de resolutor, **limpiar** las columnas que el nuevo no usa | **998-1016 y 1223**. Si no se limpian, el `CHECK` de §11.3 rechaza la fila, y el error llega como violación de restricción, no como mensaje |
| El selector de cargo y el de ámbito **se ocultan** en la subida | es el único resolutor que oculta los dos |
| Rótulos del panel y de la tabla | `AdminTableManagerConfig.js` · `AdminPresentationService.js` (medir con `grep` antes de tocar) |

⚠️ **Hay un campo que se llama casi igual que el ámbito 4 y NO es él.** El formulario ya tiene
`filter_unit_type_id` —«Tipo (filtro)», líneas 348-353— que sirve para **acortar el desplegable de
unidades** cuando eliges el ámbito 3. **No se guarda en ninguna columna.** Si al implementar el
ámbito 4 alguien lo reutiliza creyendo que es el mismo, un filtro de pantalla se convierte en
declaración guardada. Son dos cosas y el nombre casi coincide.

### 11.8 · FICHERO POR FICHERO · la documentación publicada

| Fichero | Qué se toca |
|---|---|
| `docs/src/content/docs/modelo/flujo-de-entrega.md` **77-93** | enumera los tres ámbitos y dice que `unit_type` cayó «porque ninguna pantalla lo producía». Vuelve, y el párrafo tiene que contar **por qué volvió** |
| `docs/src/content/docs/modelo/vocabularios-de-estado.md` **24** | la fila del vocabulario: los **dos** ejes crecen |
| `docs/src/content/docs/modelo/flujo-de-firma.md` | su `erDiagram` dibuja `participantes_declarados`: o las tres columnas, o `%% parcial` con su motivo, o `check-diagramas-coherentes.mjs` lo marca |
| `docs/02-dominio-datos/` · `docs/public/diagramas/` | **GENERADOS**: `bash scripts/docs/gen-dbml.sh` |
| `referencia/campos-proceso-documento.md` · `modelo/mapa-con-campos.md` | **GENERADOS**: `gen-campos.sh` **después** de aplicar el esquema, nunca antes |

### 11.9 · EL ORDEN, y lo que NO entra

Cinco pasos, y cada uno deja el repositorio en verde:

| Paso | Qué hace | Por qué ahí |
|---|---|---|
| **a** | **La limpieza**: fuera `unit_subtree` de los dos `Set`, sus dos ramas, y la prueba de `workflows.test.js` **línea 113** que afirma que tiene productor | es deuda de `P19`, **no depende de nada**, y deja el vocabulario diciendo la verdad antes de ampliarlo |
| **b** | **El ámbito 4** (`unit_type`): la columna, el `CHECK`, el filtro de una línea, la pantalla | cierra el **400** medido: es la opción que la pantalla ya ofrece y la base rechaza |
| **c** | **El resolutor `ancestor_unit_head`**: dos columnas, la CTE, los 13 puntos de decisión, dos campos de formulario | es lo nuevo de verdad, y lo que contesta el patrón 10 de la literatura |
| **d** | **`webFillUnitScopeTypesForScope`**: engancharla o borrarla | con el vocabulario correcto la decisión es trivial; antes no |
| **e** | **El ámbito inerte** (§11.2): `unit_scope_type` nullable, exigida sólo en `cargo_in_scope`, y el `CHECK` completo sin excepciones | mueve filas y los dos escritores, y **no hace falta** para a-d. Si rompe algo, rompe solo |

**Lo que NO entra, dicho a propósito:**

| | Por qué queda fuera |
|---|---|
| **La historia del organigrama** | §10.23 y §12: `unit_relations` no la tiene. **Frente propio** |
| **La separación de funciones** | patrón 5 de la literatura, **ausente**. **Frente propio**, y más grave que `P21` |
| **`ancestor_unit_head` en `routed`** | el constructor de runtime emite dos ámbitos; ampliarlo pide una pantalla que hoy no existe. Entra en **autoría de plantilla**, que es donde están los casos del dueño |
| **«La secretaria de mi Escuela»** | la subida coge **la jefatura**. No hay caso que pida otra cosa |
| **Los tres rótulos muertos** de `buildFillStepDisplayLabel` | son del defecto 1.19 y tienen su plan de cierre; tocarlos aquí mezclaría dos cosas |

### 11.10 · LO QUE HAY QUE VERIFICAR, y dónde

| | Qué | Dónde |
|---|---|---|
| **Puertas** | `check:imports`, `check:sql-comments`, `check:sql-aliases`, `check:instancias`, `check:rutas` · `lint` del frontend · las 5 de documentación | dentro de la pila |
| **Pruebas** | unitarios de backend y frontend · `test:char:run` (resetea la base, y es la corrida que vale) | dentro de la pila |
| **Navegador** | `https://localhost:8543/admin/procesos/procesos/process_definition_versions` → Versionar → Crear configuración → Plantillas → el modal del borrador, el recorrido, en **entrega** y en **firmas** · `admin@institucion.edu.ec` / `Demo1234!` | la ruta más profunda a la que el router llega solo; el modal no es un segmento |
| **Provocado** | el **400** de §10 tiene que desaparecer: declarar `unit_type` y que guarde. Y los rechazos de las 4 restricciones, uno por una | API y psql |

⚠️ **Lo que NO se podrá verificar en el navegador, y hay que decirlo al entregar:** la subida sólo se
ve resolver con un documento **real** cuyo contexto tenga unidad, así que comprobar que «el director
de mi escuela» cae en la persona correcta es de **generación**, no de pantalla. Se hace con una
corrida de `test:char:run` y una consulta a `turnos`, no mirando el formulario.

### 11.11 · Lo que costó el paso (a), y lo que el censo destapó (2026-10-14)

La limpieza era «quitar un valor de dos listas». Resultó ser **62 ocurrencias en 28 ficheros**, y lo
que importa es **cuántas había que tocar: siete.** Las otras 55 son lápidas correctas —prosa que
explica que el valor murió— y ésas **se quedan**, porque son lo que impide que vuelva por inercia.

| Fichero | Qué era | Qué se hizo |
|---|---|---|
| `templates/workflows.js` **58** | el comentario decía que `unit_subtree` «se queda porque tiene otro productor vivo» | **era falso desde `P19`**; se sustituye por el porqué de su retirada |
| `templates/workflows.js` **63 · 85** | los **dos** catálogos de ámbitos | el valor fuera de los dos |
| `templates/workflows.js` **152** | `buildStepResolver`, rama compartida con `unit_exact` | se queda con uno; fijaban la misma columna |
| `templates/workflows.js` **532** | `checkCargoScope`, rama compartida | igual |
| `templates/workflows.test.js` **105** | **la prueba que lo AFIRMABA** | sustituida por su contraria |
| `organizacion/services/orgStructure.js` **107** | «(unit_exact/unit_subtree por unit_id)» | caducado: el valor salió del `CHECK` de la regla |
| `processes/processDefinitionVersion.js` **480** | «con `P10`, el refinamiento `unit_subtree`» | caducado, **y peligroso**: dice que `P10` lo traerá de vuelta |

**Tres cosas que esto deja dichas:**

⚠️ **Un valor de más en una lista de permitidos no rompe nada, y por eso duró cuatro semanas.** No
hay puerta que pueda verlo: no es un import roto, ni un alias sin tabla, ni una ruta que no resuelve.
Lo único que hace es **dejar pasar una autoría que la base rechaza después** — y entonces el error
llega como violación de `CHECK` en vez de como mensaje. Es el mismo hueco que `P21` viene a cerrar
por el otro lado.

⚠️ **Una prueba que afirma lo contrario de lo que pasa es peor que no tenerla.** No es un hueco de
cobertura: al leerla se da por medido lo que no lo está. La de la línea 105 decía que `unit_subtree`
«se queda porque tiene productor», con su comentario explicándolo, **y pasaba en verde**. Ahora
afirma que **no** está, que es lo que la base impone.

⚠️ **El comentario de `processDefinitionVersion.js` era el más caro de los siete**, aunque no ejecuta
nada: decía que `P10` traería el refinamiento `unit_subtree` dentro del alcance de la línea. Quien
abriera `P10` leyendo eso **reintroduciría las dos CTE recursivas sin protección de ciclos** que
`P19` acababa de retirar. Un puntero a futuro que apunta a algo retirado no es prosa caducada: es una
instrucción equivocada esperando a que alguien la siga.

**Lo que NO se tocó, a propósito:** las 55 lápidas de `postgres_schema.sql`, `UserMenuService.js`,
`generation/queries.js`, `org/taskAssignment.js`, `UserWorkspaceRepository.js`,
`user_controler.primitives.js`, los tres tests que comprueban que el valor **se rechaza**, las dos
páginas del sitio y su excepción en `doc-modelo-excepciones.json`, que sigue atada a las dos páginas
donde la mención es correcta.

### 11.12 · El paso (b), hecho — y el (d) ya lo estaba (2026-11-30)

**El ámbito 4 (`unit_type`) tiene columna.** `participantes_declarados` gana `unit_type_id` y dos
restricciones de §11.3: `ck_participantes_ambito` y `ck_participantes_tipo_solo_su_ambito`. Las otras
dos son del resolutor de la subida y entran con el paso (c).

| | Antes | Ahora |
|---|---|---|
| Guardar «En un tipo de unidad…» desde el editor | **400**: el escritor lo rechazaba por vocabulario | 200, y al reabrir vuelve el tipo elegido |
| «Por cargo» sin cargo | se guardaba y no convocaba a nadie | la base lo rechaza |
| `unit_exact` sin unidad, por cargo | se guardaba | la base lo rechaza |

**El frontend no se tocó.** El formulario ya ofrecía la opción, pedía el tipo, lo limpiaba al cambiar
de ubicación y lo enviaba: lo único que faltaba era dónde guardarlo. Los 4 puntos de §11.7 son del
paso (c).

**El paso (d) ya estaba hecho.** `webFillUnitScopeTypesForScope` tiene hoy dos llamadores
—`collectFillStepIssues` y `collectSignatureStepIssues`—: se enganchó a la validación en algún
commit posterior a este plan. No queda nada que decidir.

**No se creó el índice `(unit_scope_type, unit_type_id)` de §11.5.** Ninguna consulta filtra
participantes por tipo: el resolutor filtra `units`, que ya tiene `idx_units_unit_type`.

**Lo que hay que saber del ámbito, medido en la fixture:** el cargo `DOCENTE` resuelve a 7 personas
en la unidad 8 y a **15 en las dos Carreras** por tipo. Es lo que el ámbito promete —«todos los de
ese tipo»—, y en un paso de firma significa que firman los quince.

### 13.13 · `P22` · Lo que costó quitar la copia (2026-10-14)

**27 consultas**, y el reparto del coste fue mejor de lo estimado: **12 ya unían `lineas`** —así que
sólo cambia el prefijo— y **15** pagan un `JOIN` nuevo, cuatro de ellas correlacionadas de conteo,
que es donde más se nota al leerlas.

**Y la cascada de borrado hubo que mudarla.** No estaba en el análisis y salió provocándolo:

```
DELETE processes           -> borraba sus configuraciones    (via process_id, ON DELETE CASCADE)
DELETE lineas (con config) -> ERROR: violates foreign key    (linea_id NO tenia cascada)
```

Sin mover `ON DELETE CASCADE` a `fk_process_definition_versions_linea`, **borrar un proceso habría
dejado de funcionar**: el camino pasa a ser proceso → línea → configuración. Y es más correcto que lo
de antes: la norma cuelga de la obligación, así que la cascada va por la relación real en vez de por
un atajo.

**Cinco roturas, y las cinco sólo las vio `test:char:run`:**

| | Qué era | Cómo se manifestó |
|---|---|---|
| **3** | consultas que nombraban `process_id` **sin cualificar** | `column "process_id" does not exist` |
| **1** | un `JOIN lineas lin` **duplicado** —el fichero ya tenía uno dentro de una subconsulta— | `table name "lin" specified more than once` |
| **1** | un `ON` que nombraba `lin` **antes** de unir `lineas` | `missing FROM-clause entry for table "lin"` |

⚠️ **LA ÚLTIMA ES LA LECCIÓN DE VERDAD, y no es un descuido de tecleo.** La consulta del menú
enganchaba el proceso en el `ON` del `JOIN` a la configuración: `ON pdv.process_id = p.id`. Al pasar
a `lin.process_id`, ese `ON` quedó nombrando una tabla que se unía **tres líneas más abajo** —y un
`ON` no puede—. **Quitar una columna derivada puede obligar a reordenar los `JOIN`**, porque el
enganche deja de estar en la tabla que ya estaba y pasa a la de al lado. Lo dice PostgreSQL en
tiempo de llamada, en una sola consulta, y con el menú del usuario devolviendo 500.

⚠️ **Y el barrido por prefijo de alias volvió a dejarse consultas**, igual que en `P10`: tres
nombraban la columna sin cualificar. El barrido que sí las encuentra es por **plantilla que nombra la
tabla**, mirándola entera — incluido lo que va **después** del primer `${…}`, que es justo donde
`check:sql-aliases` deja de mirar por diseño.

⚠️ **Cuarta vez en el día con el backtick dentro de un comentario `--`.** Esta vez dejó el backend
**sin arrancar** (`SyntaxError: missing ) after argument list`) y la corrida de char murió en el
arranque con un mensaje que no se parece al problema: *«El stack no estuvo listo en 120000ms»*. La
puerta lo caza en un segundo; lo que falla es correrla **después** de cada edición de SQL y no al
final de la tanda.

### 13.14 · LO QUE SÓLO VIO EL NAVEGADOR (2026-10-14)

Las puertas, 887 unitarios de backend, 495 de frontend y 320 de caracterización pasaron en verde
**con tres defectos visibles dentro**. Los tres se encontraron abriendo la pantalla, y los tres son
de la misma familia: **código que seguía preguntando por una columna que ya no está.**

| # | Qué se veía | Qué era |
|---|---|---|
| **1** | la columna **«Proceso»** del panel de reglas, vacía en todas las filas | el listado de configuraciones ya no devolvía el proceso, y el frontend lo leía de ahí |
| **2** | cinco columnas —Alcance, Unidad, Tipo de unidad, Cargo, Puesto— **pintando un guion** | `definitionRulesTableFields` seguía declarándolas |
| **3** | *«Completa los datos requeridos»* **sin que faltara ninguno**, y el botón de guardar muerto | `canSubmitDefinitionRule` miraba el ámbito; sin ámbito, ninguna rama casaba y caía en `return false` |

⚠️ **EL TERCERO NO ERA COSMÉTICO: era una ROTURA FUNCIONAL.** Desde el panel **no se podía crear una
regla** salvo eligiendo «puesto exacto». Y ningún test lo cubría: los unitarios del frontend no
montan ese componente con su formulario, y char no pasa por la pantalla. La única forma de verlo era
abrirla.

**El primero se arregló exponiendo el proceso como campo DERIVADO** en el listado de
configuraciones (`lin_pdv.process_id AS process_id`), con el mismo nombre que tenía. Y eso es
exactamente lo que cambia: antes era un dato escrito que podía contradecir a la línea; ahora es la
línea, leída. No hay dos verdades que sincronizar — que era el motivo de `P22`.

**Lo que esto deja dicho:** quitar una columna no termina cuando el backend compila y los goldens se
mueven. **Termina cuando alguien abre la pantalla.** Es la regla de salida nº 2 del `CLAUDE.md`, y
aquí habría bastado con no abrirla para entregar un panel con un botón que no funciona.

### 13.15 · LAS PESTAÑAS PRESENTABAN EL HIJO ANTES QUE EL PADRE (2026-10-14)

Lo vio el dueño abriendo `/admin`: en el grupo **Procesos**, «Configuración de procesos» salía
**antes** que «Líneas de proceso».

No es gusto. Las pestañas se pintan en el orden en que las tablas están declaradas en
`backend/config/sqlTables.js` —`AdminView.vue` sólo las agrupa por `category`, no las ordena—, así
que **esa lista ES la lectura que hace la persona**. Y el orden que había era el de la *escritura*:
la configuración existe desde el principio y la línea nació en este frente.

| | Antes | Ahora |
|---|---|---|
| 1 | Procesos | Procesos |
| 2 | **Configuración de procesos** | **Líneas de proceso** |
| 3 | **Líneas de proceso** | **Configuración de procesos** |
| 4 | Reglas de alcance | Reglas de alcance |
| 5 | Periodos del proceso | Periodos del proceso |

Desde `P22` la configuración **cuelga** de la línea: `linea_id` es `NOT NULL` y la cascada vive ahí.
Con el orden viejo, la pestaña enseñaba el hijo antes que el padre, y quien quisiera entender el
modelo leyendo la pantalla lo leía al revés. El orden nuevo **es la cadena**:

    processes -> lineas -> process_definition_versions -> process_target_rules -> periodos
     que se hace  quien lo debe,   como se hace,            el reparto EXTRA      cuando toca
                    y donde       en esta version

**La lección que queda escrita en el fichero**, para que nadie lo reordene por el alfabeto: cuando el
orden de una lista de configuración es lo que la persona lee, **el orden es diseño** y lleva su
motivo al lado.

#### La «Proceso» que SIGUE viéndose, y por qué no es un residuo

La misma mirada trajo la pregunta *«¿no habíamos quitado el proceso de `process_definition_versions`?»*.
Sí: la **columna** no existe. Lo que se ve en el panel de **Reglas de alcance** es el campo derivado
de §13.14, calculado atravesando la línea. **Lo que se quitó fue la copia, no el dato.**

Queda anotado que ese panel enseña **Proceso** y **Configuración** y **no la línea** —que es hoy el
eslabón que reparte—, y que con el nombre generado las dos columnas dicen la misma cadena. No se
toca aquí: va con `P6`/`P15`, que es donde se revisa el vocabulario de las dos pantallas juntas.

---

## 12 · Los dos frentes que salen de aquí, y por qué no son `P21`

Los dos se encontraron midiendo para `P21` y **ninguno es del mismo asunto**. Quedan escritos aquí
para que no se pierdan, no para hacerlos en este frente.

### 12.1 · La historia del organigrama

**La propuesta es del dueño** (2026-10-13): *«si el organigrama cambia, entonces la edición del
proceso cambia y por lo tanto debe ser una nueva»*. Es la decisión 21 de `P18` —*si la norma cambia,
es otra versión*— aplicada un nivel más abajo, y es coherente.

**Lo que lo bloquea, medido:**

| Tabla | ¿Guarda historia? |
|---|---|
| `position_assignments` | ✅ `start_date`, `end_date`, `is_current` |
| `unit_relations` | ❌ sólo `created_at` / `updated_at` |
| `unit_positions` | ❌ |
| `units` | ❌ |

**Se sabe quién ocupaba un puesto en una fecha. No se sabe qué forma tenía el organigrama en esa
fecha.** Sin eso no se puede detectar el cambio ni reconstruir el pasado, así que la propuesta del
dueño **no se puede implementar hoy**.

**Por qué importa más allá de `P21`:** si una Carrera cambia de Escuela, los documentos **ya
firmados** dejan de poder explicarse. La pregunta *«¿por qué firmó éste?»* pierde respuesta
reproducible — y es justo la pregunta que un sistema de firmas tiene que poder contestar dentro de
cinco años. El resolutor `ancestor_unit_head` **no crea** el problema: lo hace visible, porque es el
primero que depende de la **forma** del organigrama y no de una unidad escrita.

**Por qué es frente propio y no una tarea:** toca tres tablas de `organizacion`, el organigrama de
`/admin` que las edita, y la pregunta de qué significa «la versión vigente» para una estructura. Es
más grande que `P21` entero.

**Lo único que `P21` deja mientras tanto:** nada. La aserción del «tipo esperado» que se propuso en la
conversación **se retira** — era un sustituto de algo que debe hacerse bien, y el dueño tenía razón al
refutarla.

### 12.2 · La separación de funciones

**Es el patrón 5 de los 11 de creación de la literatura** (§10.18), y Deasy **no lo tiene**.
Comprobado: **nada impide que la misma persona resuelva dos pasos del mismo documento.** Quien entrega
puede revisar; quien revisa puede aprobar.

**Por qué es más grave que `P21`:** `P21` es una capacidad que falta —hay casos que no se pueden
declarar—. Esto es un **control de seguridad ausente**: lo que hoy se puede declarar incluye flujos
que un auditor rechazaría. Y no avisa de nada, porque desde dentro del sistema cada paso es válido por
separado.

**Por qué no entra en `P21`:** `P21` amplía **quién puede ser nombrado**; esto restringe **quién puede
ser nombrado dos veces**. Son direcciones contrarias, y mezclarlas haría que un cambio dependiera del
otro para probarse.

**Lo que haría falta medir primero**, cuando se abra: cuántos pasos de la receta sembrada resolverían
en la misma persona hoy, y si la regla correcta es por **persona**, por **puesto** o por **unidad** —
no es lo mismo, y el patrón de la literatura no lo decide.

---

### 13.16 · `P23` · EL NOMBRE QUE NO NOMBRABA (2026-10-14)

Salió de una intuición del dueño —*«revisa lo del nombre generado… tal vez ahora debería venir de la
línea + la versión»*— y al medirlo era peor de lo que parecía: **la misma enfermedad de `P22`, una
columna copia, pero con dos defectos encima.**

**1 · No identificaba.** Dos configuraciones de la misma línea tenían el **mismo** nombre. En la base
sembrada, la `1.0.0` y la `1.1.0` de la línea 1 decían las dos *«Proceso por defecto»*. La columna
que servía para nombrar no servía para distinguir.

**2 · Se quedaba atrás, y se provocó.** Renombrada la línea 1 a *«Proceso por defecto RENOMBRADO»*
desde `/admin/procesos/procesos/lineas`, sus dos configuraciones **conservaron el nombre viejo**.

**Por qué, y es lo que lo cierra:** había **tres** sitios reparando la copia y **ninguno** cubría ese
caso.

| # | Dónde | Cuándo corría | Qué pasaba con el renombrado de una línea |
|---|---|---|---|
| 1 | `refreshProcessDefinitionVersionNames` | `processes.afterUpdate` | **nunca**: desde `P9` el nombre es el de la LÍNEA, no el del proceso |
| 2 | `resolveProcessDefinitionVersionName` | `beforeUpdate` de la configuración | sólo si alguien volvía a guardar **esa** configuración |
| 3 | un `UPDATE … SET name` | en cada arranque | sólo la del «Proceso por defecto» |

El 1 es el que más dice: era el **único disparador** que la copia tenía, y era justo el que ya no
podía cambiar nada. **No había ni un gancho de `lineas`** (`grep -c "lineas:" tableHooks.js` → 0).

**La forma de la solución.** El nombre se deriva al leer, como el `process_id` de `P22`, pero con la
identidad **entera**: `nombre_configuracion(lineas.nombre, definition_version)`. Es una **función del
esquema** y no la expresión repetida porque la leen **17 sentencias en 9 ficheros**: suelta, el
formato quedaría escrito diecisiete veces, que es la misma enfermedad que la columna. Se llama **sin
cualificar** para que `check:sql-aliases` no lea `procesos.` como un alias sin declarar.

De las 17, **4 se van quitando en vez de derivando**: las dos lecturas de `templateLifecycle` leían
la columna *sólo* para volver a copiarla en el INSERT de la versión siguiente.

**Y en la pantalla, la versión se decía dos veces.** El nombre derivado ya la lleva, así que **tres**
sitios que pintaban `{{ definition_name }} · v{{ definition_version }}` pasan a pintar sólo el
nombre, y la lista corta del selector de configuraciones baja de **5 campos declarados a 3**
(sobraban `linea_nombre` y `definition_version`; además `linea_nombre` **no era un campo de la
fachada**, así que ese filtro pedía cinco y daba cuatro).

#### El guardia que `P22` apagó, y que nada dijo

Buscando quién escribía el nombre apareció esto, y no es del nombre:

```js
async ensureDefaultProcessSingleLinea(processId, linea, …) {
  if (!processId) { return; }        // ← siempre, desde P22
```

`P22` quitó `process_id` del catálogo de la tabla, y `pickPayload` **sólo copia campos declarados**:
desde ese día el llamador le pasaba `undefined` y la primera línea del cuerpo lo devolvía sin
comprobar nada. **La regla «el proceso por defecto sólo admite la línea sin variación» dejó de
imponerse en silencio**, y no lo cubría ningún test —`ensureDefaultProcessSingleLinea` no aparecía en
su fichero de pruebas—.

Hoy el proceso lo trae **la línea**, que es quien lo sabe: sin parámetro que pueda faltar, no hay
nada que apagar. Y van **cuatro pruebas**, una de ellas para el caso que estaba en silencio: una
línea sin proceso **no desactiva** el guardia, lo hace fallar.

**La lección generalizable, y es la que vale para la próxima:** un guardia que empieza aceptando la
ausencia de su dato **no avisa cuando se queda sin él — se apaga**. Lo mismo valía para
`resolveProcessDefinitionVersionName(existing.process_id, …)`, con un primer parámetro muerto que
nombraba una columna retirada (inofensivo, porque la función ya no lo usaba).

#### Dos fallos de char que parecían de comportamiento

La primera corrida dio **8 fallos**: seis eran el golden del nombre, y dos parecían regresiones —un
clon que no se traía su plantilla, y dos borradores de más—. **No lo eran: eran cascada.** Una
aserción del test del graft (*«el graft debe generar el nombre»*, que ya no es cierta) abortaba el
caso **antes de su limpieza**, dejaba filas vivas, y el test siguiente leía `body[0]` y el de la otra
suite contaba `byStatus` sobre toda la tabla. **Una causa, tres fallos.** Reescrita la aserción —que
ahora **lee** el nombre en vez de exigir que se escriba—, 320/320.

⚠️ Y de ahí una trampa del instrumental: `test:char:capture` grabó el `draft: 2` **de la basura**
como si fuera el golden bueno. Se revirtió a mano. **Capturar mientras hay fallos en cascada graba el
residuo.**


### 13.17 · `P24` · EL ASISTENTE PEDÍA TRES ENTIDADES EN UNA PANTALLA (2026-10-14)

Lo preguntó el dueño pegando el HTML del paso 1: *«Sigo viendo que pide campo proceso aquí. ¿Para
qué?»*. La respuesta medida: para **dos** cosas, y ninguna justificaba el campo.

| Lo que hacía `process_id` en el paso 1 | ¿Hace falta el campo? |
|---|---|
| crear el proceso nuevo del botón «+ Nuevo» | no — eso es crear un proceso, no una configuración |
| dar `process_id` a la **línea nueva** | no — eso es crear una línea |
| filtrar la lista de líneas | **no lo hacía**: `loadProcessOptions` las traía todas |
| viajar a la configuración | **no**: `P22` quitó esa columna |

**Y podía contradecir.** `resolveLinea` devolvía la línea elegida **sin comprobar que su proceso
coincidiera**, así que Proceso = «Proceso por defecto» + Línea del Informe pasaba, y el contexto
quedaba con un `process_id` que su propia línea desmentía. **Es la enfermedad que mató a `P22`,
sobrevivida en el formulario.**

#### Lo que se midió antes de decidir

| | Campos visibles en el paso 1 |
|---|---|
| Antes, caso común (proceso existente + línea existente) | **5** |
| Antes, peor caso (proceso nuevo + línea nueva) | **11** |
| Ahora, siempre | **4** (uno sólo lectura: «Se llamará») |

Los 12 grupos declarados cubrían **tres entidades**: Proceso, Nombre generado, Proceso padre, Slug,
Línea, Nombre de la línea, Cargo, Dónde, Tipo de unidad, Unidad, Versión y Descripción.

#### Las tres decisiones

**(a) El proceso ACOTA.** El dueño eligió la opción B —el proceso como filtro—. No vuelve como campo
del registro: es un control que manda `filter_process_id` al buscador. Lo que esto cambia no es el
ruido, es que **la pareja contradictoria ya no se puede formar**.

**(b) El `<select>` pasa a buscador.** `AdminLookupField` con `suggestProvider`, el mismo componente
que `linea_anterior_id` estrenó en el commit anterior. El sublabel lleva **proceso · cargo · dónde**
aunque esté acotado: elegir a ciegas es justo lo que permitía la pareja de antes.

**(c) «+ Nuevo» abre un plano, no una ruta.** El dato que lo decide: el asistente **es un modal**, así
que navegar a `/admin/procesos/procesos/processes` lo destruye con el formulario a medio llenar, y no
hay reanudación. El plano encima es barato y está soportado: `AppModalShell` **se coloca solo** al
abrirse (`elevarSobreLoVisible`), de modo que el segundo modal no declara ninguna altura. Lo mismo
vale para «Nueva línea», que era el mayor foco de ruido —**cinco campos** inyectados de golpe— y es
la misma decisión.

#### Lo que sólo vio el navegador

Dos duplicaciones del nombre derivado que ninguna puerta podía ver, las dos encontradas
ejercitando el asistente de punta a punta:

1. La **cabecera de contexto** pintaba `name` y al lado una insignia con `definition_version`: con el
   nombre derivado decía «Línea X · 1.0.0» y luego «1.0.0».
2. **«Se llamará»** juntaba línea y versión descartando lo vacío, así que **sin línea elegida**
   enseñaba «1.0.0» —la versión sola— como si fuera un nombre. Ahora dice «Pendiente».

#### Y lo que vio el dueño al día siguiente: «di clic en nuevo y ya no me sale el modal»

Los dos planos se entregaron **deshabilitados** cuando el asistente abre una configuración que ya
existe (`isDefinitionLocked`), **y con el tono de peligro**. O sea: dos botones rojos que al pulsarse
no hacen nada. La verificación de `P24` recorrió el camino de **crear**, donde los dos funcionan, y
ése es justo el hueco que deja mirar una sola rama.

Tres arreglos, y los tres son la misma idea —lo que no se puede usar no se enseña—:

| | Qué hacía | Qué hace |
|---|---|---|
| «+ Nuevo» · «+ Nueva» | deshabilitados y en rojo sobre una configuración creada | **no se pintan** (`v-if="!isDefinitionLocked"`), y en el tono de añadir |
| La ✕ del buscador de líneas | seguía activa con el campo **deshabilitado** | `AdminLookupField` desactiva su ✕ cuando el campo lo está |
| El nodo del mapa | «Proceso por defecto · 1.1.0» y debajo «Proceso por defecto · v1.1.0» | sólo el nombre |

La tercera es **la segunda copia** de la duplicación que `P23` dijo haber cerrado: se quitó el `· vX`
de `ProcessGraphView` y de `UnitGraphView`, y **`ProcessConfigNode.vue` —el nodo mismo— no se miró**.
Con él se fue la pastilla de línea del cajón del mapa, que repetía la primera mitad del nombre.


### 13.18 · `P25` · LA REGLA DEJA DE NOMBRAR PLAZAS (2026-10-15)

Sale de la pregunta del dueño —*«evalúa si la regla, como está diseñada ahora, debería seguir siendo
una tabla o ya debería pasar a ser un campo»*— y de la respuesta a la única que quedaba abierta:
**«sin `exact_position`, ¿cómo asignas a la asistente académica una actividad?»**

#### Lo que la tabla era, medido

Tras `P10` quedaban **cinco columnas y sólo dos con dato**: `recipient_policy` y `position_id`.

| Combinación de reglas | Qué resuelve |
|---|---|
| `all_matches` | todos los de la línea |
| `all_matches` + `unit_head` | **= `all_matches`** (lo absorbe) |
| `unit_head` + `exact_position` | jefaturas **+** una plaza |
| `exact_position` ×2 | dos plazas |

**Tener varias filas sólo significaba algo con `exact_position`** — y eso es una lista de personas
elegidas a mano, que es lo que los resolutores de flujo ya habían retirado (`manual_pick`, `position`).

Y lo que el sistema escribe por sí mismo: **4 configuraciones, 4 reglas, las 4 `all_matches`** —el
valor que no recorta nada—. `unit_head` y `exact_position` no aparecen en el seed, ni en el bootstrap,
ni en un solo golden.

#### Por qué se va, en el orden en que pesa

1. **Se saltaba la obligación.** `getPositionsForRule` con `position_id` consultaba `up.id = ?` **sin
   cargo y sin ámbito**, y nada validaba que esa plaza cayera dentro de la línea. Es el agujero que
   `P10` cerró para `unit_id`, reabierto por la única columna que había quedado.
2. **No hacía falta para lo que parecía.** Medido en el catálogo de puestos:

   | Cargo | Plazas | Unidades | `slot_no` máx |
   |---|---|---|---|
   | Docente | 17 | 2 | **9** |
   | **Asistente** | **12** | **12** | **1** |
   | Director | 7 | 7 | 1 |

   «La asistente de la Escuela X» es una línea `(Asistente, unidad exacta)` y resuelve a **una plaza**.
   El único cargo con varias plazas en la misma unidad es `Docente` — y `slot_no` es un número, no una
   función: «la plaza 3» no dice qué debe. `title` y `profile` existen en el puesto y **no resuelven
   nada**: tres consultas los leen sólo para mostrarlos.
3. **Era nombrar a alguien dentro de una norma.** Eso ya tiene camino —la tarea ad-hoc del Proceso por
   defecto, `routed`, con persona concreta en el flujo de runtime— y se revoca sin versionar nada.

#### Lo que se fue con ella

| | |
|---|---|
| Esquema | la columna, el `FK` a `unit_positions` y el `CHECK` `ck_ptr_puesto_exacto`; el `CHECK` de la política baja de 3 valores a 2 |
| Backend | `applyTargetRuleLineaConstraints` (45 líneas, lo último del guardia de `P10`), `targetScopeConsistent`, la rama del puesto en los **dos predicados gemelos**, y un bucle del gancho que propagaba `cargo_id` y `unit_type_id` — dos columnas muertas desde `P10` |
| Frontend | **140 líneas** de maquinaria de claves ajenas del gestor de reglas (buscador, proveedor de sugerencias, autollenado de unidad y cargo), el campo «Puesto exacto», y la hidratación al editar, que llenaba **7 claves** donde hoy hay **1** |
| Dependencias | un puesto deja de estar retenido por una regla de reparto: **6 → 5** |

#### Lo que se arregló de paso, y era residuo de `P10` y `P18-d`

- El **organigrama** mandaba `unit_scope_type`, `unit_id`, `unit_type_id`, `cargo_id` e `is_active`:
  cinco columnas que no existen. `pickPayload` sólo copia lo declarado, así que la pantalla ofrecía
  elegir «Alcance: solo esta unidad» y un «Cargo destinatario» que **se evaporaban al guardar**. Su
  formulario pasa de **cuatro campos a uno**.
- La rejilla del panel de activación pintaba «Alcance» (vacía desde `P10`) y «Activo» (un «No» fijo
  desde `P18-d`): **tres columnas a una**, la del destino.
- `formatDefinitionRuleSummary` leía las cuatro columnas de ámbito muertas; hoy dice la política.

#### La trampa del censo, otra vez

El barrido por `exact_position` encontró **71 referencias en 21 ficheros** y **dejó fuera cuatro
consultas** que sólo decían `position_id` sin nombrar la política: `taskAssignment.js`,
`UserWorkspaceRepository.js`, el **clon** de `processDefinitionVersion.js` y la lista de la unidad.
Ninguna puerta las ve —el SQL es una cadena— y las cazó `test:char:run`: **34 fallos**, casi todos
cascada de `column "position_id" does not exist`. Es la misma lección que ya está escrita dos veces en
`CLAUDE.md`: **un censo por el nombre del VALOR no encuentra lo que se escribió con el nombre de la
COLUMNA.**

#### Lo que queda abierto

- **`unit_head` no lo miran los dos predicados gemelos.** `positionMatchesRule` y
  `doesPositionMatchRule` filtran por cargo y ámbito pero **no** por jefatura, así que el menú y el
  panel pueden ofrecer un proceso que el lanzamiento no dará —`applyRecipientPolicy` sí filtra—. Para
  cerrarlo hace falta que `getUserPositions` traiga `up.is_unit_head`, que hoy no selecciona.
- **La tabla tiene ahora UNA columna con dato y dos valores.** Con `all_matches` absorbiendo a
  `unit_head`, varias reglas por configuración ya no distinguen nada: el siguiente paso natural es
  colapsarla sobre `lineas` como un discriminador único de «quién» (camino **E** de la evaluación).
- **La pantalla «Vincular proceso a la unidad» no vincula nada a la unidad**: desde `P10` la regla no
  tiene unidad, y a quién alcanza lo dice la línea. Hoy crea una regla para una configuración cuyo
  ámbito ya estaba decidido.



### 13.19 · `P26` · EL REPARTO DEJA DE SER UNA TABLA (2026-10-15)

`P25` dejó `process_target_rules` en **una columna con dato y dos valores**. El dueño preguntó qué
pasaba entonces con la tabla, y ordenó: **«pásalo a la línea»**.

#### Por qué la línea y no la configuración

| | |
|---|---|
| El eje | `cargo_id` y `recipient_policy` **son el mismo**: los dos dicen *quién* |
| El síntoma | «a quién alcanza esta obligación» se contestaba leyendo **dos filas de dos tablas** |
| El precedente | es el diagnóstico exacto de `P10`, `P22` y `P23` |
| Lo que cierra | `ck_lineas_jefatura_sin_cargo`: la única pareja que podía contradecirse, imposible |

`cargo_id` sabe decir dos cosas —un cargo, o `NULL` para «cualquiera»— y **no sabe decir la tercera**:
«el que manda aquí», porque el cargo de la jefatura varía por tipo de unidad. Ése es exactamente el
hueco que `recipient_policy` llena, y por eso su sitio es la fila donde se declara el cargo.

#### Lo que se fue con la tabla

| | |
|---|---|
| Esquema | la tabla (**73 líneas**), su índice, y la pierna del disparador de activación |
| Backend | el gate `ensureDefinitionHasActiveRulesForActivation`, el caso especial del editor genérico, el clon de reglas, los tres ganchos del CRUD, su entrada en el catálogo y en el RBAC |
| Frontend | el panel (**287 líneas**), la **pestaña** de `/admin`, el **paso «Alcance»** del asistente (5 → 4), la vista y el requisito del panel de activación (3 → 2), y el modal «Vincular proceso a la unidad» del organigrama |
| Documentación | `modelo/reparto.md` reescrita, 5 páginas más, 2 excepciones históricas con su motivo |

**El clon al versionar deja de copiar el reparto**, y eso es una mejora de fondo: copiarlo era lo que
congelaba el alcance en el instante del clon. Las dos versiones de una configuración comparten línea,
así que ahora lo comparten de verdad.

#### La puerta que se fue, y lo que de verdad garantizaba

El disparador exigía **≥ 1 fila** en `process_target_rules` para activar. Con la política por defecto,
lo único que garantizaba era que **alguien había pulsado «Agregar regla»**: contaba filas, no
destinatarios. Hoy la obligación siempre existe —`linea_id` es `NOT NULL`— así que no hay nada que
olvidar. **Lo que sí valdría la pena exigir —que la obligación alcance a alguien— no se comprobaba
antes y sigue sin comprobarse**: queda anotado, no inventado aquí.

#### Lo que costó

| | |
|---|---|
| Backend | 24 ficheros, 13 consultas |
| Frontend | 18 ficheros, uno borrado |
| Trampas | un `required: true` de más en el catálogo rompió el alta de líneas; **dos backticks** dentro de comentarios `--` de SQL partieron dos plantillas; un bloque borrado por anclas se llevó una función viva (`openDefinitionArtifactsFromActivation`) |

Las tres las cazaron las puertas y los tests —char, `node --check` vía las suites, y eslint—, que es
justo lo que se espera de ellas. La de los backticks está escrita en `CLAUDE.md` desde agosto.

#### Lo que queda abierto

- **`unit_head` sigue sin mirarse en los dos predicados gemelos** del menú y el panel: filtran por
  cargo y ámbito, no por jefatura, así que pueden ofrecer un proceso que el lanzamiento no dará.
  Hace falta que `getUserPositions` traiga `up.is_unit_head`.
- **El vocabulario envejeció**: `has_rules`, `no_target_rules`, `rules_count` y la clave `rules` del
  panel siguen nombrando una tabla que no existe. Son claves de API, no pantalla; se renombran con
  `P6`/`P15`.
- **Una línea nueva nace siempre `all_matches`**: el plano «+ Nueva línea» del asistente no ofrece
  todavía el destinatario, así que para la jefatura hay que editarla después en su pestaña.


## 13 · EL REPARTO, revisado a petición del dueño (2026-10-14)

El dueño pidió volver al reparto: *«quiero ver cómo quedaron sus tablas y la relación con reglas
(incluso ahí vi copias que debería revisar bien)»*. **Tenía razón: hay cinco copias, y dos no las
sostiene nadie.** Dos se provocaron en transacciones revertidas.

### 13.1 · La cadena, tabla por tabla

| # | Tabla | Qué dice | Clave hacia arriba |
|---|---|---|---|
| 1 | `processes` | el **nombre** del proceso | `parent_id` (jerarquía) |
| 2 | `lineas` | **la obligación**: quién la debe y dónde | `process_id` |
| 3 | `process_definition_versions` | **la norma**: una versión de cómo se cumple | `linea_id` |
| 4 | `process_target_rules` | **el reparto**: a quién alcanza | `process_definition_id` |
| 5 | `process_definition_period_types` | cada cuánto | `process_definition_id` |
| 6 | `vinculos` | qué papel se produce | `process_definition_id` |
| 7 | `process_runs` | **una corrida** | `process_definition_id` |
| 8 | `tasks` | la tarea **por unidad y periodo** | `process_run_id` |
| 9 | `task_items` | **el entregable** que alguien debe | `task_id` |

**Las cuatro primeras son la declaración; de la 7 en adelante es la ejecución.** La frontera está en
`process_runs`: lo que hay encima se **autora**, lo que hay debajo se **genera**.

### 13.2 · Las columnas de cada una de las cuatro de arriba

**`lineas` — 10 columnas** (`P8`):

| Columna | Qué es |
|---|---|
| `process_id` · `nombre` | de qué proceso, y cómo se llama |
| `cargo_id` | **el eje QUIÉN** (nulo = cualquiera) |
| `unit_scope_type` | **el eje DÓNDE** (3 valores) |
| `unit_type_id` · `unit_id` | el destino del eje |
| `linea_anterior_id` | **el linaje** |
| `effective_from` · `effective_to` | la vigencia |

**`process_definition_versions` — 11 columnas:**

| Columna | Qué es |
|---|---|
| `linea_id` | **de qué obligación es** |
| `process_id` | ⚠️ **COPIA** — ver 13.3 |
| `definition_version` | semver, por línea |
| `name` · `description` | rótulos |
| `status` | `draft` · `active` · `retired` |
| `active_series_flag` | **generada** desde `status` |
| `effective_from` · `effective_to` | la vigencia |

**`process_target_rules` — 10 columnas** (`P18` se llevó tres):

| Columna | Qué es |
|---|---|
| `process_definition_id` | de qué norma |
| `cargo_id` | ⚠️ **COPIA** de la línea |
| `unit_scope_type` | ⚠️ **COPIA** parcial |
| `unit_type_id` | ⚠️ **COPIA** de la línea |
| `unit_id` | ⚠️ **COPIA** sin guardia |
| `position_id` | un puesto nombrado — **suya** |
| `recipient_policy` | **el CÓMO** — suya |
| `priority` | orden entre reglas — suya |

### 13.3 · EL CENSO DE COPIAS — cinco, y dos sin nadie que las sostenga

| Copia | De dónde sale | Quién la sostiene |
|---|---|---|
| `pdv.process_id` | `lineas.process_id` | ❌ **NADIE** |
| `ptr.cargo_id` | `lineas.cargo_id` | código: siembra y blinda |
| `ptr.unit_type_id` | `lineas.unit_type_id` | código: siembra y blinda |
| `ptr.unit_scope_type` | `lineas.unit_scope_type` | código, **sólo si la línea es `unit_type`** |
| `ptr.unit_id` | `lineas.unit_id` | ❌ **NADIE** |

⚠️ **LA PRIMERA ES LA GRAVE, Y ESTÁ PROVOCADA.** `process_definition_versions` lleva `process_id`
**y** `linea_id`, y `lineas` ya dice de qué proceso es. Como `linea_id` es **`NOT NULL`**, la columna
es **100 % derivable** — y nada comprueba que coincidan:

```
INSERT ... process_id = <proceso B>, linea_id = <linea del proceso A>
  -> ENTRO SIN RESISTENCIA. pdv dice 9, su linea dice 8.
```

**Es exactamente la forma de `variation_key`** que `P2-bis` retiró: una copia de un dato que vive
arriba. Con una diferencia que la empeora: `variation_key` **tenía** un guardia que la sostenía, y
estaba derivada en el 100 % de las filas. Ésta no tiene ninguno.

**Coste de quitarla, medido:** **36 usos** de `pdv.process_id` en 13 ficheros, y los dos mayores son
`processGraph.js` (9) y `UserWorkspaceRepository.js` (7). Cada uno pasa a un `JOIN lineas`, que **en
muchas de esas consultas ya está** porque necesitan el nombre de la línea.

⚠️ **LA ÚLTIMA ES EL HUECO 1 DE `P10`, Y SIGUE ABIERTO.** `applyTargetRuleLineaConstraints` **lee
`l.unit_id` en su `SELECT` y no lo usa nunca**. Provocado:

```
linea  'unit_exact' -> Direccion de Investigacion
regla  'all_units'  -> TODAS
  -> ENTRO SIN RESISTENCIA
```

Una línea «Informe de IF · Dirección de Investigación» —el caso que la serie *no podía ni expresar*—
admite una regla que reparte a todo el mundo. **El eje que más costó conseguir es el único que no se
propaga.**

### 13.4 · La misma forma, con motivo: las copias de la EJECUCIÓN

`tasks` lleva `process_definition_id` y `term_id`, y su `process_runs` lleva los dos también.
**Parece la misma copia y no lo es**, por una sola palabra del esquema:

| Columna | ¿Nullable? | ¿Derivable? |
|---|:--:|---|
| `pdv.linea_id` | **NOT NULL** | ✅ siempre |
| `tasks.process_run_id` | **NULL** | ❌ no siempre |

Una tarea **puede no tener corrida**, así que su `process_definition_id` no se puede derivar. Las
filas reales coinciden (comprobado: 5 de 5), pero el modelo no lo exige **y no puede**. Es una copia
**con motivo**, y la diferencia con la de 13.3 es justo esa palabra.

### 13.5 · Y el guardia habla de algo que ya no existe

`applyTargetRuleLineaConstraints` y su consulta llevan **la palabra «serie» cuatro veces** en los
comentarios —*«la serie de un proceso ya fija el cargo»*, *«se siembran desde la serie»*— y la serie
**se retiró con `P9`** (2026-10-11). El código ya lee `lineas`; la prosa que lo explica se quedó
atrás. Es la tercera prosa caducada que aparece en dos días, después de las dos del paso (a) de
`P21`, y las tres tienen la misma forma: **un cambio que movió el código y dejó el comentario
apuntando al mundo anterior.**

### 13.7 · POR QUÉ SE COPIA: es un residuo, no un diseño

| Tabla | Nació |
|---|---|
| `process_target_rules` | **2026-07-03**, con el esquema portado a PostgreSQL |
| `lineas` | **2026-10-11**, con `P8` |

**La regla es tres meses más vieja que la línea.** Tenía el eje DÓNDE desde el primer día, porque
entonces no había nada encima: la regla *era* la declaración. `P8` **subió** los dos ejes a la línea
—que es donde pertenecen, porque la obligación es lo que tiene nombre, vigencia y linaje— pero **no
los bajó** de la regla.

Lo que hay hoy no es una decisión de modelo: es **una columna que sobrevivió a la tabla que la
justificaba**, con un guardia escrito para que no contradiga a su nuevo dueño. Es la misma forma que
`variation_key` (`P2-bis`) y que `pdv.process_id` (`P22`): **una copia más un guardia cuyo único
trabajo es comprobar que coincide con su origen.**

Y el guardia lo dice él mismo, en una frase que ya no se sostiene: *«la regla solo añade el alcance
(unidad) y la entrega»*. **El alcance ya no lo añade: lo hereda.**

### 13.8 · QUÉ DIFERENCIA HAY, columna por columna y medido

| Columna de la regla | ¿Dice algo que la línea no diga? |
|---|---|
| `cargo_id` | ❌ copia, sembrada y blindada |
| `unit_scope_type` | ❌ copia (blindada **sólo** si la línea es `unit_type`) |
| `unit_type_id` | ❌ copia, sembrada y blindada |
| `unit_id` | ❌ copia, **sin guardia** (hueco 1) |
| `position_id` | ✅ **sí** — un puesto concreto es más fino que un cargo |
| `recipient_policy` | ✅ **sí** — todas · la jefatura · ese puesto |
| `priority` | ❌ **NADA** — ver abajo |
| **poder tener VARIAS reglas** | ✅ **sí**, y es lo que la línea no puede |

**Así que la diferencia real, en una frase:** la **línea** dice dónde vive la obligación, y dice
**una** cosa; la **regla** recorta dentro de ahí, y puede hacerlo **varias veces, uniendo**.

⚠️ **`priority` NO HACE NADA, y está medido.** Aparece en **tres consultas y siempre en un
`ORDER BY`** (`generation/queries.js:83`, `UserMenuService.js:117`,
`UserWorkspaceRepository.js:270`). Nunca se compara, nunca desempata, nunca recorta. Y no puede
hacerlo: los dos consumidores **unen** los resultados de todas las reglas —`launch.js` deduplicando
por `position_id`, `taskitems.js` sin deduplicar— y lo que se acumula es el **puesto**, que no lleva
de qué regla vino. Cambiar el orden de evaluación **no cambia el resultado**. Era una de las tres
columnas que §8 dio por «suyas de verdad»; son **dos**.

⚠️ **Y los dos consumidores tratan los duplicados distinto.** `launch.js` lleva un `Set` de
`position_id`; `resolveTaskTargetsForDefinition` hace `positions.push(...matched)` y no mira. Si dos
reglas casan el mismo puesto, uno lo cuenta una vez y el otro dos. Hoy es **inocuo** porque la
identidad del entregable es *(tarea, plantilla, puesto)* y el índice único lo absorbe, pero son dos
tratamientos distintos de la misma estructura y sólo uno es deliberado.

### 13.9 · EL SOLAPAMIENTO DE FONDO: dos mecanismos para «varios destinos»

Y aquí está lo que el dueño venía oliendo desde el principio. **Hay dos formas de decir «este
documento lo deben varios sitios», y las dos están vivas:**

| Mecanismo | Cómo | Quién lo decidió |
|---|---|---|
| **varias LÍNEAS** | cada una con su ámbito, su vigencia y su linaje | **`P20`** (decisión del dueño, 2026-10-12) |
| **varias REGLAS** | la unión de sus recortes, dentro de **una** línea | existe desde el 2026-07-03 |

`P20` eligió el primero **explícitamente**: *«Carrera y Tecnología son dos líneas que comparten
papel, cada una con su vigencia y su linaje, que es lo que el conjunto no daba»*. Pero el segundo
**no se retiró**, y no hay nada que diga cuál usar.

**Esta es la pregunta que `P10` tiene que contestar, y no es «qué columnas se van»:** es si la regla
sigue siendo un conjunto de recortes que se unen, o si pasa a ser **una sola** por norma, y entonces
«varios destinos» tiene una única respuesta —varias líneas— y la regla se queda con lo que de verdad
es suyo: `recipient_policy` y `position_id`.

### 13.6 · Lo que esto cambia en `P10`

`P10` sigue 🟡 esperando la decisión del dueño, pero su **análisis de §8 queda actualizado aquí**:

| §8 decía | Hoy |
|---|---|
| 13 columnas en la regla | **10** (`P18` se llevó tres) |
| «4 son copia de la línea» | **4 lo son**, y una quinta está **en la configuración**, no en la regla |
| hueco 1 abierto | **sigue abierto**, y ahora provocado |
| huecos 2 y 3 | ✅ cerrados por `P18` |

Y aparece una tarea que no estaba: **la copia de `pdv.process_id`**. No es de la regla, así que no es
`P10`; es de la misma familia que `P2-bis`, y se registra como **`P22`**.

### 13.10 · Lo que costó, y la trampa del censo (2026-10-14)

**El censo por prefijo de alias se dejó una consulta.** El barrido buscaba `ptr.`, `rule.` y `r.` y
dio 67 referencias en 8 ficheros. Faltaba una: `getProcessTargetScope`, en `org/taskAssignment.js`,
que nombraba las columnas **sin cualificar**:

```
SELECT unit_scope_type, unit_id, unit_type_id, cargo_id, position_id
  FROM process_target_rules
```

La cazó `test:char:run` con **27 fallos** y un `column "unit_scope_type" does not exist`. Es la misma
lección que `check:sql-aliases` lleva escrita por el otro lado: **una consulta sin alias es invisible
para un censo que busca prefijos.** El censo bueno es por *plantilla que nombra la tabla*, y da 2
sospechosas más —las dos falsos positivos: la tabla vecina y un comentario—.

**Y un fallo encadenado que parecía tres.** Tras arreglarlo quedaban 5 fallos, y tres de ellos eran
**daño colateral de uno**: el golden de `graft_target_rules_create` se movió —legítimamente, dos
columnas menos—, su test lanzó en el `matchSnapshot`, **su limpieza del `finally` no corrió**, y la
configuración borrador que siembra sobrevivió. Eso cambió qué fila devolvía `body[0]` en otro test
—que clonó de una configuración sin vínculo— y el conteo de borradores en una **tercera suite**. El
propio test lo advierte en un comentario escrito tras pisar ese rastrillo: *«un caso que siembra
estado global lo tiene que recoger pase lo que pase»* — y lo recoge en un `finally`, que no protege
de que el `matchSnapshot` lance **antes**.

Cómo se distinguió de una rotura real: **el estado final de la base**. El baseline deja 2
configuraciones; la corrida con el cambio dejaba 4, con ids salteados — y los huecos de la secuencia
dicen que allí hubo inserciones revertidas. Un `git stash` + char confirmó 320/320 antes del cambio,
así que el fallo era mío; el estado comparado dijo **dónde**.

### 13.11 · Lo que la regla NO perdió, y por qué sigue existiendo

La pregunta del dueño al decidir: *«si quitas las copias, ¿para qué nos sirven ahora las reglas?»*.
La respuesta no son los datos —`unit_head` y `exact_position` tienen cero filas— sino el
comportamiento:

| Valor | ¿Se puede decir con un cargo? |
|---|---|
| `all_matches` | sí: es no decir nada |
| `unit_head` | **NO.** El cargo de la jefatura **varía por tipo de unidad** — Escuela→Director, Carrera→Coordinador, Jefatura→Jefe, Prorrectorado→Prorrector. «El responsable de cada unidad entrega su informe» es **una** obligación, y por cargo serían **cuatro** |
| `exact_position` | **NO.** La obligación llega a *(cargo, unidad)* y ahí se para; `unit_positions` tiene una tercera coordenada, `slot_no`, y con `Docente` a 8 plazas por Carrera «el de la plaza 3» sólo se dice con el puesto |

**Así que la regla no es «cómo se reparte»: es el QUIÉN cuando el cargo no basta** — porque varía o
porque hay que bajar a la plaza. Eso es lo que justifica que la tabla siga existiendo, y es un
argumento de modelo, no de uso.

⚠️ **Y deja abierta una coincidencia que conviene no perder:** `recipient_policy = 'unit_head'` dice
«la jefatura» en el **reparto**, y el resolutor `ancestor_unit_head` de `P21` dirá «la jefatura» en el
**recorrido**. Son la misma idea en los dos ejes del sistema —hacia abajo al crear la obligación,
hacia arriba al pedir la firma—, y si acaban con vocabularios distintos será deuda hecha a mano. El
renombrado de `P6`/`P15` es el sitio para igualarlos.

### 13.12 · La capacidad que SÍ estaba ejercitada, y su traducción

De las dos cosas que se pierden, una **estaba en uso** — no en los datos sembrados, sino en el script
de siembra rica (`seed_dev_rich.mjs`): una línea `all_units` + cargo Docente, acotada por **dos
reglas `unit_exact`**, una por Carrera.

Y su traducción es **mejor que lo que sustituye**: una sola línea `unit_type` = Carrera. La obligación
no es «los Docentes de las unidades 8 y 9» —dos ids sueltos que nadie puede leer como una idea— sino
**«los Docentes de las Carreras»**, que es lo que la institución diría. Da el mismo resultado, porque
esas dos son las únicas Carreras del organigrama sembrado, pero lo dice entendiéndolo.

**Esa es la forma de las dos pérdidas**: no eran capacidades, eran formas peores de decir algo que la
obligación ya sabe decir — y sin nombre, sin vigencia y sin linaje, que es lo que la línea sí tiene.
