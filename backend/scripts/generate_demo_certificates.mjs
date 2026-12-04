// Emite certificados PKCS#12 autofirmados para probar la firma. El bootstrap ya los emite cuando
// `/setup` usa los datos de ejemplo; este script queda para reemitir a mano. La logica vive en
// `dominios/identidad/services/certificadosDePrueba.js`.
//
//   node scripts/generate_demo_certificates.mjs                       # solo a quien no tenga ninguno
//   node scripts/generate_demo_certificates.mjs --force               # reemite a todo el mundo
//   node scripts/generate_demo_certificates.mjs --person 1122334459   # una persona (cedula o id)
//
// POR QUE EXISTE --force. `reset.mjs storage` vacia el bucket `deasy-certificates` pero NO borra las
// filas de `person_certificates`. Sin --force esas personas cuentan como atendidas y se quedan con un
// certificado que la UI oculta porque su objeto ya no esta en el almacen.
import { closePostgresPool, getPostgresPool } from "../config/postgres.js";
import { CONTRASENA_DE_PRUEBA, emitirCertificadosDePrueba } from "../dominios/identidad/index.js";

const parseArgs = () => {
  const argv = process.argv.slice(2);
  const reemitir = argv.includes("--force");
  const index = argv.indexOf("--person");
  const persona = index >= 0 ? argv[index + 1] : null;
  if (index >= 0 && !persona) {
    throw new Error("Falta el valor de --person (cédula o id).");
  }
  return { reemitir, persona };
};

const nombre = (p) => `${p.first_name || ""} ${p.last_name || ""}`.trim();

const main = async () => {
  if (!getPostgresPool()) {
    throw new Error("La conexión PostgreSQL no está configurada. Ejecuta este script en un entorno con variables backend cargadas.");
  }
  const options = parseArgs();
  const { personas, fallidos } = await emitirCertificadosDePrueba({
    ...options,
    alEmitir: (p, c) =>
      console.log(`OK person_id=${p.id} cedula=${p.cedula} nombre="${nombre(p)}" certificate_id=${c.id} object=${c.object_name}`),
    alFallar: (p, mensaje) => console.error(`FALLO person_id=${p.id} cedula=${p.cedula}: ${mensaje}`)
  });

  if (!personas.length) {
    console.log(
      options.persona
        ? `Nada que emitir para '${options.persona}': no existe, o ya tiene certificado (usa --force para reemitir).`
        : "No hay personas sin certificados. No se generó nada. Usa --force para reemitir."
    );
  }

  console.log(`Contraseña de los certificados de prueba: ${CONTRASENA_DE_PRUEBA}`);
  if (fallidos.length) {
    console.error(`❌ ${fallidos.length} de ${personas.length} fallaron.`);
    process.exitCode = 1;
  }
};

main()
  .catch((error) => {
    console.error("Error generando certificados de prueba:", error?.message || error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closePostgresPool().catch(() => {});
  });
