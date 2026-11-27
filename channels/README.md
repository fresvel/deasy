# `channels`

La pasarela de canales de mensajería de Deasy: **sostiene conexiones** con Telegram y
WhatsApp para que una persona pueda demostrar que un número de teléfono es suyo.

⚠️ Aquí decía «y un receptor de SMS». **El SMS se descartó el 2026-09-01**, y no por esfuerzo: un
SMS entrante **no prueba el número**, porque su cabecera de origen la rellena el emisor. El motivo
completo, con sus citas, está en `docs/planes/channels-verificacion-2026-08.md` §C6.

**El diseño completo, con sus porqués, está en
[`docs/arquitecturas/microservicio-channels.md`](../docs/arquitecturas/microservicio-channels.md).**
Este README no lo repite: sólo dice cómo se corre.

La regla que decide qué vive aquí y qué no:

> **El servicio guarda CONEXIONES. El backend hace LLAMADAS.**

Así que aquí **no** hay verificación de correo, ni códigos, ni caducidades, ni acceso a la
base de Deasy. Eso es del backend. Aquí sólo hay canales y la política que interpreta lo
que llega por ellos.

```bash
npm test     # los unitarios: no necesitan red, ni Telegram, ni WhatsApp
npm start    # el servicio
```

**WhatsApp no se sostiene aquí.** Su sesión vive en el servicio `whatsapp` (`../whatsapp/`, un
proceso de Go con whatsmeow); aquí queda `CanalWhatsApp` y un cliente que le habla por la red
interna. Es el único canal con contenedor propio, y sólo porque su transporte no cabe en un proceso
de Node.
