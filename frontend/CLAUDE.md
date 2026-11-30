# CLAUDE.md — Frontend

**Antes de crear, editar o revisar algo aquí, carga el skill `deasy-frontend`** (reglas del sistema
de diseño, verificación y entrega) y, para paleta y recetas de componentes, `tailadmin-ui`. Lo que
sigue rige siempre:

- Los estilos viven en `src/shared/styles/`, un módulo por familia; `main.js` importa sólo
  `index.css`, y el orden de sus `@import` es parte del diseño.
- Ningún color a mano fuera de `tokens.css`. En plantillas y CSS se escribe el token semántico
  (`border-line`, `var(--color-primary)`), no la primitiva. El alfa se saca con `color-mix()`.
- Un token nuevo no puede llamarse como un namespace de Tailwind v4 (`--radius-*`, `--font-*`,
  `--shadow-*`, `--text-*`, `--spacing-*`…).
- `dark:` está prohibido. No hay estilos en línea ni `<style scoped>`.
- `z-index` va siempre con nombre (`z-(--z-…)`) y un modal no declara altura.
- Mínimos de contraste: texto 4.5:1; borde de componente e icono informativo 3:1.
- El hover intensifica el mismo color; el foco es `var(--focus-ring)`.
- Una clase puede componerse en runtime: no borres CSS sólo porque `grep` no la encuentra.
- Ni el build, ni el lint, ni los tests ven un estilo roto: un cambio de CSS se verifica en el
  navegador.
- `pnpm run lint` (construye y encadena todas las puertas) y `pnpm run test:unit` tienen que pasar,
  dentro del contenedor de tu pila: `bash scripts/stack.sh <letra> exec -T frontend …`.
- Un cambio visual se entrega con cuatro cosas: la auditoría con cifras, el antes y el después
  medidos, la ruta exacta (URL más profunda, usuario y contraseña, y sólo los clics que la URL no
  sustituye) y lo que no se pudo verificar.
