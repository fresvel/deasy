// LA REGLA DEL RECORRIDO AL PUBLICAR — UNA, Y AQUÍ (D-54, F36.P8.T4).
//
//   Una plantilla enlazada con recorrido FIJO y sin paso de entrega no se publica.
//   Una plantilla enlazada con recorrido LIBRE cuya edición declara algún paso, tampoco.
//
// Hasta el 2026-12-08 esto era una excepción —«el recorrido libre no exige paso de entrega»— copiada
// en cuatro comprobaciones, y no preguntaban lo mismo: publicar por id miraba si TODOS los vínculos
// de la edición eran libres; activar una versión y cerrar la actualización guiada miraban sólo el
// vínculo de ESA versión; y crear un borrador miraba el recorrido que venía en la petición. Ninguna
// comprobaba el otro sentido: una edición con pasos trazados se publicaba enlazada como libre, y
// esos pasos quedaban de reserva sin que nadie lo hubiera decidido (al leer un recorrido manda el
// del entregable y, si no lo hay, el de la edición).
//
// QUÉ VÍNCULOS SE MIRAN: TODOS los de la edición en versiones que no estén retiradas. Los pasos
// cuelgan de la EDICIÓN y el recorrido es del VÍNCULO, así que publicar una edición la publica para
// todos sus vínculos a la vez; mirar sólo el del contexto dejaba pasar por una puerta lo que otra
// habría rechazado. Una versión retirada es una foto de lo que ya se lanzó y no vuelve a lanzar: su
// recorrido no obliga a la edición de hoy.
//
// EL CASO LÍMITE, Y LO QUE ESTA REGLA HACE CON ÉL: la misma edición enlazada con recorrido fijo en
// una versión y libre en otra. Las dos mitades de la regla piden cosas contrarias a los mismos pasos
// (al menos uno de entrega; ninguno), así que NO HAY forma de cumplirla y la edición no se publica.
// Se dice con su propio motivo, `recorridos_en_conflicto`, para no mandar a la persona a poner un
// paso que después se le pediría quitar. La regla no elige cuál de los dos vínculos gana.
//
// SIN VÍNCULOS se exige el paso de entrega, como siempre: publicar por id una edición que nadie ha
// enlazado ya lo pedía, y aquí no se cambia.
//
// QUÉ CUENTA COMO «ALGÚN PASO» en el recorrido libre: de entrega o de firma. Con recorrido libre la
// pantalla no ofrece ninguna de las dos pestañas; quien envía traza las dos cosas.
import { hayRecetaDeclarada } from "../../../dominios/plantillas/index.js";

export const INFRACCIONES = Object.freeze({
  FALTA_PASO_DE_ENTREGA: "falta_paso_de_entrega",
  SOBRAN_PASOS: "sobran_pasos",
  RECORRIDOS_EN_CONFLICTO: "recorridos_en_conflicto",
});

// La regla, sin base: qué recorridos declaran los vínculos de la edición y qué pasos tiene.
// Devuelve la infracción, o null si la edición se puede publicar.
const clasesDeRecorrido = (recorridos = []) => ({
  hayLibre: recorridos.some((recorrido) => String(recorrido) === "libre"),
  hayFijo: !recorridos.length || recorridos.some((recorrido) => String(recorrido) !== "libre"),
});

// ¿Todos los vínculos piden recorrido libre? Es la mitad de la regla que no admite NINGÚN paso, y la
// pregunta que hace el guardado de un borrador para saber si la edición tiene que quedarse sin pasos
// (F36.P8.T11). Con vínculos de las dos clases no lo es: ahí la regla no elige.
export const soloHayRecorridoLibre = (recorridos = []) => {
  const { hayLibre, hayFijo } = clasesDeRecorrido(recorridos);
  return hayLibre && !hayFijo;
};

export const infraccionDelRecorrido = ({ recorridos = [], tienePasosDeEntrega = false, tienePasosDeFirma = false } = {}) => {
  const { hayLibre, hayFijo } = clasesDeRecorrido(recorridos);
  if (hayLibre && hayFijo) return INFRACCIONES.RECORRIDOS_EN_CONFLICTO;
  if (hayLibre) return (tienePasosDeEntrega || tienePasosDeFirma) ? INFRACCIONES.SOBRAN_PASOS : null;
  return tienePasosDeEntrega ? null : INFRACCIONES.FALTA_PASO_DE_ENTREGA;
};

// Cómo se le dice a la persona, según qué estaba haciendo. Los tres textos de «falta el paso» son
// los que cada camino ya decía (los fijan los goldens); los otros dos motivos son nuevos.
const sujeto = (nombre) => (nombre ? `la plantilla "${nombre}"` : "la plantilla");
const MENSAJES = {
  [INFRACCIONES.FALTA_PASO_DE_ENTREGA]: {
    crear: () => "Debes definir al menos un paso en el flujo de entrega.",
    publicar: () => "No se puede publicar: la plantilla debe definir al menos un paso de flujo de entrega.",
    activar: (nombre) =>
      `No se puede activar: ${sujeto(nombre)} debe definir al menos un paso de flujo de entrega antes de publicarse.`,
  },
  [INFRACCIONES.SOBRAN_PASOS]: {
    crear: () => "Con recorrido libre la plantilla no declara pasos de entrega ni de firma: los traza quien envía.",
    publicar: () =>
      "No se puede publicar: la plantilla está enlazada con recorrido libre y declara pasos de entrega o de firma. Quita los pasos o cambia el recorrido a fijo.",
    activar: (nombre) =>
      `No se puede activar: ${sujeto(nombre)} está enlazada con recorrido libre y declara pasos de entrega o de firma. Quita los pasos o cambia el recorrido a fijo.`,
  },
  [INFRACCIONES.RECORRIDOS_EN_CONFLICTO]: {
    publicar: () =>
      "No se puede publicar: la plantilla está enlazada con recorrido fijo en una configuración y libre en otra, y sus pasos son los mismos para las dos. Deja el mismo recorrido en todas.",
    activar: (nombre) =>
      `No se puede activar: ${sujeto(nombre)} está enlazada con recorrido fijo en una configuración y libre en otra, y sus pasos son los mismos para las dos. Deja el mismo recorrido en todas.`,
  },
};

export const mensajeDeLaInfraccion = (infraccion, { accion = "publicar", nombre = "" } = {}) => {
  const porAccion = MENSAJES[infraccion];
  return (porAccion[accion] || porAccion.publicar)(nombre);
};

// Lanza si lo que se va a crear incumple la regla. Para el borrador que nace con su vínculo: todavía
// no hay edición ni filas, así que se juzga lo que trae la petición.
export const exigirRecorridoCoherenteAlCrear = ({ recorrido, tienePasosDeEntrega, tienePasosDeFirma }) => {
  const infraccion = infraccionDelRecorrido({ recorridos: [recorrido], tienePasosDeEntrega, tienePasosDeFirma });
  if (infraccion) throw new Error(mensajeDeLaInfraccion(infraccion, { accion: "crear" }));
};

// Lanza si la edición no se puede publicar. Es lo que llaman los tres caminos que publican: publicar
// una edición por id, activar una versión y la actualización guiada.
// Lee con la conexión que le den: dentro de una transacción ve los vínculos que ésta acaba de escribir.
// Un error de la base SUBE: no vale «cero pasos» (era el defecto del sub-paso 4 del §0.8).
//
// `versionQueSeActiva` (F36.P8.T10): activar una versión retira, en la misma transacción, la vigente
// de su línea. Esa vigente todavía no está retirada cuando la regla lee, pero va a estarlo: es la foto
// que esta activación sustituye, y su recorrido no obliga. Sin descontarla, cambiar el recorrido de
// una versión a la siguiente se leía como «fijo en una configuración y libre en otra» y mandaba a
// igualar una versión que nadie puede editar. Las versiones de OTRAS líneas sí cuentan, vigentes o
// en borrador: el caso límite de arriba no se relaja.
const VINCULOS_DE_LA_EDICION = `SELECT pdt.recorrido
       FROM vinculos pdt
       INNER JOIN process_definition_versions pdv ON pdv.id = pdt.process_definition_id
      WHERE pdt.edicion_id = ? AND pdv.status <> 'retired'`;
const SIN_LA_VIGENTE_QUE_SE_RETIRA = `
        AND NOT (pdv.status = 'active' AND pdv.id <> ?
                 AND pdv.linea_id = (SELECT activada.linea_id FROM process_definition_versions activada WHERE activada.id = ?))`;

const recorridosDeLaEdicion = async (connection, edicionId, { versionQueSeActiva = null } = {}) => {
  const id = Number(edicionId);
  const version = Number(versionQueSeActiva) || null;
  const [vinculos] = await connection.query(
    version ? `${VINCULOS_DE_LA_EDICION}${SIN_LA_VIGENTE_QUE_SE_RETIRA}` : VINCULOS_DE_LA_EDICION,
    version ? [id, version, version] : [id]
  );
  return vinculos.map((vinculo) => vinculo.recorrido);
};

// ¿Esta edición está enlazada sólo con recorrido libre? Lo pregunta el guardado de un BORRADOR
// (F36.P8.T11): si lo está, la edición se guarda sin pasos de entrega ni de firma, que es lo único
// que la regla le va a dejar publicar. Mira los mismos vínculos que la regla al publicar.
export const laEdicionSoloTieneRecorridoLibre = async (connection, edicionId) =>
  soloHayRecorridoLibre(await recorridosDeLaEdicion(connection, edicionId));

export const exigirRecorridoCoherenteAlPublicar = async (
  connection,
  edicionId,
  { accion = "publicar", nombre = "", versionQueSeActiva = null } = {}
) => {
  const id = Number(edicionId);
  const infraccion = infraccionDelRecorrido({
    recorridos: await recorridosDeLaEdicion(connection, id, { versionQueSeActiva }),
    tienePasosDeEntrega: await hayRecetaDeclarada(connection, id, "entrega"),
    tienePasosDeFirma: await hayRecetaDeclarada(connection, id, "firma"),
  });
  if (infraccion) throw new Error(mensajeDeLaInfraccion(infraccion, { accion, nombre }));
};
