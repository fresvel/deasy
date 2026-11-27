# `whatsapp`

El transporte de WhatsApp de Deasy: un proceso de Go que sostiene **una** sesión con
[whatsmeow](https://github.com/tulir/whatsmeow) y se la ofrece a `channels` por la red interna.

**No decide nada.** No sabe qué es una llave ni qué es verificar un teléfono, y no habla con el
backend. Recibe, entrega, contesta lo que `channels` le pide y borra lo que `channels` le pide.

El diseño, con sus porqués, está en
[`docs/arquitecturas/microservicio-channels.md`](../docs/arquitecturas/microservicio-channels.md)
(§3, «El transporte»). Este README sólo dice cómo se corre.

```bash
go test -race ./...    # sin red: el cliente va detrás de una interfaz y el almacén es un SQLite temporal
go build -o whatsapp . # necesita cgo, por SQLite
```

| Variable | Para qué |
|---|---|
| `WHATSAPP_NUMERO` | la misma que lee `channels`. **Vacía, este servicio no abre ninguna sesión** |
| `WHATSAPP_TRANSPORTE_CLAVE` | la clave que comparte con `channels`. Sin ella no arranca |
| `WHATSAPP_DATOS` | dónde guarda la sesión (`/datos` por defecto). Tiene que ser un volumen |

Escucha en `:3051`, sin publicar. Quien no trae la clave recibe 404 en todas las rutas.

| Ruta | Qué hace |
|---|---|
| `GET /eventos?confirmado=&version=&espera=` | la foto de la sesión y los mensajes sin confirmar; espera si no hay nada nuevo |
| `GET /estado` | la foto de la sesión, ahora |
| `POST /mensajes` | contesta en una conversación **que ya nos escribió**; a cualquier otra, 409 |
| `GET /conversaciones` | las conversaciones apuntadas: identificador, teléfono probado y fecha |
| `DELETE /conversaciones?chat=` | borra una conversación en el teléfono y en todos sus dispositivos |

**whatsmeow no tiene versiones**: `go.mod` fija un commit. Subirlo es un cambio deliberado.
