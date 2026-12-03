---
title: "Errores e integraciones externas"
description: "El contrato de errores de la API, y las cinco integraciones: RabbitMQ, el almacén, Socket.IO, correo y WhatsApp."
sidebar:
  order: 5
---
:::note[Esta página describe cómo funciona hoy, no cómo debe hacerse]
La **norma** sobre qué forma tiene una respuesta de error vive en el plan de trabajo del repositorio
(`docs/planes/referencia/contrato-errores-api.md`, §4), no aquí. Lo que sigue es el retrato del estado
actual — y ese estado **no es uniforme**: conviven dieciséis formas distintas y unificarlas es trabajo
pendiente. Si vas a escribir un endpoint nuevo, la forma la decide el contrato.
:::

Hay una decisión de diseno explícita: **no hay un middleware de error global**. Cada controller hace su propio `catch`, y el patrón mayoritario —siete de cada diez respuestas— es éste:

``` javascript
catch (error) {
  res.status(error.statusCode ?? 500).json({ message: error.message });
}
```

`backend/errors/HttpError.js` define la clase y las fabricas: `notFound()` (404), `forbidden()` (403), `conflict()` (409), `badRequest()` (400). El comentario de cabecera del fichero dice literalmente que *“un error SIN statusCode sigue siendo un 500 — y eso esta bien”*.

Aparte, `backend/errors/sqlErrors.js` traduce los códigos SQLSTATE de PostgreSQL a mensajes humanos: `23505` (violación de UNIQUE) da “ya existe una persona con esa cédula”. Y lo hace comparando por **nombre de constraint** (`error.constraint`), no buscando subcadenas en el mensaje, que es frágil y se rompe al cambiar de idioma o de versión.

Un cuarto elemento: `backend/middlewares/uploadError.js` traduce los siete códigos de error de `multer` a mensajes en espanol y **oculta el mensaje si es un 5xx**. Se monta con `router.use(handleUploadError)` *después* de las rutas, en cuatro routers (`user_router`, `dossier_router`, `sign_router` y `sql_admin_router`). Es además **el único sitio del backend que implementa la forma objetivo del contrato** (`{ message, code }`). Existe porque sin el, Express devolvia HTML con el stack trace completo, incluidas las rutas absolutas dentro del contenedor.

## Integraciones externas

### RabbitMQ, con sorpresa

Aunque `amqplib` figura en `package.json`, **no se usa en ningun sitio**. Toda la comunicación va por la **API HTTP de gestion** de RabbitMQ (`backend/services/infrastructure/rabbitmq_http.js`). El patron es **RPC con polling**:

```mermaid
%% diagrama 07 — RPC con polling sobre la API HTTP de RabbitMQ
flowchart TD
    A["Backend genera correlationId = randomUUID()"]
    B["crea la cola de respuesta<br/>deasy.sign.response.{uuid}"]
    C["publica el trabajo en<br/>deasy.sign.request"]
    D["hace polling cada SIGN_POLL_MS (1000 ms) de la cola de respuesta<br/>hasta SIGN_TIMEOUT_MS (120000 ms)"]

    A --> B
    B --> C
    C --> D
```

Las tres colas: `deasy.sign.request`, `deasy.sign.validate.request` y el prefijo `deasy.sign.response`. No hay consumidores persistentes en el backend: el consumidor real es el microservicio signer.

### El almacén: siete buckets

| **Bucket**           | **Variable de entorno**     | **Contenido**             |
|:---------------------|:----------------------------|:--------------------------|
| `deasy-templates`    | `ALMACEN_TEMPLATES_BUCKET`    | plantillas                |
| `deasy-documents`    | `ALMACEN_DOCUMENTS_BUCKET`    | documentos generados      |
| `deasy-dossier`      | `ALMACEN_DOSSIER_BUCKET`      | respaldos del CV personal |
| `deasy-spool`        | `ALMACEN_SPOOL_BUCKET`        | area temporal de firma    |
| `deasy-chat`         | `ALMACEN_CHAT_BUCKET`         | adjuntos del chat         |
| `deasy-users`        | `ALMACEN_USERS_BUCKET`        | fotos de perfil           |
| `deasy-certificates` | `ALMACEN_CERTIFICATES_BUCKET` | certificados `.p12`       |

La lista canonica esta en `backend/scripts/lib/reset_targets.mjs`.

### Socket.IO (tiempo real)

`services/realtime/RealtimeGateway.js` (179 líneas) esta montado sobre el **mismo servidor HTTP** que Express, en el path `/socket.io`. Sustituyo a un broker MQTT (EMQX).

- **Autenticación**: con **el mismo JWT** que la API, leido de `socket.handshake.auth.token`. Al cliente siempre se le dice “Token inválido”; el motivo real va al log.

- **Rooms** (mapeo uno a uno de los antiguos topics MQTT): `user:{personId}` (join automático), `conversation:{id}`, `process:{id}`.

- **Eventos entrantes**: `conversation:subscribe`, `conversation:unsubscribe`, `process:subscribe`, `process:unsubscribe`, todos con callback de confirmación. La suscripción **reutiliza la autorización REST**, no la reimplementa.

- **Eventos salientes**: `chat.message.created` y `chat.notification.created`.

### Correo, canales de mensajería y servicios ecuatorianos

`backend/lib/mailer.js` lee el host, el puerto y las credenciales SMTP **del entorno**, y sólo
autentica si hay credenciales; sin configurar, el registro responde 503 diciendo qué falta en vez de
fallar en silencio.

**El bot de WhatsApp ya no vive aquí.** `services/whatsapp/WhatsAppBot.js` (272 líneas) conducía un
WhatsApp Web con Puppeteer **dentro del proceso de la API**, se inicializaba a mano y exponía **seis
rutas sin ninguna autenticación** — entre ellas un `send-message` que permitía a cualquiera enviar un
WhatsApp **desde el número de la institución**: sin sesión, sin permiso y sin registro de quién. Se
retiró entero el 2026-09-01 junto con su controlador y su router.

Lo que hace hoy esa función es **`channels`**, un servicio aparte que **sólo recibe**: sostiene las
sesiones de Telegram y WhatsApp, y el backend le habla por `/internal` con una clave de servicio.
Escribirle a alguien por iniciativa nuestra **dejó de existir a propósito** — es lo que hace que un
número acabe bloqueado, y no hace falta: un enlace `wa.me` abre el WhatsApp del propio usuario.

Desde el 2026-11-26 la sesión de WhatsApp **tampoco conduce un navegador**: la sostiene `whatsapp`,
un proceso de Go con whatsmeow en su propio contenedor, al que sólo `channels` le habla. El backend
no cambió —sigue hablando únicamente con `channels`— y lo único que nota es el vocabulario de la
pestaña de canales, que ahora nombra `BANEO_TEMPORAL`, `SESION_TOMADA` y `CLIENTE_ANTICUADO` con lo
que hay que hacer en cada uno.

El cliente de `services/external/`, que validaba cédulas y números de WhatsApp contra un
servicio externo **de pago** (`webservices.ec`), se retiró el 2026-12-01 con sus dos rutas,
`GET /users/validate/cedula/:cedula` y `/validate/whatsapp/:phone`. Eran **públicas**, ninguna
pantalla las llamaba, y la de cédula devolvía el **nombre completo de cualquier persona** a quien
tecleara un número. El dígito verificador de la cédula se sigue comprobando sin red, al registrar.
