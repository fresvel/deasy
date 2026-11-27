package main

import (
	"context"
	"time"

	"go.mau.fi/whatsmeow/proto/waE2E"
	"go.mau.fi/whatsmeow/types"
)

// Puente es lo que pasa con un mensaje que llega: se apunta su conversación y, si es de otra
// persona, se deja para channels. No decide nada más; la política vive en channels.
type Puente struct {
	tablon         *Tablon
	conversaciones *Conversaciones
	avisar         func(formato string, args ...any)
}

// Recibir trata UN mensaje. Es la unidad que se prueba, sin red.
func (p *Puente) Recibir(ctx context.Context, fuente types.MessageSource, m *waE2E.Message, id string, en time.Time) {
	entrante, ok := traducir(fuente, m)
	if !ok {
		return
	}
	// Reacciones, mensajes retirados y avisos del propio protocolo no son «el último mensaje» de
	// nada: apuntarlos dejaría una clave con la que el borrado no casa.
	if m.GetProtocolMessage() != nil || m.GetReactionMessage() != nil {
		return
	}

	// Se apunta también lo propio —lo que se escribe desde el teléfono vinculado—: es el último
	// mensaje de la conversación igual que cualquier otro.
	if err := p.conversaciones.Anotar(ctx, entrante.Chat, entrante.Telefono, id, entrante.Propio, en); err != nil {
		p.avisar("no se pudo apuntar una conversación: %v", err)
	}
	if entrante.Propio {
		return
	}

	perdido := p.tablon.Encolar(Mensaje{
		De:       entrante.Chat,
		Telefono: entrante.Telefono,
		Texto:    entrante.Texto,
		En:       en,
	})
	if perdido {
		p.avisar("la cola de mensajes está llena: se perdió el más viejo. ¿channels está parado?")
	}
}
