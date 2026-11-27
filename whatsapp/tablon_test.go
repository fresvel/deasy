package main

import (
	"context"
	"testing"
	"time"
)

func relojFijo() func() time.Time {
	en := time.Date(2026, 11, 26, 12, 0, 0, 0, time.UTC)
	return func() time.Time { return en }
}

func TestElCodigoSeEnsenaYDesapareceAlVincular(t *testing.T) {
	tablon := NuevoTablon(relojFijo())
	tablon.HayCodigo("CODIGO")

	if e := tablon.Estado(); e.QR != "CODIGO" || e.Vinculado || e.QRGeneradoEn == nil {
		t.Fatalf("esperaba un código pendiente, hay %+v", e)
	}

	tablon.Vinculado()
	tablon.Conectado()
	e := tablon.Estado()
	if e.QR != "" || !e.Vinculado || e.Plataforma != PlataformaConectada || e.Desde == nil {
		t.Fatalf("vinculado y conectado no debe quedar código: %+v", e)
	}
}

func TestLaVersionSoloSubeSiAlgoCambia(t *testing.T) {
	tablon := NuevoTablon(relojFijo())
	tablon.Conectado()
	antes := tablon.Estado().Version
	tablon.Conectado()
	tablon.LatidoRecuperado()
	if despues := tablon.Estado().Version; despues != antes {
		t.Fatalf("nada cambió y la versión pasó de %d a %d", antes, despues)
	}
	tablon.SinLatido()
	if tablon.Estado().Version == antes {
		t.Fatal("perder el latido es un cambio y la versión no subió")
	}
}

// Después de un baneo llega también una desconexión. Si ganara la última, la pantalla diría
// «desconectado» de un canal que está baneado.
func TestUnaDesconexionNoTapaUnBloqueo(t *testing.T) {
	for _, plataforma := range []string{PlataformaBaneoTemporal, PlataformaSesionTomada, PlataformaClienteAnticuado} {
		tablon := NuevoTablon(relojFijo())
		tablon.Conectado()
		tablon.Bloqueado(plataforma, "motivo", 0)
		tablon.Desconectado()
		if e := tablon.Estado(); e.Plataforma != plataforma || e.Motivo != "motivo" {
			t.Fatalf("%s: la desconexión lo tapó: %+v", plataforma, e)
		}
	}
}

func TestElBaneoTemporalDiceCuandoCaduca(t *testing.T) {
	reloj := relojFijo()
	tablon := NuevoTablon(reloj)
	tablon.Bloqueado(PlataformaBaneoTemporal, "demasiados mensajes", 6*time.Hour)

	e := tablon.Estado()
	if e.Caduca == nil || !e.Caduca.Equal(reloj().Add(6*time.Hour)) {
		t.Fatalf("esperaba la caducidad a seis horas, hay %v", e.Caduca)
	}

	tablon.Conectado()
	if e := tablon.Estado(); e.Caduca != nil || e.Motivo != "" {
		t.Fatalf("al volver a conectar no debe quedar rastro del baneo: %+v", e)
	}
}

func TestDesvinculadoConservaElMotivoAunqueLlegueUnCodigoNuevo(t *testing.T) {
	tablon := NuevoTablon(relojFijo())
	tablon.Conectado()
	tablon.Desvinculado("el teléfono retiró este dispositivo")
	tablon.HayCodigo("OTRO")

	e := tablon.Estado()
	if e.Vinculado || e.QR != "OTRO" || e.Motivo == "" {
		t.Fatalf("debe pedir vincular y decir por qué: %+v", e)
	}
}

func TestSinNadaNuevoEsperaYConAlgoNuevoContestaEnseguida(t *testing.T) {
	tablon := NuevoTablon(relojFijo())
	version := tablon.Estado().Version

	inicio := time.Now()
	_, mensajes := tablon.Esperar(context.Background(), 0, version, 60*time.Millisecond)
	if len(mensajes) != 0 || time.Since(inicio) < 50*time.Millisecond {
		t.Fatal("sin novedades tenía que agotar la espera")
	}

	go func() {
		time.Sleep(20 * time.Millisecond)
		tablon.Encolar(Mensaje{De: "1@lid", Texto: "hola"})
	}()
	inicio = time.Now()
	_, mensajes = tablon.Esperar(context.Background(), 0, version, 5*time.Second)
	if len(mensajes) != 1 || time.Since(inicio) > time.Second {
		t.Fatalf("un mensaje nuevo tenía que despertar la espera: %d mensajes en %s", len(mensajes), time.Since(inicio))
	}
}

func TestUnCambioDeEstadoTambienDespierta(t *testing.T) {
	tablon := NuevoTablon(relojFijo())
	version := tablon.Estado().Version
	go func() {
		time.Sleep(20 * time.Millisecond)
		tablon.HayCodigo("CODIGO")
	}()
	estado, _ := tablon.Esperar(context.Background(), 0, version, 5*time.Second)
	if estado.QR != "CODIGO" {
		t.Fatalf("esperaba despertar con el código: %+v", estado)
	}
}

// channels confirma el último mensaje que TRATÓ. Lo que no confirmó se le vuelve a dar: así un
// channels que reinicia no pierde lo que no llegó a tratar, ni repite lo que sí.
func TestLoConfirmadoSeSueltaYLoDemasSeRepite(t *testing.T) {
	tablon := NuevoTablon(relojFijo())
	tablon.Encolar(Mensaje{Texto: "uno"})
	tablon.Encolar(Mensaje{Texto: "dos"})
	version := tablon.Estado().Version

	_, primera := tablon.Esperar(context.Background(), 0, version, time.Millisecond)
	if len(primera) != 2 {
		t.Fatalf("esperaba los dos, hay %d", len(primera))
	}
	_, repetida := tablon.Esperar(context.Background(), 0, version, time.Millisecond)
	if len(repetida) != 2 {
		t.Fatal("sin confirmar, tenían que volver los dos")
	}
	_, resto := tablon.Esperar(context.Background(), primera[0].ID, version, time.Millisecond)
	if len(resto) != 1 || resto[0].Texto != "dos" {
		t.Fatalf("confirmado el primero tenía que quedar sólo el segundo: %+v", resto)
	}
}

func TestLosIdentificadoresDeUnArranqueNoCoincidenConLosDelAnterior(t *testing.T) {
	antes := NuevoTablon(func() time.Time { return time.Unix(1000, 0) })
	antes.Encolar(Mensaje{})
	_, viejos := antes.Esperar(context.Background(), 0, 0, time.Millisecond)

	despues := NuevoTablon(func() time.Time { return time.Unix(1060, 0) })
	despues.Encolar(Mensaje{Texto: "nuevo"})
	// channels llega con el cursor del arranque anterior.
	_, nuevos := despues.Esperar(context.Background(), viejos[0].ID, 0, time.Millisecond)
	if len(nuevos) != 1 {
		t.Fatal("el cursor viejo se llevó por delante un mensaje que channels no había visto")
	}
}

func TestConLaColaLlenaSePierdeElMasViejoYSeDice(t *testing.T) {
	tablon := NuevoTablon(relojFijo())
	for i := 0; i < maximoEnCola; i++ {
		if tablon.Encolar(Mensaje{}) {
			t.Fatal("no debía perderse nada todavía")
		}
	}
	if !tablon.Encolar(Mensaje{Texto: "último"}) {
		t.Fatal("con la cola llena tenía que avisar de la pérdida")
	}
	_, mensajes := tablon.Esperar(context.Background(), 0, 0, time.Millisecond)
	if len(mensajes) != maximoEnCola || mensajes[len(mensajes)-1].Texto != "último" {
		t.Fatal("la cola tenía que conservar los más recientes")
	}
}

// Al ser desvinculado el proceso sale y arranca limpio. Lo que une los dos arranques es una marca en
// disco: sin ella, «el teléfono nos echó» se vería igual que «nunca se vinculó».
func TestLaMarcaDeDesvinculadoSobreviveAlReinicioYSeVaAlVincular(t *testing.T) {
	datos := t.TempDir()
	if fueDesvinculado(datos) {
		t.Fatal("un directorio nuevo no puede venir desvinculado")
	}
	if err := marcarDesvinculado(datos); err != nil {
		t.Fatal(err)
	}
	if !fueDesvinculado(datos) {
		t.Fatal("la marca no quedó")
	}

	// El arranque siguiente: la foto dice por qué hay que vincular, y sigue diciéndolo con el código.
	tablon := NuevoTablon(relojFijo())
	tablon.Desvinculado(motivoDesvinculado)
	tablon.HayCodigo("CODIGO")
	if e := tablon.Estado(); e.Motivo != motivoDesvinculado || e.QR != "CODIGO" {
		t.Fatalf("esperaba el código con su motivo: %+v", e)
	}

	olvidarDesvinculado(datos)
	if fueDesvinculado(datos) {
		t.Fatal("vinculado de nuevo, la marca tenía que irse")
	}
}
