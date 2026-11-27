import { describe, expect, it } from "vitest";

import { TONOS } from "@/shared/utils/estadoTono";

import { dentroDe, desdeHace, explicacionDe, tonoDe } from "./semaforo.js";

describe("tonoDe · la regla que sostiene la pantalla", () => {
  it("NUNCA pinta verde con `evidencia: afirmacion`, aunque la salud diga «sano»", () => {
    // Es EXACTAMENTE lo que decía el canal muerto del 2026-08-31: la bandera interna sólo
    // significaba «arranqué y nadie me paró». Un verde aquí daría por sano un canal muerto, y con la
    // autoridad de un semáforo.
    expect(tonoDe({ salud: "sano", evidencia: "afirmacion" })).toBe(TONOS.WARNING);
  });

  it("verde sólo con una prueba detrás", () => {
    expect(tonoDe({ salud: "sano", evidencia: "sondeo" })).toBe(TONOS.SUCCESS);
    expect(tonoDe({ salud: "sano", evidencia: "plataforma" })).toBe(TONOS.SUCCESS);
  });

  it("bloqueado y caído son rojos: los dos piden que alguien actúe", () => {
    expect(tonoDe({ salud: "bloqueado", evidencia: "plataforma" })).toBe(TONOS.DANGER);
    expect(tonoDe({ salud: "caido", evidencia: "afirmacion" })).toBe(TONOS.DANGER);
  });

  it("«sin vincular» es ámbar, no rojo: es una tarea pendiente, no una avería", () => {
    expect(tonoDe({ salud: "sin_vincular" })).toBe(TONOS.WARNING);
  });

  it("sin canal, gris — no se inventa un color", () => {
    expect(tonoDe(null)).toBe(TONOS.NEUTRAL);
    expect(tonoDe({ salud: "desconocido" })).toBe(TONOS.NEUTRAL);
  });
});

describe("explicacionDe · lo que se dice, que a veces importa más que el color", () => {
  it("un bloqueo AVISA de que no se arregla reiniciando", () => {
    const texto = explicacionDe({ salud: "bloqueado", estadoPlataforma: "TOS_BLOCK" });
    expect(texto).toMatch(/TOS_BLOCK/);
    expect(texto).toMatch(/NO se arregla reiniciando/);
  });

  it("con sólo la afirmación, se dice LITERALMENTE que no está confirmado", () => {
    // Callarlo es lo que convierte una suposición en un hecho a ojos de quien mira.
    expect(explicacionDe({ salud: "sano", evidencia: "afirmacion" }))
      .toMatch(/no se ha podido confirmar/i);
  });

  it("de WhatsApp NO se promete que reciba, ni con la plataforma confirmada", () => {
    // La sesión puede estar CONNECTED y aun así no entregar un mensaje: pasó el 2026-09-01 con @lid.
    const texto = explicacionDe({ nombre: "whatsapp", salud: "sano", evidencia: "plataforma" });
    expect(texto).toMatch(/no se puede comprobar/i);
    expect(texto).not.toMatch(/funciona correctamente/i);
  });

  it("de Telegram SÍ se puede afirmar la recepción: el sondeo ES la recepción", () => {
    expect(explicacionDe({ nombre: "telegram", salud: "sano", evidencia: "sondeo" }))
      .toMatch(/si llega un mensaje, se recibe/i);
  });
});

describe("desdeHace", () => {
  const ahora = new Date("2026-09-02T12:00:00.000Z").getTime();

  it("sin dato devuelve null, y eso también es información", () => {
    expect(desdeHace(null, ahora)).toBeNull();
  });

  it("distingue un minuto de trece horas, que es para lo que existe", () => {
    expect(desdeHace("2026-09-02T11:59:00.000Z", ahora)).toBe("hace 1 min");
    expect(desdeHace("2026-09-01T23:00:00.000Z", ahora)).toBe("hace 13 h");
  });

  it("y días cuando pasa de dos", () => {
    expect(desdeHace("2026-08-30T12:00:00.000Z", ahora)).toBe("hace 3 días");
  });
});

// Los estados que da el transporte de WhatsApp desde que es whatsmeow (2026-11-26). Antes eran los
// `WAState` de whatsapp-web.js y la pantalla sólo podía repetir su nombre.
describe("explicacionDe · los bloqueos de WhatsApp, cada uno con lo que hay que hacer", () => {
  const AHORA = new Date("2026-11-26T12:00:00Z").getTime();

  it("el baneo temporal dice cuándo se levanta", () => {
    const texto = explicacionDe(
      { salud: "bloqueado", estadoPlataforma: "BANEO_TEMPORAL", bloqueoCaduca: "2026-11-26T18:00:00Z" },
      AHORA,
    );
    expect(texto).toMatch(/bloqueó la cuenta temporalmente; se levanta en 6 h/);
    expect(texto).toMatch(/NO se arregla reiniciando/);
  });

  it("y sin caducidad no se inventa una", () => {
    const texto = explicacionDe({ salud: "bloqueado", estadoPlataforma: "BANEO_TEMPORAL" }, AHORA);
    expect(texto).toMatch(/bloqueó la cuenta temporalmente\./);
    expect(texto).not.toMatch(/se levanta/);
  });

  it("vencido el plazo, AHORA SÍ hay que reiniciar — y se dice", () => {
    // El transporte no vuelve a conectar por su cuenta después de un baneo.
    const texto = explicacionDe(
      { salud: "bloqueado", estadoPlataforma: "BANEO_TEMPORAL", bloqueoCaduca: "2026-11-26T11:00:00Z" },
      AHORA,
    );
    expect(texto).toMatch(/el plazo ya venció/);
    expect(texto).not.toMatch(/NO se arregla reiniciando/);
  });

  it("la sesión tomada dice que sobra un proceso", () => {
    const texto = explicacionDe({ salud: "bloqueado", estadoPlataforma: "SESION_TOMADA" });
    expect(texto).toMatch(/Otro proceso abrió esta misma sesión/);
    expect(texto).toMatch(/NO se arregla reiniciando/);
  });

  it("el cliente anticuado dice que hay que actualizar", () => {
    const texto = explicacionDe({ salud: "bloqueado", estadoPlataforma: "CLIENTE_ANTICUADO" });
    expect(texto).toMatch(/hay que actualizarlo/);
    expect(texto).toMatch(/NO se arregla reiniciando/);
  });

  it("desvinculado desde el teléfono no es lo mismo que nunca vinculado", () => {
    expect(explicacionDe({ salud: "sin_vincular" })).toBe("Hay que escanear el código para vincular la sesión.");
    expect(explicacionDe({ salud: "sin_vincular", ultimoError: "el teléfono retiró este dispositivo" }))
      .toBe("Se perdió la sesión: el teléfono retiró este dispositivo. Hay que escanear el código para volver a vincularla.");
  });
});

describe("dentroDe", () => {
  const AHORA = new Date("2026-11-26T12:00:00Z").getTime();

  it("dice cuánto falta, redondeando hacia arriba", () => {
    expect(dentroDe("2026-11-26T12:20:00Z", AHORA)).toBe("en 20 min");
    expect(dentroDe("2026-11-26T13:30:00Z", AHORA)).toBe("en 2 h");
    expect(dentroDe("2026-11-30T12:00:00Z", AHORA)).toBe("en 4 días");
  });

  it("sin fecha, o con una que ya pasó, no dice nada", () => {
    expect(dentroDe(null, AHORA)).toBe(null);
    expect(dentroDe("2026-11-26T11:00:00Z", AHORA)).toBe(null);
  });
});
