// EL ESTADO DEL CICLO DE VIDA, DICHO COMO LA PANTALLA LO DICE (F36.P6.T15).
//
// Dos mensajes de error lo escribían en crudo («la edición está en 'draft'», «No se permite cambiar
// una configuración active a draft») y llegaban así al aviso de /admin. Los rótulos son los de
// `ETIQUETA_CICLO_VIDA` de `frontend/src/shared/utils/estadoTono.js`: el backend no puede importar
// el frontend, así que es una copia, y si cambia uno cambia el otro. El valor que no conoce sale
// tal cual: disfrazar un estado que no debería existir esconde el dato.
const ETIQUETA_CICLO_VIDA = Object.freeze({
  draft: "Borrador",
  active: "Activa",
  published: "Publicada",
  retired: "Retirada",
});

export const etiquetaCicloVida = (valor) => ETIQUETA_CICLO_VIDA[String(valor ?? "")] ?? String(valor ?? "");
