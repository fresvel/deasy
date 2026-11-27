# El transporte de WhatsApp: un binario de Go con whatsmeow, y nada más.
#
# No lleva navegador. La imagen anterior de `channels` cargaba un Chromium entero para conducir
# WhatsApp Web (1,04 GB medidos el 2026-11-26); esto habla el protocolo directamente.
#
# Se compila con cgo porque la sesión vive en SQLite (`mattn/go-sqlite3`), que es la combinación
# que se probó con un teléfono real. Por eso la imagen final es Debian y no `scratch`: el binario
# enlaza con la libc.
FROM golang:1.27-trixie AS compilar

WORKDIR /src
COPY whatsapp/go.mod whatsapp/go.sum ./
RUN go mod download
COPY whatsapp ./
RUN CGO_ENABLED=1 go build -trimpath -ldflags="-s -w" -o /whatsapp .

FROM debian:trixie-slim

# Los certificados son para el TLS contra los servidores de WhatsApp. Sin ellos no conecta, y el
# error no dice que falten.
RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates \
  && rm -rf /var/lib/apt/lists/* \
  && useradd --system --uid 10001 --home-dir /datos whatsapp \
  && mkdir -p /datos && chown whatsapp:whatsapp /datos && chmod 700 /datos

COPY --from=compilar /whatsapp /usr/local/bin/whatsapp

# La sesión vive aquí y la monta un volumen: sin él, cada reinicio pide volver a vincular.
VOLUME /datos
USER whatsapp

# El binario es el PID 1 y atiende SIGTERM por sí mismo: cierra la sesión y sale.
ENTRYPOINT ["/usr/local/bin/whatsapp"]
