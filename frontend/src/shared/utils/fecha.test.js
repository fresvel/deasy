// La zona se fija ANTES de crear ninguna fecha: Node relee TZ al asignarla. Es la de la institucion
// (America/Guayaquil, UTC-5 sin horario de verano), y la que hace que estos textos sean estables.
process.env.TZ = "America/Guayaquil";

import { describe, expect, test } from "vitest";
import { FORMATOS_FECHA, esFechaCentinela, formatearDiaDeCalendario, formatearFecha, isoHastaElMinuto } from "./fecha.js";

// Intl separa la hora de «p. m.» con un espacio fino de no separacion; se compara con espacios normales.
const plano = (texto) => texto.replace(/\s+/gu, " ");

// 03:05 UTC del 15 de marzo = 22:05 del 14 en Guayaquil.
const INSTANTE = "2026-03-15T03:05:00Z";

describe("formatearFecha · un texto por formato, en America/Guayaquil", () => {
  test.each([
    ["diaMesAnio", "14 mar 2026"],
    ["diaMesAnioDosCifras", "14 mar 2026"],
    ["diaMesAnioHora", "14 mar 2026, 10:05 p. m."],
    ["estiloMedio", "14 mar 2026, 10:05 p. m."],
    ["diaMesHora", "14-mar, 10:05 p. m."],
    ["numerica", "14/03/2026"],
    ["completa", "14/3/2026, 10:05:00 p. m."],
  ])("%s", (formato, esperado) => {
    expect(plano(formatearFecha(INSTANTE, formato))).toBe(esperado);
  });

  test("el dia en dos cifras es lo que separa diaMesAnioDosCifras de diaMesAnio", () => {
    expect(formatearFecha("2026-03-04T15:00:00Z", "diaMesAnio")).toBe("4 mar 2026");
    expect(formatearFecha("2026-03-04T15:00:00Z", "diaMesAnioDosCifras")).toBe("04 mar 2026");
  });

  test("acepta un Date y una marca de tiempo", () => {
    expect(formatearFecha(new Date(INSTANTE), "numerica")).toBe("14/03/2026");
    expect(formatearFecha(Date.parse(INSTANTE), "numerica")).toBe("14/03/2026");
  });

  test("todos los formatos declarados estan probados arriba", () => {
    expect(Object.keys(FORMATOS_FECHA)).toHaveLength(7);
  });
});

describe("formatearFecha · sin valor o con un valor que no es fecha", () => {
  test("vacio: «—» por defecto, o el texto de la pantalla", () => {
    expect(formatearFecha(null, "numerica")).toBe("—");
    expect(formatearFecha("", "numerica", { vacio: "Sin fecha" })).toBe("Sin fecha");
  });
  test("invalido: el valor tal cual, o el texto de la pantalla", () => {
    expect(formatearFecha("mañana", "diaMesAnio")).toBe("mañana");
    expect(formatearFecha("mañana", "diaMesAnio", { invalido: "" })).toBe("");
  });
  test("un formato que no existe es un error de programacion, no un texto", () => {
    expect(() => formatearFecha(INSTANTE, "corta")).toThrow(/desconocido/);
  });
});

describe("formatearDiaDeCalendario", () => {
  test("lee el dia a medianoche local: la hora UTC no lo corre al dia anterior", () => {
    expect(formatearDiaDeCalendario(INSTANTE)).toBe("15 mar 2026");
    expect(formatearDiaDeCalendario("2026-03-15")).toBe("15 mar 2026");
  });
  test("vacio da «—»; lo que no es fecha, sus diez primeros caracteres", () => {
    expect(formatearDiaDeCalendario(null)).toBe("—");
    expect(formatearDiaDeCalendario("no-es-fecha")).toBe("no-es-fech");
  });
});

describe("isoHastaElMinuto", () => {
  test("recorta al minuto y cambia la T por un espacio, sin tocar la zona", () => {
    expect(isoHastaElMinuto(INSTANTE)).toBe("2026-03-15 03:05");
  });
  test("vacio da cadena vacia", () => {
    expect(isoHastaElMinuto(null)).toBe("");
  });
});

describe("esFechaCentinela · los extremos del periodo Permanente (F25.P9.T27)", () => {
  test("reconoce 1900-01-01 y 9999-12-31, con o sin hora", () => {
    expect(esFechaCentinela("9999-12-31")).toBe(true);
    expect(esFechaCentinela("1900-01-01T05:00:00.000Z")).toBe(true);
    expect(esFechaCentinela("2026-12-31")).toBe(false);
    expect(esFechaCentinela(null)).toBe(false);
  });
});
