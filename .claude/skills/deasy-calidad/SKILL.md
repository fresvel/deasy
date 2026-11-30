---
name: deasy-calidad
description: Calidad y medición en Deasy — dónde va cada test y cómo se llama, plan de calidad y deuda técnica, cobertura, y SonarQube (cómo levantarlo, escanear y consultar su API). Cárgalo antes de escribir o mover un test, medir cobertura o complejidad, o usar Sonar.
---

# Calidad y medición en Deasy

Para ejecutar un refactor usa además `deasy-backend` o `deasy-frontend`, y `refactoring-guru` para elegir técnica o patrón.

## Dónde va cada test (y cómo se llama)

Hay dos niveles y no se mezclan. `sonar-project.properties` los distingue por patrón, y un fichero
mal colocado o mal nombrado se analiza como código de producción.

| Nivel | Dónde | Nombre | Qué prueba |
|---|---|---|---|
| **Unitario** | junto al módulo que prueba | `<modulo>.test.js` (`.test.mjs` si el módulo es ESM `.mjs`) | Una unidad, sin red ni base de datos |
| **Caracterización** | `backend/tests/characterization/flows/` | `<flujo>.test.mjs` | Contrato HTTP extremo a extremo contra goldens |

- `*.test.js` y `*.test.mjs` son los únicos sufijos válidos. No uses `*.spec.js`.
- Un test unitario nuevo tiene que caer dentro de los globs de `backend/package.json → test:unit`
  (`config/`, `database/**`, `services/**`, `utils/**`, `middlewares/**`, `controllers/**`,
  `errors/**`, `dominios/**`, `flujos/**`). Fuera de ellos no lo ejecuta nadie. Si el módulo vive en
  otra carpeta, amplía el glob en el mismo commit y en los dos sitios: `test:unit` y
  `test:unit:coverage` llevan la misma lista (el segundo con prefijo `backend/`). Si tocas uno solo,
  el test corre pero no cuenta para la cobertura.
- No metas tests unitarios en `backend/tests/`: esa carpeta es del harness de caracterización
  (`config.mjs`, `lib/`, `setup/`, `__snapshots__/`).
- Los tests del frontend van junto al componente o composable (`vitest` los descubre solo).
- Un refactor no cambia un golden. Si un snapshot se mueve en un refactor puro, o rompiste algo o el
  test estaba mal. En un fix, el diff del golden es la prueba del arreglo.
- Una suite que no arranca cuenta como fallo. Vitest marca *Failed Suite* con 0 casos cuando el
  error ocurre al importar; mira la línea `Test Files`, no sólo la de `Tests`.

## Plan de calidad

`docs/planes/referencia/calidad-y-medicion.md` es el documento maestro de deuda técnica y
complejidad: mapa de fases con su estado (§5.0), línea base de SonarQube, ranking de ficheros y
funciones, y la lista de lo que no hay que tocar (§7: `sqlTables.js` y los falsos positivos de
Sonar). Léelo antes de proponer un refactor. Las fases se llaman A…I por el orden en que se
descubrieron.

- `docs/planes/referencia/cobertura.md` — la cobertura. El gate pide 80 % de lo nuevo, no 80 %
  global.
- `docs/planes/referencia/patrones-diseno.md` — cuándo usar un patrón de diseño y cuándo no. Léelo
  antes de proponer uno.

## SonarQube — cómo está montado

Las cifras (complejidad, incidencias, cobertura, ranking) viven en
`docs/planes/referencia/calidad-y-medicion.md` y cambian con cada escaneo: no las repliques aquí.

| Pieza | Dónde |
|---|---|
| Stack | `scripts/sonar/compose.yml` — SonarQube **community** + PostgreSQL 16, proyecto compose `deasy-sonar`, puerto **9002 → 9000** |
| Lanzador | `scripts/sonar/scan.sh` — `sonar-scanner-cli` dockerizado |
| Config | `sonar-project.properties` — `projectKey=deasy`; `sources=backend,frontend/src,signer,scripts`, con los tests declarados aparte |
| CI | `.github/workflows/sonar.yml` — `workflow_dispatch` |

```bash
docker compose -f scripts/sonar/compose.yml up -d           # levanta el servidor en :9002
SONAR_TOKEN=<token> bash scripts/sonar/scan.sh              # escanea (~1,5 min)
```

**Credenciales:** usuario `admin`, contraseña `Demo1234!Demo`. La API no acepta esa contraseña por
basic auth; todo va por token. Para emitir uno sin abrir la UI:

```bash
curl -s -c cj.txt -X POST "http://localhost:9002/api/authentication/login" \
     -d "login=admin" --data-urlencode "password=Demo1234!Demo"
XSRF=$(awk '/XSRF-TOKEN/{print $7}' cj.txt)
curl -s -b cj.txt -H "X-XSRF-TOKEN: $XSRF" -X POST \
     "http://localhost:9002/api/user_tokens/generate" -d "name=deasy-scan-$(git rev-parse --short HEAD)"
```
Sin el `X-XSRF-TOKEN` el `POST` da 401 aunque la cookie sea válida.

1. **Regenera los dos informes de cobertura antes de escanear** (`test:unit:coverage` en backend y
   frontend). Si no, Sonar lee los de la corrida anterior sin quejarse. Si las rutas `SF:` del lcov
   no son relativas a la raíz del repo, los descarta en silencio.
2. **Al consultar la API, filtra con `resolved=false`.**
3. **El escaneo se procesa después de subirse.** Espera a que `/api/ce/task?id=<id>` diga `SUCCESS`
   antes de consultar métricas.
4. **No toques `sonar.projectVersion`.** Mueve el New Code period y tira la serie histórica.

- El servidor es sólo local. El workflow de CI hace *skip* en verde mientras falten los secrets
  `SONAR_HOST_URL` y `SONAR_TOKEN`; publicarlo es una decisión de infraestructura pendiente.
- **Lo pendiente se marca `FIXME`, no `TODO`.** «Todo» es una palabra corriente en castellano y la
  regla `S1135` está excluida en `sonar-project.properties`. `FIXME` es `S1134` y pesa MAJOR.
- **Marcar no es arreglar.** Los falsos positivos se marcan en Sonar con justificación; hay varios
  que no hay que corregir (§7 del plan). Sonar rastrea la incidencia por el hash de la línea: un
  rename puro conserva la marca, reescribir la línea la pierde.
