---
name: deasy-firmas
description: Firma electrónica en Deasy — el microservicio signer (pyhanko), el marcador de firma de las plantillas, la firma en lote con sus topes y los temporales de subida. Cárgalo antes de tocar signer/, backend/dominios/firmas/ o el marcador de firma de una persona o plantilla.
---

# Firma electrónica en Deasy

El firmador es `signer/` (`app.py`, `find_marker.py` y el ayudante Node `sigmaker/`); habla con el backend por RabbitMQ y el almacén. El código del backend está en `backend/dominios/firmas/`. Los riesgos y el plan del microservicio están en `docs/planes/referencia/signer.md`, y el flujo de firma en `docs/src/content/docs/modelo/flujo-de-firma.md`. Para las reglas generales del backend, carga también `deasy-backend`.

## El marcador de firma

- **Marcador de firma.** `identidad.persons.token` son 10 caracteres y se gastan como `!-<token>-!`:
  es el hueco que dejan las plantillas LaTeX y lo que el firmador busca como texto en el PDF
  (`find_marker_coordinates`). El token no es un secreto; sólo dice dónde estampar. Autorizan el
  certificado con su contraseña, el permiso RBAC y el turno.
- **Los tres marcadores de prueba son fijos** y están en los dos sitios que instalan:
  `SystemBootstrapView.vue` (los datos de ejemplo de `/setup`) y
  `tests/characterization/setup/bootstrap_system.mjs` (el harness). Si cambias uno, cambia el otro.
  El payload del bootstrap acepta `signature_token` y sortea sólo cuando no se pide.
- **Deuda abierta:** la columna `token` la escriben tres sitios con tres políticas:
  `utils/tokenGenerator.js` (`generateUniqueToken`, el canónico), una copia del mismo algoritmo
  dentro de `SystemBootstrapService.js` (necesita la conexión de la transacción) y
  `genericCatalog.js`, que a las personas de ejemplo les pone su propia cédula. La copia es la que
  conviene colapsar primero.

## Firma en lote y subidas

**Topes de la firma en lote.** `client_max_body_size` de `location /api/` vale **200m** en
`nginx/app-conf.d/` y en `nginx/ingress-conf.d/` (los dos bloques), y va emparejado con
`MAX_DOCUMENTOS_POR_LOTE` de `backend/dominios/firmas/routes/index.js` (**200**): el primero acota
los bytes y el segundo los documentos. Si subes uno, sube el otro. Cuando nginx corta responde 413
con HTML, no JSON. Detalle en
[`docs/src/content/docs/complemento/firma-en-lote.md`](docs/src/content/docs/complemento/firma-en-lote.md).

**Temporales de multer.** Los PDF subidos quedan en `os.tmpdir()` y los suelta el `finally` de
`processSinglePdfSigning`; todo camino que conteste antes los libera con `liberarTemporales`
(`dominios/firmas/controllers/firma_controller.js`). El `finally` de `batch/start` no puede ser
incondicional: ese lote se firma en segundo plano y los ficheros hacen falta después del 202.
