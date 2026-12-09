import RbacService from "../auth/RbacService.js";
import { resolveTableResource } from "../../config/rbacPolicy.js";

let _rbac = null;
const rbac = () => (_rbac ??= new RbacService());

// Lo que `/admin/sql/meta` enseña a quien pregunta: las tablas que PUEDE LEER, cada una con el
// RECURSO que la protege.
//
// El recurso viaja aqui para que el frontend deje de llevar su propia copia del mapa tabla ->
// recurso. Hasta P8 eran DOS listas de 53 entradas escritas a mano, una en cada lado, y ninguna
// prueba las comparaba: el contenedor del backend ni siquiera ve el codigo del frontend. Una lista
// que ya no existe no puede desincronizarse.
//
// UN CAMPO PUEDE PEDIR SU PROPIO RECURSO (`recurso` en `sqlTables.js`), y entonces sale solo a quien
// lo puede leer. Es el caso de `ediciones_de_formato.generador_id` (F25.P9.T12): la plantilla es del recurso
// `plantillas`, pero su generador es de `generadores`, que es solo del administrador.
// LO DE OTRAS PERSONAS. Una plantilla personal es de quien la subió (D-40), como su trabajo y sus
// documentos: verla siendo otro pide `ejecucion.leer`, el mismo permiso que ver los entregables de
// todos (`PERMISO_SOBRE_OTRO`). Hoy sólo lo tiene el administrador; el rol Procesos, no. Respuesta
// del dueño a F25.P9.T33 (2026-12-04): «Solo el admin».
export const veLoDeOtros = (access = null, puede = (a, recurso, accion) => rbac().can(a, recurso, accion)) =>
  puede(access, "ejecucion", "leer");

export const tablasLegibles = (tablas = [], access = null, puede = (a, recurso, accion) => rbac().can(a, recurso, accion)) =>
  tablas
    .map((tabla) => ({ ...tabla, resource: resolveTableResource(tabla.table) }))
    .filter((tabla) => tabla.resource && puede(access, tabla.resource, "leer"))
    .map((tabla) => (Array.isArray(tabla.fields) && tabla.fields.some((campo) => campo.recurso)
      ? { ...tabla, fields: tabla.fields.filter((campo) => !campo.recurso || puede(access, campo.recurso, "leer")) }
      : tabla));
