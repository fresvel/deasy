import assert from "node:assert/strict";
import { describe, it } from "node:test";

import ClienteDeWhatsmeow, { TRANSPORTE_CAIDO } from "./ClienteDeWhatsmeow.js";
import CanalWhatsApp from "../canales/CanalWhatsApp.js";

// Un transporte de mentira: contesta lo que se le deja preparado y apunta lo que se le pide. Toda
// esta batería corre SIN RED.
const transporteFalso = () => {
  const pedidos = [];
  const respuestas = [];
  const pedir = async (url, opciones = {}) => {
    pedidos.push({
      ruta: url.replace("http://whatsapp:3051", ""),
      metodo: opciones.method ?? "GET",
      cuerpo: opciones.body ? JSON.parse(opciones.body) : null,
      clave: opciones.headers?.["x-clave-servicio"],
    });
    const siguiente = respuestas.shift();
    if (!siguiente) throw new Error("ECONNREFUSED");
    if (siguiente instanceof Error) throw siguiente;
    return {
      ok: (siguiente.status ?? 200) < 400,
      status: siguiente.status ?? 200,
      json: async () => siguiente.cuerpo ?? {},
    };
  };
  return { pedidos, respuestas, pedir };
};

const clienteCon = (transporte) =>
  new ClienteDeWhatsmeow({
    base: "http://whatsapp:3051/",
    clave: "la-clave",
    pedir: transporte.pedir,
    pausa: async () => {},
  });

const oir = (cliente) => {
  const oidos = [];
  for (const evento of ["qr", "authenticated", "ready", "disconnected", "change_state", "message"]) {
    cliente.on(evento, (...args) => oidos.push([evento, ...args]));
  }
  return oidos;
};

const foto = (estado, mensajes = []) => ({ cuerpo: { estado, mensajes } });
const LLAVE = "n0OYuT8lQxK-2mVzR7pWc1eJdAgHbF5sX4iL9tYoZ3U";

describe("ClienteDeWhatsmeow · la foto del transporte se vuelve avisos", () => {
  it("un código pendiente se anuncia como `qr`, y una sola vez mientras no cambie", async () => {
    const transporte = transporteFalso();
    const cliente = clienteCon(transporte);
    const oidos = oir(cliente);

    transporte.respuestas.push(foto({ version: 1, qr: "CODIGO", plataforma: "DESCONECTADO" }));
    transporte.respuestas.push(foto({ version: 1, qr: "CODIGO", plataforma: "DESCONECTADO" }));
    await cliente.unaVuelta();
    await cliente.unaVuelta();

    assert.deepEqual(oidos.filter(([e]) => e === "qr"), [["qr", "CODIGO"]]);
  });

  it("vincular y conectar se anuncian en el orden que el canal espera", async () => {
    const transporte = transporteFalso();
    const cliente = clienteCon(transporte);
    const oidos = oir(cliente);

    transporte.respuestas.push(foto({ version: 1, qr: "CODIGO", plataforma: "DESCONECTADO" }));
    transporte.respuestas.push(foto({ version: 2, vinculado: true, plataforma: "DESCONECTADO" }));
    transporte.respuestas.push(foto({ version: 3, vinculado: true, plataforma: "CONNECTED" }));
    for (let i = 0; i < 3; i += 1) await cliente.unaVuelta();

    assert.deepEqual(oidos.map(([e]) => e), ["qr", "change_state", "authenticated", "ready", "change_state"]);
    assert.equal(oidos.at(-1)[1], "CONNECTED");
  });

  it("una sesión ya vinculada que arranca conectada dice `authenticated` y `ready` de una vez", async () => {
    const transporte = transporteFalso();
    const cliente = clienteCon(transporte);
    const oidos = oir(cliente);

    transporte.respuestas.push(foto({ version: 7, vinculado: true, plataforma: "CONNECTED" }));
    await cliente.unaVuelta();

    assert.deepEqual(oidos.map(([e]) => e), ["authenticated", "ready", "change_state"]);
  });

  it("que el teléfono retire el dispositivo se anuncia como sesión perdida, con su motivo", async () => {
    const transporte = transporteFalso();
    const cliente = clienteCon(transporte);
    const oidos = oir(cliente);

    transporte.respuestas.push(foto({ version: 1, vinculado: true, plataforma: "CONNECTED" }));
    transporte.respuestas.push(foto({
      version: 2, vinculado: false, plataforma: "DESCONECTADO", motivo: "el teléfono retiró este dispositivo",
    }));
    await cliente.unaVuelta();
    await cliente.unaVuelta();

    assert.deepEqual(oidos.find(([e]) => e === "disconnected"), ["disconnected", "el teléfono retiró este dispositivo"]);
  });

  it("un bloqueo viaja con su nombre crudo, su caducidad y su motivo", async () => {
    const transporte = transporteFalso();
    const cliente = clienteCon(transporte);
    const oidos = oir(cliente);

    transporte.respuestas.push(foto({
      version: 1, vinculado: true, plataforma: "BANEO_TEMPORAL", caduca: "2026-11-27T00:00:00Z", motivo: "demasiados mensajes",
    }));
    await cliente.unaVuelta();

    assert.deepEqual(oidos.find(([e]) => e === "change_state"), [
      "change_state", "BANEO_TEMPORAL", { caduca: "2026-11-27T00:00:00Z", motivo: "demasiados mensajes" },
    ]);
  });
});

describe("ClienteDeWhatsmeow · los mensajes", () => {
  it("un mensaje llega al canal con la forma de siempre, y se confirma DESPUÉS de tratarlo", async () => {
    const transporte = transporteFalso();
    const cliente = clienteCon(transporte);
    let tratado = false;
    cliente.on("message", async (mensaje) => {
      await new Promise((listo) => setImmediate(listo));
      tratado = mensaje;
    });

    transporte.respuestas.push(foto({ version: 1 }, [{ id: 41, de: "593987651234@s.whatsapp.net", telefono: "593987651234", texto: LLAVE }]));
    transporte.respuestas.push(foto({ version: 1 }));
    await cliente.unaVuelta();

    assert.deepEqual(tratado, { from: "593987651234@c.us", fromMe: false, body: LLAVE });
    await cliente.unaVuelta();
    assert.match(transporte.pedidos[1].ruta, /confirmado=41/, "la siguiente pregunta confirma el que ya se trató");
    assert.match(transporte.pedidos[0].ruta, /confirmado=0/, "y la primera no confirmaba nada");
  });

  // Si el canal revienta a medias, el mensaje NO se confirma: el transporte lo vuelve a dar.
  it("si el canal falla al tratar un mensaje, no se confirma", async () => {
    const transporte = transporteFalso();
    const cliente = clienteCon(transporte);
    cliente.on("message", async () => { throw new Error("se cayó a medias"); });

    transporte.respuestas.push(foto({ version: 1 }, [{ id: 41, de: "1@lid", texto: LLAVE }]));
    await assert.rejects(cliente.unaVuelta());
    assert.equal(cliente.confirmado, 0);
  });

  it("el teléfono de un @lid es el que vino en su mensaje, y sólo ése", async () => {
    const transporte = transporteFalso();
    const cliente = clienteCon(transporte);
    cliente.on("message", () => {});

    transporte.respuestas.push(foto({ version: 1 }, [
      { id: 1, de: "111@lid", telefono: "593987651234", texto: LLAVE },
      { id: 2, de: "222@lid", texto: LLAVE },
    ]));
    await cliente.unaVuelta();

    assert.deepEqual(await cliente.getContactLidAndPhone(["111@lid"]), [{ lid: "111@lid", pn: "593987651234@c.us" }]);
    // ⚠️ Sin teléfono en el sobre no hay par. No se pregunta a nadie más ni se deduce del identificador.
    assert.deepEqual(await cliente.getContactLidAndPhone(["222@lid"]), [{ lid: "222@lid", pn: undefined }]);
    assert.deepEqual(await cliente.getContactLidAndPhone(["333@lid"]), [{ lid: "333@lid", pn: undefined }]);
    assert.equal(transporte.pedidos.length, 1, "resolver no gasta una consulta");
  });

  it("contesta en la conversación tal como la nombra el transporte", async () => {
    const transporte = transporteFalso();
    const cliente = clienteCon(transporte);

    transporte.respuestas.push({ cuerpo: { enviado: true } });
    transporte.respuestas.push({ cuerpo: { enviado: true } });
    await cliente.sendMessage("593987651234@c.us", "hola");
    await cliente.sendMessage("111@lid", "hola");

    assert.deepEqual(transporte.pedidos.map((p) => [p.metodo, p.ruta, p.cuerpo.a]), [
      ["POST", "/mensajes", "593987651234@s.whatsapp.net"],
      ["POST", "/mensajes", "111@lid"],
    ]);
    assert.equal(transporte.pedidos[0].clave, "la-clave");
  });

  it("si el transporte no envía, el canal se entera", async () => {
    const transporte = transporteFalso();
    const cliente = clienteCon(transporte);
    transporte.respuestas.push({ status: 502 });
    await assert.rejects(cliente.sendMessage("111@lid", "hola"), /502/);
  });
});

describe("ClienteDeWhatsmeow · cuando el transporte no contesta", () => {
  it("al segundo fallo seguido el canal lo sabe, y al volver se recupera solo", async () => {
    const transporte = transporteFalso();
    const cliente = clienteCon(transporte);
    const oidos = oir(cliente);

    transporte.respuestas.push(foto({ version: 5, vinculado: true, plataforma: "CONNECTED" }));
    transporte.respuestas.push(new Error("ECONNREFUSED"));
    transporte.respuestas.push(new Error("ECONNREFUSED"));
    // La misma versión de antes: el transporte volvió sin haber cambiado nada.
    transporte.respuestas.push(foto({ version: 5, vinculado: true, plataforma: "CONNECTED" }));

    let vueltas = 0;
    cliente.pausa = async () => { vueltas += 1; };
    const original = cliente.unaVuelta.bind(cliente);
    cliente.unaVuelta = async () => {
      if (transporte.respuestas.length === 0) { cliente.detenido = true; return; }
      return original();
    };
    await cliente.sondear();

    const eventos = oidos.map(([e, ...resto]) => (e === "change_state" ? `${e}:${resto[0]}` : e));
    assert.deepEqual(eventos, [
      "authenticated", "ready", "change_state:CONNECTED",
      `change_state:${TRANSPORTE_CAIDO}`, "disconnected",
      "authenticated", "ready", "change_state:CONNECTED",
    ]);
    assert.equal(vueltas, 2, "entre reintentos se espera");
  });

  it("un solo fallo no se anuncia: el transporte tarda un par de segundos en reiniciar", async () => {
    const transporte = transporteFalso();
    const cliente = clienteCon(transporte);
    const oidos = oir(cliente);

    transporte.respuestas.push(foto({ version: 5, vinculado: true, plataforma: "CONNECTED" }));
    transporte.respuestas.push(new Error("ECONNREFUSED"));
    transporte.respuestas.push(foto({ version: 5, vinculado: true, plataforma: "CONNECTED" }));
    const original = cliente.unaVuelta.bind(cliente);
    cliente.unaVuelta = async () => {
      if (transporte.respuestas.length === 0) { cliente.detenido = true; return; }
      return original();
    };
    await cliente.sondear();

    assert.equal(oidos.some(([e]) => e === "disconnected"), false);
  });

  it("un 404 se explica: es la clave, no que el servicio no exista", async () => {
    const transporte = transporteFalso();
    const cliente = clienteCon(transporte);
    transporte.respuestas.push({ status: 404 });
    await assert.rejects(cliente.unaVuelta(), /WHATSAPP_TRANSPORTE_CLAVE/);
  });
});

describe("ClienteDeWhatsmeow · lo que la barrida necesita", () => {
  it("las conversaciones llegan con la forma de siempre, más el teléfono probado", async () => {
    const transporte = transporteFalso();
    const cliente = clienteCon(transporte);
    transporte.respuestas.push({
      cuerpo: {
        conversaciones: [
          { chat: "593987651234@s.whatsapp.net", telefono: "593987651234", ultimoEn: 1_800_000_000 },
          { chat: "111@lid", ultimoEn: 1_800_000_100 },
        ],
      },
    });

    const chats = await cliente.getChats();
    assert.deepEqual(chats.map((c) => [c.id._serialized, c.telefono, c.timestamp, c.isGroup]), [
      ["593987651234@c.us", "593987651234", 1_800_000_000, false],
      ["111@lid", null, 1_800_000_100, false],
    ]);
  });

  it("borrar una conversación se le pide al transporte, por su nombre", async () => {
    const transporte = transporteFalso();
    const cliente = clienteCon(transporte);
    transporte.respuestas.push({ cuerpo: { conversaciones: [{ chat: "111@lid", ultimoEn: 1 }] } });
    const [chat] = await cliente.getChats();

    transporte.respuestas.push({ cuerpo: { borrada: true } });
    await chat.delete();
    assert.deepEqual([transporte.pedidos[1].metodo, transporte.pedidos[1].ruta], ["DELETE", "/conversaciones?chat=111%40lid"]);

    transporte.respuestas.push({ status: 502 });
    await assert.rejects(chat.delete(), /502/, "si WhatsApp no la borra, la barrida tiene que saberlo");
  });
});

// La prueba de que la costura aguanta: el canal de siempre, sin tocar, con el cliente nuevo debajo.
describe("ClienteDeWhatsmeow · con CanalWhatsApp encima", () => {
  it("un mensaje con @lid y teléfono en el sobre se verifica y se contesta en su conversación", async () => {
    const transporte = transporteFalso();
    const cliente = clienteCon(transporte);
    const canal = new CanalWhatsApp({ cliente });
    const vistos = [];
    canal.alRecibir(async (m) => { vistos.push(m); return { verificado: true }; });
    cliente.initialize = async () => {};
    await canal.iniciar();

    transporte.respuestas.push(foto({ version: 1, vinculado: true, plataforma: "CONNECTED" }, [
      { id: 9, de: "111222333444555@lid", telefono: "593987651234", texto: LLAVE },
    ]));
    transporte.respuestas.push({ cuerpo: { enviado: true } });
    const log = console.log;
    console.log = () => {};
    await cliente.unaVuelta();
    console.log = log;

    assert.equal(vistos.length, 1);
    assert.equal(vistos[0].numeroProbado, "593987651234");
    assert.deepEqual(transporte.pedidos[1].cuerpo, {
      a: "111222333444555@lid",
      texto: "✅ Listo. Tu teléfono queda verificado en Deasy.",
    });
    assert.equal((await canal.estado()).salud, "sano");
    assert.equal(cliente.confirmado, 9);
  });

  it("un @lid SIN teléfono en el sobre no verifica nada, y se le dice a la persona", async () => {
    const transporte = transporteFalso();
    const cliente = clienteCon(transporte);
    const canal = new CanalWhatsApp({ cliente });
    const vistos = [];
    canal.alRecibir(async (m) => { vistos.push(m); return { verificado: true }; });
    cliente.initialize = async () => {};
    await canal.iniciar();

    transporte.respuestas.push(foto({ version: 1, vinculado: true, plataforma: "CONNECTED" }, [
      { id: 9, de: "111222333444555@lid", texto: LLAVE },
    ]));
    transporte.respuestas.push({ cuerpo: { enviado: true } });
    const silencio = { log: console.log, warn: console.warn };
    console.log = () => {};
    console.warn = () => {};
    await cliente.unaVuelta();
    Object.assign(console, silencio);

    assert.deepEqual(vistos, [], "no puede afirmar un número que nadie probó");
    assert.match(transporte.pedidos[1].cuerpo.texto, /desde qué número/);
  });
});
