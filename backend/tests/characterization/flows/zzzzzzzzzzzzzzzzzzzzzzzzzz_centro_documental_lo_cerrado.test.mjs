// Contrato HTTP del CENTRO DOCUMENTAL COMO ARCHIVO DE LO CERRADO (D-57, F36.P9.T2).
//
// ── Qué fija ───────────────────────────────────────────────────────────────────────────────
// `GET /users/:id/document-center` devuelve sólo lo cerrado —lo TERMINADO («Final») y lo RECHAZADO
// (un recorrido de la última versión en `rechazado`)— con `cierre` y `cerrado_el`, y ya no los
// contadores de pendientes. Lo ve quien participó y quien lo pidió. Los cuatro casos:
//
//   1. PARTICIPÓ: quien entregó y quien revisó ven el terminado y el rechazado, cada uno con su cierre.
//   2. PIDIÓ: quien encargó, sin turno en el recorrido, los ve también.
//   3. NO RELACIONADO: alguien de otra carrera no ve ninguno.
//   4. EN CURSO: un encargo vivo no aparece en el centro de nadie.
//
// Tres encargos de coordinador.ti con el mismo recorrido de dos pasos de entrega (docente.ti02
// elabora, docente.ti03 revisa) y sin firma: sin pasos de firma el documento termina en «Final» al
// aprobarse la entrega (F25.P9.T45), así que la prueba no depende del firmador.
//
// Sin goldens a propósito: son afirmaciones de pertenencia, y un golden del centro entero arrastraría
// ids y fechas de los flujos anteriores.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { get, post } from "../lib/http.mjs";
import { login } from "../lib/auth.mjs";
import { waitForReady } from "../lib/readiness.mjs";
import { query, closeDb } from "../lib/db.mjs";

const PIDE = "coordinador.ti@domain.com";
const ELABORA = "docente.ti02@domain.com";
const REVISA = "docente.ti03@domain.com";
const AJENO = "docente.si01@domain.com";
const TITULO = "zz char centro documental";

const PDF = "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n"
  + "3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n";

const personas = {};
const encargos = { terminado: null, rechazado: null, vivo: null };

const entrar = async (email) => {
  const sesion = await login({ email, password: "Demo1234!" });
  assert.equal(sesion.status, 200, `no entra ${email}: ${JSON.stringify(sesion.body)}`);
  return sesion.body.token;
};

const itemsDelPanel = (panel) => (panel?.tasks || []).flatMap((tarea) => tarea.items || []);

// El turno de una persona en el recorrido de entrega del encargo, leído del panel de esa persona.
const turnoDe = async (quien, encargo) => {
  const res = await get(`/users/${personas[quien].id}/process-definitions/${encargo.definitionId}/panel`, {
    token: personas[quien].token,
  });
  assert.equal(res.status, 200, `el panel de ${quien}: ${res.status}`);
  const item = itemsDelPanel(res.body).find((i) => Number(i.id) === encargo.itemId);
  assert.ok(item, `${quien} no ve el encargo en su panel`);
  const paso = (item.workflow?.pasos_entrega || []).find((p) => Number(p.assigned_person_id) === personas[quien].id);
  assert.ok(paso?.turno_id, `${quien} no tiene turno de entrega`);
  return Number(paso.turno_id);
};

const encargar = async (sufijo) => {
  const res = await post(`/users/${personas.pide.id}/general-tasks`, {
    token: personas.pide.token,
    body: {
      title: `${TITULO} ${sufijo}`,
      description: "Instrucciones del encargo.",
      unit_id: personas.pide.unitId,
      recipient_person_id: personas.elabora.id,
      flow: { entrega: [{ person_id: personas.elabora.id }, { person_id: personas.revisa.id }], firma: [] },
    },
  });
  assert.equal(res.status, 200, `crear el encargo ${sufijo}: ${JSON.stringify(res.body)}`);
  return { itemId: Number(res.body?.task_item_id), definitionId: Number(res.body?.definition_id) };
};

// Quien elabora inicia, sube su archivo y lo envía a revisión.
const elaborarYEnviar = async (encargo) => {
  const { token, id } = personas.elabora;
  const turno = await turnoDe("elabora", encargo);
  const inicio = await post(`/sign/fill-requests/${turno}/start`, { token, body: {} });
  assert.equal(inicio.status, 200, `iniciar: ${JSON.stringify(inicio.body)}`);
  const subida = await post(`/users/${id}/process-definitions/${encargo.definitionId}/task-items/${encargo.itemId}/upload-file`, {
    token,
    form: { file: { filename: "entrega.pdf", content: PDF, contentType: "application/pdf" } },
  });
  assert.equal(subida.status, 200, `subir: ${JSON.stringify(subida.body)}`);
  const envio = await post(`/sign/fill-requests/${turno}/approve`, { token, body: {} });
  assert.equal(envio.status, 200, `enviar: ${JSON.stringify(envio.body)}`);
};

const centroDe = async (quien) => {
  const res = await get(`/users/${personas[quien].id}/document-center`, { token: personas[quien].token });
  assert.equal(res.status, 200, `el centro documental de ${quien}: ${res.status}`);
  return res.body;
};

const nuestros = (centro) => (centro?.documents || [])
  .filter((d) => [encargos.terminado?.itemId, encargos.rechazado?.itemId, encargos.vivo?.itemId].includes(Number(d.task_item_id)))
  .map((d) => [Number(d.task_item_id), d.cierre])
  .sort((a, b) => a[0] - b[0]);

before(async () => {
  await waitForReady();
  for (const [clave, email] of Object.entries({ pide: PIDE, elabora: ELABORA, revisa: REVISA, ajeno: AJENO })) {
    const [fila] = await query(
      `SELECT em.person_id, up.unit_id
         FROM emails em
         LEFT JOIN position_assignments pa ON pa.person_id = em.person_id AND pa.is_current = 1
         LEFT JOIN unit_positions up ON up.id = pa.position_id
        WHERE em.direccion = $1
        LIMIT 1`,
      [email]
    );
    assert.ok(fila, `${email} no existe en el organigrama de ejemplo`);
    personas[clave] = { id: Number(fila.person_id), unitId: Number(fila.unit_id) || null, token: await entrar(email) };
  }
});

after(async () => {
  await closeDb();
});

test("centro documental · tres encargos: uno se termina, otro se rechaza al revisar y otro sigue vivo", async () => {
  assert.ok(personas.pide.unitId, `${PIDE} no ocupa un puesto: el encargo necesita a alguien con cargo`);
  encargos.terminado = await encargar("terminado");
  encargos.rechazado = await encargar("rechazado");
  encargos.vivo = await encargar("vivo");

  await elaborarYEnviar(encargos.terminado);
  const aprueba = await post(`/sign/fill-requests/${await turnoDe("revisa", encargos.terminado)}/approve`, {
    token: personas.revisa.token, body: {},
  });
  assert.equal(aprueba.status, 200, `aprobar la revisión: ${JSON.stringify(aprueba.body)}`);

  await elaborarYEnviar(encargos.rechazado);
  const rechaza = await post(`/sign/fill-requests/${await turnoDe("revisa", encargos.rechazado)}/reject`, {
    token: personas.revisa.token, body: { note: "No corresponde." },
  });
  assert.equal(rechaza.status, 200, `rechazar la revisión: ${JSON.stringify(rechaza.body)}`);

  const estados = await query(
    `SELECT ti.id, ti.document_status, r.estado
       FROM task_items ti
       INNER JOIN document_versions dv ON dv.task_item_id = ti.id
       INNER JOIN recorridos r ON r.document_version_id = dv.id AND r.accion = 'entrega'
      WHERE ti.id = ANY($1::int[])
      ORDER BY ti.id`,
    [[encargos.terminado.itemId, encargos.rechazado.itemId, encargos.vivo.itemId]]
  );
  assert.deepEqual(
    estados.map((e) => [e.document_status, e.estado]),
    [["Final", "completado"], ["Observado", "rechazado"], ["Pendiente de llenado", "pendiente"]],
    "el escenario no quedó como la prueba supone"
  );
});

test("centro documental · quien participó ve lo terminado y lo rechazado, y nada vivo", async () => {
  assert.ok(encargos.vivo, "depende del paso anterior");
  const esperado = [[encargos.terminado.itemId, "terminado"], [encargos.rechazado.itemId, "rechazado"]];
  for (const quien of ["elabora", "revisa"]) {
    const centro = await centroDe(quien);
    assert.deepEqual(nuestros(centro), esperado, `🔴 el centro de quien ${quien}`);
  }
});

test("centro documental · quien lo pidió, sin turno en el recorrido, también lo ve", async () => {
  assert.ok(encargos.vivo, "depende del paso anterior");
  const centro = await centroDe("pide");
  assert.deepEqual(nuestros(centro), [[encargos.terminado.itemId, "terminado"], [encargos.rechazado.itemId, "rechazado"]]);
});

test("centro documental · quien no tuvo relación no ve ninguno", async () => {
  assert.ok(encargos.vivo, "depende del paso anterior");
  assert.deepEqual(nuestros(await centroDe("ajeno")), [], "🔴 un documento ajeno en el centro documental");
});

test("centro documental · nada vivo, el cierre con su fecha y sin contadores de pendientes", async () => {
  assert.ok(encargos.vivo, "depende del paso anterior");
  for (const quien of ["pide", "elabora", "revisa", "ajeno"]) {
    const { documents = [], total } = await centroDe(quien);
    assert.equal(total, documents.length);
    for (const documento of documents) {
      assert.ok(["terminado", "rechazado"].includes(documento.cierre), `cierre inesperado: ${documento.cierre}`);
      assert.ok(documento.cerrado_el, "cada cerrado dice cuándo se cerró");
      assert.ok(!("pending_fill_count" in documento) && !("pending_signature_count" in documento), "🔴 volvieron los contadores de pendientes");
      if (documento.cierre === "terminado") assert.equal(documento.document_status, "Final");
    }
  }
});

// El detalle del centro (F36.P9.T3) pide el panel con `solo_lectura`: el mismo `soloLectura` que ve
// quien mira el trabajo de otra persona, ahora a petición del dueño. Ninguna acción sale abierta.
test("centro documental · el panel pedido con solo_lectura llega sin ninguna acción abierta", async () => {
  assert.ok(encargos.rechazado, "depende del paso anterior");
  const { id, token } = personas.elabora;
  const ruta = `/users/${id}/process-definitions/${encargos.rechazado.definitionId}/panel`;
  const abiertas = (valor, camino = "") => {
    if (Array.isArray(valor)) return valor.flatMap((v, i) => abiertas(v, `${camino}[${i}]`));
    if (!valor || typeof valor !== "object") return [];
    return Object.entries(valor).flatMap(([clave, v]) => (
      clave.startsWith("can_") && v === true
        && !["can_download_template", "can_review_signature_flow"].includes(clave)
        ? [`${camino}.${clave}`]
        : abiertas(v, `${camino}.${clave}`)
    ));
  };
  const normal = await get(ruta, { token });
  assert.equal(normal.status, 200);
  assert.ok(abiertas(normal.body).length > 0, "sin solo_lectura el dueño tiene alguna acción abierta");
  const lectura = await get(`${ruta}?solo_lectura=1`, { token });
  assert.equal(lectura.status, 200);
  assert.deepEqual(abiertas(lectura.body), [], "🔴 una acción abierta en el panel de sólo lectura");
  assert.ok(itemsDelPanel(lectura.body).some((i) => Number(i.id) === encargos.rechazado.itemId), "el entregable sigue en el panel");
});
