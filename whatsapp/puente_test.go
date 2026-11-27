package main

import (
	"context"
	"database/sql"
	"strings"
	"testing"
	"time"

	_ "github.com/mattn/go-sqlite3"
	"go.mau.fi/whatsmeow/proto/waE2E"
	"go.mau.fi/whatsmeow/types"
	"google.golang.org/protobuf/proto"
)

func conversacionesDePrueba(t *testing.T) *Conversaciones {
	t.Helper()
	db, err := sql.Open("sqlite3", "file:"+t.TempDir()+"/c.db")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { db.Close() })
	conversaciones, err := AbrirConversaciones(context.Background(), db)
	if err != nil {
		t.Fatal(err)
	}
	return conversaciones
}

func puenteDePrueba(t *testing.T) (*Puente, *[]string) {
	avisos := &[]string{}
	return &Puente{
		tablon:         NuevoTablon(time.Now),
		conversaciones: conversacionesDePrueba(t),
		avisar:         func(f string, _ ...any) { *avisos = append(*avisos, f) },
	}, avisos
}

func jid(usuario, servidor string) types.JID { return types.NewJID(usuario, servidor) }

func texto(t string) *waE2E.Message { return &waE2E.Message{Conversation: proto.String(t)} }

func pendientes(p *Puente) []Mensaje {
	_, mensajes := p.tablon.Esperar(context.Background(), 0, p.tablon.Estado().Version, time.Millisecond)
	return mensajes
}

var ahora = time.Unix(1_800_000_000, 0)

// ── de dónde sale el teléfono ───────────────────────────────────────────────────────────────────

func TestConIdentificadorDeTelefonoElNumeroVieneEnLaConversacion(t *testing.T) {
	p, _ := puenteDePrueba(t)
	fuente := types.MessageSource{
		Chat:   jid("593987651234", types.DefaultUserServer),
		Sender: jid("593987651234", types.DefaultUserServer),
	}
	p.Recibir(context.Background(), fuente, texto("hola"), "ID1", ahora)

	m := pendientes(p)
	if len(m) != 1 || m[0].De != "593987651234@s.whatsapp.net" || m[0].Telefono != "593987651234" {
		t.Fatalf("esperaba el mensaje con su teléfono: %+v", m)
	}
}

// Medido en el ensayo del 2026-11-26: el mensaje llegó con `@lid` y el teléfono venía en la
// dirección alternativa del sobre.
func TestConLidElTelefonoSaleDelSobre(t *testing.T) {
	p, _ := puenteDePrueba(t)
	fuente := types.MessageSource{
		Chat:      jid("111222333444555", types.HiddenUserServer),
		Sender:    jid("111222333444555", types.HiddenUserServer),
		SenderAlt: jid("593987651234", types.DefaultUserServer),
	}
	p.Recibir(context.Background(), fuente, texto("hola"), "ID1", ahora)

	m := pendientes(p)
	if len(m) != 1 || m[0].De != "111222333444555@lid" || m[0].Telefono != "593987651234" {
		t.Fatalf("esperaba el @lid con el teléfono del sobre: %+v", m)
	}
}

func TestConLidYSinSobreNoSeAfirmaNingunTelefono(t *testing.T) {
	casos := map[string]types.JID{
		"sin dirección alternativa":    {},
		"la alternativa es otro lid":   jid("999888777666", types.HiddenUserServer),
		"la alternativa no son cifras": jid("no-es-un-numero", types.DefaultUserServer),
	}
	for nombre, alterna := range casos {
		p, _ := puenteDePrueba(t)
		fuente := types.MessageSource{
			Chat:      jid("111222333444555", types.HiddenUserServer),
			Sender:    jid("111222333444555", types.HiddenUserServer),
			SenderAlt: alterna,
		}
		p.Recibir(context.Background(), fuente, texto("hola"), "ID1", ahora)

		m := pendientes(p)
		if len(m) != 1 || m[0].Telefono != "" {
			t.Fatalf("%s: se afirmó un teléfono que nadie probó: %+v", nombre, m)
		}
		// El identificador opaco JAMÁS se toma por teléfono.
		if strings.Contains(m[0].Telefono, "111222333444555") {
			t.Fatalf("%s: el lid se coló como teléfono", nombre)
		}
	}
}

// ── lo que no se entrega ────────────────────────────────────────────────────────────────────────

func TestGruposDifusionesYCanalesNiSeEntreganNiSeApuntan(t *testing.T) {
	p, _ := puenteDePrueba(t)
	for _, fuente := range []types.MessageSource{
		{Chat: jid("120363000000000000", types.GroupServer), Sender: jid("593987651234", types.DefaultUserServer), IsGroup: true},
		{Chat: jid("status", types.BroadcastServer), Sender: jid("593987651234", types.DefaultUserServer), IsGroup: true},
		{Chat: jid("120363111111111111", types.NewsletterServer), Sender: jid("120363111111111111", types.NewsletterServer)},
	} {
		p.Recibir(context.Background(), fuente, texto("llave"), "ID", ahora)
	}
	if m := pendientes(p); len(m) != 0 {
		t.Fatalf("no debía entregarse nada: %+v", m)
	}
	if todas, _ := p.conversaciones.Todas(context.Background()); len(todas) != 0 {
		t.Fatalf("no debía apuntarse nada: %+v", todas)
	}
}

// Lo que se escribe desde el propio teléfono vinculado no se entrega —no es de otra persona— pero
// sí es el último mensaje de la conversación, y su clave es la que hará falta para borrarla.
func TestLoPropioSeApuntaPeroNoSeEntrega(t *testing.T) {
	p, _ := puenteDePrueba(t)
	chat := jid("111222333444555", types.HiddenUserServer)
	entrante := types.MessageSource{Chat: chat, Sender: chat, SenderAlt: jid("593987651234", types.DefaultUserServer)}
	propio := types.MessageSource{Chat: chat, Sender: jid("593900000000", types.DefaultUserServer), IsFromMe: true,
		SenderAlt: jid("593900000000", types.DefaultUserServer)}

	p.Recibir(context.Background(), entrante, texto("hola"), "ENTRANTE", ahora)
	p.Recibir(context.Background(), propio, texto("respuesta a mano"), "PROPIO", ahora.Add(time.Minute))

	if m := pendientes(p); len(m) != 1 || m[0].Texto != "hola" {
		t.Fatalf("sólo debía entregarse el entrante: %+v", m)
	}
	una, err := p.conversaciones.Una(context.Background(), chat.String())
	if err != nil || una.ultimoID != "PROPIO" || !una.ultimoMio {
		t.Fatalf("el último mensaje apuntado debía ser el propio: %+v (%v)", una, err)
	}
	// Y el teléfono de la otra persona no se cambia por el nuestro.
	if una.Telefono != "593987651234" {
		t.Fatalf("el teléfono apuntado cambió: %q", una.Telefono)
	}
}

func TestReaccionesYAvisosDelProtocoloNoCuentanComoUltimoMensaje(t *testing.T) {
	p, _ := puenteDePrueba(t)
	chat := jid("593987651234", types.DefaultUserServer)
	fuente := types.MessageSource{Chat: chat, Sender: chat}

	p.Recibir(context.Background(), fuente, texto("hola"), "DE-VERDAD", ahora)
	p.Recibir(context.Background(), fuente, &waE2E.Message{ReactionMessage: &waE2E.ReactionMessage{}}, "REACCION", ahora.Add(time.Minute))
	p.Recibir(context.Background(), fuente, &waE2E.Message{ProtocolMessage: &waE2E.ProtocolMessage{}}, "PROTOCOLO", ahora.Add(time.Minute))

	una, _ := p.conversaciones.Una(context.Background(), chat.String())
	if una.ultimoID != "DE-VERDAD" {
		t.Fatalf("una reacción pisó la clave del último mensaje: %q", una.ultimoID)
	}
	if m := pendientes(p); len(m) != 1 {
		t.Fatalf("sólo debía entregarse el mensaje de verdad: %d", len(m))
	}
}

func TestUnTextoEnormeSeRecorta(t *testing.T) {
	p, _ := puenteDePrueba(t)
	chat := jid("593987651234", types.DefaultUserServer)
	p.Recibir(context.Background(), types.MessageSource{Chat: chat, Sender: chat}, texto(strings.Repeat("x", 50_000)), "ID", ahora)
	if m := pendientes(p); len(m[0].Texto) != maximoDeTexto {
		t.Fatalf("esperaba %d caracteres, hay %d", maximoDeTexto, len(m[0].Texto))
	}
}

func TestElTextoDeUnMensajeConVistaPreviaTambienSeLee(t *testing.T) {
	p, _ := puenteDePrueba(t)
	chat := jid("593987651234", types.DefaultUserServer)
	m := &waE2E.Message{ExtendedTextMessage: &waE2E.ExtendedTextMessage{Text: proto.String("la-llave")}}
	p.Recibir(context.Background(), types.MessageSource{Chat: chat, Sender: chat}, m, "ID", ahora)
	if entregados := pendientes(p); entregados[0].Texto != "la-llave" {
		t.Fatalf("no se leyó el texto: %+v", entregados)
	}
}

// ── el registro de conversaciones ───────────────────────────────────────────────────────────────

func TestUnMensajeViejoNoPisaAlUltimo(t *testing.T) {
	c := conversacionesDePrueba(t)
	ctx := context.Background()
	c.Anotar(ctx, "1@lid", "593987651234", "NUEVO", false, ahora)
	// Los mensajes que llegan al reconectar pueden venir desordenados.
	c.Anotar(ctx, "1@lid", "", "VIEJO", false, ahora.Add(-time.Hour))

	una, _ := c.Una(ctx, "1@lid")
	if una.ultimoID != "NUEVO" || una.UltimoEn != ahora.Unix() || una.Telefono != "593987651234" {
		t.Fatalf("el viejo pisó al último: %+v", una)
	}
}

func TestElRegistroNoGuardaNiTextoNiNombre(t *testing.T) {
	c := conversacionesDePrueba(t)
	filas, err := c.db.Query(`SELECT name FROM pragma_table_info('conversaciones')`)
	if err != nil {
		t.Fatal(err)
	}
	defer filas.Close()
	columnas := []string{}
	for filas.Next() {
		var nombre string
		filas.Scan(&nombre)
		columnas = append(columnas, nombre)
	}
	esperadas := "chat,telefono,ultimo_id,ultimo_mio,ultimo_en"
	if strings.Join(columnas, ",") != esperadas {
		t.Fatalf("las columnas son %v; si añades una, que no sea el texto ni el nombre de nadie", columnas)
	}
}
