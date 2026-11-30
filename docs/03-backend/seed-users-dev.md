# Usuarios de desarrollo

Las cuentas de desarrollo **no vienen de un seed SQL**: las crea el **bootstrap del sistema**.
Con la base vacia, el backend arranca en modo bootstrap y el frontend redirige a `/setup`
(`SystemBootstrapView`); ahi se marca la casilla **"Usar datos de ejemplo"** en cada bloque
(administrador, gestor y usuario) y se envia el formulario, que llama a
`POST /deasy/v1/system/bootstrap/initialize`.

> Estas credenciales son solo para entornos **locales o de desarrollo**. No deben usarse en QA,
> produccion ni en ambientes con datos reales.

## Credenciales

El login es por **correo**, no por cedula. La cedula no sirve para autenticarse: se lista porque
es con lo que se busca a la persona en una consulta SQL.

| Rol | Correo | Contrasena | Cedula |
| --- | --- | --- | --- |
| Admin | `admin@domain.com` | `Demo1234!` | `1234567897` |
| Gestor | `gestor@domain.com` | `Demo1234!` | `0927654327` |
| Usuario | `usuario@domain.com` | `Demo1234!` | `1122334459` |

Dos notas que ahorran tiempo perdido:

- **Los tres usuarios comparten la contrasena `Demo1234!`.**
- El **gestor y el admin llevan ademas el rol de usuario** (`Usuario`, permisos `dossier.*`) aparte
  de `GestorProcesos` y `AdminSistema`. Por eso sirven para probar el dossier propio sin cambiar de
  cuenta.

## Quien entra al espacio de usuario

`/home`, `/home/documentos`, `/home/firmas` y `/perfil` con sus rutas hijas llevan
`meta: { requiresUserSpace: true }`. El guard solo deja fuera a la **cuenta que unicamente
administra**: la que tiene `AdminSistema` y no tiene el rol `Usuario`. A esa la redirige a `/admin`.

El admin de ejemplo lleva los dos roles, asi que **los tres usuarios de referencia entran** y
cualquiera sirve para probar el dossier o las firmas. Una cuenta que solo administra aparece cuando
el bootstrap se hace sin datos de ejemplo y se desactiva «Esta cuenta tambien es de un usuario».

## Reinstalar desde cero

```bash
bash scripts/reset-system.sh dev
```

Deja PostgreSQL y los buckets del almacén vacios, recicla `backend` y `signer`, y el backend vuelve
a modo bootstrap. No toca RabbitMQ.
Despues, en el navegador: `/setup` → **"Usar datos de ejemplo"** en los tres bloques → enviar.

## Datos de ejecucion para probar HomeView

El bootstrap deja un organigrama completo pero **muy poca carga operativa**: un solo proceso (el
"Proceso por defecto", `routed`). Con eso `/home` no se puede verificar de verdad — no hay
multiseleccion de procesos, ni encabezados de grupo, ni entregables `single`/`replicated`.

Para poblar unidades, tareas y entregables de la **persona 3** (`1122334459`):

```bash
bash scripts/docker-env.sh dev exec -T backend node /app/backend/scripts/seed_dev_rich.mjs
```

⚠️ Los **tests de caracterizacion resetean la base de dev** (`test:char:run` hace reset +
bootstrap + seed). Tras correrlos hay que volver a ejecutar `seed_dev_rich.mjs` o la persona 3 se
queda sin datos de ejecucion.
