---
name: deasy-ilustraciones
description: Las ilustraciones a color de Deasy — las imágenes de las tarjetas de menú, del botón del chat y de los paneles — sacadas de Icons8 Flat Color Icons (y, por excepción, Material y Fluent Emoji) y pasadas a tokens con un script; y la receta para llevar un modal, un panel o un menú a imágenes (la del modal de certificados). Cárgalo antes de poner, cambiar o quitar la imagen de una tarjeta, de un botón grande o de cualquier sitio que hoy lleve un icono de trazo y deba llevar una imagen, y cuando pidan «ponle un gráfico / una imagen a…», «mejóralo como el de certificados / notificaciones» o «llévalo a imágenes».
---

# Las ilustraciones de Deasy

Las tarjetas de menú (`AppNavCard` con `simple`, `PdfDropField` con `variant="tile"`), la cabecera
de portada, el «Volver» (`AppBackButton`) y el botón flotante del chat no llevan un icono de trazo
sino una **ilustración a color**. Las reglas de esas pantallas están en `deasy-frontend` §8. Todas salen de una
sola colección y se pintan con los tokens de la paleta. Carga también `deasy-frontend`: sus reglas
de color, verificación y entrega valen aquí igual.

## 1. De dónde salen y cómo están hechas

| | |
|---|---|
| Colección | **Icons8 Flat Color Icons**, MIT, fijada al commit `1bf90d5f…` (329 imágenes). Atribución en `frontend/NOTICE` |
| Componentes | `frontend/src/shared/components/ilustraciones/Ilus<Nombre>.vue`, uno por imagen: la geometría original y, en cada relleno, una clase `deasy-ilus-<token>` |
| Colores | `surfaces.css`, entre los marcadores `ilustraciones:inicio` y `ilustraciones:fin`: `.deasy-ilus-brand-600 { fill: var(--color-brand-600); }`… Sólo las clases que alguna imagen usa |
| Registro | `ilustraciones/index.js`: qué tarjeta lleva qué imagen, por clave (`ilustracionDe("geografia")`) o por nombre de tabla (`ilustracionDeTabla("document_signatures")`). Lo que no esté cae en `IlusDataSheet`, nunca en nada |

**Ningún componente ni el bloque de color se escriben a mano.** Los escribe el script, y
`comprobar` falla si alguien los tocó. El registro sí es a mano: decidir qué imagen dice qué es
trabajo de una persona.

## 2. El script

```bash
S=.claude/skills/deasy-ilustraciones/scripts/ilustraciones.py
python3 -I $S lista --buscar chat            # qué hay en la colección; ● = ya está en Deasy
python3 -I $S hoja comments sms faq --salida /ruta/hoja.png
                                             # hoja de contacto, ya con los colores de Deasy
python3 -I $S anadir comments                # escribe IlusComments.vue y rehace el bloque de color
python3 -I $S generar                        # rehace todas (p. ej. si cambió la paleta)
python3 -I $S comprobar                      # sale con 1 si un componente o el bloque difieren
```

- Corre en el anfitrión con la biblioteca estándar de Python; no toca la base ni los contenedores.
- Descarga sólo los SVG que pide, del commit fijado, y los guarda en `~/.cache/deasy-ilustraciones/`.
  Con `--desde <carpeta svg/>` lee una copia local en vez de descargar.
- **Qué imágenes hay lo dicen los componentes**: cada uno nombra su icono en la cabecera. No hay
  lista aparte que mantener. Para quitar una, se borra su `.vue`, se saca del registro y se corre
  `generar`, que retira las clases de color que nadie usa.
- **Cómo se pasa un color a token:** la familia la decide el tono (rojo → `error`, naranja →
  `orange`, verde → `success`, azul → `brand` o `blue-light`, poco croma → `gray`, casi blanco →
  `white`); el escalón, el que más se parece en luminosidad (L* de CIELAB). `brand` y `gray` no
  bajan de 200: más claros se pierden sobre el fondo azul claro de la tarjeta.
- Rechaza lo que no se puede pasar a tokens sin perder algo: degradados, filtros, opacidades,
  trazos con color, imágenes incrustadas, scripts, y lienzos que no sean de 48×48.

## 3. Cómo se elige una imagen

1. **Una sola colección.** Mezclar dos se nota en tarjetas contiguas: el grosor y la perspectiva
   cambian. Si la colección no tiene el concepto, se dice, no se trae de otra.
   **La única excepción son los iconos de formato de archivo** (PDF, Word, Excel, PowerPoint), que
   Icons8 no trae: vienen de **Material Icon Theme** (MIT, commit fijado en el script), con el
   prefijo `material:` (`anadir material:pdf`, `lista --fuente material`). Lo decidió el dueño el
   2026-12-01 tras descartar `print` y `document` para PDF y Word. Los cuatro van juntos, para que
   la fila de formatos no mezcle estilos.
   **La segunda excepción es Fluent Emoji**, variante Flat (MIT, commit fijado), con el prefijo
   `fluent:` (`anadir fluent:bell`, `lista --fuente fluent`), para lo que Icons8 no tiene y el dueño
   pidió tal cual: la **campana** de notificaciones (el megáfono `advertising` no le sirvió: «Esa no es
   una campana») y la **bandeja** del estado vacío por defecto de `AppEmpty` (`fluent:inbox_tray`).
   Para cualquier otra cosa, la regla de arriba sigue.
2. **Que se lea al tamaño real**: 80 px en la tarjeta, 64 px en la cabecera de portada
   (`AppPageHeader size="hero"`), 40 px en el «Volver» (`AppBackButton`), en el botón y en la
   cabecera del chat, 32 px en las pestañas del chat, que es el mínimo. Una figura central, no una escena. Se mira en la hoja de contacto antes de añadir.
3. **Que diga la cosa, no su vecina.** `sms` ya es «canales de mensajería»; el chat, que es gente
   hablando, es `collaboration`. Antes de reutilizar una imagen, mira en `index.js` qué significa ya.
4. **No para iconos pequeños.** El menú lateral, los botones de 36 px y los de tabla siguen con
   Tabler: a 20 px una ilustración no se lee.

## 4. Añadir una, de principio a fin

1. `lista --buscar …` y `hoja …` con los candidatos; mírala.
2. `anadir <nombre>`.
3. Regístrala en `index.js` (o impórtala donde va, si es un caso único como el botón del chat).
4. **El tamaño se da con utilidades en la plantilla** dentro de un botón: `.deasy-btn svg` deja
   cualquier SVG en 20 px y una utilidad le gana. En la tarjeta lo da `.deasy-tile-simple__icono`.
5. `comprobar`, `pnpm run lint` (incluye `css-prune`, que avisa si quedó una clase de color sin
   uso) y `pnpm run test:unit`, en el contenedor de tu pila.
6. Verificación en el navegador y entrega con las cuatro cosas de `deasy-frontend` §4.

## 5. Trampas medidas

- **Una transición engaña al medir.** `.deasy-btn` lleva `transition-all`: el estilo de foco leído
  en el mismo instante de `focus()` es todavía el de reposo. Espera ~400 ms antes de leerlo.
- **`offsetParent` es `null` en todo elemento `fixed`**: no sirve para saber si el panel del chat
  está abierto. Usa `getBoundingClientRect()`.
- **La receta de borde al 71 % no llega a 3:1 con el primario actual**: da 2.95. El botón del chat
  usa 73 % (3.05). Medido el 2026-12-01; la receta general de `deasy-frontend` §2.5 no se cambió.

## 6. Llevar un modal, un panel o un menú a imágenes — la receta de certificados

El modal de certificados de firma (`UserCertificatesPanel.vue`, commits `4ffc8d1c`, `cc5fffe5`,
`cc43b0c8`) es el modelo aprobado por el dueño el 2026-12-01; después se aplicó a las notificaciones
(`SNotify.vue`), al menú de la cuenta (`AppUserMenu.vue`) y al modal de validar documento
(`ValidacionDocumento.vue`, 2026-12-02). Cuando pidan «mejóralo como el de
certificados / como el de notificaciones», «ponle imágenes» o «llévalo a imágenes», se sigue esto.

### Antes de tocar: el censo (va en la entrega, con cifras)

Cuenta en la pieza: iconos de trazo (Tabler) por tamaño, estados vacíos (`AppEmpty` y a mano), filas
de lista, botones de acción (y cuáles destruyen), pastillas de estado, títulos y notas de ayuda. Mide
en el navegador tamaños y colores computados: es el «antes».

### Las piezas, de arriba abajo

| Pieza | Cómo queda | Con qué |
|---|---|---|
| **Cabecera** del modal, panel o menú | la imagen de lo que es, a **40 px** (si es la cuenta, su **foto** a 48 px) junto al título | `Ilus*` con `h-10 w-10`; la foto en una caja `rounded-xl` con borde `line` |
| **Estado vacío** | imagen de lo que falta a **80 px**, un **título corto** y **una frase que dice qué hacer** («Suelta tu .p12 a la derecha para agregarlo») | `AppEmpty :imagen="…" title="…"` |
| **Fila de una lista** | tres zonas centradas en vertical: **imagen a 40 px** · texto en **dos líneas** (nombre en negrita con su marca; detalle en `text-xs text-muted`) · **acciones** en un hueco fijo | `.deasy-fila-imagen` (`surfaces.css`), común desde que la usan los certificados y las firmas de validar documento |
| **Acciones de la fila** | sin rótulo: **imagen de 32 px en un área de 40**; `aria-label` y `title` obligatorios; lo que borra, `tono="peligro"` | `AppBotonImagen` (la puerta `check:destructive-actions` exige el tono) |
| **Marca de estado** («Predeterminado») | una imagen del alto de los botones, pegada a ellos, con `role="img"` y `aria-label` | no una pastilla de texto |
| **Opciones de un menú** | imagen de 32 px y el nombre, **sin descripción debajo** | el dueño quitó las descripciones del menú de la cuenta |
| **Agregar algo** | **divulgación progresiva**: primero sólo la zona de soltar (la única decisión); los campos y el botón aparecen cuando hay archivo, con el nombre propuesto | `PdfDropField` + `v-if` |
| **Un resultado** (validar documento) | arriba el **veredicto**: imagen de 64 px, la conclusión en una línea y su explicación; debajo la lista; lo técnico, en un **modal anidado** de detalle que se abre desde la fila con `ver-detalle` | `.deasy-veredicto` con `--ok`/`--aviso`/`--error`, `.deasy-ficha` para los pares rótulo/valor (`surfaces.css`) |
| **Títulos y notas que repiten lo evidente** | fuera («Subir certificado», notas de contraseña y endpoints) | — |
| **Botón que no hace nada en ese estado** | deshabilitado, no activo y mudo (p. ej. «Marcar todo como leído» sin notificaciones) | `disabled` |

Cada imagen se elige con §3: la que **ya significa eso** en `index.js` (la de la tarjeta de la misma
página, p. ej. «Mi perfil» = la de «Mi dossier»), y si no hay, una nueva de la colección con su hoja de
contacto mirada antes de añadirla.

### Lo que el dueño rechazó (no repetir)

- **Pastilla blanca detrás de una ilustración** para que se lea sobre la barra oscura: «No me gustó
  … el fondo blanco». Las ilustraciones van sin fondo. Si sobre fondo oscuro no llegan a 3:1 (la
  firma, `brand-600` sobre `#101828`, da 2,73:1), se dice con la cifra; no se tapa con una caja.
- **Un concepto parecido en vez del pedido**: el megáfono no es una campana («Esa no es una
  campana»). Si la colección no lo tiene, se busca en otra libre y se adapta con el script (así llegó
  la fuente `fluent`), en vez de sustituir por otra cosa.
- **Volver a los iconos de trazo** cuando una imagen no convence: se corrige la imagen, no se retira.
- **Descripciones bajo las opciones de un menú.**
- **El bote de basura azul de Icons8 (`full_trash`) sobre rosa pálido** para eliminar: «esa imagen
  no me gusta, está muy fea» y «el fondo rojo es muy suave». Desde 2026-12-02 eliminar es la papelera
  de rejilla de Fluent (`fluent:wastebasket`) en un botón **blanco con marco rojo**: la papelera es
  gris y sobre un fondo rojo más fuerte se apagaba (se compararon cinco combinaciones).
- **Controles que se leen como piezas sueltas.** Las flechas del navegador de contador como botones
  grises separados: «el color es muy bajo y < > se ven como elementos separados. Quiero que se vea
  como un solo elemento». Es un control segmentado con un solo marco primario.

### Entrega

Las cuatro cosas de `deasy-frontend` §4: el censo con cifras, el antes y el después medidos (tamaño de
cada imagen, ancho del panel, filas), la ruta exacta con usuario y los clics que la URL no sustituye
(«pulsa la campana»), y lo no verificado (hover, una lista con datos si no los hay). Más `comprobar`,
`pnpm run lint` y `test:unit`, y una captura del panel abierto **mirada**.
