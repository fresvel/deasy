package main

import (
	"context"
	"sync"
	"time"
)

// Lo que la plataforma dice de la sesión. Los nombres viajan CRUDOS hasta la pantalla, para que
// quien tiene que actuar lea «BANEO_TEMPORAL» y no un genérico.
const (
	PlataformaConectada        = "CONNECTED"
	PlataformaDesconectada     = "DESCONECTADO"
	PlataformaSinLatido        = "SIN_LATIDO"
	PlataformaBaneoTemporal    = "BANEO_TEMPORAL"
	PlataformaSesionTomada     = "SESION_TOMADA"
	PlataformaClienteAnticuado = "CLIENTE_ANTICUADO"
)

// Los tres que no se arreglan solos. Mientras dure uno, un simple «desconectado» no lo tapa.
var plataformaBloqueada = map[string]bool{
	PlataformaBaneoTemporal:    true,
	PlataformaSesionTomada:     true,
	PlataformaClienteAnticuado: true,
}

// Estado es la foto de la sesión. Es una FOTO y no una cola: quien pregunta tarde ve cómo está
// ahora, no la historia de cómo llegó hasta aquí.
type Estado struct {
	Version   int64 `json:"version"`
	Vinculado bool  `json:"vinculado"`
	// El código de vinculación viaja aquí, por la red interna, y sólo hasta channels: quien lo
	// escanea decide qué cuenta de WhatsApp es el canal.
	QR           string     `json:"qr,omitempty"`
	QRGeneradoEn *time.Time `json:"qrGeneradoEn,omitempty"`
	Plataforma   string     `json:"plataforma"`
	// Sólo con BANEO_TEMPORAL: cuándo deja de estarlo.
	Caduca *time.Time `json:"caduca,omitempty"`
	// Por qué se perdió la sesión la última vez. Sobrevive a que aparezca un código nuevo.
	Motivo string     `json:"motivo,omitempty"`
	Desde  *time.Time `json:"desde,omitempty"`
}

// Mensaje es lo que se le entrega a channels de un mensaje privado entrante.
type Mensaje struct {
	ID int64 `json:"id"`
	// La conversación tal como llegó: `…@s.whatsapp.net` o `…@lid`.
	De string `json:"de"`
	// El teléfono de quien escribe, y SÓLO cuando el transporte lo trae. Vacío es «no se sabe».
	Telefono string    `json:"telefono,omitempty"`
	Texto    string    `json:"texto"`
	En       time.Time `json:"en"`
}

const maximoEnCola = 500

// Tablon guarda la foto de la sesión y los mensajes que channels aún no ha confirmado.
//
// Los mensajes viven EN MEMORIA y nada más: el cuerpo de un mensaje no toca el disco. Si este
// proceso muere con mensajes sin entregar, se pierden, y la persona verá que nadie le contesta.
type Tablon struct {
	mu        sync.Mutex
	estado    Estado
	mensajes  []Mensaje
	siguiente int64
	cambio    chan struct{}
	ahora     func() time.Time
}

// Los contadores arrancan en el reloj y no en cero: así un identificador de este arranque nunca
// coincide con uno del anterior, y channels no confirma por error mensajes que no ha visto.
func NuevoTablon(ahora func() time.Time) *Tablon {
	base := ahora().UnixMicro()
	return &Tablon{
		estado:    Estado{Version: base, Plataforma: PlataformaDesconectada},
		siguiente: base,
		cambio:    make(chan struct{}),
		ahora:     ahora,
	}
}

func (t *Tablon) avisar() {
	close(t.cambio)
	t.cambio = make(chan struct{})
}

// Cambiar aplica un cambio a la foto. La versión sólo sube si algo cambió de verdad.
func (t *Tablon) Cambiar(cambio func(e *Estado)) {
	t.mu.Lock()
	defer t.mu.Unlock()
	antes := t.estado
	cambio(&t.estado)
	t.estado.Version = antes.Version
	if igual(antes, t.estado) {
		return
	}
	t.estado.Version = antes.Version + 1
	t.avisar()
}

func igual(a, b Estado) bool {
	return a.Vinculado == b.Vinculado && a.QR == b.QR && a.Plataforma == b.Plataforma &&
		a.Motivo == b.Motivo && mismoMomento(a.Caduca, b.Caduca) && mismoMomento(a.Desde, b.Desde)
}

func mismoMomento(a, b *time.Time) bool {
	if a == nil || b == nil {
		return a == b
	}
	return a.Equal(*b)
}

func (t *Tablon) Estado() Estado {
	t.mu.Lock()
	defer t.mu.Unlock()
	return t.estado
}

// Encolar deja un mensaje para channels. Con la cola llena se pierde el MÁS VIEJO, y se dice.
func (t *Tablon) Encolar(m Mensaje) (perdido bool) {
	t.mu.Lock()
	defer t.mu.Unlock()
	t.siguiente++
	m.ID = t.siguiente
	t.mensajes = append(t.mensajes, m)
	if len(t.mensajes) > maximoEnCola {
		t.mensajes = t.mensajes[1:]
		perdido = true
	}
	t.avisar()
	return perdido
}

// Esperar devuelve la foto y los mensajes sin confirmar. Si no hay nada nuevo respecto a lo que
// quien llama ya conoce, espera hasta `espera` a que lo haya.
//
// `confirmado` es el último mensaje que channels ya TRATÓ: todo lo anterior se suelta. Así un
// channels que reinicia recibe otra vez lo que no llegó a tratar, y nada más.
func (t *Tablon) Esperar(ctx context.Context, confirmado, version int64, espera time.Duration) (Estado, []Mensaje) {
	limite := time.NewTimer(espera)
	defer limite.Stop()
	for {
		t.mu.Lock()
		for len(t.mensajes) > 0 && t.mensajes[0].ID <= confirmado {
			t.mensajes = t.mensajes[1:]
		}
		estado := t.estado
		pendientes := append([]Mensaje{}, t.mensajes...)
		cambio := t.cambio
		t.mu.Unlock()

		if len(pendientes) > 0 || estado.Version != version {
			return estado, pendientes
		}
		select {
		case <-cambio:
		case <-limite.C:
			return estado, pendientes
		case <-ctx.Done():
			return estado, pendientes
		}
	}
}

// ── las transiciones, una por cada cosa que la plataforma puede decir ───────────────────────────

func (t *Tablon) HayCodigo(codigo string) {
	en := t.ahora()
	t.Cambiar(func(e *Estado) {
		e.Vinculado = false
		e.QR = codigo
		e.QRGeneradoEn = &en
		e.Desde = nil
	})
}

func (t *Tablon) SinCodigo() {
	t.Cambiar(func(e *Estado) { e.QR = ""; e.QRGeneradoEn = nil })
}

func (t *Tablon) Vinculado() {
	t.Cambiar(func(e *Estado) { e.Vinculado = true; e.QR = ""; e.QRGeneradoEn = nil })
}

func (t *Tablon) Conectado() {
	en := t.ahora()
	t.Cambiar(func(e *Estado) {
		e.Vinculado = true
		e.QR = ""
		e.QRGeneradoEn = nil
		e.Plataforma = PlataformaConectada
		e.Caduca = nil
		e.Motivo = ""
		if e.Desde == nil {
			e.Desde = &en
		}
	})
}

// Desconectado NO tapa un bloqueo: después de un baneo llega también una desconexión, y si ganara
// la última, la pantalla diría «desconectado» de un canal que está baneado.
func (t *Tablon) Desconectado() {
	t.Cambiar(func(e *Estado) {
		if plataformaBloqueada[e.Plataforma] {
			return
		}
		e.Plataforma = PlataformaDesconectada
		e.Desde = nil
	})
}

func (t *Tablon) SinLatido() {
	t.Cambiar(func(e *Estado) {
		if e.Plataforma == PlataformaConectada {
			e.Plataforma = PlataformaSinLatido
		}
	})
}

func (t *Tablon) LatidoRecuperado() {
	t.Cambiar(func(e *Estado) {
		if e.Plataforma == PlataformaSinLatido {
			e.Plataforma = PlataformaConectada
		}
	})
}

func (t *Tablon) Bloqueado(plataforma, motivo string, dura time.Duration) {
	var caduca *time.Time
	if dura > 0 {
		c := t.ahora().Add(dura)
		caduca = &c
	}
	t.Cambiar(func(e *Estado) {
		e.Plataforma = plataforma
		e.Motivo = motivo
		e.Caduca = caduca
		e.Desde = nil
	})
}

// Desvinculado: el teléfono retiró este dispositivo. La sesión ya no existe y hay que volver a
// vincular; el motivo se queda para que la pantalla pueda decir por qué hay un código nuevo.
func (t *Tablon) Desvinculado(motivo string) {
	t.Cambiar(func(e *Estado) {
		e.Vinculado = false
		e.Plataforma = PlataformaDesconectada
		e.Motivo = motivo
		e.Caduca = nil
		e.Desde = nil
	})
}
