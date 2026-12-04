// «Quién hace el paso» en el editor de recorrido de una plantilla: lo que el desplegable deja
// escrito en el paso (o en el firmante) según la opción elegida. Vive fuera del modal para poder
// probarlo: son funciones puras.
//
// Las cuatro opciones y el `resolver_type` que guardan:
//   task_assignee -> `task_assignee`       responsable del entregable
//   scope         -> `cargo_in_scope`      un cargo, en una ubicación
//   ancestor      -> `ancestor_unit_head`  la jefatura de la unidad N niveles arriba (D-19),
//                                          sólo en plantilla institucional
//   person        -> `specific_person`     una persona concreta, sólo en plantilla personal

export const stepWhoMode = (step) => {
  const type = String(step?.resolver_type || "task_assignee");
  if (type === "task_assignee") return "task_assignee";
  if (type === "specific_person") return "person";
  if (type === "ancestor_unit_head") return "ancestor";
  return "scope";
};

// El techo es el del esquema (`ck_participantes_niveles`) y el de la validación del servidor.
export const NIVELES_DE_SUBIDA = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
export const rotuloDeNiveles = (n) => (Number(n) === 1 ? "1 nivel" : `${Number(n)} niveles`);

// Si sólo hay una relación por la que se pueda subir, se da por elegida: la única que existe, o la
// única que el organigrama marca como jerárquica (`hereda`). Con dos candidatas no se adivina.
export const relacionPreelegida = (relaciones = []) => {
  if (relaciones.length === 1) return relaciones[0].id;
  const jerarquicas = relaciones.filter((r) => r.hereda);
  return jerarquicas.length === 1 ? jerarquicas[0].id : null;
};

// Al cambiar de opción se limpian los campos que la nueva no usa: la base rechaza la fila que mezcle
// la subida con cargo, unidad o tipo de unidad, y la que deje relación o niveles en otro resolutor.
export const SIN_SUBIDA = Object.freeze({ relation_type_id: null, niveles: null });
export const SIN_CARGO = Object.freeze({ cargo_id: null, unit_id: null, unit_type_id: null, filter_unit_type_id: null });
// La ubicación («misma unidad», «una unidad», «un tipo de unidad») sólo existe en «Por cargo». Las
// otras tres opciones la dejan vacía junto con el cargo: en la base el ámbito de un paso que no es
// por cargo va vacío, y un valor ahí la base lo rechaza.
export const SIN_UBICACION = Object.freeze({ unit_scope_type: null, ...SIN_CARGO });

export const subidaInicial = (relaciones = []) => ({
  resolver_type: "ancestor_unit_head",
  ...SIN_UBICACION,
  person_id: null,
  relation_type_id: relacionPreelegida(relaciones),
  niveles: 1
});

export const resumenDeSubida = (obj) => (
  obj?.niveles
    ? `Jefatura · ${rotuloDeNiveles(obj.niveles)} arriba`
    : "La jefatura de una unidad superior"
);
