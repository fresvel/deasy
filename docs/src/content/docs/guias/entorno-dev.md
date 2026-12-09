---
title: Levantar el entorno de desarrollo
description: Cómo arrancar la pila de Docker, y cómo trabajar en paralelo con las pilas A–D sin pisar a nadie.
sidebar:
  order: 1
---

Todo el sistema está dockerizado. No se ejecuta `npm` ni `pnpm` en el host: los binarios,
las versiones de Node y los `node_modules` viven dentro de los contenedores.

## Arrancar

```bash
bash scripts/docker-env.sh dev up -d --build
bash scripts/docker-env.sh dev ps
bash scripts/docker-env.sh dev logs -f backend
```

Con eso tienes la aplicación en `http://localhost:8088` (o `https://localhost:8443`) y
esta documentación en `http://localhost:4321`.

## Antes de cambiar código: tu propio worktree

**Quien va a modificar el repositorio no trabaja en el worktree principal.** Se crea el suyo,
con rama salida de `develop`, y levanta su pila desde ahí:

```bash
git worktree add -b <rama> ../deasy-<algo> develop
cd ../deasy-<algo> && bash scripts/stack.sh <letra> up -d
```

No es ceremonia: dos personas —o dos sesiones— sobre el mismo árbol **no chocan con un
conflicto de git, simplemente la última escritura gana**, y además comparten pila, donde un
`test:char:run` **resetea la base que la otra está usando**. Al terminar: `merge --ff-only`
en `develop`, `stack.sh <letra> down` y `git worktree remove`.

## Trabajar en paralelo: las pilas A–D

**Si hay varias sesiones trabajando a la vez, cada una necesita su pila.** Los montajes de
código son *relativos* (`../backend:/app/backend`), así que levantar `dev` desde otro
worktree **no crea una pila nueva: recrea los mismos contenedores apuntando al código
nuevo**. Ya pasó tres veces, y las dos primeras se midieron pruebas contra código ajeno
sin que nadie se enterara.

```bash
bash scripts/stack.sh status                              # qué pila hay y qué worktree monta
bash scripts/stack.sh c up -d --build                     # levanta la pila C con ESTE worktree
bash scripts/stack.sh c exec -T backend npm run test:unit
bash scripts/stack.sh c stop                              # te vas por hoy, el worktree sigue
bash scripts/stack.sh c down                              # al RETIRAR el worktree que monta
```

| Pila | Proyecto | proxy | https | postgres | almacen | signer | rabbit | rabbit-ui | docs | azimutt |
|---|---|---|---|---|---|---|---|---|---|---|
| **A** | `deasy-dev` | 8088 | 8443 | 5432 | 9000 | 4000 | 5672 | 15672 | 4321 | 4700 |
| **B** | `deasy-b` | 8188 | 8543 | 5532 | 9100 | 4100 | 5772 | 15772 | 4421 | 4800 |
| **C** | `deasy-c` | 8288 | 8643 | 5632 | 9200 | 4200 | 5872 | 15872 | 4521 | 4900 |
| **D** | `deasy-d` | 8388 | 8743 | 5732 | 9300 | 4300 | 5972 | 15972 | 4621 | 5000 |

Una pila publica **ocho** puertos. Hasta noviembre de 2026 eran nueve: el noveno era la consola web
de MinIO, que se fue con él (el almacén es ahora Versity Gateway, sin consola). **Azimutt es aparte y
no arranca por defecto**: vive tras el perfil
`explorer` (`bash scripts/stack.sh c --profile explorer up -d azimutt`).

Detalles que cuestan tiempo si no se saben:

- **La pila A ES la `dev` de siempre.** `docker-env.sh dev` y `stack.sh a` son la misma
  pila; no hay una quinta.
- Cada pila tiene **base, el almacén, RabbitMQ, `node_modules` y red propios**. Compartirlos era
  el fallo: con el mismo volumen de Postgres, un `test:char:run` **resetea la base de la
  otra sesión**.
- **La pila vive con su worktree, no con la sesión.** Se baja (`down`) el día que se retira
  el worktree que monta, no al terminar una tanda de trabajo: el primer `up --build` cuesta
  un `npm install` completo y volver a pagarlo cada mañana no compensa. Si te vas y tu
  worktree sigue, **`stop`** — libera la RAM y conserva base, volúmenes y `node_modules`.
  Cuatro pilas son **32 contenedores** —ocho servicios cada una—, así que dejar corriendo la que no usas sigue sin tener
  sentido; pero `stop` no es `down`.
- El primer `up --build` de cada pila cuesta un `npm install` completo, porque el volumen de
  `node_modules` es suyo. A partir de ahí es rápido.
- `stack.sh` **comprueba** que la pila que vas a usar monta el worktree desde el que la
  llamas, y se niega si no coincide. Para saltárselo a sabiendas, `DEASY_STACK_FORCE=1`.

## Usuarios de referencia

Los crea el bootstrap (`/setup` → «usar datos de ejemplo»); no hay ningún seed SQL alternativo.
Son tres: **admin**, **gestor** y **usuario**.

Las cédulas y contraseñas están en `CLAUDE.md`, en la raíz del repositorio — **no aquí, porque
esta página es pública**. Un aviso que sí conviene tener a mano:

- Los tres entran al espacio de usuario (`/home`, `/perfil`). El router sólo deja fuera a la cuenta
  que únicamente administra: el rol Administrador sin el rol Usuario, que no es el caso del admin de
  ejemplo.
- Todos, también las personas del organigrama de ejemplo, salen del bootstrap con un certificado de
  firma de prueba (autofirmado, con la misma contraseña que su cuenta), así que pueden firmar sin
  subir un `.p12`. Como son autofirmados, ninguna raíz de confianza los respalda: el firmador sólo
  los acepta con «Permitir certificados no validados» activado en el modal de firma. Para
  reemitirlos: `npm run seed:certs -- --force` dentro del backend.
- `/setup` con datos de ejemplo deja además **actividad de ejemplo** en Tecnologías de la
  Información: los dos procesos periódicos lanzados, requerimientos e informes en estados
  variados, encargos, un memorando, un oficio y documentos terminados (uno firmado de verdad) y
  rechazados. Para verla, entra como `coordinador.ti`, `docente.ti02` o `director.ehic`. Qué siembra
  exactamente, en [La siembra](/modelo/siembra/#la-actividad-de-ejemplo). El harness de
  caracterización no la siembra.

## Editar esta documentación

Es el mismo bucle que el del código:

1. Levanta el servicio: `bash scripts/docker-env.sh dev up -d docs`
2. Abre `http://localhost:4321`
3. Edita cualquier fichero de `docs/src/content/docs/` con tu editor de siempre
4. Guarda — el navegador se recarga solo

La carpeta **es** la URL: `docs/src/content/docs/guias/entorno-dev.md` se publica en
`/guias/entorno-dev`. No hay que registrar la página en ningún sitio, y el menú lateral se
llena solo porque el grupo «Guías» está configurado con `autogenerate`.

:::caution[Dependencias nuevas]
El volumen de `node_modules` **sombrea** el de la imagen. Si añades una dependencia al
sitio, instálala **dentro del contenedor** — un `pnpm install` en el host no se ve dentro:

```bash
bash scripts/docker-env.sh dev exec docs pnpm add <paquete>
```
:::

