package main

import (
	"context"
	"database/sql"
	"errors"
	"time"
)

// Conversacion es lo mínimo que hace falta para poder BORRAR una conversación más adelante.
//
// whatsmeow no da una lista de chats, y borrar uno exige la clave y la fecha de su último mensaje.
// Así que se apunta eso, y nada más: ni el texto, ni el nombre de nadie.
type Conversacion struct {
	Chat     string `json:"chat"`
	Telefono string `json:"telefono,omitempty"`
	// Segundos, como los da WhatsApp.
	UltimoEn int64 `json:"ultimoEn"`

	ultimoID  string
	ultimoMio bool
}

var ErrSinConversacion = errors.New("no hay registro de esa conversación")

type Conversaciones struct {
	db *sql.DB
}

func AbrirConversaciones(ctx context.Context, db *sql.DB) (*Conversaciones, error) {
	_, err := db.ExecContext(ctx, `
		CREATE TABLE IF NOT EXISTS conversaciones (
			chat       TEXT PRIMARY KEY,
			telefono   TEXT NOT NULL DEFAULT '',
			ultimo_id  TEXT NOT NULL,
			ultimo_mio INTEGER NOT NULL,
			ultimo_en  INTEGER NOT NULL
		)`)
	if err != nil {
		return nil, err
	}
	return &Conversaciones{db: db}, nil
}

// Anotar guarda el último mensaje de una conversación. Un mensaje más viejo que el apuntado no lo
// pisa, y un teléfono ya conocido no se borra porque el mensaje siguiente no lo traiga.
func (c *Conversaciones) Anotar(ctx context.Context, chat, telefono, id string, mio bool, en time.Time) error {
	_, err := c.db.ExecContext(ctx, `
		INSERT INTO conversaciones (chat, telefono, ultimo_id, ultimo_mio, ultimo_en)
		VALUES (?, ?, ?, ?, ?)
		ON CONFLICT (chat) DO UPDATE SET
			telefono   = CASE WHEN excluded.telefono <> '' THEN excluded.telefono ELSE telefono END,
			ultimo_id  = CASE WHEN excluded.ultimo_en >= ultimo_en THEN excluded.ultimo_id ELSE ultimo_id END,
			ultimo_mio = CASE WHEN excluded.ultimo_en >= ultimo_en THEN excluded.ultimo_mio ELSE ultimo_mio END,
			ultimo_en  = MAX(excluded.ultimo_en, ultimo_en)`,
		chat, telefono, id, mio, en.Unix())
	return err
}

func (c *Conversaciones) Todas(ctx context.Context) ([]Conversacion, error) {
	filas, err := c.db.QueryContext(ctx, `SELECT chat, telefono, ultimo_en FROM conversaciones ORDER BY ultimo_en`)
	if err != nil {
		return nil, err
	}
	defer filas.Close()
	todas := []Conversacion{}
	for filas.Next() {
		var una Conversacion
		if err := filas.Scan(&una.Chat, &una.Telefono, &una.UltimoEn); err != nil {
			return nil, err
		}
		todas = append(todas, una)
	}
	return todas, filas.Err()
}

func (c *Conversaciones) Una(ctx context.Context, chat string) (Conversacion, error) {
	una := Conversacion{Chat: chat}
	err := c.db.QueryRowContext(ctx,
		`SELECT telefono, ultimo_id, ultimo_mio, ultimo_en FROM conversaciones WHERE chat = ?`, chat,
	).Scan(&una.Telefono, &una.ultimoID, &una.ultimoMio, &una.UltimoEn)
	if errors.Is(err, sql.ErrNoRows) {
		return una, ErrSinConversacion
	}
	return una, err
}

func (c *Conversaciones) Olvidar(ctx context.Context, chat string) error {
	_, err := c.db.ExecContext(ctx, `DELETE FROM conversaciones WHERE chat = ?`, chat)
	return err
}
