import {
  DOCUMENT_STATUSES,
  DOCUMENT_VERSION_STATUSES,
} from "../services/documents/DocumentStateService.js";

// ⚠️ `category` ES LA TAXONOMÍA DEL MODELO, y desde el 2026-08-28 MANDA SOBRE EL MENÚ DE /admin.
//
// Hasta esa fecha el frontend la recibía y la tiraba: `AdminView.vue` mantenía DOS listas de nombres
// de tabla escritas a mano —`GROUP_DEFS` y cinco `*_INDEX_ITEMS`— y agrupaba con ellas. El resultado
// medido: 11 tablas nuevas cayeron en un cajón «Otros», 19 no eran alcanzables navegando, y una
// entrada apuntaba a `documents`, borrada meses antes. Una lista a mano se pudre en las dos
// direcciones: olvida lo nuevo y conserva lo muerto.
//
// Ahora una tabla aparece en su sitio SÓLO por declarar aquí su categoría. El frontend ya no nombra
// tablas: sólo decide en qué grupo del aside cae cada categoría, con qué icono y en qué orden.
//
// Las doce son homogéneas a propósito —territorio, organigrama, calendario, persona…— y se
// corresponden con los dominios de `scripts/docs/dominios.json`, que es de donde sale la
// documentación del modelo. Antes eran once con arrugas: una categoría de UNA tabla («Usuarios»),
// un cajón que mezclaba tres cosas, y `cargos` clasificado como dato personal.
//
// ── El formulario también se declara aquí ──────────────────────────────────────────────────────
//
// Tres claves opcionales por campo. Las lee el editor genérico del admin; **ninguna de ellas
// necesita código en el frontend**, que es justo el punto: una pantalla nueva no se escribe, se
// declara. Igual que `category`, la fuente de verdad es ésta.
//
//   filterBy: { <parámetro>: <campo del formulario> }
//     Acota el catálogo de una columna ajena por el valor de OTRA columna del mismo formulario. Se
//     traduce a `filter_<parámetro>` en la consulta, que el CRUD ya entendía. Y cuando el campo
//     padre cambia, el editor VACÍA al hijo: sin eso se queda un cantón que ya no pertenece a la
//     provincia elegida, y nadie lo ve hasta que revienta la clave ajena.
//
//   showWhen: { field: <campo>, isSet | equals | anyOf | not }
//     El campo no se pinta hasta que se cumple. `isSet: true` es «cuando el otro tenga valor».
//     No es cosmética: un campo que no aplica y aun así se pregunta es una invitación a rellenarlo
//     mal. Un campo oculto NO se envía.
//
//   signal: "danger" | "warning" | "success"
//     La celda se pinta como etiqueta de ese tono cuando trae valor, y no se pinta cuando está
//     vacía. Es para columnas CALCULADAS que avisan de algo —qué le falta a una cuenta— y no para
//     datos: un dato se lee, un aviso se ve. El tono es presentación, pero el back es quien sabe
//     si una columna avisa o informa.
//
//   type: "geopoint" con pair: { lat, lng }
//     UN control —un mapa— para DOS columnas. Se declara en el primero de los dos y el segundo se
//     omite de la lista de campos.
export const SQL_TABLES = [
  // ── La instalacion ─────────────────────────────────────────────────────────────────────────────
  // La primera tabla de configuracion del sistema. Se edita aqui, no en un fichero: cambiar el pais
  // cambia el validador del documento nacional, su nombre local y lo que el formulario precarga.
  {
    table: "instituciones",
    label: "Institución",
    category: "Estructura",
    primaryKeys: ["id"],
    fields: [
      { name: "id", label: "ID", type: "number", readOnly: true },
      { name: "nombre", label: "Nombre", type: "text", required: true },
      { name: "pais_id", label: "País", type: "number", required: true },
      // QUE PIDE ESTA INSTITUCION: el sexo, el genero, o los dos. Surte efecto en P2, cuando
      // `persons` gane esas columnas. Ver el comentario de la columna en el esquema.
      { name: "campo_sexo_genero", label: "Pide sexo/genero", type: "select", options: ["sexo", "genero", "ambos"], defaultValue: "ambos" },
      { name: "is_active", label: "Activo", type: "boolean", defaultValue: 1 },
      { name: "created_at", label: "Creado", type: "datetime", readOnly: true },
      { name: "updated_at", label: "Actualizado", type: "datetime", readOnly: true }
    ],
    searchFields: ["nombre"]
  },

  // ── Geografia ──────────────────────────────────────────────────────────────────────────────────
  // Los siembra el bootstrap (seedGeographyCatalog) desde config/geografiaCatalog.js, que a su vez
  // es GENERADO. Se exponen aqui para consultarlos y para corregir un caso puntual, no para
  // mantenerlos a mano: una regeneracion vuelve a poner los valores de la fuente oficial.
  {
    table: "paises",
    label: "Países",
    category: "Geografia",
    primaryKeys: ["id"],
    fields: [
      { name: "id", label: "ID", type: "number", readOnly: true },
      { name: "iso_alpha2", label: "ISO", type: "text", required: true },
      { name: "name", label: "Nombre", type: "text", required: true },
      { name: "name_en", label: "Nombre (ingles)", type: "text", required: true },
      { name: "phone_code", label: "Prefijo telefonico", type: "text" },
      { name: "is_active", label: "Activo", type: "boolean", defaultValue: 1 },
      { name: "created_at", label: "Creado", type: "datetime", readOnly: true },
      { name: "updated_at", label: "Actualizado", type: "datetime", readOnly: true }
    ],
    searchFields: ["iso_alpha2", "name", "name_en"]
  },
  {
    table: "provincias",
    label: "Provincias",
    category: "Geografia",
    primaryKeys: ["id"],
    fields: [
      { name: "id", label: "ID", type: "number", readOnly: true },
      { name: "pais_id", label: "País", type: "number", required: true },
      { name: "dpa_code", label: "Código DPA", type: "text" },
      { name: "name", label: "Nombre", type: "text", required: true },
      { name: "is_active", label: "Activo", type: "boolean", defaultValue: 1 },
      { name: "created_at", label: "Creado", type: "datetime", readOnly: true },
      { name: "updated_at", label: "Actualizado", type: "datetime", readOnly: true }
    ],
    searchFields: ["name", "dpa_code"]
  },
  {
    table: "cantones",
    label: "Cantones",
    category: "Geografia",
    primaryKeys: ["id"],
    fields: [
      { name: "id", label: "ID", type: "number", readOnly: true },
      { name: "provincia_id", label: "Provincia", type: "number", required: true },
      { name: "dpa_code", label: "Código DPA", type: "text" },
      { name: "name", label: "Nombre", type: "text", required: true },
      { name: "is_active", label: "Activo", type: "boolean", defaultValue: 1 },
      { name: "created_at", label: "Creado", type: "datetime", readOnly: true },
      { name: "updated_at", label: "Actualizado", type: "datetime", readOnly: true }
    ],
    searchFields: ["name", "dpa_code"]
  },
  {
    table: "parroquias",
    label: "Parroquias",
    category: "Geografia",
    primaryKeys: ["id"],
    fields: [
      { name: "id", label: "ID", type: "number", readOnly: true },
      // `filterBy` acota el desplegable al cantón elegido: son 1 314 y ofrecerlas todas no sirve.
      // Es el mismo mecanismo que `canton_id` usa sobre la provincia.
      { name: "canton_id", label: "Cantón", type: "number", required: true },
      { name: "dpa_code", label: "Código DPA", type: "text" },
      { name: "name", label: "Nombre", type: "text", required: true },
      { name: "clase_id", label: "Clase", type: "number" },
      { name: "is_active", label: "Activo", type: "boolean", defaultValue: 1 },
      { name: "created_at", label: "Creado", type: "datetime", readOnly: true },
      { name: "updated_at", label: "Actualizado", type: "datetime", readOnly: true }
    ],
    searchFields: ["name", "dpa_code"]
  },
  // Las categorias de visa de UN pais. Tiene `pais_id` por la misma regla que sus hermanas de abajo:
  // lo que define una autoridad NACIONAL va a catalogo, porque un CHECK es global por definicion y
  // no puede valer una cosa en Ecuador y otra en Colombia. Lo que anade sobre ellas es `condicion`,
  // que agrupa las 13 de la Ley Organica de Movilidad Humana en visitante temporal, residente
  // temporal y residente permanente.
  //
  // ⚠️ Sin esta entrada la tabla NO EXISTE para /admin, y el sintoma no es que falte una pestaña:
  // es que el desplegable de `documentos_identidad.categoria_visa_id` contesta 400 "Tabla no
  // soportada". El mapa de claves ajenas del frontend no basta -- apunta a una tabla que el backend
  // tiene que servir.
  {
    table: "categorias_visa",
    label: "Categorías de visa",
    category: "VocabularioPersona",
    primaryKeys: ["id"],
    fields: [
      { name: "id", label: "ID", type: "number", readOnly: true },
      { name: "pais_id", label: "País", type: "number", required: true },
      { name: "code", label: "Código", type: "text", required: true },
      { name: "name", label: "Nombre", type: "text", required: true },
      { name: "condicion", label: "Condición", type: "text" },
      { name: "orden", label: "Orden", type: "number", required: true },
      { name: "is_active", label: "Activo", type: "boolean", defaultValue: 1 },
      { name: "created_at", label: "Creado", type: "datetime", readOnly: true },
      { name: "updated_at", label: "Actualizado", type: "datetime", readOnly: true }
    ],
    searchFields: ["code", "name", "condicion"]
  },
  {
    table: "generos",
    label: "Generos",
    category: "VocabularioPersona",
    primaryKeys: ["id"],
    fields: [
      { name: "id", label: "ID", type: "number", readOnly: true },
      { name: "pais_id", label: "País", type: "number", required: true },
      { name: "code", label: "Código", type: "text", required: true },
      { name: "name", label: "Nombre", type: "text", required: true },
      { name: "orden", label: "Orden", type: "number", required: true },
      { name: "is_active", label: "Activo", type: "boolean", defaultValue: 1 },
      { name: "created_at", label: "Creado", type: "datetime", readOnly: true },
      { name: "updated_at", label: "Actualizado", type: "datetime", readOnly: true }
    ],
    searchFields: ["code", "name"]
  },
  {
    table: "estados_civiles",
    label: "Estados civiles",
    category: "VocabularioPersona",
    primaryKeys: ["id"],
    fields: [
      { name: "id", label: "ID", type: "number", readOnly: true },
      { name: "pais_id", label: "País", type: "number", required: true },
      { name: "code", label: "Código", type: "text", required: true },
      { name: "name", label: "Nombre", type: "text", required: true },
      { name: "orden", label: "Orden", type: "number", required: true },
      { name: "is_active", label: "Activo", type: "boolean", defaultValue: 1 },
      { name: "created_at", label: "Creado", type: "datetime", readOnly: true },
      { name: "updated_at", label: "Actualizado", type: "datetime", readOnly: true }
    ],
    searchFields: ["code", "name"]
  },
  {
    table: "autoidentificaciones_etnicas",
    label: "Autoidentificacion etnica",
    category: "VocabularioPersona",
    primaryKeys: ["id"],
    fields: [
      { name: "id", label: "ID", type: "number", readOnly: true },
      { name: "pais_id", label: "País", type: "number", required: true },
      { name: "code", label: "Código", type: "text", required: true },
      { name: "name", label: "Nombre", type: "text", required: true },
      { name: "orden", label: "Orden", type: "number", required: true },
      { name: "is_active", label: "Activo", type: "boolean", defaultValue: 1 },
      { name: "created_at", label: "Creado", type: "datetime", readOnly: true },
      { name: "updated_at", label: "Actualizado", type: "datetime", readOnly: true }
    ],
    searchFields: ["code", "name"]
  },
  {
    table: "tipos_discapacidad",
    label: "Tipos de discapacidad",
    category: "VocabularioPersona",
    primaryKeys: ["id"],
    fields: [
      { name: "id", label: "ID", type: "number", readOnly: true },
      { name: "pais_id", label: "País", type: "number", required: true },
      { name: "code", label: "Código", type: "text", required: true },
      { name: "name", label: "Nombre", type: "text", required: true },
      { name: "orden", label: "Orden", type: "number", required: true },
      { name: "is_active", label: "Activo", type: "boolean", defaultValue: 1 },
      { name: "created_at", label: "Creado", type: "datetime", readOnly: true },
      { name: "updated_at", label: "Actualizado", type: "datetime", readOnly: true }
    ],
    searchFields: ["code", "name"]
  },
  {
    table: "parentescos",
    label: "Parentescos",
    category: "VocabularioPersona",
    primaryKeys: ["id"],
    fields: [
      { name: "id", label: "ID", type: "number", readOnly: true },
      { name: "pais_id", label: "País", type: "number", required: true },
      { name: "code", label: "Código", type: "text", required: true },
      { name: "name", label: "Nombre", type: "text", required: true },
      { name: "orden", label: "Orden", type: "number", required: true },
      { name: "is_active", label: "Activo", type: "boolean", defaultValue: 1 },
      { name: "created_at", label: "Creado", type: "datetime", readOnly: true },
      { name: "updated_at", label: "Actualizado", type: "datetime", readOnly: true }
    ],
    searchFields: ["code", "name"]
  },
  {
    table: "clases_parroquia",
    label: "Clases de parroquia",
    category: "Geografia",
    primaryKeys: ["id"],
    fields: [
      { name: "id", label: "ID", type: "number", readOnly: true },
      { name: "pais_id", label: "País", type: "number", required: true },
      { name: "code", label: "Código", type: "text", required: true },
      { name: "name", label: "Nombre", type: "text", required: true },
      { name: "orden", label: "Orden", type: "number", required: true },
      { name: "is_active", label: "Activo", type: "boolean", defaultValue: 1 },
      { name: "created_at", label: "Creado", type: "datetime", readOnly: true },
      { name: "updated_at", label: "Actualizado", type: "datetime", readOnly: true }
    ],
    searchFields: ["code", "name"]
  },
  {
    table: "nomenclatura_territorial",
    label: "Nomenclatura territorial",
    category: "Geografia",
    primaryKeys: ["id"],
    fields: [
      { name: "id", label: "ID", type: "number", readOnly: true },
      { name: "pais_id", label: "País", type: "number", required: true },
      { name: "nivel", label: "Nivel", type: "number", required: true },
      { name: "singular", label: "Singular", type: "text", required: true },
      { name: "plural", label: "Plural", type: "text", required: true },
      { name: "is_active", label: "Activo", type: "boolean", defaultValue: 1 },
      { name: "created_at", label: "Creado", type: "datetime", readOnly: true },
      { name: "updated_at", label: "Actualizado", type: "datetime", readOnly: true }
    ],
    searchFields: ["singular", "plural"]
  },
  {
    table: "unit_types",
    label: "Tipos de unidad",
    category: "Estructura",
    primaryKeys: ["id"],
    fields: [
      { name: "id", label: "ID", type: "number", readOnly: true },
      { name: "name", label: "Nombre", type: "text", required: true },
      // QUE CLASE DE UNIDAD ES (frente 28, D-07). Una unidad «jerarquica» cuelga de otra y manda sobre
      // las suyas; un «colegiado» es un organo —consejo, comite, junta— que PERTENECE a una unidad
      // sin depender de ella. La funcion dice que hace el organo respecto de su unidad, y solo la
      // lleva un colegiado: la base rechaza las dos combinaciones cruzadas, y no deja cambiar la
      // naturaleza de un tipo que ya tiene unidades.
      // SIN `required`: la base ya la pone a «jerarquica» si no llega, y exigirla aqui rechazaria
      // el alta de un tipo que no la mande, que hasta el frente 28 era la unica forma de darlo.
      { name: "naturaleza", label: "Naturaleza", type: "select", options: ["jerarquica", "colegiado"], defaultValue: "jerarquica" },
      { name: "funcion", label: "Función del órgano", type: "select", options: ["gobierno", "asesoria", "control"] },
      { name: "is_active", label: "Activo", type: "boolean", defaultValue: 1 },
      { name: "created_at", label: "Creado", type: "datetime", readOnly: true },
      { name: "updated_at", label: "Actualizado", type: "datetime", readOnly: true }
    ],
    searchFields: ["name"]
  },
  {
    table: "relation_unit_types",
    label: "Tipos de relación",
    category: "Estructura",
    primaryKeys: ["id"],
    fields: [
      { name: "id", label: "ID", type: "number", readOnly: true },
      { name: "code", label: "Código", type: "text", required: true },
      { name: "name", label: "Nombre", type: "text", required: true },
      { name: "description", label: "Descripción", type: "textarea" },
      { name: "is_inheritance_allowed", label: "Herencia", type: "boolean", defaultValue: 0 },
      { name: "is_active", label: "Activo", type: "boolean", defaultValue: 1 },
      { name: "grafo", label: "Grafo compartido", type: "text" },
      { name: "created_at", label: "Creado", type: "datetime", readOnly: true },
      { name: "updated_at", label: "Actualizado", type: "datetime", readOnly: true }
    ],
    searchFields: ["code", "name"]
  },
  {
    table: "units",
    label: "Unidades",
    category: "Estructura",
    primaryKeys: ["id"],
    fields: [
      { name: "id", label: "ID", type: "number", readOnly: true },
      { name: "name", label: "Nombre", type: "text", required: true },
      { name: "label", label: "Etiqueta", type: "text" },
      { name: "slug", label: "Slug", type: "text", required: true },
      { name: "unit_type_id", label: "Tipo de unidad", type: "number", required: true },
      // EL ESTADO, en vez de `is_active` (frente 27, D-03). DERIVADO, no columna: sale de las vidas
      // de la unidad (`unit_vigencias`, la tabla de abajo) y depende del dia en que se pregunta.
      { name: "estado", label: "Estado", type: "select", options: ["borrador", "programado", "vigente", "suprimido"], readOnly: true, virtual: true },
      { name: "created_at", label: "Creado", type: "datetime", readOnly: true },
      { name: "updated_at", label: "Actualizado", type: "datetime", readOnly: true }
    ],
    searchFields: ["name", "slug"]
  },
  // LAS VIDAS DE UNA UNIDAD (frente 27, D-03): una fila por cada vez que ha regido. Poner una unidad
  // en vigor, suprimirla y reactivarla es crear o cerrar una fila de aqui.
  {
    table: "unit_vigencias",
    // SOLO CONSULTA en el editor de /admin (2026-11-24): la lista sirve para ver todas las filas de
    // una vez, pero se escribe desde el modal del nodo, que avisa de lo que se cierra y pide
    // confirmar. Lo lee el FRONTEND para no ofrecer «Agregar», editar ni eliminar; el backend sigue
    // aceptando la escritura, porque ese modal guarda por este mismo editor.
    soloConsulta: "Se edita desde el organigrama: abre la unidad y ve a «Vigencia».",
    label: "Vigencia de unidades",
    category: "Estructura",
    primaryKeys: ["id"],
    fields: [
      { name: "id", label: "ID", type: "number", readOnly: true },
      { name: "unit_id", label: "Unidad", type: "number", required: true },
      { name: "vigente_desde", label: "Rige desde", type: "date", required: true },
      { name: "inicio_origen", label: "Origen del inicio", type: "select", options: ["carga_inicial", "reorganizacion", "correccion"], required: true },
      { name: "inicio_acto_id", label: "Acto del inicio", type: "number" },
      { name: "vigente_hasta", label: "Rige hasta", type: "date" },
      { name: "fin_origen", label: "Origen del fin", type: "select", options: ["carga_inicial", "reorganizacion", "correccion"] },
      { name: "fin_acto_id", label: "Acto del fin", type: "number" },
      { name: "created_at", label: "Creado", type: "datetime", readOnly: true }
    ],
    searchFields: []
  },
  // QUE SUCEDE A UNA UNIDAD SUPRIMIDA (frente 27, D-05): una fila por sucesor de cada vida que termina.
  // Varias filas con la misma vida son una division; varias con el mismo sucesor, una fusion. No se
  // modifican: se quitan y se registran otras, y la base lo impone.
  {
    table: "unit_equivalencias",
    // SOLO CONSULTA en el editor de /admin (2026-11-24): la lista sirve para ver todas las filas de
    // una vez, pero se escribe desde el modal del nodo, que avisa de lo que se cierra y pide
    // confirmar. Lo lee el FRONTEND para no ofrecer «Agregar», editar ni eliminar; el backend sigue
    // aceptando la escritura, porque ese modal guarda por este mismo editor.
    soloConsulta: "Se edita desde el organigrama: abre la unidad que termina y ve a «Sucesores», en «Vigencia».",
    label: "Equivalencias de unidades",
    category: "Estructura",
    primaryKeys: ["id"],
    fields: [
      { name: "id", label: "ID", type: "number", readOnly: true },
      { name: "antecesor_vigencia_id", label: "Vida que termina", type: "number", required: true },
      { name: "sucesor_unit_id", label: "Unidad que la sucede", type: "number", required: true },
      { name: "registrado_por_person_id", label: "Registrado por", type: "number", readOnly: true, sello: "actor" },
      { name: "created_at", label: "Creado", type: "datetime", readOnly: true }
    ],
    searchFields: []
  },
  {
    table: "unit_relations",
    // SOLO CONSULTA en el editor de /admin (2026-11-24): la lista sirve para ver todas las filas de
    // una vez, pero se escribe desde el modal del nodo, que avisa de lo que se cierra y pide
    // confirmar. Lo lee el FRONTEND para no ofrecer «Agregar», editar ni eliminar; el backend sigue
    // aceptando la escritura, porque ese modal guarda por este mismo editor.
    soloConsulta: "Se edita desde el organigrama: mueve la unidad de padre, o une dos nodos.",
    label: "Relaciones de unidades",
    category: "Estructura",
    primaryKeys: ["id"],
    fields: [
      { name: "id", label: "ID", type: "number", readOnly: true },
      { name: "relation_type_id", label: "Tipo de relación", type: "number", required: true },
      { name: "parent_unit_id", label: "Unidad padre", type: "number", required: true },
      { name: "child_unit_id", label: "Unidad hija", type: "number", required: true },
      // LA ARISTA LLEVA FECHAS (frente 27, D-04). Sin «Rige desde» es un borrador.
      { name: "vigente_desde", label: "Rige desde", type: "date" },
      { name: "inicio_origen", label: "Origen del inicio", type: "select", options: ["carga_inicial", "reorganizacion", "correccion"] },
      { name: "inicio_acto_id", label: "Acto del inicio", type: "number" },
      { name: "vigente_hasta", label: "Rige hasta", type: "date" },
      { name: "fin_origen", label: "Origen del fin", type: "select", options: ["carga_inicial", "reorganizacion", "correccion"] },
      { name: "fin_acto_id", label: "Acto del fin", type: "number" },
      { name: "created_at", label: "Creado", type: "datetime", readOnly: true },
      { name: "updated_at", label: "Actualizado", type: "datetime", readOnly: true }
    ],
    searchFields: []
  },
  // LA BITACORA DE CORRECCIONES (frente 27, D-05): todo de solo lectura, y el gancho de
  // tableHooks.js rechaza el alta. Aqui solo se CONSULTA quien corrigio que, por que, y que decia.
  {
    table: "correcciones_de_estructura",
    // SOLO CONSULTA: es una bitácora. El editor ofrecía «Agregar», «Editar» y «Eliminar» sobre ella
    // —la base los habría rechazado, pero no hay por qué ofrecerlos—.
    soloConsulta: "La escribe el sistema cada vez que se registra una corrección.",
    label: "Correcciones de la estructura",
    category: "Estructura",
    primaryKeys: ["id"],
    fields: [
      { name: "id", label: "ID", type: "number", readOnly: true },
      { name: "ocurrido_at", label: "Cuándo", type: "datetime", readOnly: true },
      { name: "actor_person_id", label: "Quién corrigió", type: "number", readOnly: true },
      { name: "tabla", label: "Tabla", type: "text", readOnly: true },
      { name: "registro_id", label: "Registro", type: "number", readOnly: true },
      { name: "motivo", label: "Motivo", type: "textarea", readOnly: true },
      { name: "antes", label: "Antes", type: "textarea", readOnly: true },
      { name: "despues", label: "Después", type: "textarea", readOnly: true }
    ],
    searchFields: ["tabla", "motivo"]
  },
  // EL ACTO que ordena un cambio de estructura (frente 27, D-05). Tres tablas: el catalogo de tipos,
  // el acto, y el enlace a su documento cuando se firmo aqui. El emisor es una unidad O un texto,
  // exactamente uno de los dos: lo impone la base (`ck_actos_un_solo_emisor`), no este formulario.
  {
    table: "tipos_de_acto",
    label: "Tipos de acto",
    category: "Estructura",
    primaryKeys: ["id"],
    fields: [
      { name: "id", label: "ID", type: "number", readOnly: true },
      { name: "code", label: "Código", type: "text", required: true },
      { name: "name", label: "Nombre", type: "text", required: true },
      { name: "created_at", label: "Creado", type: "datetime", readOnly: true },
      { name: "updated_at", label: "Actualizado", type: "datetime", readOnly: true }
    ],
    searchFields: ["code", "name"]
  },
  {
    table: "actos",
    label: "Actos",
    category: "Estructura",
    primaryKeys: ["id"],
    fields: [
      { name: "id", label: "ID", type: "number", readOnly: true },
      { name: "tipo_de_acto_id", label: "Tipo de acto", type: "number", required: true },
      { name: "numero", label: "Número", type: "text", required: true },
      { name: "asunto", label: "Asunto", type: "textarea", required: true },
      { name: "fecha_emision", label: "Fecha de emisión", type: "date", required: true, ayuda: "Cuándo se firmó." },
      { name: "fecha_vigencia", label: "Rige desde", type: "date", required: true, ayuda: "Desde cuándo rige lo que ordena. Puede no ser el día en que se firmó." },
      // QUIEN LO EMITE ES UNA UNIDAD O UN TEXTO, EXACTAMENTE UNO (`ck_actos_un_solo_emisor`).
      // `exclusivoCon` se lo dice al formulario: en cuanto uno tiene valor, el otro se bloquea. La
      // base lo impone igual; esto es para no enterarse al guardar.
      {
        name: "unidad_emisora_id",
        label: "Unidad emisora",
        type: "number",
        exclusivoCon: "emisor_externo",
        ayuda: "Si el órgano está en el sistema. Si no, déjalo vacío y escribe el emisor externo."
      },
      {
        name: "emisor_externo",
        label: "Emisor externo",
        type: "text",
        exclusivoCon: "unidad_emisora_id",
        ayuda: "Sólo si quien lo emite no es una unidad del sistema: la sede matriz, una autoridad externa."
      },
      // Y QUIEN LO SUSCRIBE, COMO MUCHO UNO DE LOS DOS (`ck_actos_un_solo_suscriptor`). Casi siempre
      // se deja vacío: se deduce de la firma o de quién ocupaba la jefatura.
      {
        name: "suscrito_por_person_id",
        label: "Suscrito por (persona)",
        type: "number",
        exclusivoCon: "suscrito_por_nombre",
        ayuda: "Sólo si no lo firmó el titular: un subrogante, un encargado o un delegado que está en el sistema."
      },
      {
        name: "suscrito_por_nombre",
        label: "Suscrito por (nombre)",
        type: "text",
        exclusivoCon: "suscrito_por_person_id",
        ayuda: "Lo mismo, cuando esa persona no está en el sistema."
      },
      {
        name: "en_calidad_de",
        label: "En calidad de",
        type: "select",
        options: ["titular", "subrogante", "encargado", "delegado"]
      },
      // QUIEN LO REGISTRO: `sello: "actor"` hace que el editor lo escriba solo al crear, con quien
      // esta haciendo la peticion. De solo lectura: no se teclea ni se cambia.
      { name: "registrado_por_person_id", label: "Registrado por", type: "number", readOnly: true, sello: "actor" },
      { name: "created_at", label: "Creado", type: "datetime", readOnly: true },
      { name: "updated_at", label: "Actualizado", type: "datetime", readOnly: true }
    ],
    searchFields: ["numero", "asunto", "emisor_externo"]
  },
  {
    table: "acto_documentos",
    // SOLO CONSULTA desde el 2026-11-24 (F27.P4.T24): el formulario pedía una «versión de documento»
    // suelta. Se enlaza desde «Documentos», en la pantalla de actos, eligiendo por entregable.
    soloConsulta: "Se enlaza desde «Documentos», en la pantalla de actos, o desde la pestaña «Actos» del nodo.",
    label: "Documento del acto",
    category: "Estructura",
    primaryKeys: ["acto_id"],
    fields: [
      { name: "acto_id", label: "Acto", type: "number", required: true },
      { name: "document_version_id", label: "Versión de documento", type: "number", required: true },
      { name: "created_at", label: "Creado", type: "datetime", readOnly: true }
    ],
    searchFields: []
  },
  {
    table: "processes",
    label: "Procesos",
    category: "Procesos",
    primaryKeys: ["id"],
    fields: [
      { name: "id", label: "ID", type: "number", readOnly: true },
      { name: "name", label: "Nombre", type: "text", required: true },
      { name: "slug", label: "Slug", type: "text", required: true },
      // EL CICLO (D-58): se declara al crear y no cambia una vez lanzado (lo impone la base).
      { name: "ciclo", label: "Ciclo", type: "select", options: ["periodico", "permanente"], required: true },
      // EL ESTADO, en vez de `is_active` (frente 27, D-03). DERIVADO, no columna: sale de las vidas
      // del proceso (`process_vigencias`, la tabla de abajo) y depende del dia en que se pregunta.
      // Se puede filtrar por el.
      { name: "estado", label: "Estado", type: "select", options: ["borrador", "programado", "vigente", "suprimido"], readOnly: true, virtual: true },
      { name: "active_version", label: "Configuración activa", type: "text", readOnly: true, virtual: true },
      { name: "active_definition_status", label: "Estado configuración", type: "text", readOnly: true, virtual: true },
      { name: "created_at", label: "Creado", type: "datetime", readOnly: true }
    ],
    searchFields: ["name", "slug"]
  },
  // LAS VIDAS DE UN PROCESO (frente 27, D-03): una fila por cada vez que ha regido. Poner un proceso
  // en vigor, suprimirlo y reactivarlo es crear o cerrar una fila de aqui. Las reglas --el fin lleva
  // origen, una reorganizacion exige acto, dos vidas no se solapan-- las impone la base.
  {
    table: "process_vigencias",
    // SOLO CONSULTA en el editor de /admin (2026-11-24): la lista sirve para ver todas las filas de
    // una vez, pero se escribe desde el modal del nodo, que avisa de lo que se cierra y pide
    // confirmar. Lo lee el FRONTEND para no ofrecer «Agregar», editar ni eliminar; el backend sigue
    // aceptando la escritura, porque ese modal guarda por este mismo editor.
    soloConsulta: "Se edita desde el mapa de procesos: abre el proceso y ve a «Vigencia».",
    label: "Vigencia de procesos",
    category: "Procesos",
    primaryKeys: ["id"],
    fields: [
      { name: "id", label: "ID", type: "number", readOnly: true },
      { name: "process_id", label: "Proceso", type: "number", required: true },
      { name: "vigente_desde", label: "Rige desde", type: "date", required: true },
      { name: "inicio_origen", label: "Origen del inicio", type: "select", options: ["carga_inicial", "reorganizacion", "correccion"], required: true },
      { name: "inicio_acto_id", label: "Acto del inicio", type: "number" },
      { name: "vigente_hasta", label: "Rige hasta", type: "date" },
      { name: "fin_origen", label: "Origen del fin", type: "select", options: ["carga_inicial", "reorganizacion", "correccion"] },
      { name: "fin_acto_id", label: "Acto del fin", type: "number" },
      { name: "created_at", label: "Creado", type: "datetime", readOnly: true }
    ],
    searchFields: []
  },
  // QUE SUCEDE A UN PROCESO SUPRIMIDO (frente 27, D-05): la misma forma que la de las unidades.
  {
    table: "process_equivalencias",
    // SOLO CONSULTA en el editor de /admin (2026-11-24): la lista sirve para ver todas las filas de
    // una vez, pero se escribe desde el modal del nodo, que avisa de lo que se cierra y pide
    // confirmar. Lo lee el FRONTEND para no ofrecer «Agregar», editar ni eliminar; el backend sigue
    // aceptando la escritura, porque ese modal guarda por este mismo editor.
    soloConsulta: "Se edita desde el mapa de procesos: abre el proceso que termina y ve a «Sucesores», en «Vigencia».",
    label: "Equivalencias de procesos",
    category: "Procesos",
    primaryKeys: ["id"],
    fields: [
      { name: "id", label: "ID", type: "number", readOnly: true },
      { name: "antecesor_vigencia_id", label: "Vida que termina", type: "number", required: true },
      { name: "sucesor_process_id", label: "Proceso que lo sucede", type: "number", required: true },
      { name: "registrado_por_person_id", label: "Registrado por", type: "number", readOnly: true, sello: "actor" },
      { name: "created_at", label: "Creado", type: "datetime", readOnly: true }
    ],
    searchFields: []
  },
  // DE QUE PROCESO CUELGA CADA PROCESO (frente 27, D-04): sustituye a `processes.parent_id`. Una
  // fila por arista, con fechas; cambiar de padre es cerrar una y abrir otra.
  {
    table: "process_relations",
    // SOLO CONSULTA en el editor de /admin (2026-11-24): la lista sirve para ver todas las filas de
    // una vez, pero se escribe desde el modal del nodo, que avisa de lo que se cierra y pide
    // confirmar. Lo lee el FRONTEND para no ofrecer «Agregar», editar ni eliminar; el backend sigue
    // aceptando la escritura, porque ese modal guarda por este mismo editor.
    soloConsulta: "Se edita desde el mapa de procesos: cambia el padre en «Datos», o une dos nodos.",
    label: "Relaciones de procesos",
    category: "Procesos",
    primaryKeys: ["id"],
    fields: [
      { name: "id", label: "ID", type: "number", readOnly: true },
      { name: "parent_process_id", label: "Proceso padre", type: "number", required: true },
      { name: "child_process_id", label: "Proceso hijo", type: "number", required: true },
      { name: "vigente_desde", label: "Rige desde", type: "date" },
      { name: "inicio_origen", label: "Origen del inicio", type: "select", options: ["carga_inicial", "reorganizacion", "correccion"] },
      { name: "inicio_acto_id", label: "Acto del inicio", type: "number" },
      { name: "vigente_hasta", label: "Rige hasta", type: "date" },
      { name: "fin_origen", label: "Origen del fin", type: "select", options: ["carga_inicial", "reorganizacion", "correccion"] },
      { name: "fin_acto_id", label: "Acto del fin", type: "number" },
      { name: "created_at", label: "Creado", type: "datetime", readOnly: true },
      { name: "updated_at", label: "Actualizado", type: "datetime", readOnly: true }
    ],
    searchFields: []
  },
  // EL ORDEN DE ESTE GRUPO ES LA CADENA DEL MODELO, NO EL ALFABETO NI LA ANTIGUEDAD.
  //
  // Las pestañas de `/admin` salen en el orden en que estan aqui (`AdminView.vue` solo agrupa por
  // `category`), asi que esta lista ES la lectura que hace la persona. Y la cadena es:
  //
  //     processes -> lineas -> ediciones_de_proceso -> periodos
  //      que se hace   quien lo debe,    como se hace,          el reparto EXTRA     cuando toca
  //                      y donde        en esta version
  //
  // Hasta el 2026-10-14 `ediciones_de_proceso` iba ANTES que `lineas`, que es el orden en que
  // se escribieron: la configuracion existe desde el principio y la linea nacio en el frente 25.
  // Pero desde P22 la configuracion CUELGA de la linea (`linea_id` NOT NULL, con la cascada ahi), asi
  // que la pestaña presentaba el hijo antes que el padre. Lo vio el dueño.
  {
    table: "lineas",
    label: "Líneas de proceso",
    category: "Procesos",
    primaryKeys: ["id"],
    fields: [
      { name: "id", label: "ID", type: "number", readOnly: true },
      { name: "process_id", label: "Proceso", type: "number", required: true },
      // EL NOMBRE LO ESCRIBE LA PERSONA, y es el cambio que trae la linea. El `code` de la serie se
      // DERIVABA con `slugify(cargo.name)`, asi que renombrar un cargo disparaba dos cascadas y la
      // etiqueta nunca decia lo que la obligacion es: «Informe de IF · Coordinadores de Carrera».
      { name: "nombre", label: "Nombre de la línea", type: "text", required: true },
      // LOS DOS EJES, JUNTOS. La serie admitia uno O el otro --su CHECK lo imponia-- y como los
      // cargos son genericos (`Coordinador`, no «Coordinador de Carrera»), el eje que no cabia habia
      // que ponerlo en la regla de reparto: la variacion estaba PARTIDA EN DOS TABLAS.
      { name: "cargo_id", label: "Cargo (vacío = cualquiera)", type: "number" },
      // EL TERCER ESTADO DEL «QUIEN» (frente 25, P26). Vivia en `process_target_rules`, que se
      // retiro: el cargo sabe decir «este cargo» y «cualquiera», y no sabe decir «el que manda
      // aqui», porque el cargo de la jefatura varia por tipo de unidad. Con `unit_head` la base
      // exige `cargo_id` vacio (`ck_lineas_jefatura_sin_cargo`): saber el cargo y pedir la jefatura
      // resuelve a la interseccion, que es casi siempre nadie.
      // ⚠️ SIN `required: true`, y es la misma leccion que `unit_type_id` lleva escrita tres lineas
      // mas abajo: el backend exige todo campo `required`, y esta columna tiene DEFAULT en la base.
      // Marcarla obligo a mandarla en cada alta --«Datos incompletos: Destinatario»-- y rompio el
      // alta de una linea que no la nombra. Lo cazo `test:char:run`.
      {
        name: "recipient_policy",
        label: "Destinatario",
        type: "select",
        options: ["all_matches", "unit_head"],
        defaultValue: "all_matches"
      },
      {
        name: "unit_scope_type",
        label: "Alcance",
        type: "select",
        options: ["all_units", "unit_type", "unit_exact"],
        defaultValue: "all_units",
        required: true
      },
      // ⚠️ SIN `required: true`, Y NO ES UN OLVIDO. `showWhen` es una pista del FRONTEND: el
      // backend exige todo campo `required` llegue o no su condición (`SqlAdminService`, «Datos
      // incompletos»). La serie tenía esta misma forma y pasaba sólo porque su hook rellenaba los
      // dos a `null` antes de la comprobación; al quitarle el hook, la misma declaración rechazaba
      // una línea legítima. La obligatoriedad CONDICIONAL vive donde puede ser condicional:
      // `lineaScopeConsistent` en `validation.js`, que además da el mensaje que explica cuál falta.
      { name: "unit_type_id", label: "Tipo de unidad", type: "number", showWhen: { field: "unit_scope_type", equals: "unit_type" } },
      { name: "unit_id", label: "Unidad", type: "number", showWhen: { field: "unit_scope_type", equals: "unit_exact" } },
      // «TODAS» ACOTADA POR NATURALEZA (frente 28). Vacio = todas, organos incluidos.
      {
        name: "unit_naturaleza",
        label: "Solo unidades",
        type: "select",
        options: ["jerarquica", "colegiado"],
        showWhen: { field: "unit_scope_type", equals: "all_units" }
      },
      // EL LINAJE: si la obligacion cambia de manos es OTRA linea, y esta columna lo declara.
      // Suceder a una linea OBLIGA a haberla retirado antes, y lo impone un disparador.
      { name: "linea_anterior_id", label: "Sucede a la línea", type: "number" },
      { name: "effective_from", label: "Vigencia desde", type: "date", required: true },
      { name: "effective_to", label: "Vigencia hasta", type: "date" },
      { name: "created_at", label: "Creado", type: "datetime", readOnly: true }
    ],
    searchFields: ["nombre", "unit_scope_type"]
  },
  {
    table: "ediciones_de_proceso",
    label: "Configuración de procesos",
    category: "Procesos",
    primaryKeys: ["id"],
    fields: [
      { name: "id", label: "ID", type: "number", readOnly: true },
      // SIN `process_id` (frente 25, P22): era una copia de `lineas.process_id`, y la fachada la
      // declaraba `required`, asi que la pantalla OBLIGABA a escribir un dato derivable — y nada
      // comprobaba que coincidiera con el de la linea elegida.
      { name: "linea_id", label: "Línea", type: "number", required: true },
      { name: "version", label: "Versión", type: "text", required: true },
      // DERIVADO, NO COLUMNA (frente 25, P23 — 2026-10-14): `nombre_configuracion(linea, version)`.
      // Era una copia de `lineas.nombre` que se quedaba atras al renombrar la linea --y que no
      // distinguia dos versiones de la misma linea--. Se llamaba «Nombre generado» porque habia una
      // rutina que lo generaba; ya no hay rutina, hay una derivacion.
      { name: "name", label: "Nombre", type: "text", readOnly: true, virtual: true },
      { name: "description", label: "Descripción", type: "textarea" },
      {
        name: "status",
        label: "Estado",
        type: "select",
        options: ["draft", "active", "retired"],
        defaultValue: "draft"
      },
      // Sin `required`: al nacer la pone la base si no llega (`trg_fechas_de_la_version`), y al activar
      // la vuelve a poner. Quien prepara un borrador no manda fecha (F25.P9.T21).
      { name: "effective_from", label: "Vigencia desde", type: "date" },
      { name: "effective_to", label: "Vigencia hasta", type: "date" },
      { name: "created_at", label: "Creado", type: "datetime", readOnly: true }
    ],
    searchFields: ["version", "name", "status"]
  },
  // AQUI ESTABA `process_target_rules`, y la tabla se retiro entera (frente 25, P26 — 2026-10-15):
  // lo ultimo que le quedaba era UNA columna con DOS valores, y los dos decian «quien», que es lo
  // que la LINEA ya declara. Hoy el afinado es `lineas.recipient_policy` y se edita donde se edita
  // la obligacion. Con la tabla se fue su pestaña «Reglas de alcance» de `/admin`.

  {
    table: "term_types",
    label: "Tipos de periodo",
    category: "Calendario",
    primaryKeys: ["id"],
    fields: [
      { name: "id", label: "ID", type: "number", readOnly: true },
      { name: "code", label: "Código", type: "text", required: true },
      { name: "name", label: "Nombre", type: "text", required: true },
      { name: "description", label: "Descripción", type: "textarea" },
      { name: "is_active", label: "Activo", type: "boolean", defaultValue: 1 },
      { name: "created_at", label: "Creado", type: "datetime", readOnly: true },
      { name: "updated_at", label: "Actualizado", type: "datetime", readOnly: true }
    ],
    searchFields: ["code", "name"]
  },
  {
    table: "terms",
    label: "Periodos",
    category: "Calendario",
    primaryKeys: ["id"],
    fields: [
      { name: "id", label: "ID", type: "number", readOnly: true },
      { name: "name", label: "Nombre", type: "text", required: true },
      { name: "term_type_id", label: "Tipo de periodo", type: "number", required: true },
      { name: "start_date", label: "Inicio", type: "date", required: true },
      { name: "end_date", label: "Fin", type: "date", required: true },
      { name: "is_active", label: "Activo", type: "boolean", defaultValue: 1 }
    ],
    searchFields: ["name"]
  },
  {
    table: "periodos_de_edicion",
    label: "Periodos del proceso",
    category: "Procesos",
    primaryKeys: ["id"],
    fields: [
      { name: "id", label: "ID", type: "number", readOnly: true },
      { name: "edicion_de_proceso_id", label: "Configuración", type: "number", required: true },
      { name: "term_type_id", label: "Tipo de periodo", type: "number", required: true },
      { name: "is_active", label: "Activo", type: "boolean", defaultValue: 1 },
      { name: "created_at", label: "Creado", type: "datetime", readOnly: true }
    ],
    searchFields: []
  },
  {
    table: "process_runs",
    label: "Corridas de proceso",
    category: "Tareas",
    primaryKeys: ["id"],
    fields: [
      { name: "id", label: "ID", type: "number", readOnly: true },
      { name: "edicion_de_proceso_id", label: "Configuración de proceso", type: "number", required: true },
      { name: "term_id", label: "Periodo", type: "number" },
      {
        name: "run_mode",
        label: "Origen de corrida",
        type: "select",
        options: ["automatic", "manual"],
        defaultValue: "manual"
      },
      { name: "source_run_id", label: "Corrida origen", type: "number", readOnly: true },
      { name: "created_by_user_id", label: "Creada por", type: "number" },
      { name: "reason", label: "Motivo", type: "textarea" },
      {
        name: "status",
        label: "Estado",
        type: "select",
        options: ["pending", "active", "completed", "cancelled"],
        defaultValue: "active"
      },
      { name: "created_at", label: "Creado", type: "datetime", readOnly: true },
      { name: "updated_at", label: "Actualizado", type: "datetime", readOnly: true }
    ],
    searchFields: ["run_mode", "status", "reason"]
  },
  {
    table: "tasks",
    label: "Tareas",
    category: "Tareas",
    primaryKeys: ["id"],
    fields: [
      { name: "id", label: "ID", type: "number", readOnly: true },
      {
        name: "edicion_de_proceso_id",
        label: "Configuración de proceso",
        type: "number",
        required: true
      },
      { name: "process_run_id", label: "Corrida de proceso", type: "number" },
      { name: "term_id", label: "Periodo", type: "number", required: true },
      { name: "scope_unit_id", label: "Unidad de alcance", type: "number" },
      { name: "description", label: "Descripción", type: "textarea" },
      { name: "start_date", label: "Inicio", type: "date", required: true },
      { name: "end_date", label: "Fin", type: "date" },
      {
        name: "status",
        label: "Estado",
        type: "select",
        options: ["pendiente", "en_proceso", "completada", "cancelada"],
        defaultValue: "pendiente"
      },
      { name: "created_at", label: "Creado", type: "datetime", readOnly: true }
    ],
    searchFields: ["status"]
  },
  {
    table: "task_items",
    label: "Entregables",
    category: "Tareas",
    primaryKeys: ["id"],
    fields: [
      { name: "id", label: "ID", type: "number", readOnly: true },
      { name: "task_id", label: "Tarea", type: "number", required: true },
      {
        name: "vinculo_id",
        label: "Entregable definido por proceso",
        type: "number"
        // SIN `required` desde el 2026-12-04 (D-40): un entregable de plantilla personal no tiene
        // vinculo, y con el campo obligatorio el formulario no dejaria guardarlo. Que al CREAR
        // desde aqui haga falta el vinculo lo exige `validateTableRules`: `edicion_id` es de solo
        // lectura, asi que por este editor solo nacen entregables de plantilla institucional.
      },
      // La plantilla PERSONAL del entregable, cuando no llega a ella por un vinculo. Nunca van las
      // dos, y ninguna en el encargo solo con instrucciones (D-50); la resuelve la vista
      // `plantilla_del_entregable`.
      { name: "edicion_id", label: "Plantilla personal (edición)", type: "number", readOnly: true },
      {
        name: "origen",
        label: "Origen",
        type: "select",
        options: ["lanzamiento", "persona"],
        defaultValue: "lanzamiento"
      },
      { name: "title", label: "Título", type: "text" },
      { name: "sort_order", label: "Orden", type: "number", defaultValue: 1 },
      { name: "created_by_person_id", label: "Creado por", type: "number" },
      { name: "source_task_item_id", label: "Entregable origen", type: "number", readOnly: true },
      { name: "target_unit_id", label: "Unidad destino", type: "number" },
      // Obligatorio: es el ancla del entregable. Sin puesto no hay quien responda.
      { name: "responsible_position_id", label: "Puesto responsable", type: "number", required: true },
      // SOLO LECTURA desde el 2026-08-23: es una CACHE de la tenencia vigente, y su unico escritor
      // es el trigger `trg_task_item_tenures_sync`. Escribirla desde aqui producia un estado que el
      // modelo dice que no existe —la cache diciendo una cosa y `task_item_tenures` otra— sin que
      // nada lo detectara. Para mover el responsable esta el traspaso:
      // `POST /admin/sql/task-items/:id/handover`.
      { name: "assigned_person_id", label: "Responsable (cache de la tenencia)", type: "number", readOnly: true },
      {
        name: "document_status",
        label: "Estado del documento",
        type: "select",
        options: [...DOCUMENT_STATUSES],
        defaultValue: "Inicial"
      },
      { name: "origin_unit_id", label: "Unidad origen", type: "number" },
      { name: "start_date", label: "Inicio entregable", type: "date", required: true },
      { name: "end_date", label: "Vencimiento entregable", type: "date" },
      { name: "user_started_at", label: "Inicio usuario", type: "datetime", readOnly: true },
      { name: "created_at", label: "Creado", type: "datetime", readOnly: true }
    ],
    searchFields: ["title"]
  },
  {
    // La TENENCIA de un entregable. Toda de solo lectura salvo el motivo: es una bitacora, y una
    // bitacora que se puede editar a mano deja de ser evidencia (misma leccion del defecto 1.10,
    // donde la causa del traspaso venia del cuerpo de la peticion). Se abre y se cierra por los
    // triggers y por el traspaso, nunca a mano.
    table: "task_item_tenures",
    label: "Tenencias de entregables",
    category: "Tareas",
    primaryKeys: ["id"],
    fields: [
      { name: "id", label: "ID", type: "number", readOnly: true },
      { name: "task_item_id", label: "Entregable", type: "number", readOnly: true },
      { name: "person_id", label: "Responsable (vacío = abandonado)", type: "number", readOnly: true },
      { name: "position_id", label: "En calidad de", type: "number", readOnly: true },
      { name: "started_at", label: "Desde", type: "datetime", readOnly: true },
      { name: "ended_at", label: "Hasta (vacío = vigente)", type: "datetime", readOnly: true },
      { name: "opened_by", label: "Causa", type: "text", readOnly: true },
      { name: "reason", label: "Motivo", type: "text" },
      { name: "performed_by_person_id", label: "Ejecutado por", type: "number", readOnly: true },
      { name: "created_at", label: "Creado", type: "datetime", readOnly: true }
    ],
    searchFields: ["reason"]
  },
  {
    table: "generadores_de_documento",
    label: "Generadores de documento",
    category: "Plantillas",
    primaryKeys: ["id"],
    fields: [
      { name: "id", label: "ID", type: "number", readOnly: true },
      { name: "code", label: "Código", type: "text", required: true },
      { name: "nombre", label: "Nombre", type: "text", required: true },
      { name: "description", label: "Descripción", type: "textarea" },
      // Un generador es siempre un servicio: `destino` es a quien se le pide el documento.
      { name: "destino", label: "Destino (cola o endpoint)", type: "text" },
      { name: "is_active", label: "Activo", type: "boolean", defaultValue: 1 },
      { name: "created_at", label: "Creado", type: "datetime", readOnly: true }
    ],
    searchFields: ["code", "nombre", "destino"]
  },
  {
    table: "ediciones_de_formato",
    label: "Plantillas documentales",
    category: "Plantillas",
    primaryKeys: ["id"],
    fields: [
      { name: "id", label: "ID", type: "number", readOnly: true },
      // Columna FISICA de `ediciones_de_formato` desde el frente 23 (F3.2). Antes se listaba aqui igual
      // pero el dato vivia en `formatos` y `SqlAdminService` lo traia por JOIN: la fachada ya
      // decia que este era su sitio.
      // Lo ve y lo asigna sólo quien tiene el recurso `generadores`, el administrador (D-41,
      // F25.P9.T12): `tablasLegibles` lo quita del meta a los demás. Se asigna por
      // `PATCH /ediciones_de_formato/:id/generador`, no por el editor genérico.
      { name: "generador_id", label: "Generador", type: "number", readOnly: true, recurso: "generadores" },
      { name: "owner_person_id", label: "Persona propietaria", type: "number", readOnly: true },
      // Solo lo lleva la plantilla personal, junto a su dueño (D-40): una institucional pertenece al
      // proceso que digan sus vinculos.
      { name: "owner_process_id", label: "Proceso de la plantilla personal", type: "number", readOnly: true },
      // LAS CUATRO DE ABAJO SON DEL FORMATO (`formatos`), no de la edición: la lista las trae
      // por JOIN (`TA_DELIV_COLS` en SqlAdminService), pero `update()` escribe en `ediciones_de_formato`, que no
      // las tiene. Editables, el editor genérico devolvía el error crudo de PostgreSQL («column
      // "propiedad" of relation "ediciones_de_formato" does not exist»), medido en F25.P9.T24. Se editan por
      // el modal de la plantilla y por renombrar la personal; aquí son de sólo lectura (F25.P9.T29).
      { name: "template_code", label: "Código", type: "text", readOnly: true },
      { name: "display_name", label: "Nombre", type: "text", readOnly: true },
      { name: "description", label: "Descripción", type: "textarea", readOnly: true },
      { name: "version", label: "Versión", type: "text", readOnly: true },
      {
        name: "propiedad",
        label: "Tipo de plantilla",
        type: "select",
        options: ["institucional", "personal"],
        defaultValue: "institucional",
        readOnly: true
      },
      {
        name: "lifecycle_state",
        label: "Estado",
        type: "select",
        options: ["draft", "published", "retired"],
        defaultValue: "published",
        readOnly: true
      },
      { name: "base_object_prefix", label: "Prefijo base", type: "text", required: true },
      { name: "archivos", label: "Formatos disponibles (JSON)", type: "textarea", required: true },
      { name: "content_hash", label: "Hash", type: "text" },
      { name: "parent_version_id", label: "Versión origen", type: "number", readOnly: true },
      { name: "created_at", label: "Creado", type: "datetime", readOnly: true }
    ],
    searchFields: ["template_code", "display_name", "version"]
  },
  {
    table: "vinculos",
    label: "Entregables del proceso",
    category: "Plantillas",
    primaryKeys: ["id"],
    fields: [
      { name: "id", label: "ID", type: "number", readOnly: true },
      { name: "edicion_de_proceso_id", label: "Configuración", type: "number", required: true },
      // Vacía sólo en la puerta para encargar (D-59): la base lo impone con su CHECK.
      { name: "edicion_id", label: "Plantilla documental", type: "number" },
      { name: "sort_order", label: "Orden", type: "number", defaultValue: 1 },
      {
        name: "emision",
        label: "Emisión",
        type: "select",
        options: ["unica", "multiple"],
        defaultValue: "unica"
      },
      {
        name: "recorrido",
        label: "Recorrido",
        type: "select",
        options: ["fijo", "libre"],
        defaultValue: "fijo"
      },
      { name: "created_at", label: "Creado", type: "datetime", readOnly: true }
    ],
    searchFields: ["emision", "recorrido"]
  },
  {
    table: "persons",
    label: "Usuarios",
    category: "Personas",
    primaryKeys: ["id"],
    fields: [
      { name: "id", label: "ID", type: "number", readOnly: true },
      { name: "first_name", label: "Nombre", type: "text", required: true },
      { name: "last_name", label: "Apellido", type: "text", required: true },
      { name: "nacionalidad_pais_id", label: "Nacionalidad", type: "number" },
      // Los datos personales del frente 20 (P2). `nacimiento_canton_id` se acota por
      // `nacimiento_pais_id`: el editor vacia el hijo cuando cambia el padre.
      { name: "fecha_nacimiento", label: "Fecha de nacimiento", type: "date" },
      { name: "nacimiento_pais_id", label: "País de nacimiento", type: "number" },
      { name: "nacimiento_canton_id", label: "Canton de nacimiento", type: "number", filterBy: { pais_id: "nacimiento_pais_id" }, showWhen: { field: "nacimiento_pais_id" } },
      { name: "sexo", label: "Sexo", type: "select", options: ["hombre", "mujer"] },
      { name: "estado_civil_id", label: "Estado civil", type: "number" },


      // ⚠️ AQUÍ HUBO SEIS CAMPOS VIRTUALES —documento, correo y teléfono— y se retiraron el
      // 2026-08-28, el mismo día que se pusieron.
      //
      // Rompían la premisa del editor genérico: UNA TABLA, UN FORMULARIO, SUS COLUMNAS. Y no había
      // dónde parar: si caben el correo y el teléfono, ¿por qué no las direcciones?
      //
      // Pero lo que los mató fue un defecto concreto: `beforeCreate` los desviaba a su tabla y
      // `beforeUpdate` NO. Al EDITAR una persona el formulario los mostraba y los DESCARTABA EN
      // SILENCIO — el mismo fallo que este repositorio lleva cinco veces persiguiendo.
      //
      // Los satélites se gestionan en sus propias pestañas de Usuarios, que existen desde que el
      // menú se deriva de `category`.
      { name: "password_hash", label: "Contraseña", type: "text", required: true },
      {
        name: "status",
        label: "Estado",
        type: "select",
        options: ["Inactivo", "Activo", "Verificado", "Reportado"],
        defaultValue: "Inactivo"
      },
      // De SÓLO LECTURA: guarda una referencia `s3://<bucket>/<objeto>`, no una ruta ni una URL.
      // Como caja de texto editable, un admin podía escribir cualquier cosa y dejar la foto rota.
      // Se sube por `PUT /users/:cedula/photo`, que la almacena y compone la referencia.
      { name: "photo_url", label: "Foto", type: "text", readOnly: true },
      // Columna CALCULADA (no existe en la tabla). Dice qué le falta a la cuenta para poder usarse:
      // sin documento no hay con qué iniciar sesión, y sin correo no hay a dónde escribirle. Se
      // resuelve en el SELECT de `SqlAdminService`, igual que `active_version` en
      // `processes`. Va como `virtual` para que el formulario no la ofrezca: no se edita, se
      // arregla dando de alta el documento o el correo en su pestaña.
      { name: "datos_faltantes", label: "Faltan", type: "text", readOnly: true, virtual: true, signal: "danger" },
      { name: "is_active", label: "Activo", type: "boolean", defaultValue: 1 },
      { name: "created_at", label: "Creado", type: "datetime", readOnly: true },
      { name: "updated_at", label: "Actualizado", type: "datetime", readOnly: true }
    ],
    searchFields: ["first_name", "last_name"]
  },
  {
    table: "direcciones",
    label: "Direcciones",
    category: "Personas",
    primaryKeys: ["id"],
    fields: [
      { name: "id", label: "ID", type: "number", readOnly: true },
      { name: "person_id", label: "Persona", type: "number", required: true },
      { name: "tipo", label: "Tipo", type: "select", options: ["residencia", "trabajo"], defaultValue: "residencia" },
      { name: "pais_id", label: "País", type: "number" },
      // La cadena territorial. `filterBy` acota el catálogo al nivel de arriba y `showWhen` no
      // enseña el de abajo hasta que hay por dónde empezar: sin esto «Portoviejo» aparecía al
      // teclear «port» aunque el país fuera España, y también «Portovelo», que es de El Oro.
      { name: "provincia_id", label: "Provincia", type: "number", filterBy: { pais_id: "pais_id" }, showWhen: { field: "pais_id", isSet: true } },
      { name: "canton_id", label: "Cantón", type: "number", filterBy: { provincia_id: "provincia_id" }, showWhen: { field: "provincia_id", isSet: true } },
      { name: "sector", label: "Sector", type: "text" },
      { name: "barrio", label: "Barrio", type: "text" },
      { name: "calle_primaria", label: "Calle primaria", type: "text" },
      { name: "calle_secundaria", label: "Calle secundaria", type: "text" },
      { name: "referencia", label: "Referencia", type: "text" },
      // Un punto no son dos números: se marca en el mapa. `geopoint` declara UN control para DOS
      // columnas. Las dos siguen declaradas —`buildPayload` recorre los campos, así que quitar
      // `longitud` de aquí dejaría la columna sin escribirse nunca—; la segunda sólo se marca como
      // `pairedWith` para que el formulario no la pinte por su cuenta.
      { name: "latitud", label: "Ubicación", type: "geopoint", pair: { lat: "latitud", lng: "longitud" } },
      { name: "longitud", label: "Longitud", type: "number", pairedWith: "latitud" },
      { name: "principal", label: "Principal", type: "boolean", defaultValue: 0 },
      { name: "is_active", label: "Activo", type: "boolean", defaultValue: 1 },
      { name: "created_at", label: "Creado", type: "datetime", readOnly: true },
      { name: "updated_at", label: "Actualizado", type: "datetime", readOnly: true }
    ],
    searchFields: ["calle_primaria", "referencia", "sector", "barrio"]
  },
  {
    table: "telefonos",
    label: "Teléfonos",
    category: "Personas",
    primaryKeys: ["id"],
    fields: [
      { name: "id", label: "ID", type: "number", readOnly: true },
      { name: "person_id", label: "Persona", type: "number", required: true },
      { name: "tipo", label: "Tipo", type: "select", options: ["personal", "trabajo"], defaultValue: "personal" },
      { name: "pais_id", label: "País", type: "number" },
      { name: "numero", label: "Número", type: "text", required: true },
      { name: "principal", label: "Principal", type: "boolean", defaultValue: 0 },
      { name: "is_active", label: "Activo", type: "boolean", defaultValue: 1 },
      { name: "created_at", label: "Creado", type: "datetime", readOnly: true },
      { name: "updated_at", label: "Actualizado", type: "datetime", readOnly: true }
    ],
    searchFields: ["numero"]
  },
  {
    table: "canales_mensajeria",
    label: "Canales de mensajería",
    category: "Personas",
    primaryKeys: ["id"],
    fields: [
      { name: "id", label: "ID", type: "number", readOnly: true },
      { name: "code", label: "Código", type: "text", required: true },
      { name: "name", label: "Nombre", type: "text", required: true },
      { name: "is_active", label: "Activo", type: "boolean", defaultValue: 1 },
      { name: "created_at", label: "Creado", type: "datetime", readOnly: true },
      { name: "updated_at", label: "Actualizado", type: "datetime", readOnly: true }
    ],
    searchFields: ["code", "name"]
  },
  {
    table: "telefono_canales",
    label: "Canales por teléfono",
    category: "Personas",
    primaryKeys: ["id"],
    fields: [
      { name: "id", label: "ID", type: "number", readOnly: true },
      { name: "telefono_id", label: "Teléfono", type: "number", required: true },
      { name: "canal_id", label: "Canal", type: "number", required: true },
      { name: "verificado", label: "Verificado", type: "boolean", defaultValue: 0 },
      { name: "verificado_at", label: "Verificado el", type: "datetime", readOnly: true },
      { name: "created_at", label: "Creado", type: "datetime", readOnly: true },
      { name: "updated_at", label: "Actualizado", type: "datetime", readOnly: true }
    ],
    searchFields: []
  },
  {
    table: "emails",
    label: "Correos",
    category: "Personas",
    primaryKeys: ["id"],
    fields: [
      { name: "id", label: "ID", type: "number", readOnly: true },
      { name: "person_id", label: "Persona", type: "number", required: true },
      { name: "tipo", label: "Tipo", type: "select", options: ["personal", "institucional"], defaultValue: "institucional" },
      { name: "direccion", label: "Dirección", type: "email", required: true },
      { name: "verificado", label: "Verificado", type: "boolean", defaultValue: 0 },
      { name: "verificado_at", label: "Verificado el", type: "datetime", readOnly: true },
      { name: "principal", label: "Principal", type: "boolean", defaultValue: 0 },
      { name: "is_active", label: "Activo", type: "boolean", defaultValue: 1 },
      { name: "created_at", label: "Creado", type: "datetime", readOnly: true },
      { name: "updated_at", label: "Actualizado", type: "datetime", readOnly: true }
    ],
    searchFields: ["direccion"]
  },
  {
    table: "documentos_identidad",
    label: "Documentos de identidad",
    category: "Personas",
    primaryKeys: ["id"],
    fields: [
      { name: "id", label: "ID", type: "number", readOnly: true },
      { name: "person_id", label: "Persona", type: "number", required: true },
      // Las cuatro clases, como en `emails`/`telefonos`/`direcciones`: un `select` cerrado y no una
      // clave ajena a un catalogo de cuatro filas. La VISA no es un documento de identidad -- no dice
      // quien eres, dice que se te permite estar-- pero necesita lo mismo que las otras tres, y como
      // FILA PROPIA: un pasaporte caduca en 2030 y su visa en 2027.
      {
        name: "tipo",
        label: "Tipo",
        type: "select",
        options: ["documento_nacional", "documento_extranjero", "pasaporte", "visa"],
        defaultValue: "documento_nacional",
        required: true
      },
      // Solo para las visas, y el CHECK del esquema lo garantiza.
      { name: "categoria_visa_id", label: "Categoría de visa", type: "number", showWhen: { field: "tipo", equals: "visa" } },
      // El país emisor se pregunta para todo MENOS el nacional, que lo hereda de la institución.
      // Preguntarlo ahí invitaría a poner otro y a romper la unicidad (tipo, país, número).
      // ⚠️ NO lleva `required`, aunque en la base sea NOT NULL, y no es un descuido.
      //
      // La validación de `required` del CRUD no mira el `showWhen`: exigiria un campo que el
      // formulario NO ENSEÑA para el documento nacional, y ese es justo el caso en el que lo pone
      // el trigger `trg_documentos_pais_nacional`. Marcarlo obligatorio hacia imposible dar de alta
      // un documento nacional desde /admin.
      //
      // Quien lo exige es la base, que es quien sabe cuando falta de verdad — despues de que los
      // triggers hayan puesto lo suyo. El mensaje lo traduce `errors/sqlErrors.js`.
      { name: "pais_id", label: "País emisor", type: "number", showWhen: { field: "tipo", not: "documento_nacional" } },
      { name: "numero", label: "Número", type: "text", required: true },
      { name: "verificado", label: "Verificado", type: "boolean", defaultValue: 0 },
      { name: "verificado_at", label: "Verificado el", type: "datetime", readOnly: true },
      { name: "emitido_el", label: "Emitido el", type: "date" },
      { name: "expira_el", label: "Expira el", type: "date" },
      { name: "escaneo_ref", label: "Escaneo (referencia el almacén)", type: "text", readOnly: true },
      { name: "escaneo_subido_at", label: "Escaneo subido el", type: "datetime", readOnly: true },
      { name: "principal", label: "Principal", type: "boolean", defaultValue: 0 },
      { name: "is_active", label: "Activo", type: "boolean", defaultValue: 1 },
      { name: "created_at", label: "Creado", type: "datetime", readOnly: true },
      { name: "updated_at", label: "Actualizado", type: "datetime", readOnly: true }
    ],
    searchFields: ["numero"]
  },
  // El genero y la etnia, fuera de `persons` desde P8: la LOPDP (Art. 4) los cuenta entre los datos
  // sensibles, y `persons` la leen nueve roles. Una fila por persona, con `person_id` de clave.
  {
    table: "persona_autoidentificacion",
    label: "Autoidentificacion",
    category: "Personas",
    primaryKeys: ["person_id"],
    fields: [
      { name: "person_id", label: "Persona", type: "number", required: true },
      { name: "genero_id", label: "Genero", type: "number" },
      { name: "autoidentificacion_etnica_id", label: "Autoidentificacion etnica", type: "number" },
      { name: "created_at", label: "Creado", type: "datetime", readOnly: true },
      { name: "updated_at", label: "Actualizado", type: "datetime", readOnly: true }
    ],
    searchFields: []
  },
  // La bitacora de accesos sensibles. TODO de solo lectura, y el hook de tableHooks.js rechaza el alta:
  // aqui solo se CONSULTA quien leyo o cambio lo de quien.
  {
    table: "accesos_sensibles",
    label: "Bitácora de accesos",
    category: "Seguridad",
    primaryKeys: ["id"],
    fields: [
      { name: "id", label: "ID", type: "number", readOnly: true },
      { name: "ocurrido_at", label: "Cuando", type: "datetime", readOnly: true },
      { name: "titular_person_id", label: "Titular", type: "number", readOnly: true },
      { name: "actor_person_id", label: "Quien accedio", type: "number", readOnly: true },
      { name: "recurso", label: "Recurso", type: "text", readOnly: true },
      { name: "tabla", label: "Tabla", type: "text", readOnly: true },
      { name: "registro_id", label: "Registro", type: "number", readOnly: true },
      { name: "accion", label: "Acción", type: "text", readOnly: true },
      { name: "detalle", label: "Detalle", type: "textarea", readOnly: true },
      { name: "ip", label: "IP", type: "text", readOnly: true }
    ],
    searchFields: ["tabla", "recurso", "accion"]
  },
  {
    table: "roles",
    label: "Roles",
    category: "Seguridad",
    primaryKeys: ["id"],
    fields: [
      { name: "id", label: "ID", type: "number", readOnly: true },
      // El codigo lo pone el catalogo (rbacCatalog.js) y no cambia (trg_roles_codigo_fijo).
      { name: "code", label: "Código", type: "text", readOnly: true },
      { name: "name", label: "Nombre", type: "text", required: true },
      { name: "description", label: "Descripción", type: "textarea" },
      { name: "is_active", label: "Activo", type: "boolean", defaultValue: 1 }
    ],
    searchFields: ["code", "name"]
  },
  {
    table: "cargo_role_map",
    label: "Mapa cargo-rol",
    category: "Seguridad",
    primaryKeys: ["id"],
    fields: [
      { name: "id", label: "ID", type: "number", readOnly: true },
      { name: "cargo_id", label: "Cargo", type: "number", required: true },
      { name: "role_id", label: "Rol", type: "number", required: true }
    ],
    searchFields: []
  },
  {
    table: "permissions",
    label: "Permisos",
    category: "Seguridad",
    primaryKeys: ["id"],
    fields: [
      { name: "id", label: "ID", type: "number", readOnly: true },
      { name: "code", label: "Código", type: "text", required: true },
      { name: "description", label: "Descripción", type: "textarea" }
    ],
    searchFields: ["code", "description"]
  },
  {
    table: "role_permissions",
    label: "Permisos por rol",
    category: "Seguridad",
    primaryKeys: ["id"],
    fields: [
      { name: "id", label: "ID", type: "number", readOnly: true },
      { name: "role_id", label: "Rol", type: "number", required: true },
      { name: "permission_id", label: "Permiso", type: "number", required: true }
    ],
    searchFields: []
  },
  {
    table: "role_assignments",
    label: "Asignaciones de rol",
    category: "Seguridad",
    primaryKeys: ["id"],
    fields: [
      { name: "id", label: "ID", type: "number", readOnly: true },
      { name: "person_id", label: "Persona", type: "number", required: true },
      { name: "role_id", label: "Rol", type: "number", required: true },
      { name: "unit_id", label: "Unidad", type: "number", required: true },
      { name: "derived_from_assignment_id", label: "Derivado de ocupación", type: "number" },
      {
        name: "source",
        label: "Origen",
        type: "select",
        options: ["manual", "derived"],
        defaultValue: "manual"
      },
      { name: "max_depth", label: "Profundidad", type: "number", defaultValue: 0 },
      { name: "start_date", label: "Inicio", type: "date", required: true },
      { name: "end_date", label: "Fin", type: "date" },
      { name: "is_current", label: "Actual", type: "boolean", defaultValue: 1 },
      { name: "current_flag", label: "Marca actual", type: "boolean", readOnly: true },
      { name: "assigned_at", label: "Asignado", type: "datetime", readOnly: true },
      { name: "revoked_at", label: "Revocado", type: "datetime" },
      { name: "revoked_reason", label: "Motivo", type: "text" }
    ],
    searchFields: []
  },
  {
    table: "role_assignment_relation_types",
    label: "Relaciones de asignación de rol",
    category: "Seguridad",
    primaryKeys: ["id"],
    fields: [
      { name: "id", label: "ID", type: "number", readOnly: true },
      { name: "relation_type_id", label: "Tipo de relación", type: "number", required: true },
      { name: "role_assignment_id", label: "Asignación de rol", type: "number", required: true }
    ],
    searchFields: []
  },
  {
    table: "cargos",
    label: "Cargos",
    category: "Estructura",
    primaryKeys: ["id"],
    fields: [
      { name: "id", label: "ID", type: "number", readOnly: true },
      { name: "code", label: "Código", type: "text", required: true },
      { name: "name", label: "Nombre", type: "text", required: true },
      { name: "description", label: "Descripción", type: "textarea" },
      { name: "is_active", label: "Activo", type: "boolean", defaultValue: 1 }
    ],
    searchFields: ["code", "name"]
  },
  {
    table: "unit_positions",
    label: "Puestos",
    category: "Estructura",
    primaryKeys: ["id"],
    fields: [
      { name: "id", label: "ID", type: "number", readOnly: true },
      { name: "unit_id", label: "Unidad", type: "number", required: true },
      { name: "cargo_id", label: "Cargo", type: "number", required: true },
      { name: "slot_no", label: "Plaza", type: "number", required: true },
      { name: "title", label: "Título", type: "text" },
      { name: "profile", label: "Perfil (JSON)", type: "textarea", json: true },
      {
        name: "position_type",
        label: "Tipo de puesto",
        type: "select",
        options: ["real", "promocion", "simbolico"],
        defaultValue: "real"
      },
      // EL ESTADO, en vez de `is_active` (frente 27, D-03). DERIVADO, no columna: sale de las vidas
      // del puesto (`position_vigencias`, la tabla de abajo) y depende del dia en que se pregunta.
      { name: "estado", label: "Estado", type: "select", options: ["borrador", "programado", "vigente", "suprimido"], readOnly: true, virtual: true },
      { name: "is_unit_head", label: "Jefe de la unidad", type: "boolean", defaultValue: 0 },
      // EL ASIENTO POR DERECHO PROPIO (frente 28, D-08): vacio en casi todos. Con un puesto aqui,
      // este lo ocupa quien ocupe aquel, y la base copia cada entrada y cada salida.
      { name: "origen_position_id", label: "Lo ocupa quien ocupe", type: "number" },
      { name: "created_at", label: "Creado", type: "datetime", readOnly: true },
      { name: "updated_at", label: "Actualizado", type: "datetime", readOnly: true }
    ],
    searchFields: ["title"]
  },
  // LAS VIDAS DE UN PUESTO (frente 27, D-03): una fila por cada vez que ha regido.
  {
    table: "position_vigencias",
    // SOLO CONSULTA en el editor de /admin (2026-11-24): la lista sirve para ver todas las filas de
    // una vez, pero se escribe desde el modal del nodo, que avisa de lo que se cierra y pide
    // confirmar. Lo lee el FRONTEND para no ofrecer «Agregar», editar ni eliminar; el backend sigue
    // aceptando la escritura, porque ese modal guarda por este mismo editor.
    soloConsulta: "Se edita desde el organigrama: abre la unidad, edita el puesto y ve a «Vigencia».",
    label: "Vigencia de puestos",
    category: "Estructura",
    primaryKeys: ["id"],
    fields: [
      { name: "id", label: "ID", type: "number", readOnly: true },
      { name: "position_id", label: "Puesto", type: "number", required: true },
      { name: "vigente_desde", label: "Rige desde", type: "date", required: true },
      { name: "inicio_origen", label: "Origen del inicio", type: "select", options: ["carga_inicial", "reorganizacion", "correccion"], required: true },
      { name: "inicio_acto_id", label: "Acto del inicio", type: "number" },
      { name: "vigente_hasta", label: "Rige hasta", type: "date" },
      { name: "fin_origen", label: "Origen del fin", type: "select", options: ["carga_inicial", "reorganizacion", "correccion"] },
      { name: "fin_acto_id", label: "Acto del fin", type: "number" },
      { name: "created_at", label: "Creado", type: "datetime", readOnly: true }
    ],
    searchFields: []
  },
  // QUE SUCEDE A UN PUESTO SUPRIMIDO (frente 27, D-05): la misma forma que la de las unidades.
  {
    table: "position_equivalencias",
    // SOLO CONSULTA en el editor de /admin (2026-11-24): la lista sirve para ver todas las filas de
    // una vez, pero se escribe desde el modal del nodo, que avisa de lo que se cierra y pide
    // confirmar. Lo lee el FRONTEND para no ofrecer «Agregar», editar ni eliminar; el backend sigue
    // aceptando la escritura, porque ese modal guarda por este mismo editor.
    soloConsulta: "Se edita desde el organigrama: edita el puesto que termina y ve a «Sucesores», en «Vigencia».",
    label: "Equivalencias de puestos",
    category: "Estructura",
    primaryKeys: ["id"],
    fields: [
      { name: "id", label: "ID", type: "number", readOnly: true },
      { name: "antecesor_vigencia_id", label: "Vida que termina", type: "number", required: true },
      { name: "sucesor_position_id", label: "Puesto que lo sucede", type: "number", required: true },
      { name: "registrado_por_person_id", label: "Registrado por", type: "number", readOnly: true, sello: "actor" },
      { name: "created_at", label: "Creado", type: "datetime", readOnly: true }
    ],
    searchFields: []
  },
  {
    table: "position_assignments",
    label: "Ocupaciones",
    category: "Estructura",
    primaryKeys: ["id"],
    fields: [
      { name: "id", label: "ID", type: "number", readOnly: true },
      { name: "position_id", label: "Puesto", type: "number", required: true },
      { name: "person_id", label: "Persona", type: "number", required: true },
      { name: "start_date", label: "Inicio", type: "date", required: true },
      { name: "end_date", label: "Fin", type: "date" },
      { name: "is_current", label: "Actual", type: "boolean", defaultValue: 1 },
      { name: "current_flag", label: "Marca actual", type: "boolean", readOnly: true },
      { name: "principal", label: "Principal", type: "boolean", defaultValue: 0 },
      { name: "created_at", label: "Creado", type: "datetime", readOnly: true },
      { name: "updated_at", label: "Actualizado", type: "datetime", readOnly: true }
    ],
    searchFields: []
  },
  // `documents` VIVIO AQUI hasta el 2026-08-23. Era una cascara 1:1 sobre `task_items` sin ni una
  // columna propia: `status` y `origin_unit_id` se mudaron al entregable, y `owner_person_id`,
  // `title` y `comments_thread_ref` se retiraron por ser copia, letra muerta y fosil. Las versiones
  // cuelgan ahora del entregable.
  {
    // La BITACORA de subidas: una fila por correccion del archivo. Toda de solo lectura salvo la
    // nota — es evidencia de quien elaboro que, y una evidencia editable a mano deja de serlo.
    table: "document_version_uploads",
    label: "Subidas del entregable",
    category: "Documentos",
    primaryKeys: ["id"],
    fields: [
      { name: "id", label: "ID", type: "number", readOnly: true },
      { name: "document_version_id", label: "Versión (ronda)", type: "number", readOnly: true },
      { name: "minor", label: "Corrección", type: "number", readOnly: true },
      { name: "file_name", label: "Archivo", type: "text", readOnly: true },
      { name: "file_path", label: "Ruta", type: "text", readOnly: true },
      { name: "mime_type", label: "Tipo", type: "text", readOnly: true },
      { name: "size_bytes", label: "Tamano", type: "number", readOnly: true },
      { name: "uploaded_by_person_id", label: "Subido por", type: "number", readOnly: true },
      { name: "note", label: "Nota", type: "text" },
      { name: "created_at", label: "Subido", type: "datetime", readOnly: true }
    ],
    searchFields: ["file_name"]
  },
  {
    table: "document_versions",
    label: "Versiones de documento",
    category: "Documentos",
    primaryKeys: ["id"],
    fields: [
      { name: "id", label: "ID", type: "number", readOnly: true },
      { name: "task_item_id", label: "Entregable", type: "number", required: true },
      // La RONDA. Las correcciones no se editan aqui: son filas de `document_version_uploads`.
      { name: "version", label: "Versión (ronda)", type: "number", defaultValue: "1", required: true },
      { name: "version_minor", label: "Corrección vigente", type: "number", readOnly: true },
      { name: "version_label", label: "Versión", type: "text", readOnly: true },
      { name: "edicion_id", label: "Artifact", type: "number" },
      { name: "payload_hash", label: "Hash payload", type: "text", readOnly: true },
      { name: "payload_object_path", label: "Ruta payload", type: "text", readOnly: true },
      { name: "working_file_path", label: "Ruta working", type: "text" },
      { name: "final_file_path", label: "Ruta final", type: "text" },
      { name: "format", label: "Formato", type: "text", readOnly: true },
      { name: "render_engine", label: "Motor de render", type: "text", readOnly: true },
      {
        name: "status",
        label: "Estado",
        type: "select",
        options: [...DOCUMENT_VERSION_STATUSES],
        defaultValue: "Borrador"
      },
      { name: "created_at", label: "Creado", type: "datetime", readOnly: true }
    ],
    searchFields: ["payload_hash", "payload_object_path", "format", "render_engine", "status"]
  },
  {
    table: "document_signatures",
    label: "Firmas de documento",
    category: "Documentos",
    primaryKeys: ["id"],
    fields: [
      { name: "id", label: "ID", type: "number", readOnly: true },
      { name: "turno_id", label: "Turno", type: "number" },
      { name: "document_version_id", label: "Versión documento", type: "number", required: true },
      { name: "signer_user_id", label: "Firmante", type: "number", required: true },
      { name: "signature_status_id", label: "Estado firma", type: "number", required: true },
      { name: "note_short", label: "Nota", type: "textarea" },
      { name: "signed_file_path", label: "Ruta firmada", type: "text" },
      { name: "signed_at", label: "Firmado", type: "datetime" },
      { name: "created_at", label: "Creado", type: "datetime", readOnly: true }
    ],
    searchFields: ["signature_status_id"]
  },
  // ── EL RECORRIDO UNIFICADO (frente 24, fase 4) ────────────────────────────────────────────────
  // Las cuatro que sustituyen a las ocho. Se exponen en el editor generico por el mismo motivo que
  // las viejas: son registros tecnicos que hay que poder consultar y, en soporte, corregir.
  {
    table: "pasos_declarados",
    label: "Pasos declarados",
    category: "Plantillas",
    primaryKeys: ["id"],
    fields: [
      { name: "id", label: "ID", type: "number", readOnly: true },
      { name: "accion", label: "Acción", type: "select", options: ["entrega", "firma"], required: true },
      { name: "edicion_id", label: "Edición", type: "number" },
      { name: "task_item_id", label: "Entregable", type: "number" },
      { name: "orden", label: "Orden", type: "number", required: true },
      { name: "code", label: "Código", type: "text" },
      { name: "nombre", label: "Nombre", type: "text" },
      { name: "created_at", label: "Creado", type: "datetime", readOnly: true }
    ],
    searchFields: ["code", "nombre"]
  },
  {
    table: "participantes_declarados",
    label: "Participantes declarados",
    category: "Plantillas",
    primaryKeys: ["id"],
    fields: [
      { name: "id", label: "ID", type: "number", readOnly: true },
      { name: "paso_id", label: "Paso", type: "number", required: true },
      { name: "orden", label: "Orden", type: "number", required: true, defaultValue: 1 },
      {
        name: "resolver_type",
        label: "Resolución",
        type: "select",
        options: ["task_assignee", "specific_person", "cargo_in_scope", "ancestor_unit_head"],
        defaultValue: "task_assignee"
      },
      { name: "persona_id", label: "Persona", type: "number" },
      { name: "cargo_id", label: "Cargo", type: "number" },
      // SIN `defaultValue` (F25.P5.T7): el alcance sólo existe con `cargo_in_scope`; en los otros
      // resolutores va vacío y la base rechaza la fila que lo lleve (`ck_participantes_ambito`).
      {
        name: "unit_scope_type",
        label: "Alcance de unidad",
        type: "select",
        options: ["unit_exact", "context_exact", "unit_type", "all_units"]
      },
      { name: "unit_id", label: "Unidad", type: "number" },
      { name: "unit_type_id", label: "Tipo de unidad", type: "number" },
      { name: "relation_type_id", label: "Tipo de relación", type: "number" },
      { name: "niveles", label: "Niveles hacia arriba", type: "number" },
      { name: "slot", label: "Hueco de firma", type: "text" },
      { name: "created_at", label: "Creado", type: "datetime", readOnly: true }
    ],
    searchFields: ["slot"]
  },
  {
    table: "recorridos",
    label: "Recorridos",
    category: "Recorrido",
    primaryKeys: ["id"],
    fields: [
      { name: "id", label: "ID", type: "number", readOnly: true },
      { name: "document_version_id", label: "Versión documento", type: "number", required: true },
      { name: "accion", label: "Acción", type: "select", options: ["entrega", "firma"], required: true },
      {
        name: "estado",
        label: "Estado",
        type: "select",
        options: ["pendiente", "en_progreso", "completado", "rechazado", "cancelado"],
        defaultValue: "pendiente"
      },
      { name: "paso_actual", label: "Paso actual", type: "number" },
      { name: "created_at", label: "Creado", type: "datetime", readOnly: true },
      { name: "updated_at", label: "Actualizado", type: "datetime", readOnly: true }
    ],
    searchFields: ["estado"]
  },
  {
    table: "turnos",
    label: "Turnos",
    category: "Recorrido",
    primaryKeys: ["id"],
    fields: [
      { name: "id", label: "ID", type: "number", readOnly: true },
      { name: "recorrido_id", label: "Recorrido", type: "number", required: true },
      { name: "accion", label: "Acción", type: "select", options: ["entrega", "firma"], required: true },
      { name: "participante_id", label: "Participante", type: "number", required: true },
      { name: "persona_id", label: "Persona", type: "number" },
      { name: "puesto_id", label: "Puesto desde el que se convoca", type: "number" },
      {
        name: "estado",
        label: "Estado",
        type: "select",
        options: ["pendiente", "en_progreso", "completado", "rechazado", "devuelto", "cancelado"],
        defaultValue: "pendiente"
      },
      { name: "manual", label: "Manual", type: "boolean", defaultValue: 0 },
      { name: "solicitado", label: "Solicitado", type: "datetime", readOnly: true },
      { name: "notificado", label: "Notificado", type: "datetime" },
      { name: "respondido", label: "Respondido", type: "datetime" },
      { name: "nota_respuesta", label: "Respuesta", type: "textarea" }
    ],
    searchFields: ["estado"]
  },
  {
    table: "signature_statuses",
    label: "Estados de firma",
    category: "Firmas",
    primaryKeys: ["id"],
    fields: [
      { name: "id", label: "ID", type: "number", readOnly: true },
      { name: "code", label: "Código", type: "text", required: true },
      { name: "name", label: "Nombre", type: "text", required: true },
      { name: "description", label: "Descripción", type: "textarea" },
      { name: "is_active", label: "Activo", type: "boolean", defaultValue: 1 },
      { name: "created_at", label: "Creado", type: "datetime", readOnly: true }
    ],
    searchFields: ["code", "name"]
  },
  {
    table: "vacancies",
    label: "Vacantes",
    category: "Contratos",
    primaryKeys: ["id"],
    fields: [
      { name: "id", label: "ID", type: "number", readOnly: true },
      { name: "position_id", label: "Puesto", type: "number", required: true },
      { name: "title", label: "Título", type: "text", required: true },
      { name: "category", label: "Categoría", type: "text" },
      {
        name: "dedication",
        label: "Dedicación",
        type: "select",
        options: ["TC", "MT", "TP"],
        required: true
      },
      {
        name: "relation_type",
        label: "Relación",
        type: "select",
        options: ["dependencia", "servicios", "promocion"],
        required: true
      },
      {
        name: "status",
        label: "Estado",
        type: "select",
        options: ["abierta", "cubierta", "cerrada", "cancelada"],
        defaultValue: "abierta"
      },
      { name: "created_at", label: "Creado", type: "datetime", readOnly: true }
    ],
    searchFields: ["title", "category", "status"]
  },
  {
    table: "vacancy_visibility",
    label: "Visibilidad de vacante",
    category: "Contratos",
    primaryKeys: ["id"],
    fields: [
      { name: "id", label: "ID", type: "number", readOnly: true },
      { name: "vacancy_id", label: "Vacante", type: "number", required: true },
      { name: "unit_id", label: "Unidad", type: "number" },
      { name: "role_id", label: "Rol", type: "number" },
      { name: "created_at", label: "Creado", type: "datetime", readOnly: true }
    ],
    searchFields: []
  },
  {
    table: "contracts",
    label: "Contratos",
    category: "Contratos",
    primaryKeys: ["id"],
    fields: [
      { name: "id", label: "ID", type: "number", readOnly: true },
      { name: "person_id", label: "Persona", type: "number", required: true },
      { name: "position_id", label: "Puesto", type: "number", required: true },
      {
        name: "relation_type",
        label: "Relación",
        type: "select",
        options: ["dependencia", "servicios", "promocion"],
        required: true
      },
      {
        name: "dedication",
        label: "Dedicación",
        type: "select",
        options: ["TC", "MT", "TP"],
        required: true
      },
      { name: "start_date", label: "Inicio", type: "date", required: true },
      { name: "end_date", label: "Fin", type: "date" },
      {
        name: "status",
        label: "Estado",
        type: "select",
        options: ["activo", "finalizado", "cancelado"],
        defaultValue: "activo"
      },
      { name: "created_at", label: "Creado", type: "datetime", readOnly: true }
    ],
    searchFields: ["status"]
  },
  
];

export const SQL_TABLE_MAP = Object.fromEntries(SQL_TABLES.map((table) => [table.table, table]));
