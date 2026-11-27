package main

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

type lineaFalsa struct {
	enviados []string
	borradas []Conversacion
	falla    error
}

func (l *lineaFalsa) Enviar(_ context.Context, chat, texto string) (string, time.Time, error) {
	if l.falla != nil {
		return "", time.Time{}, l.falla
	}
	l.enviados = append(l.enviados, chat+"|"+texto)
	return "RESPUESTA", ahora.Add(time.Minute), nil
}

func (l *lineaFalsa) Borrar(_ context.Context, c Conversacion) error {
	if l.falla != nil {
		return l.falla
	}
	l.borradas = append(l.borradas, c)
	return nil
}

const claveDePrueba = "clave-de-prueba"

func servidorDePrueba(t *testing.T) (*Servidor, *lineaFalsa, http.Handler) {
	linea := &lineaFalsa{}
	s := &Servidor{
		clave:          claveDePrueba,
		tablon:         NuevoTablon(time.Now),
		conversaciones: conversacionesDePrueba(t),
		linea:          linea,
		esperaMaxima:   50 * time.Millisecond,
	}
	return s, linea, s.Rutas()
}

func pedir(rutas http.Handler, metodo, ruta, cuerpo, clave string) (int, map[string]any) {
	peticion := httptest.NewRequest(metodo, ruta, strings.NewReader(cuerpo))
	if clave != "" {
		peticion.Header.Set("x-clave-servicio", clave)
	}
	grabado := httptest.NewRecorder()
	rutas.ServeHTTP(grabado, peticion)
	var respuesta map[string]any
	json.Unmarshal(grabado.Body.Bytes(), &respuesta)
	return grabado.Code, respuesta
}

func TestSinLaClaveNoExisteNada(t *testing.T) {
	_, _, rutas := servidorDePrueba(t)
	for _, clave := range []string{"", "otra"} {
		for _, ruta := range []string{"/estado", "/eventos", "/conversaciones", "/no-existe"} {
			if codigo, _ := pedir(rutas, "GET", ruta, "", clave); codigo != http.StatusNotFound {
				t.Fatalf("%s con clave %q contestó %d; tenía que ser 404, no confirmar que hay algo", ruta, clave, codigo)
			}
		}
	}
}

func TestLosEventosTraenLaFotoYLosMensajesPendientes(t *testing.T) {
	s, _, rutas := servidorDePrueba(t)
	s.tablon.HayCodigo("CODIGO")
	s.tablon.Encolar(Mensaje{De: "1@lid", Telefono: "593987651234", Texto: "la-llave"})

	codigo, respuesta := pedir(rutas, "GET", "/eventos?espera=0", "", claveDePrueba)
	if codigo != http.StatusOK {
		t.Fatalf("contestó %d", codigo)
	}
	estado := respuesta["estado"].(map[string]any)
	mensajes := respuesta["mensajes"].([]any)
	if estado["qr"] != "CODIGO" || len(mensajes) != 1 {
		t.Fatalf("faltan la foto o el mensaje: %+v", respuesta)
	}
	m := mensajes[0].(map[string]any)
	if m["de"] != "1@lid" || m["telefono"] != "593987651234" || m["texto"] != "la-llave" {
		t.Fatalf("el mensaje llegó cambiado: %+v", m)
	}
}

func TestSinMensajesLaListaVaVaciaYNoNula(t *testing.T) {
	_, _, rutas := servidorDePrueba(t)
	_, respuesta := pedir(rutas, "GET", "/eventos?espera=0&version=0", "", claveDePrueba)
	if mensajes, ok := respuesta["mensajes"].([]any); !ok || len(mensajes) != 0 {
		t.Fatalf("esperaba una lista vacía: %+v", respuesta["mensajes"])
	}
}

// Este servicio no le escribe a nadie por iniciativa propia: sólo contesta en una conversación que
// la otra persona abrió.
func TestSoloSeContestaAQuienYaEscribio(t *testing.T) {
	s, linea, rutas := servidorDePrueba(t)

	codigo, _ := pedir(rutas, "POST", "/mensajes", `{"a":"593987651234@s.whatsapp.net","texto":"hola"}`, claveDePrueba)
	if codigo != http.StatusConflict || len(linea.enviados) != 0 {
		t.Fatalf("se escribió a quien nunca nos escribió (código %d)", codigo)
	}

	s.conversaciones.Anotar(context.Background(), "593987651234@s.whatsapp.net", "593987651234", "ENTRANTE", false, ahora)
	codigo, _ = pedir(rutas, "POST", "/mensajes", `{"a":"593987651234@s.whatsapp.net","texto":"hola"}`, claveDePrueba)
	if codigo != http.StatusOK || len(linea.enviados) != 1 {
		t.Fatalf("no se contestó a quien sí escribió (código %d)", codigo)
	}

	// La respuesta pasa a ser el último mensaje: su clave es la que borra la conversación.
	una, _ := s.conversaciones.Una(context.Background(), "593987651234@s.whatsapp.net")
	if una.ultimoID != "RESPUESTA" || !una.ultimoMio || una.Telefono != "593987651234" {
		t.Fatalf("la respuesta no quedó apuntada como último mensaje: %+v", una)
	}
}

func TestUnEnvioQueFallaSeDice(t *testing.T) {
	s, linea, rutas := servidorDePrueba(t)
	s.conversaciones.Anotar(context.Background(), "1@lid", "", "ENTRANTE", false, ahora)
	linea.falla = errors.New("sin conexión")
	if codigo, _ := pedir(rutas, "POST", "/mensajes", `{"a":"1@lid","texto":"hola"}`, claveDePrueba); codigo != http.StatusBadGateway {
		t.Fatalf("contestó %d", codigo)
	}
}

func TestLaListaDeConversacionesNoEnsenaLasClaves(t *testing.T) {
	s, _, rutas := servidorDePrueba(t)
	s.conversaciones.Anotar(context.Background(), "1@lid", "593987651234", "CLAVE-SECRETA", false, ahora)

	_, respuesta := pedir(rutas, "GET", "/conversaciones", "", claveDePrueba)
	lista := respuesta["conversaciones"].([]any)
	una := lista[0].(map[string]any)
	if una["chat"] != "1@lid" || una["telefono"] != "593987651234" || una["ultimoEn"].(float64) != float64(ahora.Unix()) {
		t.Fatalf("la conversación llegó cambiada: %+v", una)
	}
	if len(una) != 3 {
		t.Fatalf("channels no necesita más que esos tres campos: %+v", una)
	}
}

func TestBorrarUsaLaClaveApuntadaYOlvidaLaConversacion(t *testing.T) {
	s, linea, rutas := servidorDePrueba(t)
	s.conversaciones.Anotar(context.Background(), "1@lid", "", "ULTIMO", true, ahora)

	codigo, _ := pedir(rutas, "DELETE", "/conversaciones?chat=1@lid", "", claveDePrueba)
	if codigo != http.StatusOK || len(linea.borradas) != 1 {
		t.Fatalf("no se borró (código %d)", codigo)
	}
	b := linea.borradas[0]
	if b.Chat != "1@lid" || b.ultimoID != "ULTIMO" || !b.ultimoMio || b.UltimoEn != ahora.Unix() {
		t.Fatalf("se borró con otra clave: %+v", b)
	}
	if _, err := s.conversaciones.Una(context.Background(), "1@lid"); !errors.Is(err, ErrSinConversacion) {
		t.Fatal("la conversación borrada sigue apuntada")
	}
}

// Si WhatsApp no acepta el borrado, la conversación sigue existiendo: hay que poder reintentarlo.
func TestSiWhatsAppNoBorraLaConversacionSigueApuntada(t *testing.T) {
	s, linea, rutas := servidorDePrueba(t)
	s.conversaciones.Anotar(context.Background(), "1@lid", "", "ULTIMO", false, ahora)
	linea.falla = errors.New("faltan las claves de sincronización")

	if codigo, _ := pedir(rutas, "DELETE", "/conversaciones?chat=1@lid", "", claveDePrueba); codigo != http.StatusBadGateway {
		t.Fatalf("contestó %d", codigo)
	}
	if _, err := s.conversaciones.Una(context.Background(), "1@lid"); err != nil {
		t.Fatal("se olvidó una conversación que no se pudo borrar")
	}
}

func TestBorrarUnaConversacionQueNoEstaApuntadaEsUn404(t *testing.T) {
	_, linea, rutas := servidorDePrueba(t)
	if codigo, _ := pedir(rutas, "DELETE", "/conversaciones?chat=9@lid", "", claveDePrueba); codigo != http.StatusNotFound || len(linea.borradas) != 0 {
		t.Fatalf("contestó %d", codigo)
	}
}
