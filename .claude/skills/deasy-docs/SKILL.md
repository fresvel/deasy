---
name: deasy-docs
description: Documentación publicada de Deasy — el sitio Astro Starlight de docs/, cómo se añade una página y las puertas que comprueban que la documentación sigue al modelo y que los enlaces y diagramas son coherentes. Cárgalo antes de editar docs/ o al cambiar comportamiento o modelo que el sitio describe.
---

# Documentación de Deasy

La regla que rige siempre está en el `CLAUDE.md` raíz: si cambias el comportamiento o el modelo, la documentación publicada va en el mismo commit.

## Documentación — el sitio Astro Starlight

```bash
bash scripts/docker-env.sh dev up -d docs                        # levanta el sitio -> http://localhost:4321
bash scripts/docker-env.sh dev exec -T docs pnpm run build
bash scripts/docker-env.sh dev exec docs pnpm add <paquete>      # dependencias: DENTRO del contenedor
```

**La carpeta es la URL.** `docs/src/content/docs/guias/entorno-dev.md` se publica en
`/guias/entorno-dev`; no hay que registrar la página. El menú lateral se llena solo: los grupos de
`astro.config.mjs` usan `autogenerate` por carpeta, y el orden dentro de un grupo se controla con
`sidebar: { order: N }` en el frontmatter. `title` en el frontmatter es obligatorio.

Editas el `.md` en el host y el navegador se recarga solo: el contenedor monta `../docs`.

1. `lang` no es clave de primer nivel de Starlight: va dentro de `locales`.
2. Un grupo de `sidebar` cuyo directorio no existe rompe el build. Los grupos se añaden cuando se
   crea la carpeta. Existen `guias/` y `referencia/`; `empezar/` todavía no. La explicación no es
   una carpeta: sus capítulos cuelgan de la raíz (`/backend/auth/`, `/modelo/vinculo/`, `/panorama/`…).
3. `site` está sin poner a propósito (el dominio de publicación no está decidido). El aviso del build
   es esperado.
4. Los enlaces no los valida el build. Los internos del sitio los cubre
   `node scripts/docs/check-enlaces-internos.mjs` (en `docs-links.yml`). Los de ficheros `.md` de
   fuera del sitio (planes, arquitecturas) los mira lychee en CI, y antes de subir se ven con
   `node scripts/docs/check-enlaces-relativos.mjs`: fichero que no existe, ancla que no existe (las
   anclas llevan tilde) y enlaces de raíz. No apuntes un ancla a un título que lleve cifras de
   avance.

El servicio vive sólo en `compose.dev.yml`: qa y prod no despliegan documentación.

## Las puertas de la documentación

```bash
node scripts/docs/check-doc-modelo.mjs             # comprueba
node scripts/docs/check-doc-modelo.mjs --update    # re-graba las huellas, DESPUÉS de revisar
node scripts/docs/check-diagramas-coherentes.mjs   # que la misma tabla no se dibuje de dos formas
node scripts/docs/check-enlaces-internos.mjs       # enlaces entre páginas del sitio
node scripts/docs/check-enlaces-relativos.mjs      # enlaces entre ficheros .md de fuera del sitio
```

Corren en CI (`docs-links.yml`).

`check-doc-modelo.mjs` vigila tres cosas:

| | Qué caza |
|---|---|
| **A** | Una página nombra algo que ya no existe |
| **B** | Una tabla que ninguna página cuenta |
| **C** | Una tabla cambió y su página no se revisó (te dice qué páginas mirar) |

- La C se trata como un golden: dice que alguien miró la página, no que esté bien. Se apaga
  leyéndola, corrigiéndola si hace falta y re-grabando la huella, en ese orden.
- La puerta no caza una frase falsa que no nombre nada retirado. Lee la página.
- `doc-modelo-excepciones.json` lleva el motivo de cada excepción y está atada a las páginas donde
  vale. No añadas una para callar la puerta: si no puedes escribir el motivo, la página está mal.
- Un diagrama mermaid también es documentación. Los `erDiagram` y `flowchart` nombran tablas y
  columnas, y los vigila `check-diagramas-coherentes.mjs`. Dibujar sólo unas columnas se declara con
  **`%% parcial`** dentro del bloque, con el motivo y un enlace a la tabla completa.
- No confundas el modelo generado con la prosa. `docs/02-dominio-datos/` y `docs/public/diagramas/`
  los regenera `gen-dbml.sh` y tienen su puerta; las páginas de `docs/src/content/docs/` se escriben
  a mano.
