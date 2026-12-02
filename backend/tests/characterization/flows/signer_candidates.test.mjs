// Characterization: el buscador mínimo de firmantes (F33.P2.T5, decisión 5 de D-25).
//
// `GET /sign/signer-candidates` lo abren `firmas.pedir` (rol usuario) o `plantillas.crear`/`editar`
// (rol procesos). Se fija el contrato que importa: el código, que cada fila trae SÓLO
// id, nombre, correo, cargo y unidad, que sin dos letras ni filtro la lista sale vacía y que el
// límite no pasa de 50. No se fijan las filas: dependen de la semilla.

import { test, before } from "node:test";
import { get } from "../lib/http.mjs";
import { tokenFor } from "../lib/auth.mjs";
import { snapshotShape } from "../lib/normalize.mjs";
import { matchSnapshot } from "../lib/snapshot.mjs";
import { waitForReady } from "../lib/readiness.mjs";

const SUITE = "signer_candidates";

const resumen = (res) => ({
  status: res.status,
  esLista: Array.isArray(res.body),
  hayFilas: Array.isArray(res.body) && res.body.length > 0,
  campos: Array.isArray(res.body) ? [...new Set(res.body.flatMap((fila) => Object.keys(fila)))].sort() : null
});

before(async () => {
  await waitForReady();
});

for (const cuenta of ["usuario", "gestor", "admin"]) {
  test(`${cuenta} -> GET /sign/signer-candidates?ids=1 -> 200 con los campos mínimos`, async () => {
    const token = await tokenFor(cuenta);
    const res = await get("/sign/signer-candidates?ids=1", { token });
    matchSnapshot(SUITE, `${cuenta}_por_id`, resumen(res));
  });
}

test("usuario -> GET /sign/signer-candidates sin criterio -> 200 []", async () => {
  const token = await tokenFor("usuario");
  const res = await get("/sign/signer-candidates", { token });
  matchSnapshot(SUITE, "usuario_sin_criterio", { status: res.status, body: res.body });
});

test("usuario -> GET /sign/signer-candidates?search=a (una letra) -> 200 []", async () => {
  const token = await tokenFor("usuario");
  const res = await get("/sign/signer-candidates?search=a", { token });
  matchSnapshot(SUITE, "usuario_una_letra", { status: res.status, body: res.body });
});

test("usuario -> GET /sign/signer-candidates?search=domain.com&limit=1000 -> como mucho 50", async () => {
  const token = await tokenFor("usuario");
  const res = await get("/sign/signer-candidates?search=domain.com&limit=1000", { token });
  matchSnapshot(SUITE, "usuario_limite", { ...resumen(res), dentroDelLimite: Array.isArray(res.body) && res.body.length <= 50 });
});

test("usuario -> GET /sign/signer-candidates?unit_id=abc -> 400", async () => {
  const token = await tokenFor("usuario");
  const res = await get("/sign/signer-candidates?unit_id=abc", { token });
  matchSnapshot(SUITE, "usuario_unit_id_malo", snapshotShape(res));
});

test("sin token -> GET /sign/signer-candidates -> 401", async () => {
  const res = await get("/sign/signer-candidates?search=ad");
  matchSnapshot(SUITE, "sin_token", snapshotShape(res));
});
