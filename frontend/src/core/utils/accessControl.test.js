// Tests del control de acceso del frontend.
//
// accessControl.js es el ESPEJO de backend/services/auth/RbacService.js: decide qué se
// muestra en la UI con la misma lógica core (`res.action || res.manage`) que el backend
// usa para decidir qué se permite. Estos tests fijan ese contrato en el frontend; si
// deriva del backend, fallan aquí y no allá (o viceversa), haciendo visible la divergencia.
//
// Todas las funciones aceptan `user` por parámetro, así que se prueban sin localStorage.

import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest'

import {
  getUserRoles,
  getUserPermissions,
  hasAnyRole,
  hasPermission,
  canAccessResource,
  canReadResource,
  canWriteResource,
  isTraceabilityTable,
  registrarRecursosDeTablas,
  resolveAdminTableResource,
  canReadAdminTable,
  canCreateAdminTable,
  isAdminUser,
  canAccessUserSpace,
  canAccessProcessManagement,
  storeUser,
} from '@/core/utils/accessControl.js'

// --- getUserRoles: fusiona tres fuentes y deduplica -------------------------

describe('getUserRoles', () => {
  test('funde access.roleNames, roles y el role legacy, sin duplicados', () => {
    const user = {
      access: { roleNames: ['Usuario', 'Procesos'], roleCodes: ['usuario', 'procesos'] },
      roles: ['Procesos', 'Firmas'],
      role: 'Usuario',
    }
    expect(getUserRoles(user).sort()).toEqual(['Firmas', 'Procesos', 'Usuario', 'procesos', 'usuario'])
  })

  test('devuelve [] para un usuario sin roles', () => {
    expect(getUserRoles({})).toEqual([])
    expect(getUserRoles(null)).toEqual([])
  })
})

describe('getUserPermissions', () => {
  test('funde access.permissions y permissions, sin duplicados', () => {
    const user = {
      access: { permissions: ['users.read'] },
      permissions: ['users.read', 'documents.update'],
    }
    expect(getUserPermissions(user).sort()).toEqual(['documents.update', 'users.read'])
  })
})

// --- hasPermission: espejo del backend --------------------------------------

describe('hasPermission', () => {
  test('concede todo a un usuario con el rol de código administrador', () => {
    const admin = { access: { roleNames: ['Administrador'], roleCodes: ['administrador'], permissions: [] } }
    expect(hasPermission('cualquier.cosa', admin)).toBe(true)
  })

  test('exige que el permiso esté en la lista para un no-admin', () => {
    const user = { access: { roleCodes: ['usuario'], permissions: ['units.read'] } }
    expect(hasPermission('units.read', user)).toBe(true)
    expect(hasPermission('units.delete', user)).toBe(false)
  })

  test('rechaza un código de permiso vacío', () => {
    const admin = { access: { roleCodes: ['administrador'] } }
    expect(hasPermission('', admin)).toBe(false)
  })
})

// --- can*Resource: la lógica core espejada con el backend -------------------

describe('canAccessResource', () => {
  test('concede con el permiso exacto de la acción', () => {
    const user = { permissions: ['units.create'] }
    expect(canAccessResource('units', 'create', user)).toBe(true)
  })

  test('concede con el comodín .manage del recurso', () => {
    const user = { permissions: ['units.manage'] }
    expect(canAccessResource('units', 'create', user)).toBe(true)
    expect(canAccessResource('units', 'delete', user)).toBe(true)
  })

  test('rechaza sin permiso exacto ni .manage', () => {
    const user = { permissions: ['units.read'] }
    expect(canAccessResource('units', 'create', user)).toBe(false)
  })

  test('rechaza recurso o acción vacíos', () => {
    const user = { permissions: ['units.manage'] }
    expect(canAccessResource('', 'create', user)).toBe(false)
    expect(canAccessResource('units', '', user)).toBe(false)
  })
})

describe('canReadResource / canWriteResource', () => {
  test('canReadResource usa la acción leer', () => {
    expect(canReadResource('units', { permissions: ['units.leer'] })).toBe(true)
    expect(canReadResource('units', { permissions: ['units.crear'] })).toBe(false)
  })

  test('canWriteResource acepta crear, editar o borrar', () => {
    expect(canWriteResource('units', { permissions: ['units.editar'] })).toBe(true)
    expect(canWriteResource('units', { permissions: ['units.borrar'] })).toBe(true)
    // leer no es escritura.
    expect(canWriteResource('units', { permissions: ['units.leer'] })).toBe(false)
  })
})

// --- hasAnyRole -------------------------------------------------------------

describe('hasAnyRole', () => {
  test('detecta la intersección de roles', () => {
    const user = { access: { roleNames: ['Usuario', 'Procesos'], roleCodes: ['usuario', 'procesos'] } }
    expect(hasAnyRole(['procesos'], user)).toBe(true)
    expect(hasAnyRole(['administrador'], user)).toBe(false)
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
    expect(canReadAdminTable('tabla_inventada', { access: { roleCodes: ['administrador'] } })).toBe(false)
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

describe('isAdminUser', () => {
  test('es true solo con el rol de código administrador, se llame como se llame', () => {
    expect(isAdminUser({ access: { roleNames: ['Dirección'], roleCodes: ['administrador'] } })).toBe(true)
    expect(isAdminUser({ access: { roleCodes: ['procesos'] } })).toBe(false)
  })
})

describe('canAccessUserSpace', () => {
  test('quien no administra entra siempre', () => {
    expect(canAccessUserSpace({ access: { roleCodes: ['usuario'] } })).toBe(true)
    expect(canAccessUserSpace({ access: { roleCodes: ['procesos'] } })).toBe(true)
  })

  test('la cuenta que solo administra se queda fuera', () => {
    expect(canAccessUserSpace({ access: { roleCodes: ['administrador'] } })).toBe(false)
  })

  test('el administrador que ademas es Usuario entra', () => {
    expect(canAccessUserSpace({ access: { roleCodes: ['administrador', 'usuario'] } })).toBe(true)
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

// --- canAccessProcessManagement: la única puerta a las tablas de procesos (2026-12-01) ------
describe('canAccessProcessManagement', () => {
  test('el rol Procesos entra', () => {
    expect(canAccessProcessManagement({ access: { roleCodes: ['procesos', 'usuario'] }, permissions: [] })).toBe(true)
  })

  test('leer la declaración (procesos o plantillas) basta para entrar', () => {
    expect(canAccessProcessManagement({ roles: [], permissions: ['procesos.leer'] })).toBe(true)
    expect(canAccessProcessManagement({ roles: [], permissions: ['plantillas.leer'] })).toBe(true)
  })

  test('el rol base usuario NO entra, aunque suba y firme sus documentos', () => {
    // Son los permisos del rol `usuario`, tal como los siembra el bootstrap (F33.P2.T2).
    const usuario = {
      roles: ['Usuario'],
      access: { roleCodes: ['usuario'] },
      permissions: ['mi_cuenta.leer', 'mi_cuenta.editar', 'mis_tareas.leer', 'mis_tareas.crear', 'mis_tareas.editar',
        'mis_documentos.leer', 'firmas.leer', 'firmas.firmar', 'firmas.pedir', 'chat.leer', 'chat.escribir']
    }
    expect(canAccessProcessManagement(usuario)).toBe(false)
  })
})
