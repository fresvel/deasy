# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Aquí está lo que rige siempre. El detalle de cada área vive en un skill del proyecto
(`.claude/skills/`), y la historia de cada decisión en `docs/planes/` y en git.

## Qué skill cargar según dónde trabajes

**Carga el skill antes de tocar el área.** Si el trabajo cruza varias, carga los de todas.

| Si vas a tocar | Carga |
|---|---|
| `backend/` | `deasy-backend` |
| `frontend/` | `deasy-frontend`, y `tailadmin-ui` para paleta y recetas de componentes |
| La imagen de una tarjeta de menú o del botón del chat | `deasy-ilustraciones` |
| `postgres_schema.sql`, tablas, procesos, plantillas, tareas o entregables | `deasy-datos` |
| `signer/`, `backend/dominios/firmas/` o el marcador de firma | `deasy-firmas` |
| `docs/` o un cambio que el sitio describe | `deasy-docs` |
| `docker/`, `nginx/`, despliegue o `.github/workflows/` | `deasy-infra` |
| Tests, cobertura, complejidad o SonarQube | `deasy-calidad` |
| Un defecto reportado | `fresvel-code` (global) |
| Un refactor o un patrón de diseño | `refactoring-guru` (global) |
| Un plan o un frente de `docs/planes/` | `plan-trabajo` (global) |

## Usuarios de referencia

Todo el sistema está dockerizado. `scripts/docker-env.sh` levanta entornos y ejecuta comandos dentro de los contenedores.

Los usuarios de referencia los crea el bootstrap (`/setup` → «usar datos de ejemplo»). No hay seed SQL alternativo. Se entra **por correo**; el documento de identidad no sirve para iniciar sesión.

| Usuario | Correo | Contraseña | Documento (para consultas SQL) | Marcador de firma |
|---|---|---|---|---|
| admin (también tiene rol de usuario) | `admin@domain.com` | `Demo1234!` | `1234567897` | `!-FIRMAdemo1-!` |
| gestor (también tiene rol de usuario) | `gestor@domain.com` | `Demo1234!` | `0927654327` | `!-FIRMAdemo2-!` |
| usuario | `usuario@domain.com` | `Demo1234!` | `1122334459` | `!-FIRMAdemo3-!` |

**Las personas del organigrama de ejemplo también entran** (40, una por puesto, con el rol de usuario y contraseña `Demo1234!`). De las tres de arriba sólo el usuario ocupa un cargo, así que para probar algo entre dos personas con cargo se usan éstas:

| Quién | Correo |
|---|---|
| Docentes de Tecnologías de la Información, puestos 1 a 8 | `docente.ti01@domain.com` … `docente.ti08@domain.com` |
| Docentes de Sistemas de Información, puestos 1 a 8 | `docente.si01@domain.com` … `docente.si08@domain.com` |
| El resto: cargo y siglas de su unidad | `coordinador.ti@domain.com`, `asistente.si@domain.com`, `director.dde@domain.com`, `director.sb@domain.com`, `jefe.tthh@domain.com`, `prorrector.prec@domain.com` |

Las siglas son el slug de la unidad si ya lo es (PREC, DDE, DIVI, TTHH, CAE, EHIC) y, si no, las iniciales de su nombre: `ti`, `si`, `sb` (Salud y Bienestar), `des`, `ftt`, `ne`. El número de puesto, con dos cifras, sólo va cuando el cargo tiene varios puestos en la unidad. La regla está en `correoDeEjemplo` de `backend/services/system/genericCatalog.js`.

- Todas esas personas (las tres y las del organigrama) salen del bootstrap con un **certificado de firma de prueba** autofirmado y predeterminado, de contraseña `Demo1234!` (`preconfig.certificados_de_prueba`, `dominios/identidad/services/certificadosDePrueba.js`). Son autofirmados, así que el firmador sólo los acepta con «Permitir certificados no validados» activado en el modal de firma. Para reemitirlos: `npm run seed:certs -- --force` en el backend.
- Los marcadores de firma de prueba son fijos y están en dos sitios que van juntos:
  `SystemBootstrapView.vue` y `tests/characterization/setup/bootstrap_system.mjs`.
- El JWT cambia en cada login y caduca a las 2 h.
- Los tres entran al espacio de usuario (`/home`, `/perfil` y sus hijas). El router sólo deja fuera a la cuenta que únicamente administra (rol Administrador sin el rol Usuario: desde F33.P2.T7 el Administrador no tiene permisos de lo propio), que el bootstrap crea si, sin datos de ejemplo, se responde que no a «Esta cuenta también es de un usuario».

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
(`~/Documentos/Pucese/deasy`, que está en `develop`). Antes de tocar un fichero se crea el suyo, con rama propia salida de `develop`:

```bash
git worktree list                                            # ¿qué hay ya, y en qué rama?
git worktree add -b <rama> ../deasy-<algo> develop           # el tuyo, desde develop
cd ../deasy-<algo> && bash scripts/stack.sh <letra> up -d    # y su pila, desde ESE worktree
```

Al terminar: commit en la rama → `merge --ff-only` en `develop` → `stack.sh <letra> down` →
`git worktree remove` + `git branch -d`. **El push lo hace el usuario.**

Es obligatorio porque aquí trabajan varias sesiones a la vez. Dos que editen el mismo árbol se pisan los ficheros sin conflicto de git, y además comparten la pila: un `test:char:run` resetea la base que la otra está usando. La rama separada permite descartar el trabajo entero si sale mal.

En el principal sólo se queda lo que no cambia el árbol: leer, medir, consultar la base y responder preguntas. En cuanto vayas a escribir, código o documentación, worktree. Si el usuario te asigna uno («trabaja en `deasy-defectos`»), ése, y no toques los demás.

### ⛔ Regla de salida: cómo se entrega lo que acabas de hacer

Estas tres reglas están aquí, además de en el `CLAUDE.md` de su carpeta, porque los `CLAUDE.md` de carpeta se inyectan una sola vez y una compactación se los lleva. El detalle, los precedentes y los ejemplos siguen siendo normativos y viven en su carpeta.

**1 · Cerraste una tarea de un plan → enseña el avance en ese turno.** No al cerrar la fase ni cuando lo pidan. Son dos tablas: el mapa completo (una fila por fase, con sus tareas en la segunda columna y el estado pegado a cada nombre) y el detalle de la fase en curso (una fila por tarea, con qué entrega). Di siempre de qué nivel hablas (frente, fase o tarea), recuenta el denominador antes de enseñarlo y no colapses varias tareas en una fila.
→ Formato exacto: **§6 de [`docs/planes/CLAUDE.md`](docs/planes/CLAUDE.md)**.

El avance de un frente convertido no se cuenta a mano: lo imprime `plan estado <frente>` (skill `plan-trabajo`), y su puerta es `PLAN_RAIZ=docs/planes python3 docs/planes/herramienta/plan verificar`, que corre en CI. Qué frentes están convertidos lo dice [`docs/planes/INDICE.md`](docs/planes/INDICE.md), que es generado.

**2 · Entregaste un cambio visual → van cuatro cosas, aunque parezca trivial.**
**(a)** la auditoría que lo motivó, con cifras: cuántos hay, cuántos no conformaban, cuántos quedan;
**(b)** el antes y el después medidos: valores computados, diff del CSS construido o
`scripts/css-huella.mjs`; 
**(c)** la ruta exacta: la URL más profunda a la que el router llegue solo, con protocolo y puerto de tu pila, con qué usuario y contraseña, y sólo los clics que la URL no puede
sustituir (abrir un modal, elegir una fila); 
**(d)** lo que no pudiste verificar, y por qué.

«Mira los campos», «revisa el admin» y «la raíz más cuatro clics» no son rutas: las pestañas de admin son segmentos de ruta. Si el cambio toca varias pantallas, se dan las rutas de todas.
→ Ejemplos y trampas del instrumental: skill **`deasy-frontend`**, §4.

**3 · Cambiaste el comportamiento o el modelo → la documentación publicada va en el mismo commit.**
No sólo el plan: el sitio, `docs/src/content/docs/`. Hay puerta en CI (`docs-links.yml`), pero no basta por sí sola:

```bash
node scripts/docs/check-doc-modelo.mjs             # comprueba
node scripts/docs/check-doc-modelo.mjs --update    # re-graba las huellas, DESPUÉS de revisar
node scripts/docs/check-diagramas-coherentes.mjs   # que la misma tabla no se dibuje de dos formas
node scripts/docs/check-enlaces-internos.mjs       # enlaces entre páginas del sitio
```

El detalle de cada puerta de documentación está en el skill `deasy-docs`.

### Pilas paralelas: A, B, C y D — `scripts/stack.sh`

Si hay varias sesiones trabajando a la vez, cada una necesita su pila. Los montajes de código son relativos (`../backend:/app/backend`), así que levantar `dev` desde otro worktree recrea los mismos contenedores apuntando al código nuevo, sin crear una pila distinta.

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

- **La pila A es la `dev`.** Mismo proyecto, volúmenes y puertos: `docker-env.sh dev` y `stack.sh a` son la misma. No hay una quinta pila.
- Cada pila tiene base, almacén, RabbitMQ, `node_modules` y red propios.
- **La pila vive con su worktree, no con la sesión.** Se baja (`stack.sh <letra> down`) el día que se retira el worktree que monta, y entonces es obligatorio: si no, la letra queda ocupada. Si te vas y tu worktree sigue vivo, `stack.sh <letra> stop`: libera la RAM y conserva volúmenes, base y `node_modules`; `start` la devuelve en segundos.
- El primer `up --build` de cada pila cuesta un `npm install` completo, porque el volumen de
  `node_modules` es suyo.
- `stack.sh` comprueba que la pila que vas a usar monta el worktree desde el que la llamas y se niega si no coincide, salvo en `down`/`status`/`ps`/`config`. Para saltárselo a sabiendas,
  `DEASY_STACK_FORCE=1`.
- `docker/compose.dev.yml` parametriza puertos y nombres de volumen con `${…:-dev}`: sin variables se comporta como la pila A.

**Al encargar trabajo a un subagente, dile qué pila usar** («usa la pila B») y que anteponga
`bash scripts/stack.sh b` a todo. Si no se lo dices, usará la A.

## Lo que rige siempre, por área

### Backend

**Antes de crear, editar, mover o revisar algo en `backend/`, carga el skill `deasy-backend`.** Ahí están las capas, el código por dominios, las transacciones, las reglas al mover código y el detalle de cada puerta. Lo que sigue rige siempre:

```bash
bash scripts/docker-env.sh dev exec -T backend npm run test:unit          # unitarios, junto a su módulo
bash scripts/docker-env.sh dev exec -T backend npm run test:char:run      # contrato HTTP contra goldens
bash scripts/docker-env.sh dev exec -T backend npm run check:todo         # TODAS las puertas de abajo en un comando, con resumen
bash scripts/docker-env.sh dev exec -T backend npm run check:imports      # OBLIGATORIO tras mover código
bash scripts/docker-env.sh dev exec -T backend npm run check:sql-comments # OBLIGATORIO tras tocar SQL
bash scripts/docker-env.sh dev exec -T backend npm run check:sql-aliases  # OBLIGATORIO tras tocar SQL
bash scripts/docker-env.sh dev exec -T backend npm run check:instancias   # OBLIGATORIO: nada `new` al cargar un modulo
bash scripts/docker-env.sh dev exec -T backend npm run check:rutas        # OBLIGATORIO tras mover código: que las rutas resuelvan
bash scripts/docker-env.sh dev exec -T backend npm run test:unit:coverage # lcov para SonarQube
```

- El backend no tiene lint, pero sí tests: ejecútalos, no valides a mano.
- Los controllers son transporte: validan, llaman a un servicio y traducen a HTTP. Sin pool, sin SQL y sin transacciones.
- Una tabla la escribe sólo el `datos/` de su dominio dueño; lo que lee de otros dominios va en `datos/consulta/`. De un dominio sólo se importa su `index.js`.
- No instancies nada a nivel de módulo: se resuelve al primer uso.
- La transacción se abre con `conTransaccion`, en un servicio o un flujo.
- Las consultas van en plantilla de JavaScript, sin backticks en los comentarios `--`.
- `test:char:run` resetea la base. Si editaste un módulo, reinicia el backend antes de lanzarlo.

### Frontend

**Antes de crear, editar o revisar algo en `frontend/`, carga el skill `deasy-frontend`.**

```bash
bash scripts/docker-env.sh dev exec -T frontend pnpm run lint       # build + eslint + todas las puertas + stylelint
bash scripts/docker-env.sh dev exec -T frontend pnpm run test:unit  # vitest run
```

- Para cambios de frontend: lint + `test:unit`, y además verificar en el navegador. Ni el build, ni el lint, ni los tests ven un estilo roto.
- Ningún color a mano: se escribe el token semántico (`--color-*` en `tokens.css`).
- `dark:` está prohibido, `z-index` va siempre con nombre y un modal no declara altura.
- No hay estilos en línea ni `<style scoped>`.
- La pantalla dice lo que dice el modelo (`check:vocabulario-pantalla`).
- Las dependencias se instalan dentro del contenedor.

### Modelo de datos

**Antes de tocar el esquema o una tabla, carga el skill `deasy-datos`.**

- Las tablas viven en ocho esquemas de PostgreSQL, uno por dominio. Una tabla nueva se crea
  cualificada (`firmas.lo_que_sea`) y se declara en `scripts/docs/dominios.json` con su nivel.
- Una clave ajena sólo apunta a su nivel o a uno inferior, y una tabla la escribe un solo sitio. Lo comprueba `node scripts/docs/check-mapa-tablas.mjs`.
- El DBML, los diagramas y las páginas de mapa y de campos son generados: no se editan. Si cambias
  `postgres_schema.sql`, `bash scripts/docs/gen-dbml.sh` va en el mismo commit.
- `postgres_schema.sql` describe la forma y no migra una base existente.

### Tests

- Unitario: junto al módulo, `<modulo>.test.js` o `.test.mjs`. Caracterización:
  `backend/tests/characterization/flows/<flujo>.test.mjs`. No uses `*.spec.js`.
- Un refactor no cambia un golden. Una suite que no arranca cuenta como fallo.
- Dónde cae cada glob, cobertura y SonarQube: skill `deasy-calidad`.

### Firma

- El tope de cuerpo de nginx (`client_max_body_size`, 200m) y `MAX_DOCUMENTOS_POR_LOTE` (200) van emparejados: si subes uno, sube el otro. Detalle en el skill `deasy-firmas`.

## Environments & ports

`dev` proxy: HTTP `8088` / HTTPS `8443` (API under `/api/deasy/v1`). Direct backend dev port is `3030`. Per-env infra ports (PostgreSQL/RabbitMQ/almacén/Signer) are listed in `docs/07-despliegue/COMANDOS_PROYECTO.md`.

Branching: work happens on `develop`; `main` is the production branch. El push lo hace el usuario.
