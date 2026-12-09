// Tests del control de acceso del frontend.
//
// accessControl.js es el ESPEJO de backend/services/auth/RbacService.js: decide qué se muestra en la UI
// con la misma regla que el backend usa para decidir qué se permite (el permiso `recurso.accion` está en
// la lista EFECTIVA, que para el administrador ya trae lo que `isAdmin` le concede: F33.P4.T4). Desde F33.P3.T1 no hay roles, ni comodín `manage`, ni predicados por
// rol: `puede` y los tres perfiles, deducidos de los permisos.
//
// Todas las funciones aceptan `user` por parámetro, así que se prueban sin localStorage.

import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest'

import {
  getUserPermissions,
  puede,
  puedeEscribir,
  isTraceabilityTable,
  registrarRecursosDeTablas,
  resolveAdminTableResource,
  canReadAdminTable,
  canCreateAdminTable,
  canDeleteAdminTable,
  canWriteAdminTable,
  tieneEspacioDeUsuario,
  gestionaProcesos,
  gestionaElSistema,
  perfilesDe,
  getDefaultAuthenticatedRoute,
  storeUser,
} from '@/core/utils/accessControl.js'

// Las tres cuentas de referencia, con los permisos que siembra el bootstrap (backend/config/
// rbacCatalog.js, ROLE_PERMISSION_MATRIX) y la forma de `access` que devuelven el login y /users/me.
const PROPIOS = ['mi_cuenta.leer', 'mi_cuenta.editar', 'mi_dossier.leer', 'mi_dossier.crear', 'mi_dossier.editar',
  'mi_dossier.borrar', 'mis_tareas.leer', 'mis_tareas.crear', 'mis_tareas.editar', 'mis_documentos.leer',
  'firmas.leer', 'firmas.firmar', 'firmas.pedir', 'chat.leer', 'chat.escribir']
const DE_PROCESOS = ['procesos.leer', 'procesos.crear', 'procesos.editar', 'procesos.borrar', 'plantillas.leer',
  'plantillas.crear', 'plantillas.editar', 'plantillas.borrar', 'lanzamientos.leer', 'lanzamientos.crear',
  'estructura.leer', 'puestos.leer', 'calendario.leer']
const cuenta = ({ isAdmin = false, roleCodes = [], permissions = [] }) =>
  ({ access: { isAdmin, roleCodes, permissions }, permissions })
const USUARIO = cuenta({ roleCodes: ['usuario'], permissions: PROPIOS })
const GESTOR = cuenta({ roleCodes: ['usuario', 'procesos'], permissions: [...PROPIOS, ...DE_PROCESOS] })
// El administrador recibe la lista EFECTIVA (F33.P4.T4): su rol Usuario da lo propio y `isAdmin`, cada
// acción DECLARADA de cada recurso de configuración. Aquí basta una muestra; `ejecucion` sólo declara
// leer y editar.
const CONFIGURACION_DEL_ADMIN = ['procesos.leer', 'procesos.crear', 'procesos.editar', 'procesos.borrar',
  'plantillas.leer', 'plantillas.crear', 'plantillas.editar', 'plantillas.borrar',
  'lanzamientos.leer', 'lanzamientos.crear', 'estructura.leer', 'estructura.crear', 'estructura.editar',
  'estructura.borrar', 'puestos.leer', 'puestos.crear', 'puestos.editar', 'puestos.borrar',
  'ejecucion.leer', 'ejecucion.editar', 'seguridad.leer', 'seguridad.crear', 'seguridad.editar', 'seguridad.borrar']
const ADMIN = cuenta({ isAdmin: true, roleCodes: ['administrador', 'usuario'], permissions: [...PROPIOS, ...CONFIGURACION_DEL_ADMIN] })

describe('getUserPermissions', () => {
  test('funde access.permissions y permissions, sin duplicados', () => {
    const user = {
      access: { permissions: ['personas.leer'] },
      permissions: ['personas.leer', 'procesos.editar'],
    }
    expect(getUserPermissions(user).sort()).toEqual(['personas.leer', 'procesos.editar'])
  })
})

// --- puede: la única definición, espejo del backend --------------------------

describe('puede', () => {
  test('concede con el permiso exacto de la acción', () => {
    expect(puede('estructura', 'crear', { permissions: ['estructura.crear'] })).toBe(true)
    expect(puede('estructura', 'borrar', { permissions: ['estructura.crear'] })).toBe(false)
  })

  // F33.P4.T4 (D-25, «cada recurso con sólo sus acciones»): `isAdmin` ya no vale por cualquier
  // acción. La lista la manda el backend efectiva; aquí sólo se mira la lista.
  test('isAdmin por sí solo no concede nada: decide la lista efectiva que manda el backend', () => {
    expect(puede('cualquier', 'cosa', cuenta({ isAdmin: true }))).toBe(false)
    expect(puede('estructura', 'crear', cuenta({ isAdmin: true }))).toBe(false)
    expect(puede('estructura', 'crear', ADMIN)).toBe(true)
  })

  test('el administrador no ve acciones que el catálogo no declara (ejecucion: leer y editar)', () => {
    expect(puede('ejecucion', 'leer', ADMIN)).toBe(true)
    expect(puede('ejecucion', 'editar', ADMIN)).toBe(true)
    expect(puede('ejecucion', 'crear', ADMIN)).toBe(false)
    expect(puede('ejecucion', 'borrar', ADMIN)).toBe(false)
    expect(puedeEscribir('bitacora', ADMIN)).toBe(false)
  })

  test('isAdmin NO abre lo propio: sólo lo da el permiso en la lista (F33.P2.T7)', () => {
    const soloAdmin = { access: { isAdmin: true }, permissions: [] }
    expect(puede('firmas', 'firmar', soloAdmin)).toBe(false)
    expect(puede('mi_dossier', 'leer', soloAdmin)).toBe(false)
    expect(tieneEspacioDeUsuario(soloAdmin)).toBe(false)
    expect(puede('firmas', 'firmar', { access: { isAdmin: true }, permissions: ['firmas.firmar'] })).toBe(true)
  })

  test('NO decide por el código ni por el nombre del rol: sin isAdmin, el rol administrador no basta', () => {
    expect(puede('seguridad', 'leer', { access: { roleCodes: ['administrador'], roleNames: ['Administrador'] } })).toBe(false)
  })

  test('el comodín manage ya no existe', () => {
    expect(puede('estructura', 'crear', { permissions: ['estructura.manage'] })).toBe(false)
  })

  test('rechaza recurso o acción vacíos, también al administrador', () => {
    expect(puede('', 'leer', ADMIN)).toBe(false)
    expect(puede('estructura', '', ADMIN)).toBe(false)
  })
})

describe('puedeEscribir', () => {
  test('cualquier acción que no sea leer es escribir', () => {
    expect(puedeEscribir('estructura', { permissions: ['estructura.editar'] })).toBe(true)
    expect(puedeEscribir('documentos_legales', { permissions: ['documentos_legales.publicar'] })).toBe(true)
    expect(puedeEscribir('estructura', { permissions: ['estructura.leer'] })).toBe(false)
  })
})

// --- Los tres perfiles, deducidos de los permisos (F33.P3.T1) ----------------

describe('los tres perfiles', () => {
  test('Usuario: sólo su espacio', () => {
    expect(perfilesDe(USUARIO)).toEqual({ espacioDeUsuario: true, gestionDeProcesos: false, gestionDelSistema: false })
  })

  test('Procesos (con Usuario): su espacio y la gestión de procesos; leer estructura, puestos y calendario NO le da el sistema', () => {
    expect(perfilesDe(GESTOR)).toEqual({ espacioDeUsuario: true, gestionDeProcesos: true, gestionDelSistema: false })
  })

  test('Administrador: las dos gestiones, y su espacio porque tiene permisos propios', () => {
    expect(perfilesDe(ADMIN)).toEqual({ espacioDeUsuario: true, gestionDeProcesos: true, gestionDelSistema: true })
  })

  test('leer los procesos no es gestionarlos: la gestión pide escribir', () => {
    expect(gestionaProcesos({ permissions: ['procesos.leer', 'plantillas.leer'] })).toBe(false)
    expect(gestionaProcesos({ permissions: ['lanzamientos.crear'] })).toBe(true)
  })

  test('un rol de área nuevo entra al sistema por lo que se le conceda, sin tocar código', () => {
    expect(gestionaElSistema({ permissions: ['empleo.crear'] })).toBe(true)
    expect(gestionaElSistema({ permissions: ['bitacora.leer'] })).toBe(false)
  })

  test('el espacio de usuario es tener algún permiso propio, de cualquier acción', () => {
    expect(tieneEspacioDeUsuario({ permissions: ['chat.leer'] })).toBe(true)
    expect(tieneEspacioDeUsuario({ permissions: DE_PROCESOS })).toBe(false)
    // El comodín del administrador no cuenta: no le da a nadie trabajo propio.
    expect(tieneEspacioDeUsuario(cuenta({ isAdmin: true }))).toBe(false)
  })
})

describe('getDefaultAuthenticatedRoute', () => {
  test('las tres cuentas de referencia entran a /home (el admin que es usuario también, F32.P2.T3)', () => {
    expect(getDefaultAuthenticatedRoute(USUARIO)).toBe('/home')
    expect(getDefaultAuthenticatedRoute(GESTOR)).toBe('/home')
    expect(getDefaultAuthenticatedRoute(ADMIN)).toBe('/home')
  })

  // F33.P3.T9: quien administra el sistema gestiona todo desde /admin; /procesos lo devolvería allí.
  test('sin espacio de usuario, la gestión que tenga: primero el sistema, luego procesos', () => {
    expect(getDefaultAuthenticatedRoute({ permissions: DE_PROCESOS })).toBe('/procesos')
    expect(getDefaultAuthenticatedRoute({ permissions: ['personas.editar'] })).toBe('/admin')
    expect(getDefaultAuthenticatedRoute(cuenta({ isAdmin: true }))).toBe('/admin')
  })

  test('sin ningún perfil, sale', () => {
    expect(getDefaultAuthenticatedRoute({ permissions: [] })).toBe('/logout')
    expect(getDefaultAuthenticatedRoute(null)).toBe('/logout')
  })
})

// --- Mapa de tablas admin -> recurso ----------------------------------------

describe('resolveAdminTableResource', () => {
  beforeEach(() => registrarRecursosDeTablas([]))

  test('usa el recurso que el backend manda en meta', () => {
    registrarRecursosDeTablas([
      { table: 'cargos', resource: 'puestos' },
      { table: 'documentos_identidad', resource: 'datos_sensibles' }
    ])
    expect(resolveAdminTableResource('cargos')).toBe('puestos')
    expect(resolveAdminTableResource('documentos_identidad')).toBe('datos_sensibles')
  })

  // Aqui caia a `process_definitions`, y asi diecinueve tablas —cedulas incluidas— quedaron bajo el
  // permiso de procesos (frente 20, P8). Una tabla que `meta` no trae no tiene recurso.
  test('una tabla sin recurso NO cae a ningun recurso por defecto, ni para el administrador', () => {
    expect(resolveAdminTableResource('tabla_inventada')).toBeNull()
    expect(resolveAdminTableResource('')).toBeNull()
    expect(canReadAdminTable('tabla_inventada', ADMIN)).toBe(false)
  })

  test('registrar de nuevo sustituye lo anterior', () => {
    registrarRecursosDeTablas([{ table: 'cargos', resource: 'puestos' }])
    registrarRecursosDeTablas([{ table: 'roles', resource: 'seguridad' }])
    expect(resolveAdminTableResource('cargos')).toBeNull()
    expect(resolveAdminTableResource('roles')).toBe('seguridad')
  })
})

describe('isTraceabilityTable', () => {
  test('reconoce las tablas de trazabilidad', () => {
    expect(isTraceabilityTable('turnos')).toBe(true)
    expect(isTraceabilityTable('task_items')).toBe(true)
    expect(isTraceabilityTable('cargos')).toBe(false)
  })

  test('document_version_uploads es de trazabilidad: la escribe DeliverableUploadService (F33.P4.T4)', () => {
    expect(isTraceabilityTable('document_version_uploads')).toBe(true)
  })
})

describe('canReadAdminTable / canCreateAdminTable', () => {
  test('resuelven el recurso de la tabla y aplican la acción', () => {
    registrarRecursosDeTablas([{ table: 'cargos', resource: 'puestos' }])
    // cargos -> puestos. Un permiso puestos.leer permite leer, no crear.
    const reader = { permissions: ['puestos.leer'] }
    expect(canReadAdminTable('cargos', reader)).toBe(true)
    expect(canCreateAdminTable('cargos', reader)).toBe(false)

    const manager = { permissions: ['puestos.crear'] }
    expect(canCreateAdminTable('cargos', manager)).toBe(true)
  })
})

// --- F33.P3.T2: en la gestión salen las tablas que se pueden ESCRIBIR -------
describe('canWriteAdminTable', () => {
  beforeEach(() => registrarRecursosDeTablas([
    { table: 'processes', resource: 'procesos' },
    { table: 'ediciones_de_formato', resource: 'plantillas' },
    { table: 'process_runs', resource: 'lanzamientos' },
    { table: 'units', resource: 'estructura' },
    { table: 'cargos', resource: 'puestos' },
    { table: 'turnos', resource: 'ejecucion' },
    { table: 'roles', resource: 'seguridad' },
  ]))

  const visibles = (user) =>
    ['processes', 'ediciones_de_formato', 'process_runs', 'units', 'cargos', 'turnos', 'roles'].filter((t) => canWriteAdminTable(t, user))

  test('Procesos ve sólo procesos, plantillas y lanzamientos; lo que sólo lee no sale', () => {
    expect(visibles(GESTOR)).toEqual(['processes', 'ediciones_de_formato', 'process_runs'])
    expect(canReadAdminTable('units', GESTOR)).toBe(true)
  })

  test('el Administrador, en document_version_uploads (ejecucion), lee y edita pero no crea ni borra', () => {
    registrarRecursosDeTablas([{ table: 'document_version_uploads', resource: 'ejecucion' }])
    expect(canReadAdminTable('document_version_uploads', ADMIN)).toBe(true)
    expect(canCreateAdminTable('document_version_uploads', ADMIN)).toBe(false)
    expect(canDeleteAdminTable('document_version_uploads', ADMIN)).toBe(false)
  })

  test('el Administrador las ve todas', () => {
    expect(visibles(ADMIN)).toEqual(['processes', 'ediciones_de_formato', 'process_runs', 'units', 'cargos', 'turnos', 'roles'])
  })

  test('el Usuario ninguna', () => {
    expect(visibles(USUARIO)).toEqual([])
  })
})

// --- storeUser: lo sensible no se queda en el navegador ----------------------
//
// `/users/me` le devuelve al titular sus datos personales, con el genero y la etnia (LOPDP, Art. 4).
// Tres pantallas guardan esa respuesta en `localStorage`: si `storeUser` los dejara pasar, quedarian
// en el navegador sin caducidad. El entorno es node, asi que el almacen es de mentira.
describe('storeUser', () => {
  const almacen = new Map()
  beforeEach(() => {
    almacen.clear()
    vi.stubGlobal('localStorage', {
      getItem: (k) => (almacen.has(k) ? almacen.get(k) : null),
      setItem: (k, v) => almacen.set(k, String(v)),
    })
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  test('guarda el usuario SIN datos_personales y conserva lo demas', () => {
    storeUser({
      id: 7,
      first_name: 'Ana',
      roles: ['Usuario'],
      datos_personales: { genero_id: 2, autoidentificacion_etnica_id: 5, fecha_nacimiento: '1990-05-14' },
    })
    const crudo = almacen.get('user')
    expect(crudo).not.toContain('datos_personales')
    expect(crudo).not.toContain('genero_id')
    expect(JSON.parse(crudo)).toEqual({ id: 7, first_name: 'Ana', roles: ['Usuario'] })
  })

  test('sin usuario no escribe nada', () => {
    storeUser(null)
    expect(almacen.has('user')).toBe(false)
  })
})
