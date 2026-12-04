// Artefactos de plantilla: la política de adjuntos, la lectura de formatos y si hay papel que bajar.
//
// Extraído de SqlAdminService.js. Funciones puras (sin BD ni this). El saneo LaTeX y el balance
// de bloques Jinja vivieron aquí hasta el 2026-12-03: se fueron con el editor de código de la
// plantilla, su único llamador (F25.P7.T12).
//
// AQUÍ VIVÍAN LAS MARCAS DE PROCEDENCIA del sync (`artifact_sync_fill:` /
// `artifact_sync_signature:`), su constructor, su parser y los dos predicados de `sync_mode`. Los
// borra el sub-paso 8 del §0.8 junto con `WorkflowSyncService`: eran la forma de reconocer los
// flujos que el sync proyectaba al vínculo y de detectar cuándo se habían quedado desfasados. Sin
// proyección no hay procedencia que marcar ni deriva que detectar.
//
// Y con la retirada del `meta.yaml` del paquete se va también `parseYamlDocument`, que solo servía
// para leerlo: su único llamador era `loadTemplateArtifactMetaDocument`. Con él sale la dependencia
// `js-yaml` del grafo de módulos del backend — era su última importación.

// --- Política de tipos de los adjuntos de plantilla (§0.4 S3) -----------------------------------
//
// QUÉ DECIDE, Y POR QUÉ LA EXTENSIÓN ES EL CONTROL. `_materializeDraftFormats`
// (`templateLifecycle.js`) construye el nombre del objeto del almacén con
// `path.extname(file.originalname)`, **sin comprobarlo**. Es decir: la extensión que escribe el
// cliente decide el nombre del fichero que acaba publicado. Medido antes de escribir esto
// (experimento desechable): un `payload.sh` enviado por el campo `pdf_file` da **200** y acaba en
// `System/draft_.../template/pdf/payload.sh`. Y `sendResourcesAsZip` (`utils/templateArchive.js`)
// le pone **modo 0755** al empaquetarlo, junto al `make.sh` que al admin se le pide ejecutar.
//
// Por eso el gate es la EXTENSIÓN y no el mimetype: el mimetype lo declara el cliente y no influye
// en dónde acaba el fichero, así que aceptar por mimetype dejaría el agujero abierto entero (basta
// mandar `payload.sh` con `Content-Type: application/pdf`). El mimetype se comprueba **además**,
// como cordura, con `application/octet-stream` tolerado porque es lo que mandan varios clientes
// para cualquier binario.
//
// Un campo desconocido se rechaza: la lista de campos es cerrada y la fija el router.
const DRAFT_ARTIFACT_FILE_POLICY = {
  pdf_file: {
    extensions: [".pdf"],
    mimetypes: ["application/pdf"],
    label: "PDF",
  },
  docx_file: {
    extensions: [".docx"],
    mimetypes: ["application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
    label: "Word (.docx)",
  },
  xlsx_file: {
    extensions: [".xlsx"],
    mimetypes: ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"],
    label: "Excel (.xlsx)",
  },
  pptx_file: {
    extensions: [".pptx"],
    mimetypes: ["application/vnd.openxmlformats-officedocument.presentationml.presentation"],
    label: "PowerPoint (.pptx)",
  },
};

const GENERIC_BINARY_MIMETYPE = "application/octet-stream";

// Devuelve `null` si el fichero es aceptable, o el MOTIVO en castellano si no lo es.
// Pura a propósito: el `fileFilter` de multer es transporte y no debe llevar la política dentro.
export const describeRejectedDraftArtifactFile = ({ fieldname, originalname, mimetype } = {}) => {
  const policy = DRAFT_ARTIFACT_FILE_POLICY[String(fieldname || "")];
  if (!policy) {
    return `No se esperaba ningun archivo en el campo "${fieldname}".`;
  }
  const name = String(originalname || "").toLowerCase();
  if (!policy.extensions.some((extension) => name.endsWith(extension))) {
    return `El campo "${fieldname}" solo admite ${policy.label}: ${policy.extensions.join(", ")}.`;
  }
  const declared = String(mimetype || "").toLowerCase();
  if (declared && declared !== GENERIC_BINARY_MIMETYPE && !policy.mimetypes.includes(declared)) {
    return `El campo "${fieldname}" solo admite ${policy.label}; el archivo se declaro como "${mimetype}".`;
  }
  return null;
};

// --- El archivo de una plantilla PERSONAL (frente 25, F25.P3.T10) ---------------------------------
//
// Quien encarga un trabajo sube UN archivo por UN campo, y de el nace su plantilla personal. Que
// tipos valen NO se decide aqui: es la tabla de arriba, la misma que rige el modal de /admin. Lo
// unico propio es de donde sale el formato: alla lo dice el campo (`pdf_file`), aqui la extension
// del nombre, que es justo el control (ver la nota de arriba).
export const PERSONAL_TEMPLATE_FILE_FIELD = "plantilla_file";

const ETIQUETAS_ADMITIDAS = Object.values(DRAFT_ARTIFACT_FILE_POLICY).map((policy) => policy.label).join(", ");

// El formato (`pdf`, `docx`, `xlsx`, `pptx`) que la politica le reconoce a un nombre de archivo, o
// `null` si no admite su extension.
export const formatoDeAdjuntoDePlantilla = (originalname) => {
  const name = String(originalname || "").toLowerCase();
  const campo = Object.keys(DRAFT_ARTIFACT_FILE_POLICY).find((fieldname) =>
    DRAFT_ARTIFACT_FILE_POLICY[fieldname].extensions.some((extension) => name.endsWith(extension))
  );
  return campo ? campo.replace(/_file$/, "") : null;
};

// Igual que `describeRejectedDraftArtifactFile`: `null` si vale, o el motivo en castellano.
export const describeRejectedPersonalTemplateFile = ({ fieldname, originalname, mimetype } = {}) => {
  if (String(fieldname || "") !== PERSONAL_TEMPLATE_FILE_FIELD) {
    return `No se esperaba ningun archivo en el campo "${fieldname}".`;
  }
  const formato = formatoDeAdjuntoDePlantilla(originalname);
  if (!formato) {
    return `La plantilla solo admite ${ETIQUETAS_ADMITIDAS}.`;
  }
  // La extension ya paso; lo que queda por mirar es el mimetype, con la regla del campo de su formato.
  return describeRejectedDraftArtifactFile({ fieldname: `${formato}_file`, originalname, mimetype })
    ? `El archivo dice ser ${DRAFT_ARTIFACT_FILE_POLICY[`${formato}_file`].label} por su nombre y se declaro como "${mimetype}".`
    : null;
};

export const parseAvailableFormats = (value) => {
  if (!value) {
    return {};
  }
  if (typeof value === "object" && !Array.isArray(value)) {
    return value;
  }
  if (typeof value !== "string") {
    return {};
  }
  try {
    const parsed = JSON.parse(value);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }
    return parsed;
  } catch {
    return {};
  }
};

/**
 * Si la edicion trae un papel que el usuario pueda bajar. Es la misma regla con la que la
 * descarga arma su paquete (collectDeliverableTemplateResources): un formato que tenga dónde
 * estar en el almacen. Hasta el 2026-12-03 excluia `latex` y `jinja2`, las fuentes de la semilla. Una plantilla sin papel es el «documento libre» del
 * Proceso por defecto (D-42): el panel no ofrece su descarga y enseña las instrucciones.
 */
export const hasDownloadableTemplateFile = (availableFormats) =>
  Object.entries(parseAvailableFormats(availableFormats)).some(([format, entry]) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) return false;
    const normalized = String(format || "").trim().toLowerCase();
    if (!normalized) return false;
    return Boolean(String(entry.entry_object_key || "").trim().replace(/^\/+/, ""));
  });
