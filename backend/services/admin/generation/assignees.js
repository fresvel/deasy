// QUIEN HACE EL PASO: traduce un PARTICIPANTE declarado --cargo en tal ambito, responsable del
// entregable, persona concreta, jefatura de la unidad N niveles arriba-- a personas de carne y hueso. Si esto se equivoca, el trabajo le
// llega a quien no toca.
//
// ── UNA SOLA FUNCION PARA LOS DOS LADOS (frente 24, fase 4, paso 3) ─────────────────────────────
//
// Habia DOS resolutores, uno por mitad, y eran 44 lineas identicas de 50 en dominios distintos. La
// duplicacion no era el problema: era el SINTOMA de que las dos mitades son el mismo mecanismo. Con
// un solo recorrido, la pregunta «¿a quien le toca este turno?» tiene una sola respuesta.
//
// Y resuelve un PARTICIPANTE, no un paso. Esa es la otra mitad del cambio: antes el resolutor vivia
// en las columnas del paso --y en firma, ademas, duplicado dentro del JSONB `signers`, que ganaba--,
// asi que un paso solo sabia expresar UN modo de encontrar a alguien. Ahora un paso tiene 1..N
// participantes y cada uno trae el suyo.
//
// ── LO QUE YA NO ESTA, y por que ────────────────────────────────────────────────────────────────
//
//   · `document_owner`, `position`, `manual_pick` y los ambitos `context_subtree` /
//     `context_ancestor_type`: INALCANZABLES. Sobrevivian porque el JSONB `signers` no pasaba por
//     ningun CHECK; a filas, pasa.
//   · `unit_subtree`: retirado. `unit_type` se retiro con el mismo motivo --«ninguna pantalla lo
//     produce»-- y era falso: el editor de pasos lo ofrecia. Volvio en el frente 25 (F25.P5.T4).
//   · `selection_mode`, y con el `auto_one`. Era «quedate con UNO», implementado como
//     `ORDER BY person_id ASC` + `slice(0, 1)`: o sea, el id mas bajo. No es una regla de negocio
//     --es la misma arbitrariedad que el repositorio ya retiro en `one_per_unit`-- y el dueno
//     decidio quitarla. CONSECUENCIA MEDIBLE: un participante por cargo convoca ahora a TODOS los
//     que encuentre, no a uno.
import { resolveScopeForStep } from "./primitives.js";
import {
  abrirTurno,
  actualizarTurno,
  anotarPuestoDelTurno,
  borrarTurnos,
  leerTurnosDelRecorrido
} from "../../../dominios/tareas/index.js";

// DESDE QUE PUESTO SE CONVOCA (F36.P6.T1). Los dos resolutores que encuentran a la persona POR UN
// PUESTO --el cargo en un ambito y la jefatura superior-- devuelven tambien ese puesto, y el turno
// lo anota. Las consultas agrupan por persona: `puesto_id` es el puesto y `puestos` cuantos casaron.
//
// ⚠️ SI CASAN VARIOS NO SE ELIGE UNO. «El de id mas bajo» seria la misma arbitrariedad que se retiro
// con `auto_one`; el turno queda sin puesto y quien lee deduce la unidad como antes.
const convocadosDe = (rows) => rows
  .map((row) => ({
    personaId: Number(row.person_id),
    puestoId: Number(row.puestos) === 1 ? Number(row.puesto_id) || null : null,
  }))
  .filter((convocado) => convocado.personaId);
const soloPersonas = (convocados) => convocados.map((convocado) => convocado.personaId);

// Las personas que ocupan un cargo dentro de un ambito, cada una con su puesto. Cuatro ambitos.
export const resolverConvocadosPorCargo = async (connection, participante, context = null) => {
  if (!participante?.cargoId) {
    return [];
  }

  // `resolveScopeForStep` habla en snake_case porque lo compartia con las columnas del paso.
  const scope = resolveScopeForStep(
    {
      unit_scope_type: participante.unitScopeType,
      unit_id: participante.unitId,
      unit_type_id: participante.unitTypeId
    },
    context
  );
  const params = [participante.cargoId];
  let query = `
    SELECT pa.person_id, MIN(up.id) AS puesto_id, COUNT(DISTINCT up.id) AS puestos
    FROM unit_positions up
    INNER JOIN units u ON u.id = up.unit_id
    INNER JOIN position_assignments pa
      ON pa.position_id = up.id
     AND pa.is_current = 1
    WHERE puesto_rige(up.id)
      AND pa.person_id IS NOT NULL
      AND up.cargo_id = ?`;

  // `unit_exact` y `context_exact` producen EL MISMO filtro; lo que cambia es de donde sale la
  // unidad: la escrita en el participante, o la del documento. Lo resuelve `resolveScopeForStep`.
  if (scope.unitScopeType === "unit_exact" || scope.unitScopeType === "context_exact") {
    if (!scope.unitId) {
      return [];
    }
    query += "\n      AND up.unit_id = ?";
    params.push(scope.unitId);
  }
  // `unit_type`: el cargo en TODAS las unidades de ese tipo. Sin tipo no hay a quien buscar, y no se
  // degrada a «todas las unidades»: convocar de mas es peor que no convocar.
  if (scope.unitScopeType === "unit_type") {
    if (!scope.unitTypeId) {
      return [];
    }
    query += "\n      AND u.unit_type_id = ?";
    params.push(scope.unitTypeId);
  }
  // `all_units` no acota: cae aqui sin anadir filtro.

  query += "\n    GROUP BY pa.person_id\n    ORDER BY pa.person_id ASC";

  const [rows] = await connection.query(query, params);
  return convocadosDe(rows);
};
export const resolverPersonasPorCargo = async (connection, participante, context = null) =>
  soloPersonas(await resolverConvocadosPorCargo(connection, participante, context));

// LA JEFATURA DE LA UNIDAD N NIVELES ARRIBA (D-19, F25.P5.T5): «el director de mi escuela», sin
// nombrar el cargo ni la escuela. Parte de la unidad del documento y sube por UN tipo de relacion.
//
//   · EXACTAMENTE el nivel N, no la cadena: «mi jefe» es una persona.
//   · El arbol es el VIGENTE (`unit_arbol_vigente`) y el puesto tiene que regir (`puesto_rige`): el
//     organigrama tiene historia, y una arista terminada o un puesto suprimido no cuentan.
//   · Un padre por nivel lo garantiza `ex_unit_relations_sin_solape` (un hijo no tiene dos padres
//     el mismo dia por la misma relacion) y una jefatura por unidad, `uq_unit_head`.
//   · `UNION` y no `UNION ALL`, con `CYCLE` porque arrastra el nivel (regla del frente 26), y ademas
//     acotada: sube como mucho N pasos, y N tiene techo en la base.
//
// SIN NADIE DEVUELVE LISTA VACIA, igual que el cargo que no encuentra ocupante: no hay unidad en el
// documento, no hay N niveles por encima, la unidad de arriba no tiene jefatura o esta vacante. Quien
// llama (`resolverPasoCompleto`) deja entonces el turno aparcado; aqui no se sube «hasta encontrar».
export const resolverConvocadosDeJefaturaSuperior = async (connection, participante, context = null) => {
  const unidad = Number(context?.scope_unit_id) || null;
  const relacion = Number(participante?.relationTypeId) || null;
  const niveles = Number(participante?.niveles) || null;
  if (!unidad || !relacion || !niveles || niveles < 1) {
    return [];
  }
  const [rows] = await connection.query(
    `WITH RECURSIVE arriba AS (
       SELECT ur.parent_unit_id AS unit_id, 1 AS nivel
         FROM unit_arbol_vigente ur
        WHERE ur.child_unit_id = ?
          AND ur.relation_type_id = ?
       UNION
       SELECT ur.parent_unit_id AS unit_id, a.nivel + 1 AS nivel
         FROM arriba a
         INNER JOIN unit_arbol_vigente ur
           ON ur.child_unit_id = a.unit_id
          AND ur.relation_type_id = ?
        WHERE a.nivel < ?
     ) CYCLE unit_id SET en_ciclo USING camino
     SELECT pa.person_id, MIN(up.id) AS puesto_id, COUNT(DISTINCT up.id) AS puestos
       FROM arriba a
       INNER JOIN unit_positions up
         ON up.unit_id = a.unit_id
        AND up.is_unit_head = 1
       INNER JOIN position_assignments pa
         ON pa.position_id = up.id
        AND pa.is_current = 1
      WHERE a.nivel = ?
        AND NOT a.en_ciclo
        AND puesto_rige(up.id)
        AND pa.person_id IS NOT NULL
      GROUP BY pa.person_id
      ORDER BY pa.person_id ASC`,
    [unidad, relacion, relacion, niveles, niveles]
  );
  return convocadosDe(rows);
};
export const resolverJefaturaSuperior = async (connection, participante, context = null) =>
  soloPersonas(await resolverConvocadosDeJefaturaSuperior(connection, participante, context));

// EL RESOLUTOR. Cuatro formas de nombrar a alguien, cerradas por CHECK en la base. Devuelve
// CONVOCADOS: la persona y, si se la encontro por un puesto, cual. Al responsable del entregable y
// a la persona concreta no se las encuentra por un puesto: van sin el.
const sinPuesto = (personaId) => (personaId ? [{ personaId: Number(personaId), puestoId: null }] : []);

export const resolverConvocados = async (connection, participante, context) => {
  if (!participante || !context) {
    return [];
  }

  switch (participante.resolverType) {
    case "specific_person":
      return sinPuesto(participante.personaId);
    case "task_assignee": {
      // La reserva era el creador de la TAREA (`tasks.created_by_user_id`), retirado el
      // 2026-08-23: estaba NULL en 12 de 13 tareas, asi que como reserva casi nunca respondia.
      // Ahora es quien ENCARGO el entregable, que es el dato equivalente y vive en la misma fila.
      return sinPuesto(context.task_item_assigned_person_id || context.item_created_by_person_id);
    }
    case "cargo_in_scope":
      return resolverConvocadosPorCargo(connection, participante, context);
    case "ancestor_unit_head":
      return resolverConvocadosDeJefaturaSuperior(connection, participante, context);
    default:
      return [];
  }
};

// Solo las personas, para quien no necesita el puesto.
export const resolverParticipante = async (connection, participante, context) =>
  soloPersonas(await resolverConvocados(connection, participante, context));

// Todas las personas de un PASO: la union de lo que resuelve cada uno de sus participantes, sin
// repetir. Devuelve pares (participante, persona) porque el turno apunta al participante.
export const resolverPasoCompleto = async (connection, paso, context) => {
  const turnos = [];
  for (const participante of paso.participantes) {
    const convocados = await resolverConvocados(connection, participante, context);
    if (!convocados.length) {
      // Sin nadie resoluble: un turno APARCADO, sin persona y marcado manual. Es lo que permite el
      // auto-reclamo en entrega, y lo que avisa de que falta alguien en firma.
      turnos.push({ participanteId: participante.id, personaId: null, puestoId: null, manual: 1 });
      continue;
    }
    for (const { personaId, puestoId } of convocados) {
      turnos.push({ participanteId: participante.id, personaId, puestoId, manual: 0 });
    }
  }
  return turnos;
};

// LA REPARACION. Corre cuando la receta cambia debajo de un recorrido YA ABIERTO: reconcilia los
// turnos con lo que los participantes resuelven AHORA.
//
// El criterio es el mismo que tenia la version por solicitudes, y conviene no perderlo: un turno ya
// RESPONDIDO no se toca --ni se mueve ni se borra--, porque es un hecho. Lo que se reconcilia es lo
// que sigue abierto; un turno aparcado (sin persona) se REUTILIZA para la primera persona que ahora
// si resuelve, en vez de crear uno nuevo y dejar basura.
export const repararTurnos = async (connection, { recorridoId, accion, pasos, context }) => {
  const existentes = await leerTurnosDelRecorrido(connection, recorridoId);
  const porParticipante = new Map();
  for (const t of existentes) {
    if (!porParticipante.has(t.participante_id)) porParticipante.set(t.participante_id, []);
    porParticipante.get(t.participante_id).push(t);
  }

  const sobran = [];
  for (const paso of pasos) {
    for (const participante of paso.participantes) {
      const deEste = porParticipante.get(participante.id) || [];
      const respondidos = deEste.filter((t) => t.respondido);
      const abiertos = deEste.filter((t) => !t.respondido);
      const convocados = await resolverConvocados(connection, participante, context);
      const personas = soloPersonas(convocados);

      // Lo que ya respondio se queda, y su persona no vuelve a convocarse.
      const yaConvocadas = new Set(respondidos.map((t) => Number(t.persona_id)).filter(Boolean));
      const pendientesDeConvocar = convocados.filter((c) => !yaConvocadas.has(c.personaId));

      const reutilizables = [...abiertos];
      for (const { personaId, puestoId } of pendientesDeConvocar) {
        const mismo = reutilizables.find((t) => Number(t.persona_id) === Number(personaId));
        if (mismo) {
          reutilizables.splice(reutilizables.indexOf(mismo), 1);
          // Sigue siendo suyo; solo se pone al dia el puesto desde el que se la convoca.
          if ((Number(mismo.puesto_id) || null) !== puestoId) {
            await anotarPuestoDelTurno(connection, mismo.id, puestoId);
          }
          continue;
        }
        const aReutilizar = reutilizables.shift();
        if (aReutilizar) {
          await actualizarTurno(connection, aReutilizar.id, {
            estado: "pendiente", personaId, puestoId, manual: 0, respondido: null, nota: null,
          });
        } else {
          await abrirTurno(connection, {
            recorridoId, accion, participanteId: participante.id, personaId, puestoId, manual: 0,
          });
        }
      }

      // Lo que sobra: turnos abiertos que ya no corresponden a nadie. Si NO resuelve nadie, se deja
      // UNO aparcado --es la senal de que falta responsable-- y se tira el resto.
      if (!personas.length) {
        if (!deEste.length) {
          await abrirTurno(connection, {
            recorridoId, accion, participanteId: participante.id, personaId: null, manual: 1,
          });
        }
        sobran.push(...reutilizables.slice(1).map((t) => t.id));
      } else {
        sobran.push(...reutilizables.map((t) => t.id));
      }
    }
  }

  // Y los turnos de participantes que ya no existen en la receta.
  const vigentes = new Set(pasos.flatMap((p) => p.participantes.map((x) => x.id)));
  sobran.push(...existentes.filter((t) => !vigentes.has(t.participante_id) && !t.respondido).map((t) => t.id));

  await borrarTurnos(connection, [...new Set(sobran)]);
};
