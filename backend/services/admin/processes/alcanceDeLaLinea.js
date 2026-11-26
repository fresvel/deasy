// ¿ESTA LINEA ALCANZA A ESTA UNIDAD? — la pregunta, escrita UNA vez.
//
// POR QUE EXISTE. La misma pregunta estaba respondida en cinco sitios: dos funciones gemelas en
// JavaScript --`doesPositionMatchRule` para el panel y `positionMatchesRule` para el menu, con un
// aviso dentro de cada una de que si se corregia una y no la otra «el menu y el panel dejan de
// coincidir sin que nada avise»-- y tres consultas que la contestaban en SQL, cada una a su manera.
// Añadirle una condicion --el frente 28 necesita acotar «todas las unidades» por naturaleza-- era
// añadirla cinco veces.
//
// HAY DOS FORMAS Y NO PUEDE HABER MENOS: la de aqui, para quien ya tiene las filas en memoria, y la
// funcion `linea_alcanza_unidad` del esquema, para quien pregunta dentro de una consulta. Dicen lo
// mismo, y `alcanceDeLaLinea.test.js` lo comprueba leyendo el esquema. Si cambias una, cambia la otra.
//
// El ambito y su columna van juntos por el CHECK `ck_lineas_unit_scope`: `unit_type` trae
// `unit_type_id`, `unit_exact` trae `unit_id`, y `all_units` ninguno de los dos; solo `all_units`
// admite `unit_naturaleza`.
//
// ⚠️ QUIEN LLAME CON UNA UNIDAD TIENE QUE TRAER SU `unit_naturaleza`. Si falta y la linea acota por
// naturaleza, la respuesta es NO: se prefiere esconder un proceso a ofrecerlo a quien no le toca.

const mismoId = (a, b) => Boolean(a) && Number(a) === Number(b);

/**
 * `linea` trae sus columnas con el prefijo `linea_` (asi salen de las consultas que mezclan la
 * linea con otra tabla). Un ambito desconocido se trata como `unit_exact`: sin unidad, nadie.
 */
export const lineaAlcanzaLaUnidad = (unidad, linea) => {
  switch (linea?.linea_unit_scope_type) {
    case "all_units":
      // «Todas» puede acotarse por naturaleza (frente 28): jerarquicas, organos, o sin acotar.
      return !linea.linea_unit_naturaleza || unidad?.unit_naturaleza === linea.linea_unit_naturaleza;
    case "unit_type":
      return mismoId(linea.linea_unit_type_id, unidad?.unit_type_id);
    case "unit_exact":
    default:
      return mismoId(linea?.linea_unit_id, unidad?.unit_id);
  }
};

/** Un puesto: ademas del ambito, el cargo de la linea, si lo fija. */
export const lineaAlcanzaAlPuesto = (puesto, linea) => {
  if (linea?.linea_cargo_id && Number(puesto?.cargo_id) !== Number(linea.linea_cargo_id)) {
    return false;
  }
  return lineaAlcanzaLaUnidad(puesto, linea);
};
