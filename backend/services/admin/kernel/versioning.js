// Versionado de plantillas y modo de emisión del vínculo plantilla↔proceso.
//
// Extraído de SqlAdminService.js: son funciones puras, sin BD ni entrada/salida.
// Vivir fuera de la clase las hace testeables (ver SqlAdminService.versioning.test.js)
// y quita 25 líneas al fichero de 6851.

export const SEMANTIC_VERSION_REGEX = /^\d+\.\d+\.\d+$/;

export const STORAGE_VERSION_BUMP_LEVELS = new Set(["patch", "minor", "major"]);

// Los dos ejes del vínculo plantilla↔proceso (D-54): cuántas veces se entrega
// (vinculos.emision) y quién traza el recorrido de entrega y firma (vinculos.recorrido).
// Viven en el VÍNCULO, no en la plantilla, y ninguno se deduce del otro.
export const EMISIONES = ["unica", "multiple"];
export const RECORRIDOS = ["fijo", "libre"];

// Calcula la siguiente versión semver (X.Y.Z) a partir de la actual y el nivel de
// cambio elegido por el usuario al crear una nueva versión. La primera es 1.0.0.
// Un nivel desconocido se trata como "minor"; una versión ilegible reinicia en 1.0.0.
export const bumpSemanticVersion = (current, level = "minor") => {
  const safeLevel = STORAGE_VERSION_BUMP_LEVELS.has(String(level)) ? String(level) : "minor";
  const match = String(current || "").trim().match(/^(\d+)\.(\d+)\.(\d+)$/);
  if (!match) {
    return "1.0.0";
  }
  let [major, minor, patch] = [Number(match[1]), Number(match[2]), Number(match[3])];
  if (safeLevel === "major") {
    major += 1; minor = 0; patch = 0;
  } else if (safeLevel === "patch") {
    patch += 1;
  } else {
    minor += 1; patch = 0;
  }
  return `${major}.${minor}.${patch}`;
};

export const normalizarEmision = (value) => {
  const emision = String(value ?? "").trim();
  return EMISIONES.includes(emision) ? emision : "unica";
};

export const normalizarRecorrido = (value) => {
  const recorrido = String(value ?? "").trim();
  return RECORRIDOS.includes(recorrido) ? recorrido : "fijo";
};
