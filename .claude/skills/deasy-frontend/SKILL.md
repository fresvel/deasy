---
name: deasy-frontend
description: Cómo se escribe la interfaz de Deasy (Vue 3, Vite, Tailwind v4) — módulos de estilos, tokens de color en dos capas, capas de CSS, accesibilidad, escalas de elevación y altura, calidad de código y cómo se verifica y se entrega un cambio visual. Cárgalo antes de crear, editar o revisar cualquier fichero de frontend/.
---

# Frontend de Deasy

Reglas vigentes del sistema de diseño y de cómo se escribe la interfaz. Para la paleta de
primitivas, las recetas de markup y el mapeo de tokens, usa el skill `tailadmin-ui`; para las imágenes a color de las tarjetas y del botón del chat, `deasy-ilustraciones`. El plan y la bitácora del sistema de diseño están en `docs/planes/sistema-diseno-componentes/`, y el detalle técnico en `docs/planes/referencia/frontend.md`.

## 1. Dónde vive cada cosa

Los estilos viven en `frontend/src/shared/styles/`, un módulo por familia. `main.js` importa sólo `index.css`, que los encadena.

| Módulo | Qué va aquí |
|---|---|
| `tokens.css` | La paleta (`--color-*` en `@theme`) y las escalas sin registrar (`--elev-*`, `--focus-ring`, `--typeface`, `--type-*`, `--z-*`). El único sitio con literales de color |
| `base.css` | Reset, tipografía, `html`/`body`/`#app` |
| `layout.css` · `nav.css` · `surfaces.css` | Armazón, navegación, tarjetas |
| `buttons.css` · `forms.css` · `tables.css` · `dialogs.css` · `tags.css` · `auth.css` · `admin.css` · `graph.css` · `deliverables.css` · `signatures.css` | Un fichero por familia de componente |
| `titles.css` | Los encabezados de página y de sección |
| `misc.css` | Lo que aún no tiene familia. Si crece, falta un módulo |

- El orden de los `@import` de `index.css` es parte del diseño: dos reglas de igual especificidad se
  resuelven por orden de aparición. Si mueves un import, verifícalo en el navegador.
- No existe `overrides.css`. `frontend/scripts/check-overrides.mjs` vigila que no se repinten
  utilidades de Tailwind.

## 2. Color

### 2.1 Cero colores a mano fuera de `tokens.css`

```css
/*  MAL  */  color: #465fff;   background: rgba(70, 95, 255, 0.12);
/* BIEN */  color: var(--color-primary);
            background: color-mix(in srgb, var(--color-primary) 12%, transparent);
```

- **Para el alfa, `color-mix()`, no un triplete `-rgb`.** Da el mismo color y lee del token; un triplete es una copia a mano que no se entera cuando el token cambia. Los cuatro tripletes que existen (`--white-rgb`, `--step-rgb`, `--navy-menu-rgb`, `--elev-ink-rgb`) no tienen token gemelo.
- Si tienes que usar un triplete, se escribe `rgba(var(--x-rgb), 0.5)`, nunca `rgb(var(--x)/0.5)`: la sintaxis por comas no admite la barra del alfa, el navegador descarta la regla y el color cae a `currentColor` sin aviso. Lo mismo dentro de un `shadow-[…]`: una sombra con token va en `box-shadow:` a pelo.
- `color-no-hex` no ve los hex dentro de `@apply` (`text-[#8a93a8]`) ni los `rgb()/rgba()` numéricos, y `stylelint` sólo mira `src/**/*.css`. El contador en verde no prueba que no haya colores sueltos.

### 2.2 Dos capas: primitivas y semánticos. Sólo se escribe la segunda

```css
@theme {
  --color-gray-200: #e4e7ec;                 /* CAPA 1 · primitiva — un valor en bruto */
  --color-line:     var(--color-gray-200);   /* CAPA 2 · semántico — lo que SÍ se escribe */
}
```

`border-gray-200` dice de qué color es; `border-line` dice qué es. Si el borde del sistema cambia,
la capa 2 es una línea.

| | |
|---|---|
| **Capa 1 · primitivas** | La paleta de TailAdmin (MIT, ver `frontend/NOTICE`). No se escriben en una plantilla, salvo en el markup adoptado de ellos |
| **Capa 2 · semánticos** | Los nombres de Deasy. Es lo que se escribe. Cada uno es un alias sobre una primitiva, o su propio hex si no hay equivalente |

- El alias con `var()` funciona sin `@theme inline`: Tailwind sigue la referencia y emite la
  primitiva. Las primitivas que nadie referencia no se emiten.
- La escala `gray-*` de TailAdmin pisa la de Tailwind. No se usa `slate-*`.
- **El paso `-500` no es texto.** Es relleno o icono. El texto vive en 600-700.
- **Un token semántico se ancla midiendo.** `node scripts/contraste.mjs --tabla` da, para cada
  token, su contraste y el escalón de su familia que no lo empeora. La familia la elige una persona;
  el escalón lo elige la medida.

### 2.3 Cómo se llama un token

Un color se declara una sola vez, en el `@theme` de `tokens.css`:

```css
@theme { --color-primary: var(--color-brand-500); }   /* da bg-primary, text-primary, border-primary… */
```

`--color-` es el namespace de Tailwind, y lo que va detrás es el nombre de la utilidad. Tres nombres no son el recorte obvio:

| | | porque |
|---|---|---|
| el borde del sistema | `--color-line` | `--color-border` daría `border-border` |
| el texto secundario | `--color-muted` | daría `text-text-muted` |
| el paso actual | `--color-step-ink` | `current` es de Tailwind (`currentColor`) |

Lo que no es un color suelto (sombras, el velo, los degradados, los tripletes `-rgb`) va en el
`:root` de abajo, sin prefijo y sin registrar.

### 2.4 Un token nuevo se justifica

Hacen falta las dos condiciones:

- **(a) Que Tailwind no traiga ya ese color.** Se mide el ΔE contra lo que su paleta renderiza (ver
  2.8); con ΔE ≤ 2 son el mismo color y el token propio no se sostiene.
- **(b) Que el concepto pueda cambiar de color.** Si el concepto es el color (el blanco), usa el de
  Tailwind.

Antes de declararlo, busca a qué familia pertenece: casi todos los colores «sin token» pertenecen a
algo que ya existe. Y al revés, no colapses un significado: «pendiente» y «rechazado» son tonos
distintos aunque se parezcan. Un token sin consumidor se borra.

### 2.5 Deriva en vez de declarar

Declara un token por significado y saca los matices con `color-mix()`:

```css
/* Superficies (avisos, celdas, fondos teñidos) */
borde    73%                    sobre var(--color-white)   /* 3.05:1 con el primario actual */
relleno   6%                    sobre var(--color-white)   <- si encima va TEXTO
relleno  10%                    sobre var(--color-white)   <- si encima va un ICONO

/* Botones (`buttons.css`) — el REPOSO ES SÓLIDO desde el 2026-12-01 */
de tono (-outline)  reposo: fondo y borde = token, texto blanco      hover: token 85% hacia var(--black)
suave   (-soft)     reposo: relleno 16%, borde 85%, texto 85% negro  hover: relleno 24%, texto 75% negro
neutro              reposo: gray-100, borde line-strong, texto navy  hover: gray-200, borde gray-400
```

- El borde de un componente tiene que llegar a 3:1 sobre blanco (WCAG 1.4.11). El 71 % lo hacía con el primario de antes; con el de hoy da 2.95, así que se usa el **73 %** (3.05).
- El relleno al 6 % es lo que deja al texto de encima por encima de 4.5:1; al 10 % sólo vale si encima va un icono (3:1).
- **Los botones no tienen un reposo «de contorno».** El dueño pidió (2026-12-01) que el hover de entonces, el sólido, fuera el reposo, y que el hover sea el mismo tono oscurecido. Las variantes se siguen llamando `-outline` porque renombrar son 84 usos; no dibujan un contorno.
- **El rojo de peligro es `--color-danger` = `error-600`** (4.83:1 sobre blanco). Sobre un fondo rosado no llega a 4.5: ahí el texto va en `--color-danger-ink` (`error-700`).
- La receta se escribe una vez: cada variante declara su token en `--tone` y una regla común lo gasta (el mecanismo de `--tooltip-bg` de `buttons.css`).
- Antes de añadir una opacidad nueva del mismo color, mira si ya existe una a menos de ΔE 2.

### 2.6 No hay modo oscuro, y `dark:` está prohibido

Deasy es una app en claro. Sus zonas oscuras (la barra lateral) son color explícito
(`text-white/55`, `border-white/8`). Tailwind v4 compila `dark:` a `@media (prefers-color-scheme: dark)`, así que cualquier `dark:` se activaría solo en un sistema en
oscuro.

| | Qué cubre |
|---|---|
| `@custom-variant dark` en `tokens.css` | Deja `dark:` inerte aunque entre |
| `vue/no-restricted-class` | El atributo `class` de las plantillas |
| `pnpm run check:no-dark` | Dentro de `@apply`, de `<style scoped>` y en `.js` |

### 2.7 Los espacios de nombres de Tailwind v4

Un token llamado como un namespace de Tailwind cambia sus utilidades en toda la app, en silencio.
Nombres prohibidos: `--color-*` (fuera de `@theme`), `--radius-*`, `--font-*`, `--spacing-*`,
`--shadow-*`, `--text-*`, `--breakpoint-*`, `--leading-*`, `--tracking-*`. Tampoco valen los nombres
que Tailwind ya usa: `current`, `white`, `black`, `transparent`, `inherit` y los nombres de su
paleta. Por eso las sombras son `--elev-*` y la tipografía `--typeface` y `--type-*`.

### 2.8 Lo que cuenta es el CSS construido y lo que renderiza

- Tailwind v4 hace tree-shaking de `@theme`: un registro que nadie usa no se emite.
  ```bash
  grep -o -- '--color-warning:' frontend/dist/assets/*.css
  ```
- Una clase inyectada en runtime no prueba un valor arbitrario, porque Tailwind genera las
  utilidades escaneando el fuente. Para probar un `X-[…]`, mira el CSS construido.
- Tailwind v4 sirve su paleta en OKLCH y sus valores no coinciden con los hex de v3. Un color se
  compara con lo que renderiza, no con el hex que se recuerda. Parte de su paleta cae fuera de sRGB
  y se ve distinta en una pantalla P3; los hex propios se ven igual en las dos.
- Tailwind no escanea `scripts/` ni los `.md`: lo cortan `@source not "../../../scripts"` y
  `@source not "../../../**/*.md"` en `tokens.css`. No los quites.
- Para saber si un valor aplica, ponlo con `style=` en la consola y lee el computado. Mirar el CSS
  servido no sirve: la regla descartada sigue ahí.

### 2.9 Dónde va cada regla: las capas

```
@layer components   todo skin de componente
@layer utilities    utilidades
sin capa            SÓLO lo que pelea con una hoja de tercero sin capa
```

Los terceros sin capa son `@vue-flow/core` (el bloque suelto de `graph.css`) y `leaflet` (el mapa de
`RegisterView`). Cada regla fuera de capa lleva escrito qué tapa, y las vigila
`frontend/scripts/check-layer-debt.mjs`. Con esta disposición una utilidad gana a un componente.

Fuera de capa una regla gana siempre. Antes de mover una regla de capa, tres comprobaciones:

1. **Las utilidades de Tailwind que conviven en el DOM, incluidas las que llegan por props.** Un
   `grep` de plantillas no las ve. Mira `body-class`, `header-class`, `panel-class` y cualquier prop
   que acabe en `class`:
   ```vue
   <!-- AppModalShell.vue -->      <div class="deasy-dialog-body" :class="bodyClass">
   <!-- FirmarPdf.vue -->          <AppModalShell body-class="p-0 bg-slate-50 relative" />
   ```
2. **Si en la capa de destino hay una regla más específica** que pise la misma propiedad. Lo que te
   gana es un descendiente: busca ` .deasy-btn`, ` .admin-btn`, con el espacio delante.
3. **Si compite con una hoja de tercero sin capa.** Entonces no baja.

Una diferencia de un solo nodo en la huella significa que el análisis estaba mal. Vuelve a mirar.

## 3. Accesibilidad: los mínimos son mínimos

| Qué | Mínimo | Regla |
|---|---|---|
| Texto normal | **4.5:1** | Incluye el placeholder |
| Texto grande (≥18.66 px negrita o ≥24 px) | 3:1 | |
| Límite de un componente (borde de botón, campo, checkbox) | **3:1** | WCAG 1.4.11 |
| Icono que transmite información | 3:1 | |

- Un ΔE bajo no garantiza el contraste. El criterio al sustituir un color es
  `contraste_después ≥ contraste_antes`.
- El borde es lo que dibuja un botón de acción: su relleno al 10 % no se distingue de la fila.
- El suelo de la escala de grises de texto es `--color-muted`. Nada más claro para texto sobre
  blanco.

## 4. Verificación

**Ni el build, ni el lint, ni los tests detectan que rompiste un estilo.** Para cualquier cambio de
CSS la verificación es el navegador. Si es amplio, la huella de estilos computados:

```bash
node scripts/css-huella.mjs --captura                 # el fragmento, para pegar en la consola
node scripts/css-huella.mjs antes.json despues.json   # 0 si no hay diferencias, 1 si las hay
```

El script espera a `document.fonts.ready` y comprueba el número de nodos de la base. No ve
pseudo-elementos (`::placeholder`, `::before`) ni estados (`:hover`, `:focus`), y empareja por ruta
en el DOM, así que un cambio de orden da diferencias falsas.

- **Cuando un cambio no puede mover un píxel, pruébalo con el CSS construido.** Construye con y sin
  el cambio y compara lo emitido.
- **El baseline de una rama se mide sobre tu propia pila**: `git checkout <commit-base> --
  frontend/src`, capturar, restaurar y comparar. La pila A monta `develop`.
- **Si una regla nueva parece no aplicar, comprueba que el dev server la sirve.** El HMR de Vite
  puede quedarse con una versión anterior de un `.css`:
  ```bash
  bash scripts/stack.sh b exec -T frontend sh -lc 'grep -o "\.mi-clase{[^}]*}" dist/assets/*.css'
  ```
  Si está en `dist` y el navegador no la ve, `bash scripts/stack.sh <letra> restart frontend`.
- **`diff` a través de `rtk` puede dar «idénticos» en ficheros de una sola línea muy larga.**
  Comprueba con `cmp` o con `rtk proxy diff`.
- **El Chrome de DevTools MCP no tiene ratón** (`matchMedia('(hover: hover)').matches === false`), y
  todos los hover de `buttons.css` van dentro de `@media (hover: hover)`. Un `:hover` no se mide ahí
  con el computado; se lee la regla en el CSSOM, y con `regla.cssText`, no `regla.style.cssText`
  (Lightning CSS parte cada `color-mix()` en un fallback más un `@supports` anidado):
  ```js
  const ver = (sel) => { const o = []; const w = (rs) => { for (const r of rs) {
    if (r.selectorText === sel) o.push(r.cssText); if (r.cssRules?.length) w(r.cssRules); } };
    for (const s of document.styleSheets) { try { w(s.cssRules) } catch {} } return o; };
  ver('.deasy-btn--cancel:hover')
  ```
- **`getComputedStyle(e)` es una vista viva.** Copia el valor a `String()` en el momento de medir.
- **No midas `:focus` en bucle**: enfocar un elemento apaga el anterior. Un caso por llamada.
- Si una medición contradice a la anterior sin que hayas tocado nada, sospecha del instrumento.

**Un componente que promete un par de eventos lo cumple también al desmontarse.** El navegador no
dispara `mouseleave` sobre un elemento que se desmonta con el puntero dentro. Si escribes
`hover-enter`/`hover-leave`, `focus`/`blur` o un par parecido, emite el cierre en `onBeforeUnmount`
y hazlo idempotente.

### Cómo se entrega un cambio visual

Toda entrega de un cambio visual lleva cuatro cosas, aunque el cambio parezca trivial:

1. **La auditoría** que lo motivó, con cifras: cuántos elementos hay, cuántos no conformaban,
   cuántos quedan.
2. **La comparación antes/después, medida.** Los valores computados que cambiaron, el diff del CSS construido o la huella. «El subrayado pasa de 0 a 2 px en `rgb(70,95,255)`» es una comparación;
   «ahora se ve mejor» no lo es.
3. **La ruta exacta para verlo:**
   - la URL más profunda a la que el router llegue solo, con protocolo y puerto de la pila usada
     (las pestañas de admin son segmentos de ruta);
   - con qué usuario y contraseña;
   - los clics que la URL no puede sustituir, y sólo esos: abrir un modal, desplegar un panel,
     elegir una fila. Se dan enteros: qué botón, en qué fila, con qué rótulo.
4. **Lo que no se pudo verificar y por qué.**

«Mira los campos», «revisa el admin» y la raíz seguida de una lista de clics no son rutas. Si el cambio toca varias pantallas, se dan las rutas de todas.

Ejemplo:

> **Pila B, por HTTPS** (acepta el aviso del certificado). Entra como **admin**:
> `admin@domain.com` / `Demo1234!`
>
> 1. **La columna ESTADO de la tabla** —
>    `https://localhost:8543/admin/gestiones/procesos/process_definition_versions`
> 2. **El asistente, paso actual** — en esa misma página, botón **«Configurar proceso»** (arriba a
>    la derecha). Es un modal: aquí el clic sí es imprescindible.
> 3. **El asistente, paso completado** — en la fila con estado **Borrador**, el botón **«Editar»**
>    (el lápiz de la columna ACCION).

## 5. UX/UI

- **Un estado se distingue por más de una señal.** Los botones de acción llevan color en el fondo,
  el borde y el icono. Un cambio de estado debería notarse también en forma, peso o posición.
- **El hover intensifica, siempre en la misma dirección.** Es el mismo color, más presente. Nunca
  otro color ni más claro.
- **El foco es uno solo:** `var(--focus-ring)`.
- **La elevación es una escala de tres:** `--elev-1` (tarjetas) → `--elev-2` → `--elev-3`, más
  `--elev-3-left` para el panel lateral. `--focus-ring` no entra en la escala, y el velo del modal
  (`--overlay-backdrop`) es un fondo, no una sombra.
- **Densidad.** La tabla de administración es el peor caso del sistema: si un componente se ve bien
  ahí, se ve bien en todas partes.
- **Las pantallas equivalentes se ven igual.** Lo que el dueño aprueba en una pantalla se lleva a
  todas las de su clase (ver §8). La heterogeneidad entre pantallas es lo que más le molesta.

### La altura (`z-index`) es otra escala

Está en `tokens.css`, se escribe siempre con nombre (`z-(--z-…)`) y tiene dos ejes:

| magnitud | eje | qué es |
|---|---|---|
| 1-2 cifras | **local** | compites sólo con tus hermanos dentro de un contenedor posicionado |
| 4 cifras | **global** | compites en toda la página |

Las siete capas locales valen para todos los contenedores
(`--z-capa-fondo|base|elemento|activo|controles|emergente|velo`). En el eje global hay bandas de
1000, y la banda 1000-1999 está reservada a librerías (Leaflet, Vue Flow).

1. **Un modal no lleva altura.** No la declares ni la pases. `AppModalShell` se coloca solo al
   abrirse, un escalón por encima del más alto visible, y la libera al cerrarse.
2. **Un `z-index` sobre un elemento `static` no hace nada**, salvo en un hijo de flex o grid. Para
   aislar un contenedor (encerrar los números de una librería), usa `isolate`.
3. **Si algo se despliega dentro de un contenedor y no se ve, casi siempre es que el contenedor
   recorta** (`overflow`). Subir el número no lo arregla.

Lo vigila `frontend/scripts/check-z-index.mjs`, dentro de `pnpm run lint` y sin alias propio:
utilidad numérica en plantilla, `z-index` literal en el CSS propio y `zIndex` literal en
JavaScript. La única excepción es `modalController.js`, que reparte la altura.

## 6. Calidad de código

- **Las utilidades repetidas se convierten en clase.** Si el mismo puñado aparece tres veces, dale nombre en su módulo con `@apply`. Antes, mira si la clase ya existe.
- **Nada de estilos en línea.** `vue/no-static-inline-styles` está en error. `:style` con valor calculado es legítimo (posiciones de firma sobre el PDF, anchos de barra); `:style` con un literal dentro no lo es, aunque la regla lo deje pasar.
- **No hay `<style scoped>`, y no vuelvas a meter uno.** Vue añade el `data-v-*` al último elemento del selector, así que si ese elemento vive en un componente hijo el selector no casa; `:deep()` no lo arregla si el ancla también es de otro componente. Además un `<style scoped>` no está en ninguna capa y gana a todo lo capado.
- **Una clase construida en runtime es invisible para `grep`:**
  ```js
  `deasy-tag--${props.variant}`                                    // AppTag.vue
  (tone, prefix = 'deasy-nav-item__icon') => `${prefix}--${tone}`   // workspaceNavIcons.js
  box.classList.add('box')                                         // FirmarPdf.vue
  ```
  Antes de borrar CSS por no encontrarlo con `grep`, comprueba si se compone en runtime.
- **Al borrar una clase muerta, mira si es el único selector:**
  ```css
  .muerta { … }                    /* único selector  -> se va la regla entera */
  .viva, .muerta { … }             /* en lista        -> se va SOLO su parte   */
  ```
  Y corrige los comentarios que la nombren.
- **Al reemplazar en masa:** un hex corto es prefijo de uno largo (`#fff` está dentro de
  `#fff0ed`); nunca toques la línea que declara el token (sale una autorreferencia que deja la
  variable sin valor); y sustituye los nombres por longitud descendente. `scripts/css-hex-a-token.mjs`
  lleva esas guardas.
- **La tipografía se carga desde `index.html`.** Vite descarta en silencio un `@import` remoto
  anidado dentro de un módulo.
- **Tres ficheros piden ser partidos:** `AdminTableManager.vue`, `FirmarPdf.vue` y
  `MultiSignerPanel.vue`. No añadas más a ellos: extrae.
- **La pantalla dice lo que dice el modelo.** Lo vigila
  `frontend/scripts/check-vocabulario-pantalla.mjs`, dentro de `pnpm run lint` y con alias
  `pnpm run check:vocabulario-pantalla`. Mira sólo lo que se lee: nodos de texto, atributos que llevan texto, literales dentro de `{{ … }}` y las cadenas del `<script>` que salen por una clave de texto o por `showFeedbackToast`/`new Error`. Las excepciones llevan motivo y están atadas a sus ficheros (`frontend/scripts/vocabulario-pantalla-excepciones.json`); la puerta también falla si una excepción deja de usarse. No caza una frase falsa que no use ninguna palabra retirada.

## 7. Comandos y puertas

Sustituye `b` por tu pila. Nunca levantes `dev` desde un worktree.

```bash
bash scripts/stack.sh b exec -T frontend pnpm run lint       # build + eslint + todas las puertas + stylelint
bash scripts/stack.sh b exec -T frontend pnpm run lint:css   # stylelint — debe dar 0 errores
bash scripts/stack.sh b exec -T frontend pnpm run test:unit  # vitest
bash scripts/stack.sh b exec -T frontend pnpm run test:unit:coverage  # lcov para SonarQube
bash scripts/stack.sh b exec -T frontend pnpm run build

# El contraste, antes de mover un token de sitio:
bash scripts/stack.sh b exec -T frontend node scripts/contraste.mjs --tabla
bash scripts/stack.sh b exec -T frontend node scripts/contraste.mjs muted=gray-600 primary=brand-500
```

- **`pnpm run lint` construye y encadena las puertas**: `build` → `eslint` → los `check-*.mjs` de
  `frontend/scripts/` → `contraste.mjs --gate` → `lint:css`. La lista vigente es
  `scripts.lint` de `frontend/package.json`. Casi todas se pueden llamar por separado con su alias
  `check:…`.
- **Un gate nuevo se engancha en esa cadena**, no en el workflow: el job `frontend-lint` de
  `cd-multienv.yml` ejecuta `pnpm run lint` y nada más.
- **Un gate que nunca se ha visto rojo no está probado.** Al escribir uno, rómpelo a propósito y
  comprueba que sale con 1.
- `eslint.config.cjs` carga `eslint:recommended` (`no-undef`, `no-unused-vars`); no las apagues. En
  `<script setup>` un componente usado sin importar no es un error de compilación, es `undefined`.
  `no-undef` necesita `globals`: hay tres bloques (el base con `globals.browser`, `globals.node`
  para `scripts/**` y `globals.vitest` sólo para `**/*.test.{js,mjs}`).
- `check:orphan-classes` mide contra el CSS construido (por eso `lint` construye) y caza una clase
  propia que una plantilla escribe y ningún CSS declara. `css-prune.mjs` cubre el contrario. Ninguna
  de las dos ve las clases compuestas en runtime: su salida es «revisa esto», no «borra esto».
- Las dependencias se instalan dentro del contenedor: el volumen de `node_modules` sombrea el de la
  imagen.

## 8. Patrones de pantalla (decididos con el dueño, 2026-11-30 a 2026-12-01)

Cada uno salió de varias pruebas con el dueño; lo descartado va anotado para no volver a
proponerlo. Si una pantalla nueva entra en uno de estos casos, usa el componente: no copies su
markup.

### 8.1 Las tarjetas de menú — `AppNavCard` con `simple`

- Cuadradas, todas del mismo tamaño, en `deasy-tile-grid--simple`; con una **ilustración a color**
  (skill `deasy-ilustraciones`), nunca un icono de trazo. Fondo `brand-50`; el hover sube y marca
  doble borde.
- La descripción no se pinta: va en el `title` (sale al pasar el ratón).
- **Un número en la esquina tiene dos colores y dos significados:** `badge` (ámbar `warning-700`)
  es algo que **pide** atención —entregas pendientes—; `dato` (azul `--color-info`) es un número
  que **informa** —conteos, estadísticas—. Si hay `badge`, gana él.
- Una tarjeta que es zona de soltar (`PdfDropField variant="tile"`) lleva el borde discontinuo.

### 8.2 La cabecera de portada — `AppPageHeader size="hero"`

La llevan todas las portadas: `/admin` y sus secciones, `/procesos` y sus subgrupos, `/perfil`,
`/home/firmas`, Canales de mensajería y Documentos legales. (La vista de firma propia de
`/admin` se retiró el 2026-12-01: su ✍ lleva a `/home/firmas`, como en el resto.)

- **Sin caja y sin fondo.** Sólo dos rayas en `--color-chrome` (el color del navbar): la
  izquierda de 4 px y la de abajo de 2 px, unidas por una curva de 16 px, con una sombra gris sólo
  bajo la de abajo. *Descartado:* caja blanca de cuatro bordes; degradado azul («típico de IA»);
  fondo blanco (dibuja arriba y a la derecha contra el gris de la página); raya de 2 px con sombra
  azul.
- **Imagen de 64 px**, la ilustración de su grupo o tarjeta, suelta (sin caja). En `/perfil`, la foto.
- **Dos líneas a la altura de la imagen:** arriba el título (30 px en 36 de línea, peso 600) con un
  **ⓘ** de 22 px —la altura de sus mayúsculas— que guarda la descripción en un tooltip
  (`AppInfoTip marca`); abajo el rótulo (14 px, peso 400, gris `muted`) con delante, en el azul de
  marca, el icono del menú superior de esa zona (`overlineIcon`: Sistema, Procesos, Firmas, Mi
  perfil). 36 + 4 + 24 = 64. Título y rótulo se recortan con «…» antes que partirse.
  *Descartado:* tres líneas (no cuadran con la imagen); rótulo en mayúsculas o en azul (se lee
  como enlace); raya corta delante del rótulo.
- **A la derecha, `AppBackButton`.**
- Separación hasta el contenido: 32 px. Si el armazón ya pone hueco entre bloques (`deasy-page`
  da 24), el `shell-class` lo compensa (`mb-2`); mídelo.

### 8.3 Volver — `AppBackButton`

Un solo botón para toda la aplicación, como `AppCloseButton`: sin variante ni tamaño. Es sólo la
ilustración de la flecha de regreso (`up_left`, `brand-600`) de 40 px en un área de 48 que se tiñe
de `brand-50` al pasar el ratón; el texto «Volver» va en `aria-label` y `title`. *Descartado:* el
`neutral-outline` con flecha, el `primary-soft` sin ella, y una píldora blanca con la flecha en un
círculo. Un «Volver» de un asistente (paso anterior) no es esto: es paginación (G4).

### 8.4 Cerrar — `AppCloseButton`

Redonda, de 36 px, roja sólida (`--color-danger`) en reposo. En todas las ✕.

### 8.5 Las partes de una pantalla de menú — `AppPanelesConPestana`

Cuando una pantalla tiene grupos de tarjetas, cada grupo va en un `AppPanelConPestana`:

- **El panel:** arriba una tira `brand-50` a todo el ancho de la columna con el icono y el título
  en `--color-chrome`, **sin ningún borde**; debajo el cuerpo blanco con borde `line-strong` a los
  lados y abajo y `--elev-1`. *Descartado:* tarjeta blanca sin cabecera («las columnas casi no se
  ven»); rótulo como pestaña pequeña sobre franja gris; raya inferior azul o en `chrome`; bordes
  arriba y a los lados de la tira.
- **Un grupo →** una columna a todo el ancho, tarjetas **centradas** (`--centrado`: `auto-fit` de
  10-11rem). `/home` › Inicio, portada de `/admin`, subgrupo de `/procesos`, `/perfil`,
  `/home/firmas` (en `FirmarPdf` sin `embedded`; dentro de un modal las tarjetas van sueltas).
- **Dos grupos →** dos columnas en pantalla ancha (apiladas en la estrecha). `/home` › Resumen, y
  el menú (lo que edita una persona) + «Trazabilidad y soporte» (lo que escribe el sistema) en las secciones de `/admin`; `/procesos` sólo lleva el menú (F33.P3.T9).
- **Más de dos →** de dos en dos, con un contador «Bloques» encima. Nunca una tercera columna.
- **Si las tarjetas no caben en dos filas, el panel pagina**, con `AppCounterNavigator` en su
  pestaña. Mide su ancho con un `ResizeObserver`; mide después de que el menú lateral termine de
  plegarse o darás un número de columnas viejo.
- La pantalla no lleva botón «Actualizar»: los datos se cargan al entrar.

### 8.6 La cabecera de un modal — `AppModalShell`

- **En el color del navbar** (`--color-chrome`), con el texto en `--chrome-texto` y la línea de
  abajo en `--chrome-linea`. Los botones que no son la ✕ van como los del navbar.
- **Si lleva imagen, es una ilustración** (`imagen`, 40 px), nunca un `deasy-icon-box` con icono
  de trazo; el texto pequeño de encima del título va en `rotulo`. No reescribas el slot `#header`
  para eso. Un título que necesita markup (un nombre largo con `title`) va en `#title`.

### 8.7 Soltar un archivo — `PdfDropField`

- **Alta y en columna** (160 px): arriba la imagen de 64 px, debajo la acción corta y, si hay
  archivo, su nombre en verde. La ayuda va en `help-text`, que sale como `title`. Sin icono de
  trazo. *Descartado (dueño, 2026-12-01):* una fila de 60 px con el texto al lado de la imagen.
- **La imagen dice qué archivo espera**, y la saca sola de `accept`: PDF, Word, Excel y
  PowerPoint llevan su icono de formato (Material Icon Theme, la única excepción a la colección:
  ver `deasy-ilustraciones` §3); `.p12` → `data_encryption`; si mezcla tipos, `upload`.
  *Descartado (dueño, 2026-12-01):* `print` para PDF y `document` para Word.
- `variant="inline"` la tumba en una fila (imagen de 40 px), sólo cuando va entre botones: la
  cabecera de la firma y la tarjeta del entregable.
- Si el archivo lo lleva el padre, pásalo por `file-name`, no por `help-text`.
- `variant="tile"` es la tarjeta de los menús de firma (§8.1) y es otra cosa. Con `abre`, pulsarla
  emite `abrir` en vez de elegir archivo, y soltar sigue cargándolo: así es
  `TarjetaCertificados`, la misma en `/home/firmas` y en `/perfil`, que abre el modal de
  certificados (vacío, o con el .p12 soltado listo para agregar).

### 8.8 Botones de imagen — `AppBotonImagen`

- Para las acciones de una fila: una ilustración de 32 px en un área de 40, sin rótulo (`label`
  obligatorio, sale en `aria-label` y `title`). Al pasar el ratón el área se tiñe de `brand-50`.
- `tono="peligro"` para lo que borra algo guardado: rojo suave (`error-50`) ya en reposo. Lo exige
  `check:destructive-actions`.
- Primer uso: la fila de un certificado; segundo, la de una firma en validar documento. Las dos usan
  `.deasy-fila-imagen` (`surfaces.css`). Sus acciones van
  en un hueco de ancho fijo, alineadas a la izquierda, para que en una lista caigan en columna; una
  marca de estado (predeterminado) es una imagen del mismo alto que los botones, no una pastilla.

## Antes de entregar

| Si hiciste esto | Tiene que pasar |
|---|---|
| Cualquier cambio | `pnpm run lint` y `pnpm run test:unit` |
| Tocaste CSS o clases | Verificación en el navegador; huella o diff del CSS construido si es amplio |
| Moviste un token | `node scripts/contraste.mjs --tabla` |
| Cambio visible | Las cuatro cosas de «Cómo se entrega un cambio visual» |
