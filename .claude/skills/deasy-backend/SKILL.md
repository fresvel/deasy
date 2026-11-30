---
name: deasy-backend
description: Cómo se escribe y se mueve código en el backend de Deasy (Express 5, ESM, PostgreSQL) — capas, dominios con su puerta, transacciones, SQL y las puertas que deben pasar. Cárgalo antes de crear, editar, mover o revisar cualquier fichero de backend/.
---

# Backend de Deasy

Reglas vigentes del backend y las puertas que las comprueban. El modelo de datos (esquemas, mapa de
tablas, artefactos generados) está en el `CLAUDE.md` raíz. Para elegir o descartar un patrón de
diseño, lee `docs/planes/referencia/patrones-diseno.md` y usa el skill `refactoring-guru`; para
arreglar un defecto, el skill `fresvel-code`.

## Comandos y puertas

```bash
bash scripts/docker-env.sh dev exec -T backend npm run test:unit          # unitarios, junto a su módulo
bash scripts/docker-env.sh dev exec -T backend npm run test:char:run      # contrato HTTP contra goldens
bash scripts/docker-env.sh dev exec -T backend npm run check:todo         # TODAS las puertas de abajo en un comando, con resumen
bash scripts/docker-env.sh dev exec -T backend npm run check:imports      # OBLIGATORIO tras mover código
bash scripts/docker-env.sh dev exec -T backend npm run check:sql-comments # OBLIGATORIO tras tocar SQL
bash scripts/docker-env.sh dev exec -T backend npm run check:sql-aliases  # OBLIGATORIO tras tocar SQL
bash scripts/docker-env.sh dev exec -T backend npm run check:instancias   # OBLIGATORIO: nada `new` al cargar un modulo
bash scripts/docker-env.sh dev exec -T backend npm run check:rutas        # OBLIGATORIO tras mover código: que las rutas resuelvan
bash scripts/docker-env.sh dev exec -T backend npm run test:unit:coverage # lcov para SonarQube
```
El backend no tiene lint, pero sí tests: ejecútalos, no valides a mano. `npm run start`
(`node index.js`) sirve la API en `/deasy/v1` y Swagger en `/deasy/docs`.

Los `check:` marcados OBLIGATORIO corren en CI, en el job `backend-checks` de `cd-multienv.yml`, en
`pull_request` y en `push`. `check:params` no está en CI: es una decisión pendiente.

`npm run check:todo` (`backend/scripts/check_todo.mjs`) corre de una vez todas las puertas de ese
job, sin detenerse en la primera que falle: una línea por puerta (nombre, pasa o falla, duración),
la salida completa sólo de las que fallaron y código 1 si alguna falla. No incluye `test:unit` ni
`test:char:run`. Tres puertas del job viven en `scripts/` de la raíz y leen también `frontend/`
(`docs/check-mapa-tablas.mjs`, `check-fk-buscador.mjs`, `check-categorias-admin.mjs`): el contenedor
del backend sólo monta `backend/`, así que ahí salen como «omitida» y se lanzan desde el anfitrión
con `node scripts/…`. Si cambias los pasos del job, cambia también la lista de `check_todo.mjs`.

- **Nunca escribas un backtick dentro de un comentario `--` de SQL.** El SQL vive en plantillas de
  JavaScript y el backtick las cierra. Lo vigila `check:sql-comments`, a techo cero.
- **Nunca dejes un alias de SQL sin su tabla.** Un `ti.id` cuyo `JOIN` ya no está sólo falla en
  PostgreSQL y en tiempo de llamada (`missing FROM-clause entry`). Muerde al reemplazar en bloque.
  Lo vigila `check:sql-aliases`, a techo cero. Sólo mira sentencias completas y, en las que se
  componen con `${…}`, los usos anteriores al primer hueco.
- **Las dos puertas de SQL sólo ven plantillas de JavaScript.** Una consulta con comillas dobles o
  con el nombre de tabla interpolado es invisible para ellas. Al escribir una consulta en `datos/`,
  usa plantilla aunque quepa en una línea. Y una puerta a techo cero no es un censo: para contar
  consultas, cuéntalas, y quita los comentarios antes, porque el contador incluye prosa.
- **Si añades una exclusión a un recorrido de directorios, hazla por ruta, no por nombre.**
  `backend/templates/` (Jinja) se excluye sólo en la raíz de `backend/`.
- **`test:char:run` resetea la base** (reset + bootstrap + seed). No lo lances si tienes datos que
  quieras conservar. Para actualizar los goldens: `test:char:capture`.
- **Si acabas de editar un módulo, aunque lo hayas restaurado, reinicia el backend antes de lanzar
  char** (`stack.sh <letra> restart backend`): el proceso de node conserva el módulo viejo en memoria.

## Capas del backend — regla no negociable

**Los controllers son transporte, no lógica.** Un controller valida la entrada, llama a un servicio
y traduce el resultado a HTTP. La lógica de negocio, las transacciones de varios pasos, las máquinas
de estados y cualquier bucle de trabajo viven en servicios. Si un controller tuyo pasa de ~40 líneas
o abre una transacción, extrae un servicio.

- Estilo objetivo de un **servicio**: `backend/services/documents/DeliverableUploadService.js`, una
  sola responsabilidad y se lee de una sentada.
- Estilo objetivo de un **flujo**: `backend/flujos/rehacerDocumento.js`. Cruza tres dominios a
  propósito y no tiene consultas: cada una vive en el `datos/` de su dominio. Un flujo decide el
  orden, no el SQL.
- Los infractores conocidos están en `docs/planes/referencia/calidad-y-medicion.md` §5-D; no añadas
  más.

## El código por dominios — `backend/dominios/`

```
dominios/<dominio>/
    index.js            la PUERTA: lo único que se importa de fuera
    routes/             la superficie HTTP
    controllers/        sólo traduce HTTP: sin pool, sin SQL, sin reglas
    services/           reglas y transacciones; sin req/res
    datos/              el SQL del dominio — SÓLO sus tablas
    datos/consulta/     el SQL que CRUZA a otros dominios
```

`chat`, `firmas`, `identidad` y `organizacion` tienen las cuatro capas. `plantillas` y `tareas`
tienen puerta y `datos/`. `empleo` tiene sólo la puerta. Esa forma es el contrato para lo que falte
por mover.

| | Regla | Quién la comprueba |
|---|---|---|
| **escribir** | una tabla la escribe sólo el `datos/` de su dominio dueño | comprobación **C** |
| **leer** | libre hacia otros dominios, pero separado en `datos/consulta/` | comprobación **E** |

Que un servicio de otro dominio pida una escritura por la puerta del dueño cumple la regla.

**No instancies nada a nivel de módulo.** ESM tolera los ciclos; lo que no tolera es usar una
referencia antes de que se inicialice, y la puerta de un dominio cambia quién entra primero. Se
resuelve al primer uso:

```js
let _servicio = null;
const servicio = () => (_servicio ??= new Servicio());
// ...y cada uso pasa de `servicio.` a `servicio().`

const pool = () => {
  const p = getPostgresPool();
  if (!p) throw new Error("La conexión a PostgreSQL no está disponible.");
  return p;
};
// ...y cada uso pasa de `pool.` a `pool().`
```

- Lo vigila `npm run check:instancias` (`backend/scripts/check_module_instances.mjs`), a techo cero
  y sin excepciones. Mira todo el backend en la columna cero y sólo marca clases que entran por una
  ruta relativa. Cuando falla dice qué escribir. No le añadas excepciones.
- **Puntos ciegos de esa puerta:** no ve los campos de clase (`x = new Servicio();` como campo) ni
  una llamada de función en la columna cero como `const pool = getPostgresPool();`. Esta última deja
  `undefined` para siempre si el módulo entra antes de que exista la conexión.
- Un parámetro por defecto no es este fallo: `({ connection = getPostgresPool() })` se evalúa al
  llamar, y es la forma correcta de que un servicio resuelva su conexión.
- Prueba los dos órdenes de carga, el arranque y el test.

**Antes de dar por propia una consulta, pregunta al mapa de quién es cada tabla.** No se adivina por
el nombre: `cargos` es de `identidad`, no de `organizacion`.

```bash
node -e 'const m=require("./scripts/docs/dominios.json");const t=process.argv[1];
for(const[d,v]of Object.entries(m)){if(!d.startsWith("_")&&v.tablas&&t in v.tablas)console.log(d,v.tablas[t]);}' cargos
```

**Al mover un dominio, recalcula los imports por script**, resolviendo cada ruta desde la posición
vieja y reescribiéndola desde la nueva. El reescritor tiene que:

1. Usar un mapa viejo→nuevo cuando el destino del import también se movió.
2. Aceptar comillas simples y dobles.
3. Tratar las rutas relativas que no son imports, como
   `new URL("../../database/postgres_schema.sql", import.meta.url)`.
4. Conservar el `./`: `from "datos/x.js"` es un paquete para ESM (`os.path.relpath` lo devuelve sin
   prefijo).

`npm run check:rutas` (`backend/scripts/check_relative_paths.mjs`) resuelve toda ruta relativa del
backend (imports con cualquier comilla, `import()` dinámico y `new URL(…, import.meta.url)`) y falla
si alguna no existe. Ninguna puerta comprueba que el módulo exporte lo que le importan: eso sólo lo
ve node al cargar.

Al editar por script:

- Si conviertes usos por regex, revisa las líneas de comentario del diff: el patrón también aparece
  en la prosa.
- Si reemplazas un rango entre dos anclas, comprueba qué vas a borrar (`assert` sobre el trozo
  intermedio, o reemplazo exacto en vez de rango). Vale también para este fichero.
- Antes de extraer un servicio a `datos/`, mira si el módulo ya es un módulo de datos; entonces se
  mueve sin tocar su API.

## `identidad` son cinco asuntos

| Asunto | Tablas | Dónde vive su código |
|---|---|---|
| **La persona** | `persons`, `documentos_identidad`, `emails`, `telefonos`, `direcciones`, `dossiers`… | `dominios/identidad/`, con su subcapa |
| **Catálogos** (n0) | `generos`, `estados_civiles`, `cargos`, `parentescos`… | `services/system/genericCatalog.js` (transversal declarado) |
| **El acceso / RBAC** (n0 y n3) | `roles`, `permissions`, `role_assignments`, `actions`, `resources`… | `services/auth/RbacService.js` + `middlewares/rbac.js` |
| **Los mecanismos** (n3) | códigos de verificación, `intentos_limitados`, `canales_bitacora` | `services/mail/`, `services/limites/`, `services/canales/` |
| **Lo legal** (n1) | `consentimientos`, `documentos_legales` | `services/legal/` |

- Los cuatro asuntos que no son la persona siguen fuera de `dominios/identidad/` a propósito; el
  `index.js` del dominio dice por qué en cada caso.
- **El RBAC no entra tras la puerta de `identidad`.** Lo usa todo router, y meterlo dentro obligaría
  a todos los dominios a importar `identidad`. Dónde va es una decisión de F7.0.
- **`identidad` ⇄ `organizacion` es un ciclo entre puertas, a sabiendas.**
  `DocumentoIdentidadService` necesita `InstitucionService` y
  `organizacion/controllers/institucion_controller.js` necesita `nombreLocal` de `identidad`. Es
  inofensivo mientras nadie instancie al cargar.

## La transacción se abre con `conTransaccion`, y no en un controller

`config/postgres.js` exporta `conTransaccion(trabajo)`: abre la conexión, `beginTransaction`, llama a
tu función y hace `commit`; ante cualquier error hace `rollback` y propaga el error original, con
`release` siempre.

- La usan `services/` y los flujos. Un controller no: si necesita atomicidad, llama a un servicio.
  En `controllers/` y `routes/` no hay `.query(`, `beginTransaction` ni `getConnection()`.
- `getConnection()` no es una transacción: sin `beginTransaction` no protege nada.
- No metas en la transacción lo que la base no puede deshacer. Subir un objeto al almacén va fuera.

## Reglas al mover código

1. **Refactor = mover código, no reescribir comportamiento.**
2. **`node --check` valida sintaxis, no imports.** Un símbolo movido sin su `import` carga y revienta
   en tiempo de llamada. `npm run check:imports` es obligatorio tras mover código, y comprobar que el
   backend arranca no lo sustituye.
3. **No injertes casos especiales en el camino genérico.**
4. **Extrae por script, no a mano**, y verifica `count == 1` antes de borrar cada bloque.
5. **El SQL no lo valida nadie hasta que se ejecuta esa rama.** PostgreSQL no acepta
   `UPDATE ... INNER JOIN ... SET`; quiere `UPDATE tabla alias SET col = ... FROM otra WHERE union
   AND filtros`, con las columnas del `SET` sin cualificar. Prueba el SQL nuevo con `PREPARE` en
   psql. `grep "UPDATE.*JOIN"` no encuentra nada, porque el SQL ocupa varias líneas.

## Textos legales

Viven sólo en el almacén (`deasy-legal`, con retención COMPLIANCE).

- El bootstrap los deja precargados como borrador (`precargarBorradores`, con `textosIniciales()`),
  uno por cada clase que no tenga ninguna fila, y no publica. Va después de `adoptarDelArchivo`.
- En el harness los publica `npm run test:char:legal`, que corre dentro de `test:char:fixture`
  después del bootstrap y antes del seed, usa la API del sistema y es idempotente.
- Los textos están en `backend/services/legal/textos/` y los goldens dependen de su contenido byte a
  byte.
- Los buckets los crea el backend. Si el archivo legal está vacío, el arranque lo avisa.

## Antes de entregar

Con la pila de tu worktree (`bash scripts/stack.sh <letra> exec -T backend …`):

| Si hiciste esto | Tiene que pasar |
|---|---|
| Cualquier cambio | `npm run test:unit` y `npm run check:todo` (todas las puertas `check:` obligatorias) |
| Moviste código | además de `check:todo`, arranca el backend |
| Cambiaste comportamiento o contrato HTTP | `npm run test:char:run` (resetea la base); el diff del golden es la prueba |
| Añadiste una tabla o un escritor | `node scripts/docs/check-mapa-tablas.mjs`, desde el anfitrión: `check:todo` la omite dentro del contenedor |

Después aplican las reglas de salida del `CLAUDE.md` raíz.
