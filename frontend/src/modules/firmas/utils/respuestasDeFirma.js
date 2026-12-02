/* CÓMO SE LEE LO QUE CONTESTAN LA FIRMA Y EL LOTE. Vivían dentro de `FirmarPdf.vue`; desde
 * 2026-12-02 las usan también el lote del multifirmador (`useLoteDeFirma`) y el modal del
 * certificado, que ya no pasan por `FirmarPdf`. */

export const cabecerasDeAutorizacion = () => {
  const token = localStorage.getItem("token");
  return token ? { Authorization: `Bearer ${token}` } : {};
};

export const mensajeDeError = (error, porDefecto) => {
  const candidatos = [
    error?.response?.data?.error,
    error?.response?.data?.details,
    error?.response?.data?.message,
    error?.details,
    error?.error,
    error?.message,
    typeof error === "string" ? error : ""
  ];
  const resuelto = candidatos.map((valor) => String(valor || "").trim()).find(Boolean);
  if (resuelto === "The signer's certificate could not be validated") {
    return 'No se pudo validar el certificado del firmante. Para este entorno de pruebas, habilita "Permitir certificados no validados".';
  }
  return resuelto || porDefecto;
};

/* ⚠️ Un cuerpo que NO es JSON no se devuelve como mensaje si es HTML. Lo que contesta el proxy ante
   un 413, un 502 o un 504 es su propia página, y colarla en `message` pinta
   «<html><head><title>413 Request Entity Too Large…» dentro del aviso de la pantalla. Un texto plano
   sigue valiendo: eso lo manda un servicio, no un proxy. */
export const leerRespuesta = async (respuesta) => {
  const texto = await respuesta.text().catch(() => "");
  if (!texto) return {};
  try {
    return JSON.parse(texto);
  } catch {
    if (/^\s*</.test(texto)) return {};
    return { message: texto };
  }
};

// El peso de un lote, en la unidad en la que se puede decir en voz alta.
export const pesoLegible = (bytes) => {
  const mib = Number(bytes || 0) / (1024 * 1024);
  return `${mib.toFixed(1).replace(".", ",")} MB`;
};

/* POR QUÉ ESTO EXISTE: el fallo que más cuesta no es el que falla, es el que falla sin decir de qué.
   Un lote rechazado por tamaño lo rechaza el PROXY, que no habla el contrato de errores de la API
   —`{ message, code }`— sino HTML. Sin este traductor, la pantalla contaba un problema de JSON y la
   persona buscaba el fallo en la firma. */
export const fallaAlIniciarLote = (respuesta, datos, bytesDelLote) => {
  const delServidor = String(datos?.error || datos?.message || "").trim();
  if (delServidor) return delServidor;
  if (respuesta.status === 413) {
    return `El lote pesa ${pesoLegible(bytesDelLote)} y el servidor rechazó la petición por tamaño (HTTP 413). `
      + "Divide el lote en tandas más pequeñas, o pide que se suba el límite de subida del proxy.";
  }
  return `Error del servidor (${respuesta.status}).`;
};
