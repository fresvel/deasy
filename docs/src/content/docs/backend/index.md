---
title: "El backend: capas y routers"
description: "La regla no negociable —los controllers son transporte, no lógica— y el inventario de los catorce routers."
sidebar:
  order: 0
---
Es la pieza mas grande: unas **34.400 líneas** de JavaScript **ESM** (`import` y `export`, no `require`), Express 5, sin ORM.

## Las capas y la regla no negociable del proyecto

```mermaid
%% diagrama 03 — las cuatro capas del backend, de la URL al acceso a datos
flowchart TD
    ROUTES["routes/ — #quot;que URL?#quot;<br/>Solo define paths y encadena middlewares"]
    CONTROLLERS["controllers/ — #quot;transporte#quot;<br/>Valida entrada, llama a UN servicio, responde HTTP"]
    SERVICES["services/ — #quot;la logica#quot;<br/>Reglas de negocio, transacciones, maquinas de estado"]
    POSTGRES["config/postgres.js<br/>Acceso a datos (pool de conexiones)"]

    ROUTES --> CONTROLLERS
    CONTROLLERS --> SERVICES
    SERVICES --> POSTGRES
```

El fichero `CLAUDE.md` del repositorio lo dice sin rodeos: **“Los controllers son transporte, no lógica”**. Si un controller pasa de unas 40 líneas o abre una transacción, hay que extraer un servicio. Esto no siempre se ha respetado — hay infractores historicos como `user_controler.js` con 1.513 líneas — y están catalogados como deuda tecnica en `docs/planes/referencia/calidad-y-medicion.md`.

### Que hay dentro de cada capa

- **`routes/`**: 14 ficheros planos (`user_router.js`, `sign_router.js`, `admin_router.js`, `chat_router.js`, `dossier_router.js`, etc.). Todos cuelgan del prefijo `/deasy/v1`.

- **`controllers/`**: 8 subcarpetas por dominio (`users/`, `admin/`, `sign/`, `chat/`, `tareas/`, `system/`, `canales/`, `empresa/`), 27 ficheros en total.

- **`services/`**: **15 subcarpetas, 67 ficheros** (20 787 líneas). Aquí están los dominios reales: `admin/` (con sub-subcarpetas `kernel/`, `crud/`, `templates/`, `processes/`, `org/`, `generation/`), `auth/`, `chat/`, `documents/`, `sign/`, `system/`, `tasks/`, `users/`, `mail/`, `storage/`, `realtime/`, `infrastructure/`, `whatsapp/`, `external/`.

- **`database/`**: solo dos ficheros — `postgres_initializer.js` y `postgres_schema.sql`. No es una capa de repositorios, es el arranque del esquema.

Un detalle de diseno elegante en `services/admin/`: la carpeta `kernel/` **no importa a nadie** y todos importan de ella. Nada apunta “hacía arriba”. Eso evita dependencias circulares, que en JavaScript producen errores dificilisimos de diagnosticar en tiempo de ejecución.

### Inventario de routers

| **Router**                 | **Montaje**       | **Líneas** | **Autenticación**                                        |
|:---------------------------|:------------------|:-----------|:---------------------------------------------------------|
| `user_router.js`           | `/users`          | 394        | mixta (login y create son públicos)                      |
| `admin_router.js`          | `/admin`          | 32         | `authMiddleware` + `loadAccessContext` a nivel de router |
| `sql_admin_router.js`      | `/admin/sql`      | 196        | hereda del padre + `requireSqlAdminPermission`           |
| `sign_router.js`           | `/sign`           | 132        | por ruta                                                 |
| `dossier_router.js`        | `/dossier`        | 85         | `authMiddleware` + `loadAccessContext`                   |
| `chat_router.js`           | `/chat`           | 53         | `authMiddleware` + `loadAccessContext`; `chat.leer` / `chat.escribir` por ruta |
| `internal_router.js`       | `/internal`       | 20         | `requiereServicioInterno` (clave, **no** sesión)         |
| `tarea_router.js`          | `/tarea`          | 15         | `authMiddleware` (sólo `/supervised-stuck`)              |
| `reset_password_router.js` | `/reset-password` | 14         | pública                                                  |
| `email_router.js`          | `/email`          | 9          | pública                                                  |
| `system_router.js`         | `/system`         | 9          | pública (bootstrap)                                      |

:::note[Duplicaciones reales]

Hasta el 2026-12-01 un router propio, montado en `/notifications`, repetía los dos endpoints de notificaciones de `chat_router.js` (`/chat/notifications`), y nadie usaba ni unos ni otros: las notificaciones llegan por Socket.IO, y marcar leída una conversación cierra las suyas. Se retiraron los cuatro, junto con `GET /chat/conversations` (el chat entra por el hilo del proceso o de la unidad) y `POST /sign/batch`, que sólo contestaba 410 desde que la firma en lote pasó a `/sign/batch/start`. El mismo día salieron de `/admin/sql` `task-items/stuck`, `task-items/:id/handover` y `task-items/:id/handovers`, que repetían el panel del jefe (`/tarea/supervised-stuck` y `/tarea/supervised-stuck/:id/handover`) y el historial del entregable de la ruta de usuario, y la ruta `linea-scope` de las definiciones de proceso, que ya no leía ninguna pantalla. También `task-items/reconcile-assignments`, un relleno de una vez para entregables que nacieron con el puesto vacante: hoy los recoge el disparador de `position_assignments` cuando alguien ocupa el puesto.

Hasta el 2026-12-01 había además dos routers idénticos, `/program` y `/units`, que listaban y creaban unidades **sin sesión**, y `GET /tarea?usuario=<cédula>`, que devolvía las tareas de cualquier persona sin sesión. Ninguna pantalla las usaba: se retiraron, y con ellas `POST /admin/program` y `POST /admin/process`, que creaban una unidad y un proceso sin que nadie las llamara. Unidades y procesos se crean y se leen por el editor: `/admin/sql/units/*` y `/admin/sql/processes/*`.

:::
