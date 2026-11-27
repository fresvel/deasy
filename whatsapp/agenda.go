package main

import (
	"context"
	"database/sql"
	"time"

	"go.mau.fi/whatsmeow/store"
	"go.mau.fi/whatsmeow/types"
)

// ── LA AGENDA DEL TELÉFONO NO SE GUARDA ─────────────────────────────────────────────────────────
//
// Al vincular, el teléfono le manda a cada dispositivo su agenda entera y los ajustes de sus
// conversaciones. En el ensayo del 2026-11-26 fueron 637 contactos —612 con nombre completo— y los
// ajustes de 26 conversaciones, de una línea que sólo había recibido un mensaje de prueba.
//
// Esa sincronización no se puede apagar: es la misma que trae las claves con las que después se
// borra una conversación. Lo que sí se puede es NO GUARDAR lo que trae. Estos dos almacenes ocupan
// el sitio de los de whatsmeow y descartan todo lo que reciben; este servicio no usa ni un nombre
// de contacto ni un ajuste de conversación.

type sinAgenda struct{}

var _ store.ContactStore = sinAgenda{}

func (sinAgenda) PutPushName(context.Context, types.JID, string) (bool, string, error) {
	return false, "", nil
}
func (sinAgenda) PutBusinessName(context.Context, types.JID, string) (bool, string, error) {
	return false, "", nil
}
func (sinAgenda) PutContactName(context.Context, types.JID, string, string) error { return nil }
func (sinAgenda) PutAllContactNames(context.Context, []store.ContactEntry) error  { return nil }
func (sinAgenda) PutManyRedactedPhones(context.Context, []store.RedactedPhoneEntry) error {
	return nil
}
func (sinAgenda) GetContact(context.Context, types.JID) (types.ContactInfo, error) {
	return types.ContactInfo{}, nil
}
func (sinAgenda) GetAllContacts(context.Context) (map[types.JID]types.ContactInfo, error) {
	return map[types.JID]types.ContactInfo{}, nil
}

type sinAjustesDeChat struct{}

var _ store.ChatSettingsStore = sinAjustesDeChat{}

func (sinAjustesDeChat) PutMutedUntil(context.Context, types.JID, time.Time) error { return nil }
func (sinAjustesDeChat) PutPinned(context.Context, types.JID, bool) error          { return nil }
func (sinAjustesDeChat) PutArchived(context.Context, types.JID, bool) error        { return nil }
func (sinAjustesDeChat) PutWASARootSecretID(context.Context, types.JID, types.MessageID) error {
	return nil
}
func (sinAjustesDeChat) GetWASARootSecretID(context.Context, types.JID) (types.MessageID, error) {
	return "", nil
}
func (sinAjustesDeChat) GetChatSettings(context.Context, types.JID) (types.LocalChatSettings, error) {
	return types.LocalChatSettings{}, nil
}

// quitarAgenda sustituye los dos almacenes del dispositivo.
func quitarAgenda(dispositivo *store.Device) {
	dispositivo.Contacts = sinAgenda{}
	dispositivo.ChatSettings = sinAjustesDeChat{}
}

// Las tablas donde whatsmeow guardaría la agenda. Los nombres son suyos.
var tablasDeAgenda = []string{"whatsmeow_contacts", "whatsmeow_chat_settings"}

// purgarAgenda vacía lo que una versión anterior, o un fallo de lo de arriba, hubiera dejado en
// disco. Se llama al arrancar; devuelve cuántas filas quitó para poder decirlo.
func purgarAgenda(ctx context.Context, db *sql.DB) (int64, error) {
	var quitadas int64
	for _, tabla := range tablasDeAgenda {
		resultado, err := db.ExecContext(ctx, "DELETE FROM "+tabla)
		if err != nil {
			return quitadas, err
		}
		n, _ := resultado.RowsAffected()
		quitadas += n
	}
	return quitadas, nil
}
