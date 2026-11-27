package main

import (
	"context"
	"crypto/subtle"
	"encoding/json"
	"errors"
	"net/http"
	"strconv"
	"time"
)

// Linea es lo que este servicio sabe hacer con WhatsApp. El servidor recibe esto y no el cliente de
// whatsmeow, para que sus pruebas corran sin red.
type Linea interface {
	// Enviar contesta en una conversación y devuelve la clave del mensaje enviado.
	Enviar(ctx context.Context, chat, texto string) (id string, en time.Time, err error)
	// Borrar borra una conversación entera, en el teléfono y en todos sus dispositivos.
	Borrar(ctx context.Context, conversacion Conversacion) error
}

type Servidor struct {
	clave          string
	tablon         *Tablon
	conversaciones *Conversaciones
	linea          Linea
	esperaMaxima   time.Duration
}

func (s *Servidor) Rutas() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /eventos", s.eventos)
	mux.HandleFunc("GET /estado", s.estado)
	mux.HandleFunc("POST /mensajes", s.enviar)
	mux.HandleFunc("GET /conversaciones", s.listar)
	mux.HandleFunc("DELETE /conversaciones", s.borrar)

	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		// 404 y no 401 cuando la clave falla, igual que channels y el backend: un 401 confirmaría que
		// aquí hay algo.
		dada := r.Header.Get("x-clave-servicio")
		if subtle.ConstantTimeCompare([]byte(dada), []byte(s.clave)) != 1 {
			responder(w, http.StatusNotFound, map[string]string{"error": "no encontrado"})
			return
		}
		mux.ServeHTTP(w, r)
	})
}

func responder(w http.ResponseWriter, codigo int, cuerpo any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(codigo)
	json.NewEncoder(w).Encode(cuerpo)
}

func entero(r *http.Request, nombre string) int64 {
	n, _ := strconv.ParseInt(r.URL.Query().Get(nombre), 10, 64)
	return n
}

// GET /eventos?confirmado=N&version=V&espera=S
//
// channels pregunta y este servicio contesta cuando hay algo nuevo o se acaba la espera. Se pregunta
// en vez de avisar por el mismo motivo que channels con el backend: quien puede estar muerto no
// puede ser el responsable de avisar de que lo está.
func (s *Servidor) eventos(w http.ResponseWriter, r *http.Request) {
	espera := time.Duration(entero(r, "espera")) * time.Second
	if espera < 0 || espera > s.esperaMaxima {
		espera = s.esperaMaxima
	}
	estado, mensajes := s.tablon.Esperar(r.Context(), entero(r, "confirmado"), entero(r, "version"), espera)
	responder(w, http.StatusOK, map[string]any{"estado": estado, "mensajes": mensajes})
}

func (s *Servidor) estado(w http.ResponseWriter, _ *http.Request) {
	responder(w, http.StatusOK, s.tablon.Estado())
}

func (s *Servidor) enviar(w http.ResponseWriter, r *http.Request) {
	var pedido struct {
		A     string `json:"a"`
		Texto string `json:"texto"`
	}
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 16<<10)).Decode(&pedido); err != nil ||
		pedido.A == "" || pedido.Texto == "" {
		responder(w, http.StatusBadRequest, map[string]string{"error": "hacen falta «a» y «texto»"})
		return
	}

	// ⚠️ SÓLO SE CONTESTA A QUIEN YA ESCRIBIÓ. Este servicio no le escribe a nadie por iniciativa
	// propia: una conversación que no está apuntada es una que nadie abrió con nosotros, y un «enviar»
	// hacia ella sería exactamente el modelo que se retiró del backend.
	if _, err := s.conversaciones.Una(r.Context(), pedido.A); err != nil {
		responder(w, http.StatusConflict, map[string]string{"error": "esa conversación no nos ha escrito"})
		return
	}

	id, en, err := s.linea.Enviar(r.Context(), pedido.A, pedido.Texto)
	if err != nil {
		responder(w, http.StatusBadGateway, map[string]string{"error": err.Error()})
		return
	}
	// La respuesta pasa a ser el último mensaje de la conversación: es su clave la que hará falta
	// para borrarla.
	if err := s.conversaciones.Anotar(r.Context(), pedido.A, "", id, true, en); err != nil {
		responder(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}
	responder(w, http.StatusOK, map[string]bool{"enviado": true})
}

func (s *Servidor) listar(w http.ResponseWriter, r *http.Request) {
	todas, err := s.conversaciones.Todas(r.Context())
	if err != nil {
		responder(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}
	responder(w, http.StatusOK, map[string]any{"conversaciones": todas})
}

func (s *Servidor) borrar(w http.ResponseWriter, r *http.Request) {
	chat := r.URL.Query().Get("chat")
	conversacion, err := s.conversaciones.Una(r.Context(), chat)
	if errors.Is(err, ErrSinConversacion) {
		responder(w, http.StatusNotFound, map[string]string{"error": err.Error()})
		return
	}
	if err != nil {
		responder(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}
	// Primero WhatsApp y después el registro: si WhatsApp no acepta el borrado, la conversación
	// sigue existiendo y hay que poder intentarlo otra vez.
	if err := s.linea.Borrar(r.Context(), conversacion); err != nil {
		responder(w, http.StatusBadGateway, map[string]string{"error": err.Error()})
		return
	}
	if err := s.conversaciones.Olvidar(r.Context(), chat); err != nil {
		responder(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}
	responder(w, http.StatusOK, map[string]bool{"borrada": true})
}
