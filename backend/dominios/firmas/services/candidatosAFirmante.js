// EL BUSCADOR MÍNIMO DE PERSONAS (F33.P2.T5, decisión 5 de D-25): a quién pedirle una firma, o a
// quién poner como persona concreta en una plantilla ad hoc.
//
// LA REGLA ES EL CRITERIO, para que el buscador no sirva para volcar el directorio:
//
//   - Hace falta ALGO por lo que buscar: un texto de al menos `MIN_CARACTERES` letras, un filtro
//     (tipo de unidad, unidad o cargo) o los `ids` de personas ya elegidas. Sin nada de eso la
//     respuesta es una lista vacía, no la primera página de todos.
//   - Como mucho `LIMITE_MAXIMO` personas por consulta, y `LIMITE_POR_DEFECTO` si no se pide otro.
//   - Los `ids` sirven para volver a pintar el nombre de quien ya estaba elegido (una plantilla que
//     se abre para editar); no amplían lo que sale: las mismas cuatro cosas de cada persona.
//
// Y la salida se recorta AQUÍ además de en el `SELECT`: si mañana la consulta trae una columna más,
// no llega al cliente sin que alguien la añada a `aCandidato`.
import { badRequest } from "../../../errors/HttpError.js";
import { buscarCandidatosAFirmante } from "../datos/consulta/candidatosAFirmante.js";

export const MIN_CARACTERES = 2;
export const LIMITE_POR_DEFECTO = 20;
export const LIMITE_MAXIMO = 50;

const enteroPositivoOpcional = (valor, nombre) => {
  if (valor === undefined || valor === null || valor === "") return null;
  const id = Number(valor);
  if (!Number.isInteger(id) || id <= 0) throw badRequest(`${nombre} debe ser un entero positivo.`);
  return id;
};

const leerIds = (valor) => {
  if (valor === undefined || valor === null || valor === "") return [];
  const ids = String(valor).split(",").map((trozo) => enteroPositivoOpcional(trozo.trim(), "ids"));
  if (ids.length > LIMITE_MAXIMO) throw badRequest(`ids admite como mucho ${LIMITE_MAXIMO} personas.`);
  return [...new Set(ids)];
};

const leerLimite = (valor) => {
  const limite = enteroPositivoOpcional(valor, "limit") ?? LIMITE_POR_DEFECTO;
  return Math.min(limite, LIMITE_MAXIMO);
};

// Lee la query y dice qué consultar, o `null` si no hay por qué consultar nada.
export const leerConsultaDeCandidatos = (query = {}) => {
  const termino = String(query.search ?? "").trim();
  const ids = leerIds(query.ids);
  const consulta = {
    termino: termino.length >= MIN_CARACTERES ? termino : "",
    unitTypeId: enteroPositivoOpcional(query.unit_type_id, "unit_type_id"),
    unitId: enteroPositivoOpcional(query.unit_id, "unit_id"),
    cargoId: enteroPositivoOpcional(query.cargo_id, "cargo_id"),
    ids,
    // Quien pide sus elegidos por id los recibe todos, aunque sean más que el límite pedido.
    limite: Math.max(leerLimite(query.limit), ids.length)
  };
  const hayCriterio = consulta.termino || consulta.unitTypeId || consulta.unitId || consulta.cargoId || consulta.ids.length;
  return hayCriterio ? consulta : null;
};

// Lo único que sale de cada persona.
export const aCandidato = (fila) => ({
  id: fila.id,
  first_name: fila.first_name ?? "",
  last_name: fila.last_name ?? "",
  email: fila.email ?? null,
  cargo_name: fila.cargo_name ?? null,
  unit_name: fila.unit_name ?? null
});

export const buscarCandidatos = async (query, { buscar = buscarCandidatosAFirmante } = {}) => {
  const consulta = leerConsultaDeCandidatos(query);
  if (!consulta) return [];
  const filas = await buscar(consulta);
  return filas.slice(0, consulta.limite).map(aCandidato);
};
