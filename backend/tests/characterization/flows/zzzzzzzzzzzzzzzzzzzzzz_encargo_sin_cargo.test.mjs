// Contrato HTTP de QUIEN RECIBE UN ENCARGO SIN TENER CARGO (D-44, F36.P4.T3).
//
// ── Por qué nace este fichero (2026-12-08) ─────────────────────────────────────────────────
// Medido en la pila D con usuario@domain.com sin puesto vigente y un encargo de coordinador.ti:
// iniciar, descargar la plantilla, subir y entregar ya respondían 200; lo que fallaba era la
// PANTALLA. `GET /users/:id/menu` devolvía `con_entregables: []` y el panel del proceso 404, así
// que el tablero de «Mis procesos» no tenía de dónde pintar la tarjeta. La regla «sin puesto no hay
// panel» estaba escrita DOS veces —`buildUserMenu` y `buildUserProcessDefinitionPanel`— y ningún
// golden la recorría: el gestor del fixture no ocupa puesto y ninguna suite le pedía su panel.
//
// ── Qué fija ───────────────────────────────────────────────────────────────────────────────
//  1. A quien no tiene puesto, el panel del proceso del encargo se le abre, con el entregable
//     dentro como encargo recibido. (El menú ya no lo anuncia al tablero: el encargo libre es de
//     un proceso permanente, F36.P3.T3.)
//  2. Lo recorre entero: lo inicia, sube su archivo y lo entrega.
//  3. Quien no tiene relación con el encargo sigue fuera: 404 al leerlo y 403 al operar su turno.
//
// Sin goldens a propósito: son afirmaciones sobre códigos y pertenencia, y un golden del panel
// entero arrastraría ids y fechas de los flujos anteriores.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { get, post } from "../lib/http.mjs";
import { tokenFor, login } from "../lib/auth.mjs";
import { waitForReady } from "../lib/readiness.mjs";
import { query, closeDb } from "../lib/db.mjs";
import { FIXTURE } from "../config.mjs";

const GESTOR = FIXTURE.gestorPersonId;
const ADMIN = FIXTURE.adminPersonId;
const TITULO = "zz char encargo a quien no tiene cargo";

// Quien encarga: una persona del organigrama de ejemplo que conserva su puesto hasta el final de la
// corrida. El usuario del fixture no sirve aquí: los flujos de puestos de más arriba lo dejan sin el suyo.
const ENCARGA = "coordinador.ti@domain.com";

const estado = { itemId: null, definitionId: null, turnoId: null, encargaId: null };

const PDF = "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n"
  + "3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n";

const itemsDelPanel = (panel) => (panel?.tasks || []).flatMap((tarea) => tarea.items || []);

before(async () => {
  await waitForReady();
});

after(async () => {
  await closeDb();
});

test("sin cargo · el gestor del fixture no ocupa ningún puesto", async () => {
  // Si el fixture le diera un puesto, este fichero dejaría de probar lo que dice.
  const [fila] = await query(
    "SELECT COUNT(*)::int AS puestos FROM position_assignments WHERE person_id = $1 AND is_current = 1",
    [GESTOR]
  );
  assert.equal(fila.puestos, 0, "el gestor tiene un puesto vigente: el caso «sin cargo» necesita otra persona");
});

test("sin cargo · alguien con cargo le encarga algo al gestor", async () => {
  const [quien] = await query(
    `SELECT em.person_id, up.unit_id
       FROM emails em
       INNER JOIN position_assignments pa ON pa.person_id = em.person_id AND pa.is_current = 1
       INNER JOIN unit_positions up ON up.id = pa.position_id
      WHERE em.direccion = $1
      LIMIT 1`,
    [ENCARGA]
  );
  assert.ok(quien, `${ENCARGA} no ocupa un puesto: el encargo necesita a alguien con cargo`);
  estado.encargaId = Number(quien.person_id);
  const sesion = await login({ email: ENCARGA, password: "Demo1234!" });
  assert.equal(sesion.status, 200, `no entra ${ENCARGA}: ${JSON.stringify(sesion.body)}`);

  const res = await post(`/users/${estado.encargaId}/general-tasks`, {
    token: sesion.body.token,
    body: {
      mode: "free",
      title: TITULO,
      description: "Instrucciones del encargo.",
      unit_id: Number(quien.unit_id),
      recipient_person_id: GESTOR,
      flow: { entrega: [{ person_id: GESTOR }], firma: [{ person_id: estado.encargaId }] },
    },
  });
  assert.equal(res.status, 200, `crear el encargo debe responder 200: ${JSON.stringify(res.body)}`);
  estado.itemId = Number(res.body?.task_item_id);
  estado.definitionId = Number(res.body?.definition_id);
  assert.ok(estado.itemId && estado.definitionId, "deben devolverse el entregable y su configuración");
});

test("sin cargo · el menú responde sin unidades y no lleva el encargo libre al tablero", async () => {
  // El encargo libre vive en el «Proceso por defecto», que es permanente: desde F36.P3.T3 lo
  // permanente no va en `con_entregables` (D-48). Que el menú anuncie a quien no tiene puesto un
  // proceso PERIÓDICO donde ya tiene entregables lo fija el unitario de `buildUserMenu`.
  assert.ok(estado.definitionId, "depende del paso anterior");
  const res = await get(`/users/${GESTOR}/menu`, { token: await tokenFor("gestor") });
  assert.equal(res.status, 200);
  assert.deepEqual(res.body?.units, [], "sin puesto no hay unidades en el menú");
  assert.ok(
    !(res.body?.con_entregables || []).some((p) => Number(p.process_definition_id) === estado.definitionId),
    "🔴 lo de un proceso permanente volvió al tablero de «Mis procesos»"
  );
  // Y lo ve en «Bandejas» (D-55, F36.P3.T7): la bandeja «Encargo» carga la configuración del
  // encargo y cuenta lo recibido que espera por él, aunque no tenga puesto.
  const deEncargos = (res.body?.bandejas || []).find((bandeja) => bandeja.encargo);
  assert.ok(deEncargos, "🔴 quien no tiene cargo se quedó sin la bandeja «Encargo»");
  assert.equal(deEncargos.clave, "encargo");
  assert.ok(
    deEncargos.definiciones.some((d) => Number(d.process_definition_id) === estado.definitionId),
    "🔴 la bandeja «Encargo» no carga la configuración del encargo: no se verá en «Recibidos»"
  );
  assert.ok(deEncargos.recibidos_pendientes >= 1, "el encargo recién recibido espera por él y la tarjeta debe decirlo");
});

test("sin cargo · el panel abre y trae el encargo como recibido, sin permiso de lanzar", async () => {
  assert.ok(estado.itemId, "depende del paso anterior");
  const res = await get(`/users/${GESTOR}/process-definitions/${estado.definitionId}/panel`, {
    token: await tokenFor("gestor"),
  });
  assert.equal(res.status, 200, `🔴 el panel no abre a quien no tiene cargo: vino ${res.status}`);
  const mio = itemsDelPanel(res.body).find((item) => Number(item.id) === estado.itemId);
  assert.ok(mio, "el encargo no está en el panel de quien lo recibe");
  assert.equal(mio.relacion, "encargo_recibido");
  // El destino lo marca el servidor: bandeja «Encargo», del lado de lo recibido, libre y esperándole.
  assert.deepEqual(
    [mio.bandeja, mio.lado, mio.encargo_origen, mio.espera_por_mi],
    ["encargo", "recibido", "libre", true]
  );
  assert.equal(res.body?.permissions?.can_launch_manual, false, "sin puesto no se lanza un proceso");
  const paso = (mio.workflow?.pasos_entrega || []).find((p) => Number(p.assigned_person_id) === GESTOR);
  estado.turnoId = Number(paso?.turno_id);
  assert.ok(estado.turnoId, "el panel debe traer el turno de entrega de quien recibe");
});

test("sin cargo · lo inicia, sube su archivo y lo entrega", async () => {
  assert.ok(estado.turnoId, "depende del paso anterior");
  const token = await tokenFor("gestor");
  const base = `/users/${GESTOR}/process-definitions/${estado.definitionId}/task-items/${estado.itemId}`;

  const inicio = await post(`/sign/fill-requests/${estado.turnoId}/start`, { token, body: {} });
  assert.equal(inicio.status, 200, `iniciar: ${JSON.stringify(inicio.body)}`);

  const subida = await post(`${base}/upload-file`, {
    token,
    form: { file: { filename: "entrega.pdf", content: PDF, contentType: "application/pdf" } },
  });
  assert.equal(subida.status, 200, `subir: ${JSON.stringify(subida.body)}`);

  const archivo = await get(`${base}/file`, { token });
  assert.equal(archivo.status, 200, "quien lo subió descarga su archivo");

  const entrega = await post(`/sign/fill-requests/${estado.turnoId}/approve`, { token, body: {} });
  assert.equal(entrega.status, 200, `entregar: ${JSON.stringify(entrega.body)}`);
  assert.equal(entrega.body?.status, "completado");
});

// D-50 (F36.P4.T2): este encargo es SÓLO INSTRUCCIONES y no apunta a ninguna plantilla. Tres guardas
// preguntaban «¿tiene plantilla?» antes de abrir el recorrido de entrega, el de firma y de exigir el
// PDF; con la edición en NULL habrían dejado el encargo sin recorrido, sin error.
test("sin cargo · el encargo no apunta a ninguna plantilla y aun así llega a la firma", async () => {
  assert.ok(estado.turnoId, "depende del paso anterior");
  const [fila] = await query(
    `SELECT ti.vinculo_id, ti.edicion_id, pde.edicion_id AS edicion_resuelta, pde.emision, pde.recorrido
       FROM task_items ti
       INNER JOIN plantilla_del_entregable pde ON pde.task_item_id = ti.id
      WHERE ti.id = $1`,
    [estado.itemId]
  );
  assert.deepEqual(
    fila,
    { vinculo_id: null, edicion_id: null, edicion_resuelta: null, emision: "multiple", recorrido: "libre" },
    "sin vínculo ni edición; la emisión y el recorrido son los deducidos"
  );

  const firmas = await query(
    `SELECT tu.persona_id
       FROM document_versions dv
       INNER JOIN recorridos r ON r.document_version_id = dv.id AND r.accion = 'firma'
       INNER JOIN turnos tu ON tu.recorrido_id = r.id
      WHERE dv.task_item_id = $1`,
    [estado.itemId]
  );
  assert.deepEqual(
    firmas.map((t) => Number(t.persona_id)),
    [estado.encargaId],
    "🔴 entregado el archivo, el recorrido de firma no se abrió para quien se eligió al enviar"
  );

  // Quien participa y pide la plantilla recibe la razón, no «no se encontró el entregable».
  const base = `/users/${GESTOR}/process-definitions/${estado.definitionId}/task-items/${estado.itemId}`;
  const descarga = await get(`${base}/template-download`, { token: await tokenFor("gestor") });
  assert.equal(descarga.status, 404);
  assert.match(String(descarga.body?.message), /no tiene plantilla/);
});

test("sin cargo · quien no tiene relación con el encargo sigue fuera", async () => {
  assert.ok(estado.turnoId, "depende del paso anterior");
  // El admin tampoco ocupa puesto y no figura en este encargo: ni lo creó ni está en su recorrido.
  const token = await tokenFor("admin");
  const base = `/users/${ADMIN}/process-definitions/${estado.definitionId}/task-items/${estado.itemId}`;

  for (const ruta of ["observations", "attachments", "template-download", "file"]) {
    const res = await get(`${base}/${ruta}`, { token });
    assert.equal(res.status, 404, `🔴 ${ruta} del encargo ajeno: vino ${res.status}`);
  }
  const subida = await post(`${base}/upload-file`, {
    token,
    form: { file: { filename: "ajeno.pdf", content: PDF, contentType: "application/pdf" } },
  });
  assert.equal(subida.status, 404, `🔴 subir al encargo ajeno: vino ${subida.status}`);

  const turno = await post(`/sign/fill-requests/${estado.turnoId}/start`, { token, body: {} });
  assert.equal(turno.status, 403, `🔴 operar el turno ajeno: vino ${turno.status}`);

  const panel = await get(`/users/${ADMIN}/process-definitions/${estado.definitionId}/panel`, { token });
  if (panel.status === 200) {
    assert.ok(
      !itemsDelPanel(panel.body).some((item) => Number(item.id) === estado.itemId),
      "🔴 el encargo ajeno viaja en el panel de quien no participa"
    );
  } else {
    assert.equal(panel.status, 404);
  }
});
