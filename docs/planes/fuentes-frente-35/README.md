# Fuentes del frente 35 — el ensayo de whatsmeow

El programa con el que se midió `F35.P1.T1` el 2026-11-26. La decisión que salió de él es
[`D-31`](../deasy/decisiones/D-31.md).

## `ensayo-whatsmeow/` — referencia, no base

Unas 330 líneas de Go que vinculan por QR, reciben, leen `sender_pn`, contestan, borran una
conversación con `BuildDeleteChat` y se desvinculan. **Está escrito para medir, no para quedarse**:
enmascara y registra cada evento, y lleva atajos por variables de entorno (`BORRAR_CHAT`, `SALIR`).
Sirve para copiar de él al escribir el proceso real, no para ampliarlo.

Se guarda porque repetirlo exige un teléfono en la mano.

```bash
# desde ensayo-whatsmeow/, con un volumen para /data y otro para la caché de Go
docker run --rm -v "$PWD":/src -w /src -v cache:/go/cache \
  -e GOCACHE=/go/cache/build -e GOMODCACHE=/go/cache/mod golang:trixie go build -o /go/cache/ensayo .
docker run -d -p 127.0.0.1:8199:8199 -v datos:/data -v cache:/go/cache:ro golang:trixie /go/cache/ensayo
```

El QR sale en `http://localhost:8199`. El programa sólo reacciona a mensajes privados que empiecen
por `ensayo`. En `/data` quedan `store.db` (la sesión), `eventos.jsonl` (enmascarado) y `crudo.log`,
que **lleva números completos**: no se saca del volumen.
