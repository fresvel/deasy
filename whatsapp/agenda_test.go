package main

import (
	"context"
	"database/sql"
	"testing"

	_ "github.com/mattn/go-sqlite3"
	"go.mau.fi/whatsmeow/proto/waAdv"
	"go.mau.fi/whatsmeow/store"
	"go.mau.fi/whatsmeow/store/sqlstore"
	"go.mau.fi/whatsmeow/types"
)

// Estas pruebas abren el almacén DE VERDAD de whatsmeow sobre un fichero temporal. No hay red: sólo
// se comprueba qué acaba en disco.

func almacenDePrueba(t *testing.T) (*store.Device, *sql.DB) {
	t.Helper()
	ctx := context.Background()
	dsn := "file:" + t.TempDir() + "/sesion.db?_foreign_keys=on"
	contenedor, err := sqlstore.New(ctx, "sqlite3", dsn, nil)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { contenedor.Close() })
	dispositivo, err := contenedor.GetFirstDevice(ctx)
	if err != nil {
		t.Fatal(err)
	}
	// Un dispositivo sin vincular no tiene identificador, y el almacén lo necesita como clave.
	propio := types.NewJID("593900000000", types.DefaultUserServer)
	dispositivo.ID = &propio
	dispositivo.Account = cuentaDePrueba()
	if err := dispositivo.Save(ctx); err != nil {
		t.Fatal(err)
	}
	db, err := sql.Open("sqlite3", dsn)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { db.Close() })
	return dispositivo, db
}

// Lo que el teléfono firma al vincular. Aquí van ceros con el tamaño que el almacén exige: sólo hace falta para poder guardar.
func cuentaDePrueba() *waAdv.ADVSignedDeviceIdentity {
	return &waAdv.ADVSignedDeviceIdentity{
		Details:             []byte{},
		AccountSignature:    make([]byte, 64),
		AccountSignatureKey: make([]byte, 32),
		DeviceSignature:     make([]byte, 64),
	}
}

func filasDeAgenda(t *testing.T, db *sql.DB) int {
	t.Helper()
	total := 0
	for _, tabla := range tablasDeAgenda {
		var n int
		if err := db.QueryRow("SELECT COUNT(*) FROM " + tabla).Scan(&n); err != nil {
			t.Fatalf("la tabla %s no existe en esta versión de whatsmeow: %v", tabla, err)
		}
		total += n
	}
	return total
}

var contacto = types.NewJID("593987651234", types.DefaultUserServer)

func sincronizarAgenda(t *testing.T, dispositivo *store.Device) {
	t.Helper()
	ctx := context.Background()
	// Lo mismo que hace whatsmeow cuando el teléfono le manda su agenda y sus ajustes.
	if err := dispositivo.Contacts.PutAllContactNames(ctx, []store.ContactEntry{
		{JID: contacto, FirstName: "Nombre", FullName: "Nombre Apellido"},
	}); err != nil {
		t.Fatal(err)
	}
	if err := dispositivo.Contacts.PutContactName(ctx, contacto, "Nombre Apellido", "Nombre"); err != nil {
		t.Fatal(err)
	}
	if _, _, err := dispositivo.Contacts.PutPushName(ctx, contacto, "apodo"); err != nil {
		t.Fatal(err)
	}
	if err := dispositivo.ChatSettings.PutArchived(ctx, contacto, true); err != nil {
		t.Fatal(err)
	}
}

// La prueba de control: SIN quitar la agenda, whatsmeow la guarda. Si esto dejara de ser cierto, la
// prueba de abajo pasaría sin estar probando nada.
func TestSinQuitarlaLaAgendaAcabaEnDisco(t *testing.T) {
	dispositivo, db := almacenDePrueba(t)
	sincronizarAgenda(t, dispositivo)
	if n := filasDeAgenda(t, db); n == 0 {
		t.Fatal("whatsmeow ya no guarda la agenda por su cuenta: revisa si esta protección sigue haciendo falta")
	}
}

func TestConLaAgendaQuitadaNoLlegaNadaADisco(t *testing.T) {
	dispositivo, db := almacenDePrueba(t)
	quitarAgenda(dispositivo)
	sincronizarAgenda(t, dispositivo)
	if n := filasDeAgenda(t, db); n != 0 {
		t.Fatalf("hay %d filas de agenda en disco", n)
	}
}

// ⚠️ AL VINCULAR, whatsmeow REPONE SUS ALMACENES. Un dispositivo recién creado no los tiene; se los
// pone al guardarse por primera vez, que es justo al vincular, y pisa lo que hubiera. Por eso la
// agenda se quita OTRA VEZ después de vincular y en cada conexión, no sólo al arrancar.
func TestGuardarUnDispositivoNuevoReponeLosAlmacenes(t *testing.T) {
	ctx := context.Background()
	contenedor, err := sqlstore.New(ctx, "sqlite3", "file:"+t.TempDir()+"/sesion.db?_foreign_keys=on", nil)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { contenedor.Close() })
	dispositivo, _ := contenedor.GetFirstDevice(ctx)
	quitarAgenda(dispositivo)

	propio := types.NewJID("593900000000", types.DefaultUserServer)
	dispositivo.ID = &propio
	dispositivo.Account = cuentaDePrueba()
	if err := dispositivo.Save(ctx); err != nil {
		t.Fatal(err)
	}
	if _, sigue := dispositivo.Contacts.(sinAgenda); sigue {
		t.Fatal("whatsmeow ya no repone los almacenes al vincular: quitar la agenda una vez bastaría")
	}

	quitarAgenda(dispositivo)
	if _, puesto := dispositivo.Contacts.(sinAgenda); !puesto {
		t.Fatal("quitarla otra vez tiene que dejarla quitada")
	}
}

func TestLoQueYaHubieraEnDiscoSePurgaAlArrancar(t *testing.T) {
	dispositivo, db := almacenDePrueba(t)
	sincronizarAgenda(t, dispositivo)
	antes := filasDeAgenda(t, db)

	quitadas, err := purgarAgenda(context.Background(), db)
	if err != nil {
		t.Fatal(err)
	}
	if int(quitadas) != antes || filasDeAgenda(t, db) != 0 {
		t.Fatalf("había %d, se quitaron %d y quedan %d", antes, quitadas, filasDeAgenda(t, db))
	}
}

func TestElRegistroEnmascaraLosNumeros(t *testing.T) {
	dicho := enmascarar("mensaje de 593987651234@s.whatsapp.net en 111222333444555@lid, 12 caracteres")
	if dicho != "mensaje de 593…34@s.whatsapp.net en 111…55@lid, 12 caracteres" {
		t.Fatalf("quedó así: %s", dicho)
	}
}
