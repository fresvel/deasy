package main

import (
	"go.mau.fi/whatsmeow/proto/waE2E"
	"go.mau.fi/whatsmeow/types"
)

// Lo más largo que se le pasa a channels de un mensaje. Una llave ocupa 43 caracteres; esto sólo
// impide que alguien llene la memoria mandando textos enormes.
const maximoDeTexto = 2000

// Entrante es lo que este proceso saca de un mensaje, antes de decidir qué hace con él.
type Entrante struct {
	Chat     string
	Telefono string
	Texto    string
	Propio   bool
}

// esPrivado dice si la conversación es de una persona. Grupos, listas de difusión, canales y
// estados no lo son, y este proceso ni los registra ni los entrega.
func esPrivado(fuente types.MessageSource) bool {
	if fuente.IsGroup {
		return false
	}
	return fuente.Chat.Server == types.DefaultUserServer || fuente.Chat.Server == types.HiddenUserServer
}

// telefonoProbado devuelve el teléfono de quien escribe, o vacío si no se puede afirmar.
//
// ⚠️ NO SE DEDUCE DEL IDENTIFICADOR. Con `@s.whatsapp.net` la parte de delante es el teléfono. Con
// `@lid` es un número opaco, hecho para no serlo: ahí sólo vale la dirección alternativa que el
// servidor pone en el sobre del mensaje, y sólo si es un teléfono. Si no viene, no se afirma nada.
//
// De un mensaje PROPIO no se saca: su dirección alternativa es la nuestra, no la de la otra persona.
func telefonoProbado(fuente types.MessageSource) string {
	if fuente.IsFromMe {
		return ""
	}
	var candidato types.JID
	switch fuente.Chat.Server {
	case types.DefaultUserServer:
		candidato = fuente.Chat
	case types.HiddenUserServer:
		candidato = fuente.SenderAlt
	}
	if candidato.Server != types.DefaultUserServer || !sonDigitos(candidato.User) {
		return ""
	}
	return candidato.User
}

func sonDigitos(s string) bool {
	if s == "" {
		return false
	}
	for _, c := range s {
		if c < '0' || c > '9' {
			return false
		}
	}
	return true
}

func textoDe(m *waE2E.Message) string {
	texto := m.GetConversation()
	if texto == "" {
		texto = m.GetExtendedTextMessage().GetText()
	}
	if len(texto) > maximoDeTexto {
		texto = texto[:maximoDeTexto]
	}
	return texto
}

// traducir convierte un mensaje de whatsmeow en lo que este proceso maneja. `ok` es falso cuando
// el mensaje no es de una conversación privada.
func traducir(fuente types.MessageSource, m *waE2E.Message) (Entrante, bool) {
	if !esPrivado(fuente) {
		return Entrante{}, false
	}
	return Entrante{
		Chat:     fuente.Chat.ToNonAD().String(),
		Telefono: telefonoProbado(fuente),
		Texto:    textoDe(m),
		Propio:   fuente.IsFromMe,
	}, true
}
