// El transporte de WhatsApp de Deasy.
//
// Sostiene UNA sesión de WhatsApp con whatsmeow y la ofrece a channels por la red interna. No sabe
// qué es una llave ni qué es verificar un teléfono, y no habla con el backend: recibe, entrega,
// contesta lo que channels le pide y borra lo que channels le pide. La política vive en channels.
//
// Ver docs/arquitecturas/microservicio-channels.md.
package main

import (
	"context"
	"database/sql"
	"errors"
	"net/http"
	"os"
	"os/signal"
	"path/filepath"
	"strings"
	"sync/atomic"
	"syscall"
	"time"

	_ "github.com/mattn/go-sqlite3"
	"go.mau.fi/whatsmeow"
	"go.mau.fi/whatsmeow/appstate"
	"go.mau.fi/whatsmeow/proto/waCommon"
	"go.mau.fi/whatsmeow/proto/waE2E"
	"go.mau.fi/whatsmeow/store"
	"go.mau.fi/whatsmeow/store/sqlstore"
	"go.mau.fi/whatsmeow/types"
	"go.mau.fi/whatsmeow/types/events"
	"google.golang.org/protobuf/proto"
)

const puerto = ":3051"

func entorno(nombre, porDefecto string) string {
	if valor := strings.TrimSpace(os.Getenv(nombre)); valor != "" {
		return valor
	}
	return porDefecto
}

func main() {
	ctx, cancelar := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer cancelar()

	// Cada canal se monta sólo si su despliegue lo declara, y este servicio obedece a la misma
	// variable que channels. Sin ella se queda en pie sin abrir nada: salir haría que Docker lo
	// reiniciara en bucle, y conectarse dejaría una sesión pidiendo códigos que nadie va a escanear.
	if entorno("WHATSAPP_NUMERO", "") == "" {
		decir("WHATSAPP_NUMERO está vacío: el canal no está declarado y no se abre ninguna sesión.")
		<-ctx.Done()
		return
	}

	if err := servir(ctx); err != nil {
		decir("no se pudo arrancar: %v", err)
		os.Exit(1)
	}
}

func servir(ctx context.Context) error {
	clave := entorno("WHATSAPP_TRANSPORTE_CLAVE", "")
	if clave == "" {
		return errors.New("falta WHATSAPP_TRANSPORTE_CLAVE")
	}
	datos := entorno("WHATSAPP_DATOS", "/datos")

	// La sesión son las claves de la cuenta: que sólo las lea este proceso.
	syscall.Umask(0o077)

	// Cómo se llama este dispositivo en «Dispositivos vinculados» del teléfono.
	store.DeviceProps.Os = proto.String("Deasy")

	dsnSesion := "file:" + datos + "/sesion.db?_foreign_keys=on&_busy_timeout=5000"
	contenedor, err := sqlstore.New(ctx, "sqlite3", dsnSesion, registroDeLibreria{modulo: "sesion"})
	if err != nil {
		return err
	}
	dispositivo, err := contenedor.GetFirstDevice(ctx)
	if err != nil {
		return err
	}
	quitarAgenda(dispositivo)

	baseSesion, err := sql.Open("sqlite3", dsnSesion)
	if err != nil {
		return err
	}
	defer baseSesion.Close()
	if quitadas, err := purgarAgenda(ctx, baseSesion); err != nil {
		return err
	} else if quitadas > 0 {
		decir("había %d filas de agenda en disco; purgadas.", quitadas)
	}

	baseConversaciones, err := sql.Open("sqlite3", "file:"+datos+"/conversaciones.db?_busy_timeout=5000")
	if err != nil {
		return err
	}
	defer baseConversaciones.Close()
	conversaciones, err := AbrirConversaciones(ctx, baseConversaciones)
	if err != nil {
		return err
	}

	cli := whatsmeow.NewClient(dispositivo, registroDeLibreria{modulo: "wm"})
	// El teléfono ofrece su historial al vincular. Con esto no se descarga: este servicio no tiene
	// nada que hacer con las conversaciones anteriores de nadie.
	cli.ManualHistorySyncDownload = true

	ctx, salir := context.WithCancelCause(ctx)
	defer salir(nil)

	tablon := NuevoTablon(time.Now)
	if cli.Store.ID == nil && fueDesvinculado(datos) {
		tablon.Desvinculado(motivoDesvinculado)
	}
	puente := &Puente{tablon: tablon, conversaciones: conversaciones, avisar: decir}
	sesion := &sesion{cli: cli, tablon: tablon}

	cli.AddEventHandler(func(crudo any) {
		switch evt := crudo.(type) {
		case *events.Message:
			puente.Recibir(ctx, evt.Info.MessageSource, evt.Message, string(evt.Info.ID), evt.Info.Timestamp)
		case *events.PairSuccess:
			// whatsmeow repone sus almacenes al guardar el dispositivo recién vinculado, y la agenda
			// llega justo después: hay que quitarla otra vez ANTES de que sincronice.
			quitarAgenda(cli.Store)
			olvidarDesvinculado(datos)
			tablon.Vinculado()
			decir("vinculado; sincronizando.")
		case *events.Connected:
			quitarAgenda(cli.Store)
			tablon.Conectado()
			decir("sesión lista.")
		case *events.Disconnected:
			tablon.Desconectado()
		case *events.KeepAliveTimeout:
			tablon.SinLatido()
			decir("el servidor no contesta al latido (%d seguidos).", evt.ErrorCount)
		case *events.KeepAliveRestored:
			tablon.LatidoRecuperado()
		case *events.TemporaryBan:
			tablon.Bloqueado(PlataformaBaneoTemporal, evt.Code.String(), evt.Expire)
			decir("BANEO TEMPORAL (%s), dura %s. Esto NO se arregla reiniciando.", evt.Code.String(), evt.Expire)
		case *events.StreamReplaced:
			tablon.Bloqueado(PlataformaSesionTomada, "otro proceso abrió esta misma sesión", 0)
			decir("otro proceso abrió esta misma sesión. Esto NO se arregla reiniciando: sobra uno.")
		case *events.ClientOutdated:
			tablon.Bloqueado(PlataformaClienteAnticuado, "WhatsApp ya no acepta esta versión de whatsmeow", 0)
			decir("WhatsApp rechaza esta versión de whatsmeow. Hay que actualizar la librería.")
		case *events.LoggedOut:
			// ⚠️ NO SE VUELVE A VINCULAR EN ESTE PROCESO. Al ser desvinculado, whatsmeow borra la
			// sesión y deja el dispositivo marcado como borrado, con unos almacenes que sólo devuelven
			// error: ese objeto ya no sirve para vincular otra vez. Así que se apunta el motivo en
			// disco y se sale; quien supervisa el contenedor lo levanta limpio, y al arrancar enseña
			// un código nuevo diciendo por qué.
			if err := marcarDesvinculado(datos); err != nil {
				decir("no se pudo apuntar que el teléfono retiró el dispositivo: %v", err)
			}
			tablon.Desvinculado(motivoDesvinculado)
			decir("el teléfono retiró este dispositivo. Salgo para arrancar limpio y pedir un código nuevo.")
			go func() {
				// Un margen para que whatsmeow termine de borrar la sesión y channels vea el cambio.
				esperar(ctx, 3*time.Second)
				salir(errDesvinculado)
			}()
		}
	})

	servidor := &http.Server{
		Addr: puerto,
		Handler: (&Servidor{
			clave:          clave,
			tablon:         tablon,
			conversaciones: conversaciones,
			linea:          lineaDeWhatsmeow{cli: cli},
			esperaMaxima:   25 * time.Second,
		}).Rutas(),
		ReadHeaderTimeout: 5 * time.Second,
	}
	fallo := make(chan error, 1)
	go func() { fallo <- servidor.ListenAndServe() }()
	decir("escuchando en %s (sin publicar).", puerto)

	if cli.Store.ID == nil {
		go sesion.vincular(ctx)
	} else if err := cli.Connect(); err != nil {
		return err
	}

	select {
	case err := <-fallo:
		return err
	case <-ctx.Done():
	}
	decir("cerrando la sesión.")
	cli.Disconnect()
	cierre, soltar := context.WithTimeout(context.Background(), 5*time.Second)
	defer soltar()
	if err := servidor.Shutdown(cierre); err != nil {
		return err
	}
	// Salir con error cuando fue el teléfono quien cortó: con `restart: unless-stopped`, Docker lo
	// levanta otra vez tanto si sale bien como si no, pero un supervisor que sólo reinicia ante un
	// fallo necesita verlo como tal.
	if errors.Is(context.Cause(ctx), errDesvinculado) {
		return errDesvinculado
	}
	return nil
}

// ── desvinculado desde el teléfono ──────────────────────────────────────────────────────────────

const motivoDesvinculado = "el teléfono retiró este dispositivo"

var errDesvinculado = errors.New(motivoDesvinculado)

func marcaDeDesvinculado(datos string) string { return filepath.Join(datos, "desvinculado") }

// marcarDesvinculado deja dicho en disco por qué no hay sesión. Sin esto, tras el reinicio «el
// teléfono nos echó» se vería igual que «nunca se vinculó».
func marcarDesvinculado(datos string) error {
	return os.WriteFile(marcaDeDesvinculado(datos), []byte(time.Now().UTC().Format(time.RFC3339)+"\n"), 0o600)
}

func fueDesvinculado(datos string) bool {
	_, err := os.Stat(marcaDeDesvinculado(datos))
	return err == nil
}

func olvidarDesvinculado(datos string) { os.Remove(marcaDeDesvinculado(datos)) }

// ── la vinculación ──────────────────────────────────────────────────────────────────────────────

type sesion struct {
	cli        *whatsmeow.Client
	tablon     *Tablon
	vinculando atomic.Bool
}

// vincular pide códigos hasta que alguien escanee. Cada tanda dura unos dos minutos; al agotarse
// se abre otra. Sólo corre una a la vez.
func (s *sesion) vincular(ctx context.Context) {
	if !s.vinculando.CompareAndSwap(false, true) {
		return
	}
	defer s.vinculando.Store(false)

	for ctx.Err() == nil && s.cli.Store.ID == nil {
		s.cli.Disconnect()
		codigos, err := s.cli.GetQRChannel(ctx)
		if err != nil {
			decir("no se pudo pedir el código de vinculación: %v", err)
			return
		}
		if err := s.cli.Connect(); err != nil {
			decir("no se pudo conectar para vincular: %v", err)
			esperar(ctx, 5*time.Second)
			continue
		}
		for item := range codigos {
			if item.Event == "code" {
				s.tablon.HayCodigo(item.Code)
				continue
			}
			s.tablon.SinCodigo()
			if item.Error != nil {
				decir("la vinculación terminó con «%s»: %v", item.Event, item.Error)
			}
		}
		if s.cli.Store.ID == nil {
			esperar(ctx, 2*time.Second)
		}
	}
}

func esperar(ctx context.Context, cuanto time.Duration) {
	select {
	case <-ctx.Done():
	case <-time.After(cuanto):
	}
}

// ── la línea de verdad ──────────────────────────────────────────────────────────────────────────

type lineaDeWhatsmeow struct{ cli *whatsmeow.Client }

func (l lineaDeWhatsmeow) Enviar(ctx context.Context, chat, texto string) (string, time.Time, error) {
	jid, err := types.ParseJID(chat)
	if err != nil {
		return "", time.Time{}, err
	}
	respuesta, err := l.cli.SendMessage(ctx, jid, &waE2E.Message{Conversation: proto.String(texto)})
	if err != nil {
		return "", time.Time{}, err
	}
	return string(respuesta.ID), respuesta.Timestamp, nil
}

// Borrar no necesita una lista de chats: le basta la clave y la fecha del último mensaje, que es
// lo que `Conversaciones` lleva apuntado. Se sincroniza al teléfono y es irreversible.
func (l lineaDeWhatsmeow) Borrar(ctx context.Context, c Conversacion) error {
	jid, err := types.ParseJID(c.Chat)
	if err != nil {
		return err
	}
	clave := &waCommon.MessageKey{
		RemoteJID: proto.String(jid.String()),
		FromMe:    proto.Bool(c.ultimoMio),
		ID:        proto.String(c.ultimoID),
	}
	return l.cli.SendAppState(ctx, appstate.BuildDeleteChat(jid, time.Unix(c.UltimoEn, 0), clave, true))
}
