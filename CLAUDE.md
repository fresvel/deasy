# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Este fichero dice cómo está el sistema y cómo se trabaja en él. La historia de cada decisión vive en
`docs/planes/` y en el historial de git, no aquí.

## Qué skill cargar según dónde trabajes

| Si vas a tocar | Carga |
|---|---|
| `backend/` | `deasy-backend` (skill del proyecto) |
| Un componente visual del frontend | `tailadmin-ui` (skill del proyecto) |
| Un defecto reportado | `fresvel-code` |
| Un refactor o un patrón de diseño | `refactoring-guru` |
| Un plan o un frente de `docs/planes/` | `plan-trabajo` |

## Pruebas y usuarios de referencia

Todo el sistema está dockerizado. `scripts/docker-env.sh` levanta entornos y ejecuta comandos dentro
de los contenedores.

Los usuarios de referencia los crea el bootstrap (`/setup` → «usar datos de ejemplo»). No hay seed
SQL alternativo. Se entra **por correo**; el documento de identidad no sirve para iniciar sesión.

| Usuario | Correo | Contraseña | Documento (para consultas SQL) | Marcador de firma |
|---|---|---|---|---|
| admin | `admin@domain.com` | `Demo1234!` | `1234567897` | `!-FIRMAdemo1-!` |
| gestor (también tiene rol de usuario) | `gestor@domain.com` | `Gestor1234!` | `0927654327` | `!-FIRMAdemo2-!` |
| usuario | `usuario@domain.com` | `Demo1234!` | `1122334459` | `!-FIRMAdemo3-!` |

- **Marcador de firma.** `identidad.persons.token` son 10 caracteres y se gastan como `!-<token>-!`:
  es el hueco que dejan las plantillas LaTeX y lo que el firmador busca como texto en el PDF
  (`find_marker_coordinates`). El token no es un secreto; sólo dice dónde estampar. Autorizan el
  certificado con su contraseña, el permiso RBAC y el turno.
- **Los tres marcadores de prueba son fijos** y están en los dos sitios que instalan:
  `SystemBootstrapView.vue` (los datos de ejemplo de `/setup`) y
  `tests/characterization/setup/bootstrap_system.mjs` (el harness). Si cambias uno, cambia el otro.
  El payload del bootstrap acepta `signature_token` y sortea sólo cuando no se pide.
- **Deuda abierta:** la columna `token` la escriben tres sitios con tres políticas:
  `utils/tokenGenerator.js` (`generateUniqueToken`, el canónico), una copia del mismo algoritmo
  dentro de `SystemBootstrapService.js` (necesita la conexión de la transacción) y
  `genericCatalog.js`, que a las personas de ejemplo les pone su propia cédula. La copia es la que
  conviene colapsar primero.
- **JWT.** Cambia en cada login (`iat`, `exp`) y caduca a las 2 h.
- **Documento de identidad.** Vive en `documentos_identidad`, con su clase (`documento_nacional` ·
  `pasaporte` · `documento_extranjero`) y su país emisor. Cuál es el documento nacional lo decide
  `instituciones.pais_id`, que se edita en `/admin`. Se comprueba el dígito verificador de la cédula
  ecuatoriana: un número inventado no se puede insertar.
- **El admin no entra al espacio de usuario.** El router lo bloquea con
  `meta: { blockedForAdmin: true }` y lo redirige a `/admin`: `/home`, `/home/documentos`,
  `/home/firmas` y `/perfil` con todas sus hijas. Para probar el dossier o las firmas, entra como
  gestor o usuario.

### Dónde va cada test (y cómo se llama)

Hay dos niveles y no se mezclan. `sonar-project.properties` los distingue por patrón, y un fichero
mal colocado o mal nombrado se analiza como código de producción.

| Nivel | Dónde | Nombre | Qué prueba |
|---|---|---|---|
| **Unitario** | junto al módulo que prueba | `<modulo>.test.js` (`.test.mjs` si el módulo es ESM `.mjs`) | Una unidad, sin red ni base de datos |
| **Caracterización** | `backend/tests/characterization/flows/` | `<flujo>.test.mjs` | Contrato HTTP extremo a extremo contra goldens |

- `*.test.js` y `*.test.mjs` son los únicos sufijos válidos. No uses `*.spec.js`.
- Un test unitario nuevo tiene que caer dentro de los globs de `backend/package.json → test:unit`
  (`config/`, `database/**`, `services/**`, `utils/**`, `middlewares/**`, `controllers/**`,
  `errors/**`, `dominios/**`, `flujos/**`). Fuera de ellos no lo ejecuta nadie. Si el módulo vive en
  otra carpeta, amplía el glob en el mismo commit y en los dos sitios: `test:unit` y
  `test:unit:coverage` llevan la misma lista (el segundo con prefijo `backend/`). Si tocas uno solo,
  el test corre pero no cuenta para la cobertura.
- No metas tests unitarios en `backend/tests/`: esa carpeta es del harness de caracterización
  (`config.mjs`, `lib/`, `setup/`, `__snapshots__/`).
- Los tests del frontend van junto al componente o composable (`vitest` los descubre solo).
- Un refactor no cambia un golden. Si un snapshot se mueve en un refactor puro, o rompiste algo o el
  test estaba mal. En un fix, el diff del golden es la prueba del arreglo.
- Una suite que no arranca cuenta como fallo. Vitest marca *Failed Suite* con 0 casos cuando el
  error ocurre al importar; mira la línea `Test Files`, no sólo la de `Tests`.

## Monorepo layout

Each module has its own toolchain and package manager — do not mix them.

- `frontend/` — Vue 3 + Vite + TailwindCSS web app. Uses **pnpm**. `@` aliases `frontend/src`.
- `backend/` — Express 5 (ESM) API served under `/deasy/v1`. Uses **npm**. No build step; runs `node index.js`.
- `docs/` — Astro Starlight documentation site. Uses **pnpm**.
- `signer/` — Python (`pyhanko`) PDF signing microservice with a Node helper in `sigmaker/`; talks to the backend over RabbitMQ + the object store (`almacen`, Versity Gateway, S3 API).
- `docker/` — multi-environment Compose stacks (`compose.base.yml` + overlays per env).
- `scripts/` — operational wrappers for startup, deploy, reset and migrations.

## Common commands

### Run the full stack (preferred — Docker)
```bash
bash scripts/docker-env.sh dev up -d --build      # dev environment
bash scripts/docker-env.sh dev logs -f backend    # tail a service
bash scripts/docker-env.sh dev ps
bash scripts/docker-env.sh dev down
```
`qa`/`prod`/`ingress` pull published GHCR images; local work happens in `dev`.

**Builds/tests must run inside the containers via `scripts/docker-env.sh`, not with npm/npx on the host.**

### ⛔ Regla de entrada: si vas a cambiar código, primero tu worktree

Una sesión que vaya a modificar el repositorio no trabaja en el worktree principal
(`~/Documentos/Pucese/deasy`, que está en `develop`). Antes de tocar un fichero se crea el suyo, con
rama propia salida de `develop`:

```bash
git worktree list                                            # ¿qué hay ya, y en qué rama?
git worktree add -b <rama> ../deasy-<algo> develop           # el tuyo, desde develop
cd ../deasy-<algo> && bash scripts/stack.sh <letra> up -d    # y su pila, desde ESE worktree
```

Al terminar: commit en la rama → `merge --ff-only` en `develop` → `stack.sh <letra> down` →
`git worktree remove` + `git branch -d`. **El push lo hace el usuario.**

Es obligatorio porque aquí trabajan varias sesiones a la vez. Dos que editen el mismo árbol se pisan
los ficheros sin conflicto de git, y además comparten la pila: un `test:char:run` resetea la base que
la otra está usando. La rama separada permite descartar el trabajo entero si sale mal.

En el principal sólo se queda lo que no cambia el árbol: leer, medir, consultar la base y responder
preguntas. En cuanto vayas a escribir, código o documentación, worktree. Si el usuario te asigna uno
(«trabaja en `deasy-defectos`»), ése, y no toques los demás.

### ⛔ Regla de salida: cómo se entrega lo que acabas de hacer

Estas tres reglas están aquí, además de en el `CLAUDE.md` de su carpeta, porque los `CLAUDE.md` de
carpeta se inyectan una sola vez y una compactación se los lleva. El detalle, los precedentes y los
ejemplos siguen siendo normativos y viven en su carpeta.

**1 · Cerraste una tarea de un plan → enseña el avance en ese turno.** No al cerrar la fase ni cuando
lo pidan. Son dos tablas: el mapa completo (una fila por fase, con sus tareas en la segunda columna y
el estado pegado a cada nombre) y el detalle de la fase en curso (una fila por tarea, con qué
entrega). Di siempre de qué nivel hablas (frente, fase o tarea), recuenta el denominador antes de
enseñarlo y no colapses varias tareas en una fila.
→ Formato exacto: **§6 de [`docs/planes/CLAUDE.md`](docs/planes/CLAUDE.md)**.

El avance de un frente convertido no se cuenta a mano: lo imprime `plan estado <frente>` (skill
`plan-trabajo`), y su puerta es `PLAN_RAIZ=docs/planes python3 docs/planes/herramienta/plan verificar`,
que corre en CI. Qué frentes están convertidos lo dice
[`docs/planes/INDICE.md`](docs/planes/INDICE.md), que es generado.

**2 · Entregaste un cambio visual → van cuatro cosas, aunque parezca trivial.**
**(a)** la auditoría que lo motivó, con cifras: cuántos hay, cuántos no conformaban, cuántos quedan;
**(b)** el antes y el después medidos: valores computados, diff del CSS construido o
`scripts/css-huella.mjs`; **(c)** la ruta exacta: la URL más profunda a la que el router llegue solo,
con protocolo y puerto de tu pila, con qué usuario y contraseña, y sólo los clics que la URL no puede
sustituir (abrir un modal, elegir una fila); **(d)** lo que no pudiste verificar, y por qué.

«Mira los campos», «revisa el admin» y «la raíz más cuatro clics» no son rutas: las pestañas de admin
son segmentos de ruta. Si el cambio toca varias pantallas, se dan las rutas de todas.
→ Ejemplos y trampas del instrumental: **§4 de [`frontend/CLAUDE.md`](frontend/CLAUDE.md)**.

**3 · Cambiaste el comportamiento o el modelo → la documentación publicada va en el mismo commit.**
No sólo el plan: el sitio, `docs/src/content/docs/`. Hay puerta en CI (`docs-links.yml`), pero no
basta por sí sola:

```bash
node scripts/docs/check-doc-modelo.mjs             # comprueba
node scripts/docs/check-doc-modelo.mjs --update    # re-graba las huellas, DESPUÉS de revisar
node scripts/docs/check-diagramas-coherentes.mjs   # que la misma tabla no se dibuje de dos formas
node scripts/docs/check-enlaces-internos.mjs       # enlaces entre páginas del sitio
```

`check-doc-modelo.mjs` vigila tres cosas:

| | Qué caza |
|---|---|
| **A** | Una página nombra algo que ya no existe |
| **B** | Una tabla que ninguna página cuenta |
| **C** | Una tabla cambió y su página no se revisó (te dice qué páginas mirar) |

- La C se trata como un golden: dice que alguien miró la página, no que esté bien. Se apaga
  leyéndola, corrigiéndola si hace falta y re-grabando la huella, en ese orden.
- La puerta no caza una frase falsa que no nombre nada retirado. Lee la página.
- `doc-modelo-excepciones.json` lleva el motivo de cada excepción y está atada a las páginas donde
  vale. No añadas una para callar la puerta: si no puedes escribir el motivo, la página está mal.
- Un diagrama mermaid también es documentación. Los `erDiagram` y `flowchart` nombran tablas y
  columnas, y los vigila `check-diagramas-coherentes.mjs`. Dibujar sólo unas columnas se declara con
  **`%% parcial`** dentro del bloque, con el motivo y un enlace a la tabla completa.
- No confundas el modelo generado con la prosa. `docs/02-dominio-datos/` y `docs/public/diagramas/`
  los regenera `gen-dbml.sh` y tienen su puerta; las páginas de `docs/src/content/docs/` se escriben
  a mano.

### Pilas paralelas: A, B, C y D — `scripts/stack.sh`

Si hay varias sesiones trabajando a la vez, cada una necesita su pila. Los montajes de código son
relativos (`../backend:/app/backend`), así que levantar `dev` desde otro worktree recrea los mismos
contenedores apuntando al código nuevo, sin crear una pila distinta.

```bash
bash scripts/stack.sh status                              # qué pila hay y qué worktree monta cada una
bash scripts/stack.sh b up -d --build                     # levanta la pila B con ESTE worktree
bash scripts/stack.sh b exec -T backend npm run test:unit
bash scripts/stack.sh b stop                              # te vas por hoy y el worktree sigue
bash scripts/stack.sh b down                              # SOLO al retirar el worktree que monta
```

| Pila | Proyecto | proxy | https | postgres | almacen | signer | rabbit | docs | azimutt |
|---|---|---|---|---|---|---|---|---|---|
| **A** | `deasy-dev` | 8088 | 8443 | 5432 | 9000 | 4000 | 5672 | 4321 | 4700 |
| **B** | `deasy-b` | 8188 | 8543 | 5532 | 9100 | 4100 | 5772 | 4421 | 4800 |
| **C** | `deasy-c` | 8288 | 8643 | 5632 | 9200 | 4200 | 5872 | 4521 | 4900 |
| **D** | `deasy-d` | 8388 | 8743 | 5732 | 9300 | 4300 | 5972 | 4621 | 5000 |

- **La pila A es la `dev`.** Mismo proyecto, volúmenes y puertos: `docker-env.sh dev` y `stack.sh a`
  son la misma. No hay una quinta pila.
- Cada pila tiene base, almacén, RabbitMQ, `node_modules` y red propios.
- **La pila vive con su worktree, no con la sesión.** Se baja (`stack.sh <letra> down`) el día que se
  retira el worktree que monta, y entonces es obligatorio: si no, la letra queda ocupada. Si te vas
  y tu worktree sigue vivo, `stack.sh <letra> stop`: libera la RAM y conserva volúmenes, base y
  `node_modules`; `start` la devuelve en segundos.
- El primer `up --build` de cada pila cuesta un `npm install` completo, porque el volumen de
  `node_modules` es suyo.
- `stack.sh` comprueba que la pila que vas a usar monta el worktree desde el que la llamas y se niega
  si no coincide, salvo en `down`/`status`/`ps`/`config`. Para saltárselo a sabiendas,
  `DEASY_STACK_FORCE=1`.
- `docker/compose.dev.yml` parametriza puertos y nombres de volumen con `${…:-dev}`: sin variables
  se comporta como la pila A.

**Al encargar trabajo a un subagente, dile qué pila usar** («usa la pila B») y que anteponga
`bash scripts/stack.sh b` a todo. Si no se lo dices, usará la A.

### Frontend
```bash
bash scripts/docker-env.sh dev exec -T frontend pnpm run lint       # eslint . (encadena las puertas del frontend)
bash scripts/docker-env.sh dev exec -T frontend pnpm run lint:css   # stylelint src/**/*.css
bash scripts/docker-env.sh dev exec -T frontend pnpm run test:unit  # vitest run
bash scripts/docker-env.sh dev exec -T frontend pnpm run test:unit:coverage  # lcov para SonarQube
bash scripts/docker-env.sh dev exec -T frontend pnpm run build
```
Para cambios de frontend: lint + `test:unit`, y además verificar aspecto y comportamiento en el
navegador.

Las dependencias se instalan **dentro del contenedor**: el volumen de `node_modules` sombrea el de
la imagen y un `pnpm install` en el host no se ve dentro.

### Estilos — dónde va cada cosa

Los estilos viven en `frontend/src/shared/styles/`, un módulo por familia. `main.js` importa sólo
`index.css`, que los encadena.

| Módulo | Qué va aquí |
|---|---|
| `tokens.css` | La paleta (`--color-*` en `@theme`, que genera las utilidades) y las escalas sin registrar (`--elev-*`, `--focus-ring`, `--typeface`) |
| `base.css` | Reset, tipografía, `html`/`body`/`#app` |
| `layout.css` · `nav.css` · `surfaces.css` | Armazón, navegación, tarjetas |
| `buttons.css` · `forms.css` · `tables.css` · `dialogs.css` · `tags.css` · `auth.css` · `admin.css` · `graph.css` · `deliverables.css` · `signatures.css` | Un fichero por familia de componente |
| `titles.css` | Los encabezados de página y de sección |
| `misc.css` | Lo que aún no tiene familia. Si crece, falta un módulo |

- No existe `overrides.css`. `frontend/scripts/check-overrides.mjs` vigila que no se repinten
  utilidades de Tailwind.
- El orden de los `@import` de `index.css` es parte del diseño: dos reglas de la misma especificidad
  se resuelven por orden de aparición. Si mueves un import, verifícalo en el navegador.
- Hay un solo juego de tokens, `--color-*`. `--color-` es el namespace de Tailwind y lo que va detrás
  es el nombre de la utilidad (`--color-line` → `border-line`). No hay colores sueltos en el CSS: usa
  el token, y si no existe decláralo en `tokens.css` con su familia.

Reglas que no son evidentes:

1. **`pnpm run lint:css` está en cero errores y ahí se queda.** Si tu cambio lo sube, metiste un
   color suelto. La regla `color-no-hex` no ve los hex dentro de `@apply` ni los `rgb()/rgba()` con
   triplete numérico.
2. **Antes de declarar un token, comprueba que su nombre no sea un namespace de Tailwind v4**
   (`--color-*`, `--radius-*`, `--font-*`, `--spacing-*`, `--shadow-*`, `--text-*`,
   `--breakpoint-*`). Pisar uno cambia la utilidad en toda la app, en silencio.
3. **La tipografía se carga desde `index.html`.** Vite descarta en silencio un `@import` remoto
   anidado dentro de un módulo.
4. **Ni el build, ni el lint, ni los tests ven que rompiste un estilo.** Un cambio de CSS se verifica
   en el navegador; si es amplio, con una huella de `getComputedStyle` + `getBoundingClientRect` de
   cada nodo comparada antes y después. Espera a `document.fonts.ready` antes de medir.
5. **No hay modo oscuro y `dark:` está prohibido.** Las zonas oscuras son color explícito. Lo
   protegen `@custom-variant` en `tokens.css`, `vue/no-restricted-class` y `pnpm run check:no-dark`.
6. **`z-index` se escribe siempre con nombre** (`z-(--z-…)`, nunca un número). Hay dos ejes: 1-2
   cifras es dentro de un contenedor, 4 cifras es toda la página, con la banda 1000-1999 reservada a
   librerías. **Un modal no declara altura**: `AppModalShell` se coloca solo al abrirse y se libera
   al cerrarse. Lo vigila `frontend/scripts/check-z-index.mjs`, dentro de `pnpm run lint`; no tiene
   alias propio, así que se ejecuta con `pnpm run lint` o con `node scripts/check-z-index.mjs`.
   Detalle en `frontend/CLAUDE.md` §5.5.
7. **La pantalla tiene que decir lo que dice el modelo.** Lo vigila
   `frontend/scripts/check-vocabulario-pantalla.mjs`, dentro de `pnpm run lint` y con alias
   `pnpm run check:vocabulario-pantalla`. Mira sólo lo que se lee: nodos de texto, atributos que
   llevan texto, literales dentro de `{{ … }}` y las cadenas del `<script>` que salen por una clave
   de texto o por `showFeedbackToast`/`new Error`. Las excepciones llevan motivo y están atadas a sus
   ficheros (`frontend/scripts/vocabulario-pantalla-excepciones.json`); la puerta también falla si
   una excepción deja de usarse. No caza una frase falsa que no use ninguna palabra retirada.

Las reglas completas están en `frontend/CLAUDE.md`. El plan, la bitácora y la auditoría, en
`docs/planes/sistema-diseno-componentes/`.

### Documentación — el sitio Astro Starlight

```bash
bash scripts/docker-env.sh dev up -d docs                        # levanta el sitio -> http://localhost:4321
bash scripts/docker-env.sh dev exec -T docs pnpm run build
bash scripts/docker-env.sh dev exec docs pnpm add <paquete>      # dependencias: DENTRO del contenedor
```

**La carpeta es la URL.** `docs/src/content/docs/guias/entorno-dev.md` se publica en
`/guias/entorno-dev`; no hay que registrar la página. El menú lateral se llena solo: los grupos de
`astro.config.mjs` usan `autogenerate` por carpeta, y el orden dentro de un grupo se controla con
`sidebar: { order: N }` en el frontmatter. `title` en el frontmatter es obligatorio.

Editas el `.md` en el host y el navegador se recarga solo: el contenedor monta `../docs`.

1. `lang` no es clave de primer nivel de Starlight: va dentro de `locales`.
2. Un grupo de `sidebar` cuyo directorio no existe rompe el build. Los grupos se añaden cuando se
   crea la carpeta. Existen `guias/` y `referencia/`; `empezar/` todavía no. La explicación no es
   una carpeta: sus capítulos cuelgan de la raíz (`/backend/auth/`, `/modelo/vinculo/`, `/panorama/`…).
3. `site` está sin poner a propósito (el dominio de publicación no está decidido). El aviso del build
   es esperado.
4. Los enlaces no los valida el build. Los internos del sitio los cubre
   `node scripts/docs/check-enlaces-internos.mjs` (en `docs-links.yml`). Los de ficheros `.md` de
   fuera del sitio (planes, arquitecturas) los mira lychee en CI, y antes de subir se ven con
   `node scripts/docs/check-enlaces-relativos.mjs`: fichero que no existe, ancla que no existe (las
   anclas llevan tilde) y enlaces de raíz. No apuntes un ancla a un título que lleve cifras de
   avance.

El servicio vive sólo en `compose.dev.yml`: qa y prod no despliegan documentación.

### Modelo de datos — GENERADO, no se escribe

```bash
bash scripts/docs/gen-dbml.sh            # regenera DBML + los diagramas
bash scripts/docs/gen-dbml.sh --check    # y falla si hay deriva (lo que corre en CI)
bash scripts/docs/gen-campos.sh <pila>   # regenera referencia/campos-proceso-documento.md
```

Son artefactos, y editarlos a mano no sirve (`.github/workflows/docs-dbml.yml` detecta la deriva):

| Artefacto | Quién lo escribe |
|---|---|
| `docs/02-dominio-datos/consolidado.dbml`, `dominios/*.dbml`, `docs/public/diagramas/*.svg` | `gen-dbml.sh` |
| `complemento/mapa-con-campos.md`, `modelo/mapa-con-campos.md` y las cifras entre marcas `<!-- gen:… -->` de `referencia/modelo-datos.md` | `scripts/docs/gen-mapa-campos.mjs`, dentro de `gen-dbml.sh` |
| `referencia/campos-proceso-documento.md` | `backend/scripts/docs/gen-campos-md.mjs` (`gen-campos.sh`), vigilada por el trabajo `campos-al-dia` |

- **Si cambias `postgres_schema.sql`, regenera en el mismo commit.**
- `gen-campos.sh` lee la **base viva**, no el fichero del esquema. El orden es `reset` (o
  `test:char:run`) y luego `gen-campos.sh`.
- La agrupación de los mapas con campos sale de los dos mapas escritos a mano
  (`complemento/mapa-completo.md` y `modelo/mapa-completo.md`). Si añades una tabla, dibújala en uno
  de los dos, dentro de su subgrupo, o el generador falla a propósito.
- Lo único que se escribe a mano es `docs/02-dominio-datos/anotaciones.json`: qué significa una
  tabla o una columna. Se inyecta como nota en el DBML, y el generador falla si nombras algo que no
  existe.
- El generador levanta su propio PostgreSQL desechable (no toca ninguna pila) y aplica el esquema
  con `ON_ERROR_STOP=1`: es lo que valida `postgres_schema.sql`.

### El mapa de las tablas — `scripts/docs/dominios.json` es la fuente única

Tres palabras, tres significados, y no se mezclan:

| | |
|---|---|
| **dominio** | de qué trata una tabla. Son **8**; de ahí salen los 8 diagramas y los 8 esquemas, y es donde vive su código |
| **nivel** | de qué depende. **0** (abajo) a **7** (arriba). De aquí sale el orden de lectura y la regla de las claves ajenas |
| **capa** | `routes` / `controllers` / `services` / `datos`, dentro del código de un dominio. Nada más |

Un texto heredado que diga «capa 3» habla de un nivel. No hay un tercer eje de «módulos»; no lo
introduzcas.

Cada tabla aparece una vez, dentro de su dominio, y su valor es su nivel. Dos reglas:

- **Nivel:** una clave ajena sólo apunta a su nivel o a uno inferior.
- **Propiedad:** una tabla la escribe un solo sitio, con dos escritores transversales declarados por
  nombre (el bootstrap y el editor genérico de `/admin`).

```bash
node scripts/docs/check-mapa-tablas.mjs
```

| | Qué caza |
|---|---|
| **0** | `dominios.json` vuelve a decir «tema» o «capa» |
| **A** | una tabla del esquema sin dominio, o en dos |
| **A-bis** | una tabla creada en el esquema de PostgreSQL equivocado |
| **B** | una clave ajena que sube de nivel |
| **C** | una tabla que escriben dos sitios, siendo nueva |
| **D** | un flujo que escribe un dominio que no declaró |
| **E** | una lectura que cruza dominios fuera de `datos/consulta/` |

- La D cuenta los dominios de un flujo por dos vías: las tablas que escribe él mismo y los dominios
  cuyo `datos/` importa. Importar la puerta (`index.js`) de un dominio para leer no cuenta.
- La exención de la C es por fichero, no por carpeta.
- Punto ciego de la C: `services/admin/SqlAdminService.js`, el editor genérico, construye el nombre
  de la tabla. Lo cubren el catálogo de `sqlTables.js` y la A-bis.
- C, D y E ignoran los comentarios (`sinProsa()` en `check-mapa-tablas.mjs`). Si escribes una puerta
  que busca nombres en el código, quítale los comentarios antes de buscar.
- **`_flujos`** son los ficheros que cruzan dominios por diseño, cada uno con los dominios que
  escribe y su motivo. Escriben tablas de dos o tres dominios en una misma transacción, que abre
  quien llama. La lista es cerrada: la D falla si un flujo escribe un dominio que no declaró, y avisa
  si declara uno que ya no escribe o si se quedó con uno solo (entonces se mueve a su dominio).
- Corre en CI en dos sitios: `docs-dbml.yml` (cambios de esquema y de mapa) y `backend-checks` de
  `cd-multienv.yml` (cambios de código).

Al tocar el mapa:

1. **Si añades una tabla, ponla en un dominio con su nivel**:
   `"<dominio>": { "tablas": { "<tabla>": <nivel> } }`. El generador y la puerta fallan a propósito
   si está en ninguno o en dos.
2. **Si la tabla nueva obliga a una clave ajena que sube, no está en el nivel que crees** o la
   relación va al revés.
3. **`_deuda_escritura` lleva el motivo de cada tabla con dos escritores y dice qué la cierra.** Se
   cierra quitando líneas; no añadas una para callar la puerta. La forma de cerrarlas es que el
   escritor de fuera pida por la puerta del dominio dueño en vez de escribir: el escritor sigue
   siendo uno y los demás son llamadores. Antes de inventar un módulo nuevo, mira si el dueño ya
   tiene lo que hace falta. Si mueves código, repasa las rutas que nombra la prosa de esa lista: la
   puerta la usa por nombre de tabla y no avisa de una ruta vencida.

El dominio no da un orden de lectura: hay cuatro parejas de dominios que se apuntan mutuamente
(identidad↔organización, plantillas↔procesos, plantillas↔tareas, firmas↔tareas). Para eso existe el
nivel.

### Las tablas viven en ocho esquemas de PostgreSQL, uno por dominio

En `public` sólo están las funciones de los disparadores. Una tabla vive en el esquema de su dominio:
`identidad.persons`, `firmas.signature_requests`, `plantillas.ediciones`. El `search_path` resuelve
los nombres sin cualificar, así que las consultas no necesitan el prefijo.

| | |
|---|---|
| Si **añades una tabla** | cualifícala con su dominio: `CREATE TABLE IF NOT EXISTS firmas.lo_que_sea (`. Sin el prefijo se crea en `identidad`, el primero del `search_path`. Lo caza la comprobación **A-bis** |
| Si **añades un dominio** | va en tres sitios: el `SET search_path` del esquema, `ESQUEMAS` en `config/postgres.js` y el mapa. Los compara `config/postgres.searchPath.test.js` |

- La lista de esquemas la usan tres pools: el de la aplicación (`config/postgres.js`), el del
  inicializador y el del harness de caracterización (`tests/characterization/lib/db.mjs`). Los dos
  últimos importan `ESQUEMAS`.
- **`postgres_schema.sql` describe la forma y no migra** (contrato `TD7-s`): no tiene `ALTER TABLE`,
  todo es `CREATE TABLE IF NOT EXISTS` con los `CHECK` en línea. Sobre una base que ya existe, un
  `CHECK` nuevo ni se aplica ni falla; un esquema recreado desde cero sí lo aplica. Una base
  anterior a los esquemas se resetea (`scripts/reset-system.sh dev`) o se reubica con
  `scripts/migrar-a-esquemas.sql` antes de arrancar; si no, se crean tablas nuevas y vacías en el
  esquema del dominio y las viejas quedan en `public`, en silencio.
- Cuatro programas quitan el esquema del nombre al leer el fichero: `postprocess-dbml.mjs`,
  `check-doc-modelo.mjs`, `postgres_schema.test.js` y los otros dos tests que lo leen. Comprueban la
  forma de la tabla; dónde vive lo comprueba la puerta.
- El esquema se aplica por nivel y no por dominio, porque ninguna relación sube de nivel y los
  dominios se necesitan mutuamente.

### Azimutt — el explorador interactivo (perfil `explorer`)

Las credenciales de conexión van aquí porque `CLAUDE.md` no se publica. En el sitio de `docs/` sólo
se nombran las variables. Son las de dev, que viven en `docker/.env.dev`.

```bash
bash scripts/stack.sh c --profile explorer up -d azimutt   # la app -> http://localhost:4900
npx -y azimutt@latest gateway                              # la PASARELA, en el host -> :4177
```

Luego, en Azimutt: «From database connection» y pegar la cadena de la pila que uses:

| Pila | Azimutt | Cadena de conexión |
|---|---|---|
| **A** | `:4700` | `postgresql://deasy:deasy@localhost:5432/deasy` |
| **B** | `:4800` | `postgresql://deasy:deasy@localhost:5532/deasy` |
| **C** | `:4900` | `postgresql://deasy:deasy@localhost:5632/deasy` |
| **D** | `:5000` | `postgresql://deasy:deasy@localhost:5732/deasy` |

1. **Sin la pasarela local no hay conexión viva**, y si no levantas la tuya Azimutt usa la alojada
   de ellos: tu cadena de conexión sale de tu máquina.
2. **La pasarela va en el host.** Se ata a `127.0.0.1` y no hay imagen publicada. Se apaga con Ctrl-C.
3. **`localhost:<puerto publicado>`, no `postgres:5432`**: quien conecta es la pasarela, desde el host.
4. **Importar el `.sql` no sirve**: da una foto y su parser se traga los `CREATE INDEX` y los triggers.
5. **El plan `free` no guarda proyectos.** Por eso el compose fija `ORGANIZATION_DEFAULT_PLAN`.

Son dos contenedores: la app y su propia base, separada de la del proyecto porque `test:char:run`
resetea la de dev. Van tras un perfil y no arrancan por defecto.

Azimutt lee en vivo cuando refrescas la fuente, y un layout guardado no incorpora tablas nuevas
solo. Es para explorar; la documentación son los diagramas generados, y su puerta es la del DBML.

### Backend

**Antes de crear, editar, mover o revisar algo en `backend/`, carga el skill `deasy-backend`.** Ahí
están las capas, el código por dominios, las transacciones, las reglas al mover código y el detalle
de cada puerta. Lo que sigue rige siempre:

```bash
bash scripts/docker-env.sh dev exec -T backend npm run test:unit          # unitarios, junto a su módulo
bash scripts/docker-env.sh dev exec -T backend npm run test:char:run      # contrato HTTP contra goldens
bash scripts/docker-env.sh dev exec -T backend npm run check:imports      # OBLIGATORIO tras mover código
bash scripts/docker-env.sh dev exec -T backend npm run check:sql-comments # OBLIGATORIO tras tocar SQL
bash scripts/docker-env.sh dev exec -T backend npm run check:sql-aliases  # OBLIGATORIO tras tocar SQL
bash scripts/docker-env.sh dev exec -T backend npm run check:instancias   # OBLIGATORIO: nada `new` al cargar un modulo
bash scripts/docker-env.sh dev exec -T backend npm run check:rutas        # OBLIGATORIO tras mover código: que las rutas resuelvan
bash scripts/docker-env.sh dev exec -T backend npm run test:unit:coverage # lcov para SonarQube
```

- El backend no tiene lint, pero sí tests: ejecútalos, no valides a mano.
- Los controllers son transporte: validan, llaman a un servicio y traducen a HTTP. Sin pool, sin SQL
  y sin transacciones.
- Una tabla la escribe sólo el `datos/` de su dominio dueño; lo que lee de otros dominios va en
  `datos/consulta/`. De un dominio sólo se importa su `index.js`.
- No instancies nada a nivel de módulo: se resuelve al primer uso.
- La transacción se abre con `conTransaccion`, en un servicio o un flujo.
- Las consultas van en plantilla de JavaScript, sin backticks en los comentarios `--`.
- `test:char:run` resetea la base. Si editaste un módulo, reinicia el backend antes de lanzarlo.

**Textos legales.** Viven sólo en el almacén (`deasy-legal`, con retención COMPLIANCE).

- El bootstrap los deja precargados como borrador (`precargarBorradores`, con `textosIniciales()`),
  uno por cada clase que no tenga ninguna fila, y no publica. Va después de `adoptarDelArchivo`.
- En el harness los publica `npm run test:char:legal`, que corre dentro de `test:char:fixture`
  después del bootstrap y antes del seed, usa la API del sistema y es idempotente.
- Los textos están en `backend/services/legal/textos/` y los goldens dependen de su contenido byte a
  byte.
- Los buckets los crea el backend. Si el archivo legal está vacío, el arranque lo avisa.

## Architecture

### Plan de calidad

`docs/planes/referencia/calidad-y-medicion.md` es el documento maestro de deuda técnica y
complejidad: mapa de fases con su estado (§5.0), línea base de SonarQube, ranking de ficheros y
funciones, y la lista de lo que no hay que tocar (§7: `sqlTables.js` y los falsos positivos de
Sonar). Léelo antes de proponer un refactor. Las fases se llaman A…I por el orden en que se
descubrieron.

- `docs/planes/referencia/cobertura.md` — la cobertura. El gate pide 80 % de lo nuevo, no 80 %
  global.
- `docs/planes/referencia/patrones-diseno.md` — cuándo usar un patrón de diseño y cuándo no. Léelo
  antes de proponer uno.

### SonarQube — cómo está montado

Las cifras (complejidad, incidencias, cobertura, ranking) viven en
`docs/planes/referencia/calidad-y-medicion.md` y cambian con cada escaneo: no las repliques aquí.

| Pieza | Dónde |
|---|---|
| Stack | `scripts/sonar/compose.yml` — SonarQube **community** + PostgreSQL 16, proyecto compose `deasy-sonar`, puerto **9002 → 9000** |
| Lanzador | `scripts/sonar/scan.sh` — `sonar-scanner-cli` dockerizado |
| Config | `sonar-project.properties` — `projectKey=deasy`; `sources=backend,frontend/src,signer,scripts`, con los tests declarados aparte |
| CI | `.github/workflows/sonar.yml` — `workflow_dispatch` |

```bash
docker compose -f scripts/sonar/compose.yml up -d           # levanta el servidor en :9002
SONAR_TOKEN=<token> bash scripts/sonar/scan.sh              # escanea (~1,5 min)
```

**Credenciales:** usuario `admin`, contraseña `Demo1234!Demo`. La API no acepta esa contraseña por
basic auth; todo va por token. Para emitir uno sin abrir la UI:

```bash
curl -s -c cj.txt -X POST "http://localhost:9002/api/authentication/login" \
     -d "login=admin" --data-urlencode "password=Demo1234!Demo"
XSRF=$(awk '/XSRF-TOKEN/{print $7}' cj.txt)
curl -s -b cj.txt -H "X-XSRF-TOKEN: $XSRF" -X POST \
     "http://localhost:9002/api/user_tokens/generate" -d "name=deasy-scan-$(git rev-parse --short HEAD)"
```
Sin el `X-XSRF-TOKEN` el `POST` da 401 aunque la cookie sea válida.

1. **Regenera los dos informes de cobertura antes de escanear** (`test:unit:coverage` en backend y
   frontend). Si no, Sonar lee los de la corrida anterior sin quejarse. Si las rutas `SF:` del lcov
   no son relativas a la raíz del repo, los descarta en silencio.
2. **Al consultar la API, filtra con `resolved=false`.**
3. **El escaneo se procesa después de subirse.** Espera a que `/api/ce/task?id=<id>` diga `SUCCESS`
   antes de consultar métricas.
4. **No toques `sonar.projectVersion`.** Mueve el New Code period y tira la serie histórica.

- El servidor es sólo local. El workflow de CI hace *skip* en verde mientras falten los secrets
  `SONAR_HOST_URL` y `SONAR_TOKEN`; publicarlo es una decisión de infraestructura pendiente.
- **Lo pendiente se marca `FIXME`, no `TODO`.** «Todo» es una palabra corriente en castellano y la
  regla `S1135` está excluida en `sonar-project.properties`. `FIXME` es `S1134` y pesa MAJOR.
- **Marcar no es arreglar.** Los falsos positivos se marcan en Sonar con justificación; hay varios
  que no hay que corregir (§7 del plan). Sonar rastrea la incidencia por el hash de la línea: un
  rename puro conserva la marca, reescribir la línea la pierde.

### Process engine (core domain)
Processes are modeled as `processes` + `process_definition_versions` + `process_target_rules` in PostgreSQL. The series → rule → flow model governs assignment: a series names the process, a rule distributes the process scope, and the flow distributes the steps. Templates (Jinja2) linked to a process determine whether it is document-producing.

### Modos de emisión de entregables (single / replicated / routed) — LEER `docs/arquitecturas/modelo-emision-entregables.md`
Cada plantilla ligada declara su modo en `vinculos.item_mode`:
- **single**: entregable + flujo (entrega/firma) predefinidos en la plantilla; 1 instancia al lanzar.
- **replicated**: flujo predefinido; el responsable crea N réplicas etiquetadas que heredan ese flujo.
- **routed**: sin flujo predefinido; el usuario define entrega + firma al instanciar (runtime).

Los tres modos están hechos. El editor de flujo en runtime es `useFlowBuilder.js` +
`GeneralTaskModal.vue`, materializado por `materializeRuntimeFlowForTaskItem`. Routed no autora flujo.

El **«Proceso por defecto»** es un routed para tareas ad-hoc que no pertenecen a ningún proceso
(cualquier usuario, en cualquier momento). No es «memorandums».

- **Resolvedores de paso:** `fill_flow_steps.resolver_type` y `signature_flow_steps.resolver_type`
  admiten sólo `task_assignee` («Responsable del entregable»), `cargo_in_scope` («Por cargo») y
  `specific_person`. Una plantilla *official* autora los dos primeros; *ad_hoc* añade el tercero.
- **Ámbitos:** `unit_scope_type` admite `unit_exact`, `unit_subtree`, `unit_type`, `all_units` y
  `context_exact`.
- **No borres los `case` de `document_owner` del camino de ejecución.** El `CHECK` cubre la columna
  `resolver_type`, pero el JSONB `signature_flow_steps.signers` no lo valida nadie y manda sobre
  ella: un paso legado puede traer ese valor, y sin el `case` no firmaría nadie, en silencio. Es el
  defecto 1.19, con su plan de cierre (filtrar y migrar, en ese orden).
- Criterio: lo que la web no autora, no existe.

## El entregable: qué se debe, quién lo debe, qué se produjo

| Pregunta | Dónde vive |
|---|---|
| **Qué se debe** | `task_items`. Su identidad es *(tarea, plantilla, puesto que lo produce)* |
| **Quién lo debe** | `task_item_tenures` — una fila por turno, con quién, en calidad de qué puesto, desde y hasta cuándo |
| **Qué se produjo** | `document_versions` (la ronda: llenar → firmar) + `document_version_uploads` (cada corrección del archivo, con su autor) |

No existen `task_assignments`, `task_item_handovers` ni `documents`.

1. **`task_items.assigned_person_id` es una caché.** Su único escritor es el trigger
   `trg_task_item_tenures_sync`, y en el editor genérico es de sólo lectura. Para mover el
   responsable está el traspaso, no un `UPDATE`.
2. **`responsible_position_id` es obligatorio.** Es el ancla (el puesto, no la persona) y el punto
   por el que enganchan los cuatro caminos de relevo. Si el lanzamiento no encuentra a nadie, no
   crea el entregable.
3. **El relevo automático llega hasta antes de la fase de firma.** Esa lista de estados está
   duplicada en JavaScript (`DOCUMENT_RELAYABLE_STATUSES`) y en el SQL de los triggers. La vigila
   `DocumentStateService.test.js`, que lee el fichero del esquema y compara.
4. **Las solicitudes pendientes siguen al responsable**, pero sólo las resueltas por
   `task_assignee`. La regla es alinear al vigente: un relevo pasa por un estado intermedio sin
   persona.
5. **El «Para:» no existe.** El destinatario se deriva del flujo de firma. Un envío sin flujo se
   rechaza.

El diseño y las decisiones, en
[`docs/planes/plan_data/asignacion-y-relevo.md`](docs/planes/plan_data/asignacion-y-relevo.md).

## Environments & ports
`dev` proxy: HTTP `8088` / HTTPS `8443` (API under `/api/deasy/v1`). Direct backend dev port is `3030`. Per-env infra ports (PostgreSQL/RabbitMQ/almacén/Signer) are listed in `docs/07-despliegue/COMANDOS_PROYECTO.md`.

Env config: `docker/.env` + per-env `docker/.env.<env>`; reference model is `docker/.env_model`. Frontend uses `VITE_API_BASE_URL` (`/api` behind the Nginx proxy in Docker).

**Topes de la firma en lote.** `client_max_body_size` de `location /api/` vale **200m** en
`nginx/app-conf.d/` y en `nginx/ingress-conf.d/` (los dos bloques), y va emparejado con
`MAX_DOCUMENTOS_POR_LOTE` de `backend/dominios/firmas/routes/index.js` (**200**): el primero acota
los bytes y el segundo los documentos. Si subes uno, sube el otro. Cuando nginx corta responde 413
con HTML, no JSON. Detalle en
[`docs/src/content/docs/complemento/firma-en-lote.md`](docs/src/content/docs/complemento/firma-en-lote.md).

**Temporales de multer.** Los PDF subidos quedan en `os.tmpdir()` y los suelta el `finally` de
`processSinglePdfSigning`; todo camino que conteste antes los libera con `liberarTemporales`
(`dominios/firmas/controllers/firma_controller.js`). El `finally` de `batch/start` no puede ser
incondicional: ese lote se firma en segundo plano y los ficheros hacen falta después del 202.

## CI/CD
`.github/workflows/cd-multienv.yml`: push to `develop` publishes `dev`-tagged images (no deploy); `qa` and `main` publish `qa`/`prod` images and deploy when `DEPLOY_DELIVERY_MODE=gh-actions`. Published images: `deasy-backend`, `deasy-frontend`, `deasy-signer`, `deasy-analytics`.

Branching: work happens on `develop`; `main` is the production branch.
