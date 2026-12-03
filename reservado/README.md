# reservado/

Material que el sistema **no ejecuta, no importa y no despliega**. Se guarda por su posible uso
futuro, en un solo sitio, para que no viva repartido por el código.

Reglas:

- Nada de `backend/`, `frontend/`, `signer/`, `docker/` ni `scripts/` lee de aquí. Si algún día
  algo necesita este material, se **mueve** a su módulo; no se importa desde aquí.
- No entra en ninguna imagen (los Dockerfile copian su módulo, no la raíz) ni en el análisis de
  SonarQube (`sonar.exclusions`).
- Sus pruebas no corren en ninguna puerta.

## editor-informes/

El paquete LaTeX «informe-general» (plantillas Jinja2 `.tex.j2`, `make.sh`, `defaults.yaml`,
`schema.json`) y la prueba de su `make.sh`.

Hasta el 2026-12-03 el arranque lo subía al almacén (`Seeds/latex/informe-general/`), lo
registraba como generador y de él nacía la plantilla del «Proceso por defecto». Nadie lo leía: no
hay compilador en el servidor y esos formatos nunca se entregaban al usuario. Se retiró entero
(D-41, D-42, F25.P7.T10).

Queda aquí como referencia para el editor de informes por bloques (frentes F10 y F11), que supone
una plantilla LaTeX compilada en servidor por un servicio.
