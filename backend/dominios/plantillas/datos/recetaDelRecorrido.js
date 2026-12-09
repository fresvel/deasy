// LA RECETA DEL RECORRIDO · frente 24, fase 4, paso 2.
//
// Escribe `pasos_declarados` y `participantes_declarados`, las dos tablas de `plantillas` que
// sustituyen a las cuatro de receta que habia (dos cabeceras y dos de pasos).
//
// ⚠️ NACIO ESCRIBIENDO EN PARALELO --los escritores viejos seguian llenando sus tablas-- y desde el
// paso 4 de la fase 4 es el UNICO escritor de receta que hay. Las cuatro tablas viejas se retiraron
// del esquema; el porque de cada columna que se quedo por el camino esta en el §10 del plan.
//
// LA CONVERSION, que es lo unico interesante de este fichero:
//
//   un paso de ENTREGA  -> un paso + UN participante (su constructor es una lista plana de
//                          personas y cada una es un paso)
//   un paso de FIRMA    -> un paso + N participantes, uno por entrada del JSONB `signers`
//
// Y el `slot`, que era del paso, baja al participante: un hueco es un sitio fisico con el token de
// UNA persona, asi que con N firmantes y un solo hueco solo el primero tenia marca en el papel.

// Los dos vocabularios del participante, tal y como los cierra el esquema. Se declaran aqui para
// poder RECHAZAR con un mensaje util en vez de dejar que reviente el CHECK: si algun dia aparece un
// valor retirado, lo que hace falta saber es CUAL y de donde vino.
//
// ⚠️ Y SIGUEN HACIENDO FALTA aunque las tablas viejas ya no existan: los escritores que alimentan a
// este convertidor --el editor de plantillas y el constructor de runtime-- normalizan su entrada,
// pero esa entrada viene de un FORMULARIO. Un valor retirado que llegue por ahi tiene que morir con
// un mensaje que diga cual y de donde, no con una violacion de CHECK.
const RESOLUTORES = new Set(["task_assignee", "specific_person", "cargo_in_scope", "ancestor_unit_head"]);
const AMBITOS = new Set(["unit_exact", "context_exact", "unit_type", "all_units"]);

const exigeVocabulario = (valor, permitidos, campo, contexto) => {
  const v = String(valor || "").trim();
  if (!permitidos.has(v)) {
    throw new Error(
      `Receta del recorrido: ${campo} "${v}" no esta en el vocabulario (${[...permitidos].join(", ")}). `
      + `Viene de ${contexto}. Ningun productor vivo deberia emitirlo: si esto salta, hay un escritor sin revisar.`
    );
  }
  return v;
};

const numero = (valor) => (valor === 0 || valor ? Number(valor) || null : null);

// EL AMBITO Y SU UNIDAD SOLO EXISTEN PARA `cargo_in_scope` (F25.P5.T7). En los otros tres resolutores
// van vacios aunque la entrada los traiga: no buscan un cargo en ningun sitio, y la base rechaza la
// fila que los lleve (`ck_participantes_ambito`). Antes se guardaba un relleno --`unit_exact` en
// entrega y `context_exact` en firma, herencia de dos tablas que ya no existen--, y la misma clase
// de participante quedaba escrita de dos formas.
//
// Para el cargo NO HAY VALOR POR DEFECTO: quien alimenta este convertidor declara el ambito, y si
// no llega se rechaza aqui, con el nombre del sitio, en vez de adivinar uno.
const ambitoDelCargo = (resolverType, fuente, contexto) => {
  if (resolverType !== "cargo_in_scope") {
    return { unitScopeType: null, unitId: null, unitTypeId: null };
  }
  return {
    unitScopeType: exigeVocabulario(
      fuente.unitScopeType ?? fuente.unit_scope_type, AMBITOS, "unit_scope_type", contexto
    ),
    unitId: numero(fuente.unitId ?? fuente.unit_id),
    unitTypeId: numero(fuente.unitTypeId ?? fuente.unit_type_id),
  };
};

// Un paso de ENTREGA lleva su resolutor en las propias columnas: un participante.
//
// ⚠️ SE ACEPTAN LAS DOS CONVENCIONES DE NOMBRE, y no es laxitud: los dos escritores de receta usan
// distinta. El editor de plantillas entrega `camelCase` --sale de `normalizeFillSteps`-- y el
// constructor de runtime `snake_case`, porque viene tal cual del cuerpo de la peticion. Normalizar
// aqui evita una tercera forma intermedia que no seria de nadie.
export const participantesDeUnPasoDeEntrega = (step, contexto) => {
  const resolverType = exigeVocabulario(
    step.resolverType ?? step.type, RESOLUTORES, "resolver_type", contexto
  );
  return [{
    orden: 1,
    resolverType,
    personaId: numero(step.assignedPersonId ?? step.person_id),
    cargoId: numero(step.cargoId ?? step.cargo_id),
    ...ambitoDelCargo(resolverType, step, contexto),
    // La subida de `ancestor_unit_head` (D-19): por que relacion y cuantos niveles.
    relationTypeId: numero(step.relationTypeId ?? step.relation_type_id),
    niveles: numero(step.niveles),
    slot: null,
  }];
};

// Un paso de FIRMA lleva N en el JSONB. Si no trae lista --pasos legados-- se lee como UNO con las
// columnas del propio paso, que es donde `normalizeSignatureSteps` deja al firmante principal.
export const participantesDeUnPasoDeFirma = (step, contexto) => {
  const lista = Array.isArray(step.signers) && step.signers.length
    ? step.signers
    : [{
      resolverType: step.resolverType,
      assignedPersonId: step.assignedPersonId,
      unitScopeType: step.unitScopeType,
      unitId: step.unitId,
      unitTypeId: step.unitTypeId,
      relationTypeId: step.relationTypeId,
      niveles: step.niveles,
      requiredCargoId: step.requiredCargoId,
    }];

  return lista.map((firmante, i) => {
    const deDonde = `${contexto}, firmante ${i + 1}`;
    const resolverType = exigeVocabulario(
      firmante.resolverType ?? firmante.type, RESOLUTORES, "resolver_type", deDonde
    );
    return {
      orden: i + 1,
      resolverType,
      personaId: numero(firmante.assignedPersonId ?? firmante.person_id),
      cargoId: numero(firmante.requiredCargoId ?? firmante.cargo_id),
      ...ambitoDelCargo(resolverType, firmante, deDonde),
      relationTypeId: numero(firmante.relationTypeId ?? firmante.relation_type_id),
      niveles: numero(firmante.niveles),
      // UN HUECO POR FIRMANTE. El paso traia uno solo, asi que el primero conserva el del paso y los
      // demas se derivan de el: sin esto, N-1 firmantes no tendrian marca en el PDF. Que no se repita
      // dentro del documento lo impone `trg_participantes_slot_unico`.
      slot: step.slot ? (i === 0 ? String(step.slot) : `${step.slot}_${i + 1}`) : null,
    };
  });
};

const ORIGENES = { edicion: "edicion_id", entregable: "task_item_id" };

// Reemplaza TODA la receta de un origen y una accion. Reemplazar y no reconciliar es lo que ya hacia
// el escritor viejo (`DELETE` + `INSERT`), y es lo correcto: la receta es una declaracion entera.
export const reemplazarReceta = async (connection, { origen, origenId, accion, pasos = [] }) => {
  const columna = ORIGENES[origen];
  if (!columna) {
    throw new Error(`Receta del recorrido: origen desconocido "${origen}" (edicion | entregable).`);
  }
  const id = Number(origenId);
  if (!id) {
    throw new Error(`Receta del recorrido: falta el id del origen (${origen}).`);
  }

  // Los participantes caen con su paso por ON DELETE CASCADE.
  await connection.query(
    `DELETE FROM pasos_declarados WHERE ${columna} = ? AND accion = ?`,
    [id, accion]
  );

  for (const paso of pasos) {
    const [insertado] = await connection.query(
      `INSERT INTO pasos_declarados (accion, ${columna}, orden, code, nombre)
       VALUES (?, ?, ?, ?, ?)`,
      [accion, id, paso.orden, paso.code ?? null, paso.nombre ?? null]
    );
    const pasoId = Number(insertado.insertId);

    for (const parte of paso.participantes) {
      await connection.query(
        `INSERT INTO participantes_declarados (
           paso_id, orden, resolver_type, persona_id, cargo_id, unit_scope_type, unit_id,
           unit_type_id, relation_type_id, niveles, slot
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [pasoId, parte.orden, parte.resolverType, parte.personaId, parte.cargoId,
         parte.unitScopeType ?? null, parte.unitId ?? null, parte.unitTypeId ?? null,
         parte.relationTypeId ?? null, parte.niveles ?? null, parte.slot]
      );
    }
  }

  return pasos.length;
};

// ── LECTURA ──────────────────────────────────────────────────────────────────────────────────────
//
// DOS ESCALONES, Y YA NO HAY CABECERA QUE BUSCAR. Antes se resolvia en dos consultas: primero la
// cabecera del origen y despues sus pasos. Sin cabecera, el paso lleva su propio origen y la receta
// se lee de una:
//
//   1. la del ENTREGABLE  -> lo que el usuario definio al enviar (recorrido `libre`)
//   2. la de la EDICION   -> lo autorado sobre la plantilla del entregable
//
// El orden es por PRIORIDAD, no por "que columna esta rellena": si el entregable tiene receta
// propia, manda, y la de la edicion ni se mira.
const SELECT_PASOS = `
  SELECT p.id, p.orden, p.code, p.nombre,
         pa.id AS participante_id, pa.orden AS participante_orden,
         pa.resolver_type, pa.persona_id, pa.cargo_id, pa.unit_scope_type, pa.unit_id,
         pa.unit_type_id, pa.relation_type_id, pa.niveles, pa.slot
    FROM pasos_declarados p
    INNER JOIN participantes_declarados pa ON pa.paso_id = p.id`;

// Agrupa las filas planas en pasos con su lista de participantes, conservando los dos ordenes.
const agrupar = (filas) => {
  const porPaso = new Map();
  for (const f of filas) {
    if (!porPaso.has(f.id)) {
      porPaso.set(f.id, {
        id: Number(f.id),
        orden: Number(f.orden),
        code: f.code ?? null,
        nombre: f.nombre ?? null,
        participantes: [],
      });
    }
    porPaso.get(f.id).participantes.push({
      id: Number(f.participante_id),
      orden: Number(f.participante_orden),
      resolverType: f.resolver_type,
      personaId: f.persona_id ?? null,
      cargoId: f.cargo_id ?? null,
      // Vacio en todo participante que no sea por cargo.
      unitScopeType: f.unit_scope_type ?? null,
      unitId: f.unit_id ?? null,
      unitTypeId: f.unit_type_id ?? null,
      relationTypeId: f.relation_type_id ?? null,
      niveles: f.niveles ?? null,
      slot: f.slot ?? null,
    });
  }
  return [...porPaso.values()];
};

export const leerRecetaDeEntregable = async (connection, taskItemId, accion) => {
  const [filas] = await connection.query(
    `${SELECT_PASOS}
     WHERE p.task_item_id = ? AND p.accion = ?
     ORDER BY p.orden ASC, pa.orden ASC`,
    [taskItemId, accion]
  );
  return agrupar(filas);
};

export const leerRecetaDeEdicion = async (connection, edicionId, accion) => {
  const [filas] = await connection.query(
    `${SELECT_PASOS}
     WHERE p.edicion_id = ? AND p.accion = ?
     ORDER BY p.orden ASC, pa.orden ASC`,
    [edicionId, accion]
  );
  return agrupar(filas);
};

// LA RESOLUCION, en una funcion y para los dos lados. Sustituye a las dos de ~50 lineas que eran
// 44 identicas entre si, una en `generation/queries.js` y otra en `DocumentSignatureWorkflowService`.
//
// RECIBE LA EDICION, NO EL VINCULO (frente 25, D-40 — 2026-12-04). Quien llama la trae ya resuelta
// de la vista `plantilla_del_entregable`, que sabe llegar a ella por el vinculo o directamente
// (plantilla personal). Recibia `vinculoId` y el segundo escalon buscaba la edicion del vinculo en
// una consulta que cruzaba a `procesos`: un entregable de plantilla personal, que no tiene vinculo,
// se quedaba sin la receta autorada. Con la edicion en la mano el segundo escalon no cruza nada.
export const resolverReceta = async (connection, { accion, taskItemId, edicionId }) => {
  if (taskItemId) {
    const propia = await leerRecetaDeEntregable(connection, taskItemId, accion);
    if (propia.length) {
      return { origen: "entregable", pasos: propia };
    }
  }
  if (!edicionId) {
    return { origen: null, pasos: [] };
  }
  const pasos = await leerRecetaDeEdicion(connection, edicionId, accion);
  return { origen: pasos.length ? "edicion" : null, pasos };
};

// LA PUERTA DE PUBLICACION: ¿esta edicion declara recorrido de este lado? Lo que decide es que
// EXISTA un paso, no que este "activo": sin cabecera no hay `is_active` que mirar, y cero pasos
// significa exactamente «el autor no declaro este lado».
export const hayRecetaDeclarada = async (connection, edicionId, accion) => {
  const [filas] = await connection.query(
    `SELECT EXISTS(
       SELECT 1 FROM pasos_declarados
        WHERE edicion_id = ? AND accion = ?
     ) AS hay`,
    [edicionId, accion]
  );
  return Boolean(Number(filas?.[0]?.hay || 0));
};
