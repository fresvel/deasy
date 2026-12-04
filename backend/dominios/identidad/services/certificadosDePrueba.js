// CERTIFICADOS DE PRUEBA: un PKCS#12 autofirmado por persona, para poder firmar en una instalacion
// de demostracion. La interfaz solo deja SUBIR un `.p12` ya hecho, nunca generarlo, asi que sin esto
// habria que fabricarlos a mano uno por uno.
//
// Lo usan dos sitios:
//   · el bootstrap, cuando `/setup` pide los datos de ejemplo (`preconfig.certificados_de_prueba`);
//   · `scripts/generate_demo_certificates.mjs` (`npm run seed:certs`), para reemitir a mano.
//
// Todos llevan la MISMA contrasena, la de las cuentas de ejemplo. No son certificados reales: los
// firma su propia clave y ningun validador externo los reconoce.
//
// Se generan con el binario `openssl`, que viene en la imagen del backend (Debian).
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

import UserCertificateRepository from "../datos/certificados.js";
import { ensureBucketExists, uploadFileToAlmacen } from "../../../services/storage/almacen_service.js";

const execFileAsync = promisify(execFile);

export const CONTRASENA_DE_PRUEBA = "Demo1234!";
const ETIQUETA = "Demo Autofirmado";
const DIAS_DE_VALIDEZ = 3650;

const bucketDeCertificados = () => process.env.ALMACEN_CERTIFICATES_BUCKET || "deasy-certificates";

const nombreDeFicheroSeguro = (value) =>
  String(value || "certificate.p12")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "_");

const escaparValorDn = (value) =>
  String(value || "")
    .replace(/[\\"/]/g, " ")
    .replace(/[,+<>;=]/g, " ");

export const sujetoDelCertificado = (persona) => {
  const nombre = `${persona.first_name || ""} ${persona.last_name || ""}`.trim() || `Persona ${persona.id}`;
  const correo = persona.email || `demo.${persona.cedula || persona.id}@domain.com`;
  return `/C=EC/O=DEASY/OU=DEASY DEMO/CN=${escaparValorDn(nombre)}/emailAddress=${escaparValorDn(correo)}/serialNumber=${escaparValorDn(persona.cedula || persona.id)}`;
};

const crearPkcs12 = async (persona, directorio) => {
  const clave = path.join(directorio, "private.key");
  const certificado = path.join(directorio, "certificate.crt");
  const p12 = path.join(directorio, "certificate.p12");
  await execFileAsync("openssl", [
    "req", "-x509", "-newkey", "rsa:2048", "-keyout", clave, "-out", certificado,
    "-days", String(DIAS_DE_VALIDEZ), "-nodes", "-subj", sujetoDelCertificado(persona)
  ]);
  await execFileAsync("openssl", [
    "pkcs12", "-export", "-out", p12, "-inkey", clave, "-in", certificado,
    "-passout", `pass:${CONTRASENA_DE_PRUEBA}`, "-name", `${ETIQUETA} ${persona.cedula || persona.id}`
  ]);
  return p12;
};

// Emite y registra el certificado de UNA persona. Si ya tenia alguno, deja de ser el
// predeterminado pero NO se borra: su objeto puede seguir citado por firmas ya hechas.
export const emitirCertificadoDePrueba = async (persona, { repositorio = new UserCertificateRepository() } = {}) => {
  const directorio = await fs.mkdtemp(path.join(os.tmpdir(), `deasy-cert-prueba-${persona.id}-`));
  try {
    const p12 = await crearPkcs12(persona, directorio);
    const bucket = bucketDeCertificados();
    const nombreOriginal = nombreDeFicheroSeguro(`demo_autofirmado_${persona.cedula || persona.id}.p12`);
    const objeto = `users/${persona.cedula}/certificates/${Date.now()}-${nombreOriginal}`;
    await ensureBucketExists(bucket);
    await uploadFileToAlmacen(bucket, objeto, p12, { "Content-Type": "application/x-pkcs12" });
    if (Number(persona.certificate_count) > 0) {
      await repositorio.clearDefaultForPerson(persona.id);
    }
    return repositorio.create({
      person_id: persona.id,
      label: ETIQUETA,
      original_filename: nombreOriginal,
      bucket,
      object_name: objeto,
      is_default: 1
    });
  } finally {
    await fs.rm(directorio, { recursive: true, force: true }).catch(() => {});
  }
};

// Emite a todas las personas que casen. Sin `reemitir`, solo a quien no tenga NINGUNO, asi que se
// puede repetir sin duplicar. Un fallo aislado (openssl, el almacen) no corta el lote: se anota.
//
// ⚠️ `reemitir` existe porque `reset.mjs storage` vacia el bucket pero NO borra las filas de
// `person_certificates`: sin el, esas personas cuentan como atendidas y se quedan con un
// certificado cuyo objeto ya no esta.
export const emitirCertificadosDePrueba = async ({
  reemitir = false,
  persona = null,
  repositorio = new UserCertificateRepository(),
  alEmitir = () => {},
  alFallar = () => {}
} = {}) => {
  const personas = await repositorio.listarParaCertificadoDePrueba({ todas: reemitir, persona });
  const emitidos = [];
  const fallidos = [];
  for (const p of personas) {
    try {
      const certificado = await emitirCertificadoDePrueba(p, { repositorio });
      emitidos.push({ persona: p, certificado });
      alEmitir(p, certificado);
    } catch (error) {
      const mensaje = error?.message || String(error);
      fallidos.push({ persona: p, mensaje });
      alFallar(p, mensaje);
    }
  }
  return { personas, emitidos, fallidos };
};
