// UN PDF DE EJEMPLO, de una página y con texto de verdad, para la actividad de ejemplo del bootstrap
// (`actividadDeEjemplo.js`): lo que las personas de ejemplo «suben» como su entregable.
//
// Se genera y no se versiona porque lleva los MARCADORES DE FIRMA de quienes firman (`!-<token>-!`),
// y el token de una persona del organigrama de ejemplo lo pone el catálogo al crearla: un PDF fijo
// en el repositorio se quedaría con los de otra instalación. El firmador busca el marcador como
// TEXTO en la página (`signer/find_marker.py`), así que va escrito con una fuente estándar
// (Helvetica, sin incrustar) y no dibujado.
//
// La tabla de referencias cruzadas se calcula con los desplazamientos reales: el firmador añade la
// firma como actualización incremental y necesita una `xref` correcta debajo.

const escaparTexto = (texto) => String(texto)
  // Latin-1 es lo que entiende WinAnsiEncoding para las tildes; lo demás se cambia por «?».
  .replace(/[^\x20-\xff]/g, "?")
  .replace(/\\/g, "\\\\")
  .replace(/\(/g, "\\(")
  .replace(/\)/g, "\\)");

/**
 * @param {object} opciones
 * @param {string} opciones.titulo   la primera línea, en grande
 * @param {string[]} opciones.lineas el cuerpo, una por renglón
 * @returns {Buffer}
 */
export const pdfDeEjemplo = ({ titulo, lineas = [] }) => {
  const renglones = [
    `BT /F1 16 Tf 56 780 Td (${escaparTexto(titulo)}) Tj ET`,
    ...lineas.map((linea, i) => `BT /F1 11 Tf 56 ${740 - i * 20} Td (${escaparTexto(linea)}) Tj ET`),
  ];
  const contenido = Buffer.from(renglones.join("\n"), "latin1");
  const objetos = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>",
    null, // el flujo del contenido, que lleva su longitud
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
  ];

  const partes = [Buffer.from("%PDF-1.4\n%\xe2\xe3\xcf\xd3\n", "latin1")];
  let largo = partes[0].length;
  const desplazamientos = [];
  objetos.forEach((objeto, i) => {
    desplazamientos.push(largo);
    const cuerpo = objeto === null
      ? Buffer.concat([
        Buffer.from(`${i + 1} 0 obj\n<< /Length ${contenido.length} >>\nstream\n`, "latin1"),
        contenido,
        Buffer.from("\nendstream\nendobj\n", "latin1"),
      ])
      : Buffer.from(`${i + 1} 0 obj\n${objeto}\nendobj\n`, "latin1");
    partes.push(cuerpo);
    largo += cuerpo.length;
  });

  const xref = [
    "xref",
    `0 ${objetos.length + 1}`,
    "0000000000 65535 f ",
    ...desplazamientos.map((d) => `${String(d).padStart(10, "0")} 00000 n `),
    "trailer",
    `<< /Size ${objetos.length + 1} /Root 1 0 R >>`,
    "startxref",
    String(largo),
    "%%EOF",
    "",
  ].join("\n");
  partes.push(Buffer.from(xref, "latin1"));
  return Buffer.concat(partes);
};
