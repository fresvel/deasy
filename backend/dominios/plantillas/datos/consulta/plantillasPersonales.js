// «MIS PLANTILLAS»: todas las plantillas personales de una persona, con lo que la pantalla enseña
// de cada una (frente 25, F25.P3.T17).
//
// Está en `consulta/` porque cruza: el nombre del proceso es de `procesos` y cuántos entregables
// la usan es de `tareas`. Las escrituras (renombrar, retirar) no viven aquí: `ediciones` y
// `catalogo_documental` las escribe `services/admin/templates/` hasta F7.5.
//
// A diferencia de la lista del encargo (`listarPlantillasPersonales`), ésta no filtra por proceso
// ni por estado: trae también las retiradas, que la pantalla enseña aparte. Las vigentes van
// primero y, dentro de cada grupo, la más reciente arriba.

/**
 * Los entregables se cuentan por `task_items.edicion_id`: un entregable llega a una plantilla
 * personal directamente, nunca por vínculo (D-40).
 */
export const leerPlantillasPersonalesDe = async (connection, { ownerPersonId }) => {
  const [filas] = await connection.query(
    `SELECT ed.id AS edicion_id,
            cd.display_name AS nombre,
            ed.available_formats,
            cd.created_at AS creada_en,
            ed.lifecycle_state,
            ed.is_active,
            pr.id AS proceso_id,
            pr.name AS proceso,
            (SELECT COUNT(*) FROM task_items ti WHERE ti.edicion_id = ed.id) AS entregables
     FROM catalogo_documental cd
     INNER JOIN ediciones ed ON ed.catalogo_documental_id = cd.id
     INNER JOIN processes pr ON pr.id = cd.owner_process_id
     WHERE cd.template_scope = 'ad_hoc'
       AND cd.owner_person_id = ?
     ORDER BY (ed.lifecycle_state = 'published' AND ed.is_active = 1) DESC, cd.created_at DESC, ed.id DESC`,
    [ownerPersonId]
  );
  return filas || [];
};
