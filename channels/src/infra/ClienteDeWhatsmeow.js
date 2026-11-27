/**
 * El cliente de WhatsApp. Habla con el servicio `whatsapp` —un proceso de Go con whatsmeow— por la
 * red interna, y es la ÚNICA pieza de `channels` que sabe que ese servicio existe.
 *
 * ── POR QUÉ HAY UN SERVICIO APARTE ──────────────────────────────────────────────────────────────
 *
 * Antes esto era `whatsapp-web.js`: un Chromium conduciendo WhatsApp Web dentro de este mismo
 * contenedor. whatsmeow habla el protocolo sin navegador, pero está escrito en Go y no cabe en un
 * proceso de Node. Por eso WhatsApp —y sólo WhatsApp— tiene su contenedor: un canal sale cuando su
 * transporte no cabe aquí. Telegram cabe, y se queda.
 *
 * ── LA FORMA QUE TIENE ──────────────────────────────────────────────────────────────────────────
 *
 * `CanalWhatsApp` recibe su cliente inyectado y espera de él lo que ofrecía el anterior: `on`,
 * `initialize`, `sendMessage`, `getContactLidAndPhone`, `getState`, `getChats`, `destroy`. Este
 * cliente ofrece exactamente eso, traduciendo. Así el canal y su política no cambiaron al cambiar
 * de transporte.
 *
 * ── SE PREGUNTA, NO SE ESPERA A QUE AVISEN ──────────────────────────────────────────────────────
 *
 * Este cliente le pregunta al transporte qué hay de nuevo y el transporte contesta cuando lo hay
 * o cuando se acaba la espera. Si deja de contestar, eso ES la noticia: el canal pasa a caído sin
 * depender de que un proceso muerto avise de que lo está.
 */

import { PLATAFORMA } from "../dominio/salud.js";

/** El transporte nombra las conversaciones con teléfono como WhatsApp; el canal, como siempre. */
const SERVIDOR_DEL_TRANSPORTE = "@s.whatsapp.net";
const SERVIDOR_DEL_CANAL = "@c.us";

const haciaElCanal = (id) =>
  String(id ?? "").endsWith(SERVIDOR_DEL_TRANSPORTE)
    ? String(id).slice(0, -SERVIDOR_DEL_TRANSPORTE.length) + SERVIDOR_DEL_CANAL
    : String(id ?? "");

const haciaElTransporte = (id) =>
  String(id ?? "").endsWith(SERVIDOR_DEL_CANAL)
    ? String(id).slice(0, -SERVIDOR_DEL_CANAL.length) + SERVIDOR_DEL_TRANSPORTE
    : String(id ?? "");

/** Lo que el canal oye cuando el transporte deja de contestar. No es un estado de WhatsApp. */
export const TRANSPORTE_CAIDO = PLATAFORMA.TRANSPORTE_CAIDO;

const MAXIMO_DE_TELEFONOS = 1000;

export default class ClienteDeWhatsmeow {
  /**
   * @param {string} base    dónde escucha el transporte, en la red interna
   * @param {string} clave   la clave que comparten `channels` y el transporte
   * @param {Function} [pedir]   `fetch`, inyectado para probar sin red
   * @param {Function} [pausa]   cómo se espera entre reintentos
   */
  constructor({
    base,
    clave,
    pedir = globalThis.fetch,
    pausa = (ms) => new Promise((listo) => setTimeout(listo, ms)),
    esperaSegundos = 25,
  } = {}) {
    if (!base || !clave) throw new Error("ClienteDeWhatsmeow necesita la dirección y la clave del transporte.");
    this.base = String(base).replace(/\/+$/, "");
    this.clave = clave;
    this.pedir = pedir;
    this.pausa = pausa;
    this.esperaSegundos = esperaSegundos;

    this.oyentes = new Map();
    this.detenido = false;
    this.corte = null;
    // Hasta dónde ha TRATADO el canal. Se manda en cada pregunta: lo anterior, el transporte lo suelta.
    this.confirmado = 0;
    this.visto = { version: 0 };
    this.fallosSeguidos = 0;
    // El teléfono que el transporte probó para cada `@lid`, tal como vino con su mensaje.
    this.telefonos = new Map();
  }

  on(evento, oyente) {
    this.oyentes.set(evento, oyente);
    return this;
  }

  /** Avisa al canal y ESPERA a que termine: un mensaje no se confirma hasta que el canal lo trató. */
  async avisar(evento, ...args) {
    await this.oyentes.get(evento)?.(...args);
  }

  // ── lo que el canal le pide ───────────────────────────────────────────────────────────────────

  /**
   * Arranca el sondeo. No espera a que el transporte conteste: si está arrancando, o caído, el canal
   * tiene que poder decirlo en vez de quedarse colgado aquí.
   */
  async initialize() {
    this.detenido = false;
    this.bucle = this.sondear();
  }

  async destroy() {
    this.detenido = true;
    this.corte?.abort();
    await this.bucle?.catch(() => {});
  }

  async sendMessage(a, texto) {
    const respuesta = await this.llamar("/mensajes", {
      method: "POST",
      body: JSON.stringify({ a: haciaElTransporte(a), texto }),
    });
    if (!respuesta.ok) throw new Error(`El transporte respondió ${respuesta.status} al enviar.`);
    return true;
  }

  /**
   * A qué teléfono corresponde un `@lid`.
   *
   * ⚠️ **Sólo se contesta con lo que vino en el sobre del mensaje.** El transporte entrega el
   * teléfono junto a cada mensaje cuando WhatsApp lo puso; aquí se recuerda y se devuelve. Si no
   * vino, no hay par que dar, y el canal rechaza: no se le pregunta a nadie más ni se deduce nada.
   */
  async getContactLidAndPhone(ids) {
    return (ids ?? []).map((lid) => {
      const telefono = this.telefonos.get(lid);
      return { lid, pn: telefono ? `${telefono}${SERVIDOR_DEL_CANAL}` : undefined };
    });
  }

  /** La comprobación activa: se le pregunta AHORA al transporte cómo está la sesión. */
  async getState() {
    const respuesta = await this.llamar("/estado");
    if (!respuesta.ok) throw new Error(`El transporte respondió ${respuesta.status} al preguntar el estado.`);
    const estado = await respuesta.json();
    return String(estado?.plataforma ?? "");
  }

  /**
   * Las conversaciones que el transporte tiene apuntadas, con lo que la barrida necesita.
   *
   * No es la lista de chats de WhatsApp —whatsmeow no la da—: es el registro que el transporte lleva
   * de quién le ha escrito, y por eso trae el teléfono cuando WhatsApp lo probó.
   */
  async getChats() {
    const respuesta = await this.llamar("/conversaciones");
    if (!respuesta.ok) throw new Error(`El transporte respondió ${respuesta.status} al listar conversaciones.`);
    const cuerpo = await respuesta.json();
    return (cuerpo?.conversaciones ?? []).map((una) => ({
      isGroup: false,
      id: { _serialized: haciaElCanal(una.chat) },
      timestamp: una.ultimoEn,
      telefono: una.telefono || null,
      delete: async () => {
        const borrado = await this.llamar(`/conversaciones?chat=${encodeURIComponent(una.chat)}`, { method: "DELETE" });
        if (!borrado.ok) throw new Error(`El transporte respondió ${borrado.status} al borrar.`);
      },
    }));
  }

  // ── el sondeo ─────────────────────────────────────────────────────────────────────────────────

  async llamar(ruta, opciones = {}, segundos = 15) {
    return this.pedir(`${this.base}${ruta}`, {
      ...opciones,
      headers: { "content-type": "application/json", "x-clave-servicio": this.clave },
      signal: opciones.signal ?? AbortSignal.timeout(segundos * 1000),
    });
  }

  async sondear() {
    while (!this.detenido) {
      try {
        await this.unaVuelta();
        this.fallosSeguidos = 0;
      } catch (error) {
        if (this.detenido) return;
        this.fallosSeguidos += 1;
        // ⚠️ AL SEGUNDO FALLO SEGUIDO, NO AL PRIMERO. El transporte tarda un par de segundos en
        // reiniciar, y un rojo por cada reinicio gasta la confianza igual que un verde falso.
        if (this.fallosSeguidos === 2) await this.darPorCaido(error);
        await this.pausa(Math.min(30_000, 1000 * 2 ** Math.min(this.fallosSeguidos, 5)));
      }
    }
  }

  /** Una pregunta al transporte, y lo que se hace con su respuesta. Es la unidad que se prueba. */
  async unaVuelta() {
    this.corte = new AbortController();
    const limite = setTimeout(() => this.corte.abort(), (this.esperaSegundos + 10) * 1000);
    limite.unref?.();
    let cuerpo;
    try {
      const respuesta = await this.llamar(
        `/eventos?confirmado=${this.confirmado}&version=${this.visto.version}&espera=${this.esperaSegundos}`,
        { signal: this.corte.signal }
      );
      // Un 404 aquí es la clave equivocada: el transporte niega existir a quien no la trae.
      if (respuesta.status === 404) {
        throw new Error("El transporte devolvió 404: casi seguro que WHATSAPP_TRANSPORTE_CLAVE no coincide.");
      }
      if (!respuesta.ok) throw new Error(`El transporte respondió ${respuesta.status}.`);
      cuerpo = await respuesta.json();
    } finally {
      clearTimeout(limite);
    }

    await this.aplicarEstado(cuerpo?.estado ?? {});
    for (const mensaje of cuerpo?.mensajes ?? []) {
      await this.entregar(mensaje);
      this.confirmado = mensaje.id;
    }
  }

  async entregar(mensaje) {
    const de = haciaElCanal(mensaje.de);
    if (mensaje.telefono) this.recordarTelefono(de, String(mensaje.telefono));
    await this.avisar("message", { from: de, fromMe: false, body: mensaje.texto ?? "" });
  }

  recordarTelefono(lid, telefono) {
    this.telefonos.delete(lid);
    this.telefonos.set(lid, telefono);
    if (this.telefonos.size > MAXIMO_DE_TELEFONOS) {
      this.telefonos.delete(this.telefonos.keys().next().value);
    }
  }

  /**
   * Traduce la foto del transporte a los avisos que el canal entiende, y sólo avisa de lo que CAMBIÓ.
   */
  async aplicarEstado(estado) {
    const antes = this.visto;
    this.visto = {
      version: estado.version ?? 0,
      qr: estado.qr ?? "",
      vinculado: Boolean(estado.vinculado),
      plataforma: String(estado.plataforma ?? ""),
    };
    if (antes.version === this.visto.version && antes.plataforma !== undefined) return;

    if (antes.vinculado && !this.visto.vinculado) {
      await this.avisar("disconnected", estado.motivo || "el teléfono retiró este dispositivo");
    }
    if (this.visto.qr && this.visto.qr !== antes.qr) await this.avisar("qr", this.visto.qr);
    if (this.visto.vinculado && !antes.vinculado) await this.avisar("authenticated");

    if (this.visto.plataforma !== antes.plataforma) {
      if (this.visto.plataforma === PLATAFORMA.CONECTADA) await this.avisar("ready");
      await this.avisar("change_state", this.visto.plataforma, {
        caduca: estado.caduca ?? null,
        motivo: estado.motivo ?? null,
      });
    }
  }

  async darPorCaido(error) {
    // Se olvida lo visto: cuando el transporte vuelva, su foto se aplica entera, como la primera vez.
    this.visto = { version: 0 };
    await this.avisar("change_state", TRANSPORTE_CAIDO, { caduca: null, motivo: error.message });
    await this.avisar("disconnected", `el transporte de WhatsApp no contesta (${error.message})`);
  }
}
