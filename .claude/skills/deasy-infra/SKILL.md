---
name: deasy-infra
description: Infraestructura de Deasy — entornos y puertos, ficheros de entorno, Compose base y overlays, proxy nginx y los workflows de CI/CD. Cárgalo antes de tocar docker/, nginx/, scripts/ de despliegue o .github/workflows/.
---

# Infraestructura de Deasy

Las reglas del worktree y de las pilas A–D rigen siempre y están en el `CLAUDE.md` raíz.

## Entornos y puertos

`dev` proxy: HTTP `8088` / HTTPS `8443` (API under `/api/deasy/v1`). Direct backend dev port is `3030`. Per-env infra ports (PostgreSQL/RabbitMQ/almacén/Signer) are listed in `docs/07-despliegue/COMANDOS_PROYECTO.md`.

Env config: `docker/.env` + per-env `docker/.env.<env>`; reference model is `docker/.env_model`. Frontend uses `VITE_API_BASE_URL` (`/api` behind the Nginx proxy in Docker).

- `docker/` son pilas Compose multi-entorno: `compose.base.yml` más un overlay por entorno. `docker/compose.dev.yml` parametriza puertos y nombres de volumen con `${…:-dev}`, que es lo que permite las pilas A–D.
- `qa`, `prod` e `ingress` usan las imágenes publicadas en GHCR; el trabajo local es en `dev`.
- El sitio de documentación y Azimutt (perfil `explorer`) sólo existen en `compose.dev.yml`.
- Los buckets del almacén los crea el backend al arrancar.
- El tope de cuerpo del proxy (`client_max_body_size`) va emparejado con el tope de documentos por lote: ver el skill `deasy-firmas`.

## CI/CD

`.github/workflows/cd-multienv.yml`: push to `develop` publishes `dev`-tagged images (no deploy); `qa` and `main` publish `qa`/`prod` images and deploy when `DEPLOY_DELIVERY_MODE=gh-actions`. Published images: `deasy-backend`, `deasy-frontend`, `deasy-signer`, `deasy-analytics`.

Branching: work happens on `develop`; `main` is the production branch.

| Workflow | Qué corre |
|---|---|
| `cd-multienv.yml` | Publicación y despliegue; job `backend-checks` (las puertas `check:` del backend y `check-mapa-tablas.mjs`) y job `frontend-lint` (`pnpm run lint`) |
| `docs-dbml.yml` | Deriva del modelo generado y el trabajo `campos-al-dia` |
| `docs-links.yml` | Puertas de la documentación y lychee |
| `sonar.yml` | `workflow_dispatch`; hace *skip* mientras falten los secrets |

Un gate nuevo del frontend se engancha en `pnpm run lint`; uno del backend, en `backend-checks`. El push lo hace el usuario.
