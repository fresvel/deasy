---
title: "Cosas que te van a confundir"
description: "Lo que parece un fallo y no lo es. La página que ahorra más tiempo del repositorio."
sidebar:
  order: 10
---
Esta lista ahorra horas. Son incoherencias reales del repositorio, verificadas.

1.  **`backend/README.md` esta obsoleto.** Habla de MongoDB (`URI_MONGO`), MariaDB y puerto 3000. El código usa PostgreSQL y el puerto 3030. **El `CLAUDE.md` es la fuente fiable**, no los README.

2.  **El `README.md` raiz enlaza documentos que ya no existen** (`docs/02-dominio-datos/modelo-datos.md`, `MER_SQL.sql`, `docs/01-arquitectura/`). Están en `docs/docs-md-antiguos/`. Hoy `docs/02-dominio-datos/` tiene `consolidado.dbml` (63 KB, 78 tablas y 164 relaciones), la carpeta `dominios/` con los ocho DBML por dominio, y `anotaciones.json`. Los dos primeros son **artefactos generados** por `scripts/docs/gen-dbml.sh`; el único que se escribe a mano es `anotaciones.json`.

3.  **`amqplib` esta en `package.json` pero no se importa en ningun sitio.** Es una dependencia muerta: la integración real con RabbitMQ es por su API HTTP de gestion.

4.  **`sqlTables.js` declara campos de `ediciones` que ya no son columnas de esa tabla** (`template_code`, `display_name`, `description`, `template_scope`, `owner_person_id`, `owner_process_id`). **No es un bug**: `SqlAdminService` los rutea por JOIN a `catalogo_documental`, exponiendolos con los mismos nombres (`d.code AS template_code`). Es una fachada deliberada. **Pero sólo para leer**: `update()` escribe en `ediciones`, y editarlos devolvía el error crudo de PostgreSQL (medido el 2026-12-04, F25.P9.T24). Desde F25.P9.T29 los seis son de sólo lectura en esa fachada; se editan por el modal de la plantilla y por renombrar la personal. Ojo: **`generador_id` ya NO es parte de esa fachada** — estaba en la lista hasta el frente 23 y hoy es columna física de `ediciones`, que era el sitio al que la fachada apuntaba.

5.  **“Entregable” significa dos cosas** según el contexto: `task_items` (la instancia) y `catalogo_documental` (la identidad de la plantilla).

6.  **Las fases del plan de calidad se llaman A, B, C... por el orden en que se descubrieron**, no por prioridad ni por tema.

7.  **`test:char:run` resetea la base de dev.**

8.  **El radio es la escala de Tailwind y hoy son tres pasos.** Esto decia lo contrario —que `rounded-lg` valia 16px y la escala estaba invertida porque `theme.css` pisaba el espacio de nombres `--radius-*`— y **era cierto hasta que se arreglo**: ese fichero ya no existe y `--radius-lg` vale `.5rem`, o sea los 8px de Tailwind. Lo que sorprende ahora es otra cosa: de los 22 valores de radio que llego a haber, el 81% de los usos ya estaba en **tres** (16, 12 y la pastilla), y el resto era la misma pieza escrita de varias maneras. Queda **un** radio arbitrario en todo el frontend, y es relativo a proposito (`5%`, escala con su caja); lo sostiene `check:no-arbitrary` con techo.

9.  **No existe `artifact_stage`** pese a estar descrito en la documentación de arquitectura. La realidad es `ediciones.lifecycle_state` con tres valores.

10. **No hay tabla de auditoria transversal.** Solo bitacoras especificas por dominio.

11. ~~**`docker/docs/Dockerfile` es una imagen huerfana**~~ — **RESUELTO.** Hoy `docs` es un servicio de primera clase en `docker/compose.dev.yml`, y este sitio se sirve desde ahi.

12. **`docker/README.md` documenta puertos de RabbitMQ en qa y prod que los overlays ya no publican.**

13. ~~**El router de `/notifications` duplica dos endpoints de `chat_router.js`**~~ — **RESUELTO** el 2026-12-01: nadie usaba ni unos ni otros (las notificaciones llegan por Socket.IO) y se retiraron los cuatro. El mismo día se retiraron dos routers idénticos para `/program` y `/units`, abiertos sin sesión.

14. **`backend/public/` esta vacia** pese a montarse con `express.static`.

15. ~~**Coexisten dos configuraciones de ESLint en el frontend**~~ — **RESUELTO**, `.eslintrc.js` ya no existe. Lo que sigue describe el problema de entonces:: `eslint.config.cjs` (flat config, la efectiva con ESLint 10) y `.eslintrc.js` (legacy, residual e inerte).

16. **No hay `.env` dentro de `frontend/` ni de `backend/`**: viven en `docker/`, y el modelo de referencia es `docker/.env_model`.

17. **`ad_hoc` y `user_added` suenan igual y son DOS EJES DISTINTOS.** `catalogo_documental.template_scope` (`official` | `ad_hoc`) dice **de quien es el papel**; `task_items.origin_kind` (`process_defined` | `user_added`) dice **de donde vino la obligacion**. Son independientes, y se combinan: lo que una persona crea a mano (`user_added`) puede llevar un formato `official` —otra entrega de una obligacion de emision multiple, un memorando—, uno `ad_hoc` —el encargo con una plantilla propia— o ninguno —el encargo solo con instrucciones—. La confusion esta tambien **en la pantalla**: el modal de borrador rotula el eje del formato con las palabras del otro (*«De usuario (ad-hoc)»* / *«De proceso (oficial)»*), y el presentador deja uno de los dos valores en latin. Los cuatro nombres estan decididos para cambiar a `origen` (`lanzamiento` | `encargo`) y `propiedad` (`institucional` | `personal`), que es la distincion que `emails.tipo` ya nombra asi.

## Usuarios y accesos de referencia

Los crea el **bootstrap** (`/setup` → «usar datos de ejemplo»). **No hay ningún seed SQL
alternativo.** Son tres perfiles: **admin**, **gestor** y **usuario**.

Las cédulas y contraseñas están en `CLAUDE.md`, en la raíz del repositorio — **no aquí, porque
esta página es pública**. Un aviso que sí conviene tener a mano:

- El **gestor y el admin tienen además rol de usuario**.
- **Las personas del organigrama de ejemplo también entran.** Los datos de ejemplo crean una persona
  por puesto, con el rol de usuario, su correo y un teléfono con un canal ya verificado, que es lo
  que el registro exige para dejar pasar. El correo se puede recordar: el cargo y las
  siglas de su unidad, como `coordinador.ti@domain.com` o `director.sb@domain.com` (Salud y
  Bienestar); cuando el cargo tiene varios puestos en la unidad lleva además el número de puesto,
  como `docente.ti01@domain.com` a `docente.ti08@domain.com`. Sirven para probar algo entre dos personas con cargo; de
  las tres de referencia, sólo el usuario ocupa uno. Hasta el 2026-12-04 no tenían teléfono y se
  quedaban en «Confirma tu teléfono» sin salida.

:::note[La cuenta que solo administra no tiene espacio de usuario]

`/home`, `/home/documentos`, `/home/firmas`, `/home/plantillas` y `/perfil` con todas sus hijas llevan
`meta: { requiresUserSpace: true }`. El guard redirige a `/admin` solo a quien tiene el rol de código `administrador`
**sin** el rol `usuario`. El admin de ejemplo lleva los dos roles, así que los tres usuarios de
referencia entran. Sin datos de ejemplo, el bootstrap pregunta si la cuenta administradora es
también de un usuario.

:::

Puertos de `dev`: proxy HTTP **8088** y HTTPS **8443** (la API bajo `/api/deasy/v1`); el puerto
directo del backend es **3030**. SonarQube corre en el **9002** y sus credenciales están también en
`CLAUDE.md`; ojo, porque **su API no acepta la contraseña por basic auth**: todo va por token.
