// LA ACTIVIDAD DE EJEMPLO DEL BOOTSTRAP (2026-12-09). Los procesos de ejemplo (`procesosDeEjemplo.js`)
// dejan todo configurado y nada en marcha: los periódicos vigentes y sin lanzar, ni una entrega, ni
// un encargo, ni un documento cerrado. Tras un reinicio, «Mis procesos», «Bandejas» y el centro
// documental salían vacíos. Esto siembra lo que una semana de uso habría dejado.
//
// ── POR LOS MISMOS SERVICIOS QUE LA APLICACIÓN, NO POR SQL ───────────────────────────────────────
// Cada paso es lo que haría una persona en pantalla y entra por la función que llama su endpoint:
//   lanzar                    `launchProcessDefinitionInTerm`   POST /users/:id/process-definitions/:d/tasks
//   otra entrega · encargar   `createGeneralTaskForUser`        POST /users/:id/general-tasks
//   iniciar · enviar · rechazar  `updateFillRequestStatus`      POST /sign/fill-requests/:turno/{start,approve,reject}
//   subir el archivo          `subirArchivoDelEntregable`       POST …/task-items/:t/upload-file
//   firmar                    `firmarPdf` (dominio firmas)      POST /sign
// Así pasa por los disparadores, las transiciones, la bitácora y los turnos, y queda como la dejaría
// un usuario. Lo único que se lee por SQL aquí son ids: quién es quién y qué turno le toca.
//
// ── UNA CAPA APARTE, QUE EL HARNESS NO SIEMBRA ───────────────────────────────────────────────────
// El harness de caracterización usa el mismo bootstrap y fija ids: lanzar en la semilla desplazó ids
// y rompió 27 casos (2026-12-08). Por eso esto sólo corre con `preconfig.actividad_de_ejemplo`, que
// manda la pantalla de `/setup` con «Usar datos de ejemplo» y `bootstrap_system.mjs` no.
//
// Va DESPUÉS del commit del bootstrap y de los certificados de prueba: sube al almacén y firma con
// esos certificados, y nada de eso se deshace con un rollback. No tumba la instalación: si un paso
// falla, se detiene, lo avisa y devuelve lo que llegó a hacer.
//
// LA FIRMA ES REAL. El informe que se siembra terminado lo firman el docente y la coordinación con
// su certificado de prueba, por el firmador. Si el firmador no responde, ese informe se queda
// esperando la firma —como le pasaría a una persona— y el resumen lo dice; el centro documental sigue
// teniendo un terminado, el encargo sin firma.
import os from "node:os";
import path from "node:path";
import fs from "fs-extra";
import { randomUUID } from "node:crypto";
import { launchProcessDefinitionInTerm } from "../admin/TaskGenerationService.js";
import { createGeneralTaskForUser, parseGeneralTaskInput } from "../tasks/GeneralTaskService.js";
import { updateFillRequestStatus } from "../documents/FillRequestWorkflowService.js";
import { subirArchivoDelEntregable } from "../documents/DeliverableUploadService.js";
import { ESTADO_RECORRIDO } from "../documents/DocumentWorkflowCatalog.js";
import { firmarPdf } from "../../dominios/firmas/index.js";
import { pdfDeEjemplo } from "./pdfDeEjemplo.js";

// La contraseña de los certificados de prueba (`certificadosDePrueba.js`).
const CLAVE_DE_PRUEBA = "Demo1234!";
const SEMESTRE = "Semestre 2026-2 (ejemplo)";
const CARRERAS = ["E055", "E140"];

const una = async (pool, sql, params = []) => {
  const [filas] = await pool.query(sql, params);
  return filas?.[0] ?? null;
};

// ── Quién es quién: sólo ids ─────────────────────────────────────────────────────────────────────

const personaDe = async (pool, correo) => {
  const fila = await una(
    pool,
    `SELECT p.id, TRIM(CONCAT(p.first_name, ' ', p.last_name)) AS nombre
       FROM emails em
       INNER JOIN persons p ON p.id = em.person_id
      WHERE em.direccion = ?
      LIMIT 1`,
    [correo]
  );
  if (!fila) throw new Error(`Actividad de ejemplo: falta la persona ${correo}.`);
  return { id: Number(fila.id), nombre: fila.nombre, correo };
};

const unidadDe = async (pool, slug) => {
  const fila = await una(pool, `SELECT u.id FROM units u WHERE u.slug = ? LIMIT 1`, [slug]);
  if (!fila) throw new Error(`Actividad de ejemplo: falta la unidad ${slug}.`);
  return Number(fila.id);
};

// La configuración vigente de un proceso en una unidad: la de su línea de esa carrera, o la única
// línea de todas las unidades (lo permanente).
const configuracionDe = async (pool, { proceso, unitId }) => {
  const fila = await una(
    pool,
    `SELECT pdv.id AS definition_id, vin.id AS vinculo_id
       FROM ediciones_de_proceso pdv
       INNER JOIN lineas lin ON lin.id = pdv.linea_id
       INNER JOIN processes p ON p.id = lin.process_id
       LEFT JOIN vinculos vin ON vin.edicion_de_proceso_id = pdv.id
      WHERE p.slug = ?
        AND pdv.status = 'active'
        AND (lin.unit_id = ? OR lin.unit_scope_type = 'all_units')
      ORDER BY pdv.id
      LIMIT 1`,
    [proceso, unitId]
  );
  if (!fila) throw new Error(`Actividad de ejemplo: el proceso «${proceso}» no está vigente en la unidad ${unitId}.`);
  return { definitionId: Number(fila.definition_id), vinculoId: Number(fila.vinculo_id) || null };
};

const tareaDe = async (pool, { definitionId, unitId, termId = null }) => {
  const fila = await una(
    pool,
    `SELECT t.id
       FROM tasks t
      WHERE t.edicion_de_proceso_id = ?
        AND t.scope_unit_id = ?
        AND (CAST(? AS INT) IS NULL OR t.term_id = ?)
      ORDER BY t.id DESC
      LIMIT 1`,
    [definitionId, unitId, termId, termId]
  );
  if (!fila) throw new Error(`Actividad de ejemplo: la configuración ${definitionId} no tiene tarea en la unidad ${unitId}.`);
  return Number(fila.id);
};

const entregableDe = async (pool, { taskId, personId }) => {
  const fila = await una(
    pool,
    `SELECT ti.id FROM task_items ti WHERE ti.task_id = ? AND ti.assigned_person_id = ? ORDER BY ti.id LIMIT 1`,
    [taskId, personId]
  );
  if (!fila) throw new Error(`Actividad de ejemplo: la persona ${personId} no tiene entregable en la tarea ${taskId}.`);
  return Number(fila.id);
};

// El turno abierto de una persona en el recorrido de entrega o de firma de la última ronda.
const turnoDe = async (pool, { taskItemId, accion, personId }) => {
  const fila = await una(
    pool,
    `SELECT tu.id, dv.id AS document_version_id
       FROM turnos tu
       INNER JOIN recorridos r ON r.id = tu.recorrido_id
       INNER JOIN document_versions dv ON dv.id = r.document_version_id
      WHERE dv.task_item_id = ?
        AND tu.accion = ?
        AND tu.persona_id = ?
        AND tu.estado IN ('pendiente', 'en_progreso')
      ORDER BY dv.id DESC, tu.id
      LIMIT 1`,
    [taskItemId, accion, personId]
  );
  if (!fila) throw new Error(`Actividad de ejemplo: la persona ${personId} no tiene turno de ${accion} en el entregable ${taskItemId}.`);
  return { turnoId: Number(fila.id), documentVersionId: Number(fila.document_version_id) };
};

const certificadoDe = async (pool, personId) => {
  const fila = await una(
    pool,
    `SELECT pc.id FROM person_certificates pc WHERE pc.person_id = ? ORDER BY pc.is_default DESC, pc.id DESC LIMIT 1`,
    [personId]
  );
  if (!fila) throw new Error(`Actividad de ejemplo: la persona ${personId} no tiene certificado de prueba.`);
  return Number(fila.id);
};

const tokenDe = async (pool, personId) => {
  const fila = await una(pool, `SELECT p.token FROM persons p WHERE p.id = ? LIMIT 1`, [personId]);
  return String(fila?.token || "").trim();
};

// ── Lo que hace una persona: cada uno entra por el servicio de su endpoint ───────────────────────

const lanzar = (gestor, { definitionId, termId }) =>
  launchProcessDefinitionInTerm(definitionId, termId, { createdByUserId: gestor.id, reason: "Actividad de ejemplo" });

const crear = async (pool, quien, cuerpo) =>
  createGeneralTaskForUser(pool, { authenticatedUserId: quien.id, input: parseGeneralTaskInput(cuerpo) });

const responder = (quien, turnoId, action, nextStatus, note = null) =>
  updateFillRequestStatus({ userId: quien.id, requestId: turnoId, action, nextStatus, note });

const subir = async (pool, quien, { definitionId, taskItemId, pdf, nombre }) => {
  const ruta = path.join(os.tmpdir(), `actividad-de-ejemplo-${randomUUID()}.pdf`);
  await fs.writeFile(ruta, pdf);
  try {
    return await subirArchivoDelEntregable(pool, {
      personId: quien.id,
      definitionId,
      taskItemId,
      file: { path: ruta, originalname: nombre, mimetype: "application/pdf", size: pdf.length },
    });
  } finally {
    await fs.remove(ruta).catch(() => {});
  }
};

/** Quien tiene el primer paso inicia, sube su PDF y lo envía al paso siguiente. */
const elaborarYEnviar = async (pool, quien, entrega, { enviar = true } = {}) => {
  const { turnoId } = await turnoDe(pool, { taskItemId: entrega.taskItemId, accion: "entrega", personId: quien.id });
  await responder(quien, turnoId, "start", ESTADO_RECORRIDO.EN_PROGRESO);
  await subir(pool, quien, entrega);
  if (enviar) await responder(quien, turnoId, "approve", ESTADO_RECORRIDO.COMPLETADO);
};

const revisar = async (pool, quien, entrega, { rechazar = null } = {}) => {
  const { turnoId } = await turnoDe(pool, { taskItemId: entrega.taskItemId, accion: "entrega", personId: quien.id });
  return rechazar
    ? responder(quien, turnoId, "reject", ESTADO_RECORRIDO.RECHAZADO, rechazar)
    : responder(quien, turnoId, "approve", ESTADO_RECORRIDO.COMPLETADO);
};

// Firma en modo marcador, como el botón «Firmar» del detalle: el firmador busca `!-<token>-!` en
// el PDF vigente de la ronda y estampa ahí. «Permitir certificados no validados» va activado porque
// los de prueba son autofirmados.
const firmar = async (pool, quien, entrega) => {
  const { turnoId, documentVersionId } = await turnoDe(pool, { taskItemId: entrega.taskItemId, accion: "firma", personId: quien.id });
  return firmarPdf({
    userId: quien.id,
    file: null,
    body: {
      certificate_id: await certificadoDe(pool, quien.id),
      password: CLAVE_DE_PRUEBA,
      stampText: quien.nombre,
      sign_mode: "token",
      allow_untrusted_signer: "true",
      turno_id: turnoId,
      document_version_id: documentVersionId,
    },
  });
};

// ── El guion ─────────────────────────────────────────────────────────────────────────────────────

const pdfDe = (titulo, lineas) => pdfDeEjemplo({ titulo, lineas: ["Documento de ejemplo de Deasy.", "", ...lineas] });

/**
 * Siembra la actividad de ejemplo. Necesita los procesos de ejemplo y, para la firma, los
 * certificados de prueba. Devuelve qué hizo; si un paso falla, se detiene y lo dice en `error`.
 */
export const sembrarActividadDeEjemplo = async (pool) => {
  const hecho = [];
  const anotar = (texto) => hecho.push(texto);
  let firma = { firmado: false, motivo: null };
  try {
    const gestor = await personaDe(pool, "gestor@domain.com");
    const coordinador = await personaDe(pool, "coordinador.ti@domain.com");
    const director = await personaDe(pool, "director.ehic@domain.com");
    const docente = {};
    for (const n of ["02", "03", "04", "05", "06", "07"]) docente[n] = await personaDe(pool, `docente.ti${n}@domain.com`);
    const ti = await unidadDe(pool, "E055");
    // Los marcadores de firma que llevan los PDF: el firmador estampa en `!-<token>-!`.
    const coordinadorToken = await tokenDe(pool, coordinador.id);
    const directorToken = await tokenDe(pool, director.id);
    const semestre = await una(pool, `SELECT trm.id FROM terms trm WHERE trm.name = ? LIMIT 1`, [SEMESTRE]);
    if (!semestre) throw new Error(`Actividad de ejemplo: falta el periodo «${SEMESTRE}».`);
    const termId = Number(semestre.id);

    // 1. LA GESTIÓN LANZA LOS DOS PERIÓDICOS en el semestre, en las dos carreras.
    for (const slug of CARRERAS) {
      const unitId = await unidadDe(pool, slug);
      for (const proceso of ["informe-gestion-docente", "requerimiento-docente"]) {
        await lanzar(gestor, { definitionId: (await configuracionDe(pool, { proceso, unitId })).definitionId, termId });
        anotar(`lanzado «${proceso}» en ${slug}`);
      }
    }

    // 2. EL REQUERIMIENTO DOCENTE DE TI: tres entregas de la coordinación, en tres estados.
    const requerimiento = await configuracionDe(pool, { proceso: "requerimiento-docente", unitId: ti });
    const tareaRequerimiento = await tareaDe(pool, { definitionId: requerimiento.definitionId, unitId: ti, termId });
    const otraEntrega = async (titulo) => {
      const r = await crear(pool, coordinador, { title: titulo, source_task_id: tareaRequerimiento, vinculo_id: requerimiento.vinculoId });
      return { definitionId: requerimiento.definitionId, taskItemId: Number(r.task_item_id) };
    };
    const requerimientoPdf = (profesor) => ({
      pdf: pdfDe(`Requerimiento docente: ${profesor}`, [
        "Carrera: Tecnologías de la Información. Semestre 2026-2.",
        `Firma de la coordinación: !-${coordinadorToken}-!`,
        `Firma de la dirección: !-${directorToken}-!`,
      ]),
      nombre: `requerimiento-${profesor.toLowerCase().replace(/[^a-z]+/g, "-")}.pdf`,
    });

    await otraEntrega("Prof. Pérez");
    anotar("requerimiento «Prof. Pérez»: por iniciar");
    const quinonez = await otraEntrega("Prof. Quiñónez");
    await elaborarYEnviar(pool, coordinador, { ...quinonez, ...requerimientoPdf("Prof. Quiñónez") });
    anotar("requerimiento «Prof. Quiñónez»: entregado, espera la revisión de la dirección");
    const andrade = await otraEntrega("Prof. Andrade");
    await elaborarYEnviar(pool, coordinador, { ...andrade, ...requerimientoPdf("Prof. Andrade") }, { enviar: false });
    anotar("requerimiento «Prof. Andrade»: en elaboración, con su archivo subido");

    // 3. EL INFORME DE GESTIÓN DOCENTE DE TI: uno por docente, creado al lanzar.
    const informe = await configuracionDe(pool, { proceso: "informe-gestion-docente", unitId: ti });
    const tareaInforme = await tareaDe(pool, { definitionId: informe.definitionId, unitId: ti, termId });
    const informeDe = async (quien) => ({
      definitionId: informe.definitionId,
      taskItemId: await entregableDe(pool, { taskId: tareaInforme, personId: quien.id }),
      pdf: pdfDe(`Informe de gestión docente: ${quien.nombre}`, [
        "Carrera: Tecnologías de la Información. Semestre 2026-2.",
        "Docencia, tutorías y vinculación del semestre.",
        `Firma del docente: !-${await tokenDe(pool, quien.id)}-!`,
        `Firma de la coordinación: !-${coordinadorToken}-!`,
      ]),
      nombre: "informe-de-gestion.pdf",
    });

    const informe02 = await informeDe(docente["02"]);
    await elaborarYEnviar(pool, docente["02"], informe02);
    anotar("informe de docente.ti02: entregado, espera la revisión de coordinador.ti");

    const informe03 = await informeDe(docente["03"]);
    await elaborarYEnviar(pool, docente["03"], informe03);
    await revisar(pool, coordinador, informe03, {
      rechazar: "Faltan las horas de tutoría del semestre. Complétalas y vuelve a enviarlo.",
    });
    anotar("informe de docente.ti03: rechazado por coordinador.ti, con nota");

    const informe04 = await informeDe(docente["04"]);
    await elaborarYEnviar(pool, docente["04"], informe04);
    await revisar(pool, coordinador, informe04);
    anotar("informe de docente.ti04: revisado y aprobado; pasa a firma");

    // 4. LOS ENCARGOS de coordinador.ti (bandeja «Encargo»). Sin entregable de origen salen de la
    //    puerta de su puesto principal (D-59); el segundo cuelga del informe de docente.ti02.
    const recorridoDe = (...personas) => ({ entrega: personas.map((p) => ({ person_id: p.id })), firma: [] });
    await crear(pool, coordinador, {
      title: "Actualizar el sílabo de Redes de Computadoras",
      description: "Sube el sílabo con la bibliografía actualizada para el próximo semestre.",
      recipient_person_id: docente["02"].id,
      flow: recorridoDe(docente["02"], coordinador),
    });
    anotar("encargo libre a docente.ti02: recibido, sin empezar");

    await crear(pool, coordinador, {
      title: "Evidencias de tutorías",
      description: "Adjunta las actas de tutoría que respaldan tu informe de gestión.",
      source_task_item_id: informe02.taskItemId,
      recipient_person_id: docente["02"].id,
      flow: recorridoDe(docente["02"], coordinador),
    });
    anotar("encargo desde la tarjeta del informe de docente.ti02: recibido, sin empezar");

    const acta = await crear(pool, coordinador, {
      title: "Acta de la reunión de área",
      description: "Redacta el acta de la reunión de área del 2 de diciembre.",
      recipient_person_id: docente["05"].id,
      flow: recorridoDe(docente["05"], coordinador),
    });
    const actaEntrega = {
      definitionId: Number(acta.definition_id),
      taskItemId: Number(acta.task_item_id),
      pdf: pdfDe("Acta de la reunión de área", ["Carrera: Tecnologías de la Información.", "Asistentes, temas tratados y acuerdos."]),
      nombre: "acta-reunion-de-area.pdf",
    };
    await elaborarYEnviar(pool, docente["05"], actaEntrega);
    await revisar(pool, coordinador, actaEntrega);
    anotar("encargo «Acta de la reunión de área» a docente.ti05: terminado, sin firma");

    // 5. UN MEMORANDO Y UN OFICIO que coordinador.ti envía a un docente.
    for (const [proceso, titulo, para] of [
      ["memorando", "Convocatoria a la reunión de cierre de semestre", docente["06"]],
      ["oficio", "Solicitud de laboratorio para prácticas", docente["07"]],
    ]) {
      const configuracion = await configuracionDe(pool, { proceso, unitId: ti });
      const creado = await crear(pool, coordinador, {
        title: titulo,
        source_task_id: await tareaDe(pool, { definitionId: configuracion.definitionId, unitId: ti }),
        vinculo_id: configuracion.vinculoId,
        recipient_person_id: para.id,
        flow: recorridoDe(coordinador, para),
      });
      await elaborarYEnviar(pool, coordinador, {
        definitionId: Number(creado.definition_id),
        taskItemId: Number(creado.task_item_id),
        pdf: pdfDe(titulo, ["Carrera: Tecnologías de la Información.", `Para: ${para.nombre}.`]),
        nombre: `${proceso}.pdf`,
      });
      anotar(`${proceso} de coordinador.ti a ${para.correo}: enviado, espera a quien lo recibe`);
    }

    // 6. LA FIRMA DEL INFORME DE docente.ti04: el docente y la coordinación, con el firmador. Va la
    //    última porque es lo único que depende de otro servicio.
    try {
      await firmar(pool, docente["04"], informe04);
      await firmar(pool, coordinador, informe04);
      firma = { firmado: true, motivo: null };
      anotar("informe de docente.ti04: firmado por el docente y por coordinador.ti; terminado");
    } catch (error) {
      firma = { firmado: false, motivo: error?.message || String(error) };
      console.warn(`[bootstrap] actividad de ejemplo: el informe de docente.ti04 queda sin firmar: ${firma.motivo}`);
    }
    return { hecho, firma, error: null };
  } catch (error) {
    console.warn(`[bootstrap] actividad de ejemplo detenida: ${error?.message || error}`);
    return { hecho, firma, error: error?.message || String(error) };
  }
};
