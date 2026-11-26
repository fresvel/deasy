// ENSAYO DESECHABLE — no es parte del sistema y no se integra.
//
// Responde cuatro preguntas sobre whatsmeow antes de decidir si sustituye a whatsapp-web.js:
//
//  1. De dónde sale el teléfono de quien escribe cuando el mensaje llega con `@lid`.
//  2. Qué queda en disco después de recibir mensajes reales.
//  3. Si se puede no descargar el historial al vincular.
//  4. Si se puede contestar y borrar una conversación sin tener una lista de chats.
//
// Los números NUNCA salen enteros por la salida estándar ni por `eventos.jsonl`: se enmascaran.
// El registro crudo de estrofas (`crudo.log`) sí los lleva, y por eso vive sólo en el volumen.
package main

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"sync"
	"syscall"
	"time"

	_ "github.com/mattn/go-sqlite3"
	qrcode "github.com/skip2/go-qrcode"
	"go.mau.fi/whatsmeow"
	"go.mau.fi/whatsmeow/appstate"
	"go.mau.fi/whatsmeow/proto/waCommon"
	"go.mau.fi/whatsmeow/proto/waE2E"
	"go.mau.fi/whatsmeow/store"
	"go.mau.fi/whatsmeow/store/sqlstore"
	"go.mau.fi/whatsmeow/types"
	"go.mau.fi/whatsmeow/types/events"
	waLog "go.mau.fi/whatsmeow/util/log"
	"google.golang.org/protobuf/proto"
)

const datos = "/data"

// ── registro crudo a fichero ────────────────────────────────────────────────────────────────────

type aFichero struct {
	mod string
	f   *os.File
	mu  *sync.Mutex
}

func (l *aFichero) escribir(nivel, msg string, args ...any) {
	l.mu.Lock()
	defer l.mu.Unlock()
	fmt.Fprintf(l.f, "%s [%s %s] %s\n", time.Now().UTC().Format(time.RFC3339), l.mod, nivel, fmt.Sprintf(msg, args...))
}
func (l *aFichero) Warnf(m string, a ...any)  { l.escribir("WARN", m, a...) }
func (l *aFichero) Errorf(m string, a ...any) { l.escribir("ERROR", m, a...) }
func (l *aFichero) Infof(m string, a ...any)  { l.escribir("INFO", m, a...) }
func (l *aFichero) Debugf(m string, a ...any) { l.escribir("DEBUG", m, a...) }
func (l *aFichero) Sub(mod string) waLog.Logger {
	return &aFichero{mod: l.mod + "/" + mod, f: l.f, mu: l.mu}
}

// ── enmascarado ─────────────────────────────────────────────────────────────────────────────────

// `593…27@s.whatsapp.net (12 díg.)`: lo justo para distinguir dos remitentes, no para identificarlos.
func mascara(j types.JID) string {
	if j.IsEmpty() {
		return "(vacío)"
	}
	u := j.User
	corto := u
	if len(u) > 5 {
		corto = u[:3] + "…" + u[len(u)-2:]
	}
	return fmt.Sprintf("%s@%s (%d díg.)", corto, j.Server, len(u))
}

// ── estado compartido con la página del QR ──────────────────────────────────────────────────────

var (
	mu       sync.Mutex
	qrActual string
	estado   = "arrancando"
	conteo   = map[string]int{}
	salida   *os.File
)

func anotar(tipo string, campos map[string]any) {
	if campos == nil {
		campos = map[string]any{}
	}
	campos["t"] = time.Now().UTC().Format(time.RFC3339)
	campos["evento"] = tipo
	linea, _ := json.Marshal(campos)
	mu.Lock()
	conteo[tipo]++
	if salida != nil {
		salida.Write(append(linea, '\n'))
	}
	mu.Unlock()
	fmt.Println(string(linea))
}

func ponerEstado(e string) {
	mu.Lock()
	estado = e
	mu.Unlock()
}

func textoDe(m *waE2E.Message) string {
	if t := m.GetConversation(); t != "" {
		return t
	}
	return m.GetExtendedTextMessage().GetText()
}

func main() {
	ctx, cancelar := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer cancelar()

	var err error
	salida, err = os.OpenFile(datos+"/eventos.jsonl", os.O_APPEND|os.O_CREATE|os.O_WRONLY, 0o600)
	if err != nil {
		panic(err)
	}
	crudo, err := os.OpenFile(datos+"/crudo.log", os.O_APPEND|os.O_CREATE|os.O_WRONLY, 0o600)
	if err != nil {
		panic(err)
	}
	registro := &aFichero{mod: "wm", f: crudo, mu: &sync.Mutex{}}

	// Cómo se llama este dispositivo en «Dispositivos vinculados» del teléfono.
	store.DeviceProps.Os = proto.String("Deasy ensayo")

	arranque := time.Now()
	contenedor, err := sqlstore.New(ctx, "sqlite3", "file:"+datos+"/store.db?_foreign_keys=on", registro.Sub("db"))
	if err != nil {
		panic(err)
	}
	dispositivo, err := contenedor.GetFirstDevice(ctx)
	if err != nil {
		panic(err)
	}
	cli := whatsmeow.NewClient(dispositivo, registro)

	// PREGUNTA 3: con esto la librería NO descarga el historial que el teléfono ofrece al vincular.
	manual := os.Getenv("HISTORIAL_MANUAL") != "0"
	cli.ManualHistorySyncDownload = manual
	anotar("config", map[string]any{"historial_manual": manual, "ya_vinculado": cli.Store.ID != nil})

	cli.AddEventHandler(func(crudo any) {
		switch evt := crudo.(type) {
		case *events.Message:
			tratarMensaje(ctx, cli, evt)
		case *events.Connected:
			ponerEstado("conectado")
			anotar("Connected", map[string]any{"ms_desde_arranque": time.Since(arranque).Milliseconds()})
			// Cierre del ensayo: desvincular este dispositivo desde aquí, sin tocar el teléfono.
			if os.Getenv("SALIR") == "1" {
				go func() {
					time.Sleep(4 * time.Second)
					s := map[string]any{}
					if err := cli.Logout(ctx); err != nil {
						s["error"] = err.Error()
					}
					anotar("desvinculado_por_nosotros", s)
				}()
			}
			// PREGUNTA 4b, de un tiro: borrar una conversación conociendo sólo su último mensaje.
			if chat := os.Getenv("BORRAR_CHAT"); chat != "" {
				go func() {
					time.Sleep(6 * time.Second)
					jid, err := types.ParseJID(chat)
					if err != nil {
						anotar("borrado", map[string]any{"error": err.Error()})
						return
					}
					var seg int64
					fmt.Sscan(os.Getenv("BORRAR_T"), &seg)
					clave := &waCommon.MessageKey{
						RemoteJID: proto.String(jid.String()),
						FromMe:    proto.Bool(os.Getenv("BORRAR_MIO") == "1"),
						ID:        proto.String(os.Getenv("BORRAR_ID")),
					}
					b := map[string]any{"chat": mascara(jid), "via": "arranque"}
					if err := cli.SendAppState(ctx, appstate.BuildDeleteChat(jid, time.Unix(seg, 0), clave, true)); err != nil {
						b["error"] = err.Error()
					}
					anotar("borrado", b)
				}()
			}
		case *events.PairSuccess:
			anotar("PairSuccess", map[string]any{"id": mascara(evt.ID), "lid": mascara(evt.LID), "plataforma": evt.Platform})
		case *events.LoggedOut:
			ponerEstado("desvinculado")
			anotar("LoggedOut", map[string]any{"al_conectar": evt.OnConnect, "motivo": evt.Reason.String()})
		case *events.StreamReplaced:
			ponerEstado("sesión tomada por otro")
			anotar("StreamReplaced", nil)
		case *events.TemporaryBan:
			ponerEstado("baneo temporal")
			anotar("TemporaryBan", map[string]any{"codigo": evt.Code.String(), "expira": evt.Expire.String()})
		case *events.ClientOutdated:
			ponerEstado("cliente anticuado")
			anotar("ClientOutdated", nil)
		case *events.KeepAliveTimeout:
			anotar("KeepAliveTimeout", map[string]any{"errores": evt.ErrorCount})
		case *events.KeepAliveRestored:
			anotar("KeepAliveRestored", nil)
		case *events.Disconnected:
			ponerEstado("desconectado")
			anotar("Disconnected", nil)
		case *events.HistorySync:
			anotar("HistorySync", map[string]any{
				"tipo":           evt.Data.GetSyncType().String(),
				"conversaciones": len(evt.Data.GetConversations()),
			})
		default:
			// Sólo el TIPO: sirve para saber qué más llega sin registrar el contenido de nada.
			anotar(fmt.Sprintf("%T", crudo), nil)
		}
	})

	go servir()

	if cli.Store.ID == nil {
		go vincular(ctx, cli)
	} else if err := cli.Connect(); err != nil {
		panic(err)
	}

	<-ctx.Done()
	cli.Disconnect()
	anotar("apagado", map[string]any{"conteo": conteo})
}

// Pide QR hasta que alguien escanee. Cada tanda dura unos dos minutos y luego hay que reconectar.
func vincular(ctx context.Context, cli *whatsmeow.Client) {
	for intento := 1; ctx.Err() == nil && cli.Store.ID == nil; intento++ {
		canal, err := cli.GetQRChannel(ctx)
		if err != nil {
			anotar("qr_error", map[string]any{"error": err.Error()})
			return
		}
		if err := cli.Connect(); err != nil {
			anotar("connect_error", map[string]any{"error": err.Error()})
			time.Sleep(5 * time.Second)
			continue
		}
		for item := range canal {
			if item.Event == "code" {
				mu.Lock()
				qrActual = item.Code
				estado = "esperando que alguien escanee el QR"
				mu.Unlock()
				anotar("qr", map[string]any{"intento": intento, "dura": item.Timeout.String()})
				continue
			}
			mu.Lock()
			qrActual = ""
			mu.Unlock()
			campos := map[string]any{"resultado": item.Event}
			if item.Error != nil {
				campos["error"] = item.Error.Error()
			}
			anotar("qr_fin", campos)
		}
		if cli.Store.ID == nil {
			cli.Disconnect()
			time.Sleep(2 * time.Second)
		}
	}
}

func tratarMensaje(ctx context.Context, cli *whatsmeow.Client, evt *events.Message) {
	info := evt.Info
	campos := map[string]any{
		"modo":        string(info.AddressingMode),
		"chat":        mascara(info.Chat),
		"remitente":   mascara(info.Sender),
		"alterno":     mascara(info.SenderAlt),
		"mio":         info.IsFromMe,
		"grupo":       info.IsGroup,
		"caracteres":  len(textoDe(evt.Message)),
		"sin_cifrar":  evt.UnavailableRequestID != "",
		"tipo_medio":  info.MediaType,
		"categoria":   info.Category,
		"empuje":      info.PushName != "",
		"verificado":  info.VerifiedName != nil,
		"edad_ms":     time.Since(info.Timestamp).Milliseconds(),
		"dispositivo": info.Sender.Device,
	}

	// PREGUNTA 1: el mismo dato por DOS vías. `alterno` viene en el sobre del mensaje; el almacén lo
	// rellena la librería con lo que el servidor le ha ido diciendo. Si las dos coinciden y son un
	// teléfono, el canal puede afirmar el número.
	if info.Sender.Server == types.HiddenUserServer {
		pn, err := cli.Store.LIDs.GetPNForLID(ctx, info.Sender.ToNonAD())
		campos["almacen_pn"] = mascara(pn)
		if err != nil {
			campos["almacen_error"] = err.Error()
		}
		campos["coinciden"] = !pn.IsEmpty() && pn.User == info.SenderAlt.User
		campos["alterno_es_telefono"] = info.SenderAlt.Server == types.DefaultUserServer
	}
	anotar("Message", campos)

	if info.IsFromMe || info.IsGroup {
		return
	}
	texto := strings.ToLower(strings.TrimSpace(textoDe(evt.Message)))
	if !strings.HasPrefix(texto, "ensayo") {
		return // sólo se reacciona a quien participa en la prueba
	}

	// PREGUNTA 4a: contestar en la conversación tal como llegó (LID incluido).
	resp, err := cli.SendMessage(ctx, info.Chat, &waE2E.Message{Conversation: proto.String("Ensayo: recibido.")})
	r := map[string]any{"a": mascara(info.Chat)}
	if err != nil {
		r["error"] = err.Error()
	} else {
		r["id_asignado"] = resp.ID != ""
	}
	anotar("respuesta", r)

	// PREGUNTA 4b: borrar la conversación SIN lista de chats, con la clave del mensaje recién llegado.
	if strings.Contains(texto, "borrar") {
		time.Sleep(3 * time.Second)
		clave := &waCommon.MessageKey{
			RemoteJID: proto.String(info.Chat.String()),
			FromMe:    proto.Bool(true),
			ID:        proto.String(string(resp.ID)),
		}
		momento := resp.Timestamp
		if err != nil || resp.ID == "" {
			clave.FromMe = proto.Bool(false)
			clave.ID = proto.String(string(info.ID))
			momento = info.Timestamp
		}
		errBorrado := cli.SendAppState(ctx, appstate.BuildDeleteChat(info.Chat, momento, clave, true))
		b := map[string]any{"chat": mascara(info.Chat)}
		if errBorrado != nil {
			b["error"] = errBorrado.Error()
		}
		anotar("borrado", b)
	}
}

func servir() {
	http.HandleFunc("/qr.png", func(w http.ResponseWriter, _ *http.Request) {
		mu.Lock()
		codigo := qrActual
		mu.Unlock()
		if codigo == "" {
			http.Error(w, "no hay QR", http.StatusConflict)
			return
		}
		png, err := qrcode.Encode(codigo, qrcode.Medium, 420)
		if err != nil {
			http.Error(w, err.Error(), 500)
			return
		}
		w.Header().Set("Content-Type", "image/png")
		w.Header().Set("Cache-Control", "no-store")
		w.Write(png)
	})
	http.HandleFunc("/estado", func(w http.ResponseWriter, _ *http.Request) {
		mu.Lock()
		defer mu.Unlock()
		json.NewEncoder(w).Encode(map[string]any{"estado": estado, "hay_qr": qrActual != "", "conteo": conteo})
	})
	http.HandleFunc("/", func(w http.ResponseWriter, _ *http.Request) {
		mu.Lock()
		e, hay := estado, qrActual != ""
		mu.Unlock()
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		fmt.Fprint(w, `<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="4">
<title>Ensayo whatsmeow</title><body style="font-family:sans-serif;text-align:center;padding:2rem">
<h2>Ensayo whatsmeow — pila B</h2><p>Estado: <b>`+e+`</b></p>`)
		if hay {
			fmt.Fprintf(w, `<img src="/qr.png?%d" width="420" height="420" alt="QR">
<p>WhatsApp → Dispositivos vinculados → Vincular un dispositivo</p>`, time.Now().UnixNano())
		}
	})
	if err := http.ListenAndServe(":8199", nil); err != nil {
		anotar("http_error", map[string]any{"error": err.Error()})
	}
}
