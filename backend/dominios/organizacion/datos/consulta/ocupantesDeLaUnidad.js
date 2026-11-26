// LOS PUESTOS DE UNA UNIDAD CON SU OCUPANTE, con nombre y documento.
//
// ⚠️ Está en `datos/consulta/` y no en `datos/` porque CRUZA: `unit_positions` y
// `position_assignments` son de `organizacion`, pero `cargos`, `persons` y `documentos_identidad`
// son de **identidad**. Leer hacia otro dominio con un JOIN está permitido —el 29 % de las lecturas
// lo hace—; lo que no está permitido es ESCRIBIRLO, y aquí no se escribe nada.
//
// Es una lectura y nada más: la comprobación **E** deja pasar esto porque está bajo
// `datos/consulta/`, y la **C** no se queja porque no hay ni un INSERT/UPDATE/DELETE.
export const listarPuestosConOcupante = async (ejecutor, unitId) => {
  const [filas] = await ejecutor.query(
    `SELECT p.id, p.slot_no, p.title, p.is_unit_head, p.position_type, p.cargo_id, p.profile,
            v.vigencia_id, v.vigente_desde::text AS vigente_desde, v.vigente_hasta::text AS vigente_hasta,
            v.inicio_origen, v.inicio_acto_id, v.fin_origen, v.fin_acto_id,
            COALESCE(v.estado, 'borrador') AS estado,
            c.name AS cargo_name, c.code AS cargo_code,
            p.origen_position_id,
            COALESCE(oc.name, op.title, 'Puesto') || ' #' || op.slot_no || ' · ' || ou.name AS origen_nombre,
            pa.id AS assignment_id, pa.start_date,
            pers.id AS person_id, pdoc.numero AS cedula,
            CONCAT(COALESCE(pers.first_name, ''), ' ', COALESCE(pers.last_name, '')) AS person_name
     FROM unit_positions p
     LEFT JOIN cargos c ON c.id = p.cargo_id
     LEFT JOIN position_vigencia_actual v ON v.position_id = p.id
     LEFT JOIN unit_positions op ON op.id = p.origen_position_id
     LEFT JOIN cargos oc ON oc.id = op.cargo_id
     LEFT JOIN units ou ON ou.id = op.unit_id
     LEFT JOIN position_assignments pa ON pa.position_id = p.id AND pa.is_current = 1
     LEFT JOIN persons pers ON pers.id = pa.person_id
     LEFT JOIN documentos_identidad pdoc ON pdoc.person_id = pers.id AND pdoc.principal = 1 AND pdoc.is_active = 1
     WHERE p.unit_id = ?
     ORDER BY p.is_unit_head DESC, c.name ASC, p.slot_no ASC`,
    [unitId]
  );
  return filas ?? [];
};

// LOS PUESTOS QUE PUEDEN SER EL ORIGEN DE UN ASIENTO (frente 28, D-08): todos los de las demás
// unidades y los de la propia, con el cargo y la unidad en el nombre y quién lo ocupa hoy —que es
// quien se sentaría—. Sin filtrar por vigencia: un asiento puede prepararse en borrador.
//
// Cruza por `cargos` y `persons`, de identidad, y por eso vive aquí.
export const listarPuestosDeOrigen = async (ejecutor) => {
  const [filas] = await ejecutor.query(
    `SELECT p.id, p.unit_id, p.origen_position_id,
            COALESCE(c.name, p.title, 'Puesto') || ' #' || p.slot_no || ' · ' || u.name AS etiqueta,
            NULLIF(TRIM(CONCAT(COALESCE(pers.first_name, ''), ' ', COALESCE(pers.last_name, ''))), '') AS ocupante
       FROM unit_positions p
       INNER JOIN units u ON u.id = p.unit_id
       LEFT JOIN cargos c ON c.id = p.cargo_id
       LEFT JOIN position_assignments pa ON pa.position_id = p.id AND pa.is_current = 1
       LEFT JOIN persons pers ON pers.id = pa.person_id
      ORDER BY u.name ASC, c.name ASC, p.slot_no ASC`
  );
  return filas ?? [];
};
