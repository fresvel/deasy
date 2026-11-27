package main

import (
	"fmt"
	"os"
	"regexp"
	"time"

	waLog "go.mau.fi/whatsmeow/util/log"
)

// Una tira de siete cifras o más es, casi siempre, el teléfono o el identificador de alguien.
var tiraDeCifras = regexp.MustCompile(`\d{7,}`)

// enmascarar deja `593…27` donde había un número entero: lo justo para distinguir dos remitentes,
// no para identificarlos. El registro de un contenedor acaba en sitios que nadie decidió.
func enmascarar(texto string) string {
	return tiraDeCifras.ReplaceAllStringFunc(texto, func(n string) string {
		return n[:3] + "…" + n[len(n)-2:]
	})
}

func decir(formato string, args ...any) {
	fmt.Fprintf(os.Stdout, "%s [whatsapp] %s\n", time.Now().UTC().Format(time.RFC3339), enmascarar(fmt.Sprintf(formato, args...)))
}

// registroDeLibreria es lo que se le da a whatsmeow para que escriba. Sólo pasan los avisos y los
// errores, y pasan enmascarados: en los niveles más bajos la librería vuelca estrofas enteras, con
// los números de todo el mundo.
type registroDeLibreria struct{ modulo string }

func (r registroDeLibreria) Warnf(m string, a ...any) {
	decir("%s aviso: %s", r.modulo, fmt.Sprintf(m, a...))
}
func (r registroDeLibreria) Errorf(m string, a ...any) {
	decir("%s error: %s", r.modulo, fmt.Sprintf(m, a...))
}
func (registroDeLibreria) Infof(string, ...any)  {}
func (registroDeLibreria) Debugf(string, ...any) {}
func (r registroDeLibreria) Sub(modulo string) waLog.Logger {
	return registroDeLibreria{modulo: r.modulo + "/" + modulo}
}
