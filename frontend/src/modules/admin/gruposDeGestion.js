// LOS GRUPOS DE LA GESTIÓN: una sola lista para la pantalla de gestión y para el aside.
//
// Vivían dentro de `AdminView.vue`. Desde F33.P3.T4 (D-26) el aside de TODAS las pantallas enseña
// «Gestión de procesos» y «Gestión del sistema» con estos mismos grupos, así que la lista sale aquí y
// la leen los dos: si un grupo cambia de categorías, cambia en el menú y en la pantalla a la vez.
//
// La PERTENENCIA de cada tabla la pone el backend (`category` en `/admin/sql/meta`); aquí sólo se dice
// qué categorías junta cada grupo. `main` y `support` son las de arriba y las de apoyo («Relaciones y
// soporte»). Procesos es lo que se DECLARA, Tareas lo que se DISPARA y Documentos lo que se PRODUCE.
import axios from "@/core/services/httpClient";
import { API_ROUTES } from "@/core/config/apiConfig";
import {
  canReadAdminTable,
  canWriteAdminTable,
  isTraceabilityTable,
  registrarRecursosDeTablas
} from "@/core/utils/accessControl.js";

export const TODOS_LOS_GRUPOS = Object.freeze([
  { key: "institucion", label: "Institución", main: ["Estructura", "Geografia", "Calendario"], support: [] },
  { key: "procesos",    label: "Procesos",    main: ["Procesos", "Plantillas"], support: [] },
  { key: "tareas",      label: "Tareas",      main: ["Tareas"], support: [] },
  // La categoría «Entrega» murió el 2026-10-09; la sustituye «Recorrido», que va aquí con «Firmas».
  // Desde el 2026-12-01 «Recorrido» es sólo lo que escribe el sistema (recorridos, turnos): los pasos y
  // participantes DECLARADOS son configuración de la plantilla y van en «Plantillas» (F33.P3.T13).
  { key: "documentos",  label: "Documentos",  main: ["Documentos"], support: ["Recorrido", "Firmas"] },
  { key: "usuarios",    label: "Usuarios",    main: ["Personas", "VocabularioPersona"], support: [] },
  { key: "contratos",   label: "Contratos",   main: ["Contratos"], support: [] },
  { key: "seguridad",   label: "Seguridad",   main: ["Seguridad"], support: [] }
]);

/**
 * Qué grupos enseña cada ámbito, en su orden, bajo qué ruta, y si enseña lo que escribe el sistema.
 *
 * EL ADMINISTRADOR GESTIONA TODO DESDE /admin (F33.P3.T9, ampliación de D-26): el ámbito `sistema`
 * lleva los siete grupos y, en cada sección, a la derecha las tablas que escribe el sistema
 * (`trazabilidad`). El ámbito `procesos` (/procesos) es sólo de quien configura procesos sin
 * administrar el sistema, y enseña sólo lo que esa cuenta edita: sin trazabilidad.
 */
export const AMBITOS_DE_GESTION = Object.freeze({
  sistema: { ruta: "admin", grupos: TODOS_LOS_GRUPOS.map((grupo) => grupo.key), trazabilidad: true },
  procesos: { ruta: "process-management", grupos: ["procesos", "tareas", "documentos"], trazabilidad: false }
});

export const gruposDelAmbito = (ambito) =>
  TODOS_LOS_GRUPOS.filter((grupo) => AMBITOS_DE_GESTION[ambito]?.grupos.includes(grupo.key));

// Slug de URL: el nombre humano en vez de la clave interna, derivado de la etiqueta.
export const slugifySection = (value) =>
  String(value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");

// LA REGLA DE QUÉ SE ENSEÑA EN LA GESTIÓN (F33.P3.T2, regla 2 de D-21): las tablas que la cuenta
// puede ESCRIBIR. Un grupo sin ninguna desaparece.
export const tablasEscribibles = (tablas = [], user) =>
  tablas.filter((tabla) => canWriteAdminTable(tabla.table, user));

// LAS DOS COLUMNAS DE UNA SECCIÓN (F33.P3.T9). A la izquierda, lo que edita una persona: las tablas
// que no son de trazabilidad y que la cuenta puede escribir. A la derecha, lo que escribe el sistema
// (`TRACEABILITY_TABLES`): basta con LEERLAS, porque nadie las escribe a mano --el Administrador sólo
// lee `accesos_sensibles`, y aun así es suya--.
export const tablasEditables = (tablas = [], user) =>
  tablasEscribibles(tablas, user).filter((tabla) => !isTraceabilityTable(tabla.table));

export const tablasDelSistema = (tablas = [], user) =>
  tablas.filter((tabla) => isTraceabilityTable(tabla.table) && canReadAdminTable(tabla.table, user));

/** Lo que enseña un ámbito: lo editable y, si el ámbito la lleva, la trazabilidad legible. */
export const tablasDelAmbito = (ambito, tablas = [], user) => [
  ...tablasEditables(tablas, user),
  ...(AMBITOS_DE_GESTION[ambito]?.trazabilidad ? tablasDelSistema(tablas, user) : [])
];

// UNA SECCIÓN SIN NADA QUE ENSEÑAR NO SE ABRE (F33.P4.T4). Quien escribe la URL de una sección
// --/procesos/documentos, para el gestor-- que la cuenta no puede usar recibía una pantalla con su
// cabecera y ningún panel. `secciones` son los paneles de la pantalla (`{ items }`): si ninguno tiene
// tarjetas, la vista vuelve a la portada de su ámbito.
export const seccionSinContenido = (secciones = []) =>
  secciones.every((seccion) => !seccion?.items?.length);

export const grupoTieneTablas = (grupo, tablasVisibles = []) => {
  const categorias = [...grupo.main, ...grupo.support];
  return tablasVisibles.some((tabla) => categorias.includes(tabla.category));
};

// EL CATÁLOGO DE TABLAS (`/admin/sql/meta`), UNA VEZ POR SESIÓN. Lo piden la pantalla de gestión y el
// aside, y la vista se vuelve a montar en cada navegación (`App.vue` la pinta con `:key` = ruta): sin
// esto serían dos peticiones por clic. Se guarda por token, así que otra sesión lo vuelve a pedir.
// Registra el recurso de cada tabla ANTES de devolverla: los filtros por permiso lo necesitan.
let cache = { token: null, promesa: null };

export const cargarCatalogoDeTablas = () => {
  const token = globalThis.localStorage?.getItem("token") ?? null;
  if (cache.promesa && cache.token === token) return cache.promesa;
  const promesa = axios.get(API_ROUTES.ADMIN_SQL_META).then((response) => {
    const lista = response.data?.tables || [];
    registrarRecursosDeTablas(lista);
    return lista;
  });
  // Un fallo no se queda en la caché: el siguiente intento vuelve a pedirlo.
  promesa.catch(() => { if (cache.promesa === promesa) cache = { token: null, promesa: null }; });
  cache = { token, promesa };
  return promesa;
};
