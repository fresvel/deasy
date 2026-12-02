// Cada ruta de `/chat/*` exige `chat.leer` o `chat.escribir` (F33.P2.T4, decision 6 de F33.P1.T6),
// ademas de la participacion que comprueba cada servicio. Se mide contra el router de verdad: una ruta
// nueva sin permiso hace fallar el primer test.
import { test } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import jwt from "jsonwebtoken";

import chatRouter from "./chat_router.js";
import { getAccessTokenSecret } from "../../../utils/login/generate_token.js";

const ESCRITURA = new Set(["POST /conversations/:id/messages", "POST /conversations/:id/attachments"]);

const rutas = () => chatRouter.stack
  .filter((capa) => capa.route)
  .flatMap((capa) => Object.keys(capa.route.methods).map((metodo) => `${metodo.toUpperCase()} ${capa.route.path}`));

// Levanta el router con un contexto de acceso ya resuelto y devuelve el status de una peticion.
const pedir = async (permisos, linea) => {
  const app = express();
  app.use((req, _res, next) => {
    req.auth = { userId: 3, access: { isAdmin: false, permissions: permisos } };
    req.access = req.auth.access;
    next();
  });
  app.use(chatRouter);
  const servidor = app.listen(0);
  try {
    const [metodo, plantilla] = linea.split(" ");
    const ruta = plantilla.replace(/:[a-zA-Z]+/g, "1");
    const token = jwt.sign({ uid: 3 }, getAccessTokenSecret());
    const respuesta = await fetch(`http://127.0.0.1:${servidor.address().port}${ruta}`, {
      method: metodo,
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: metodo === "GET" ? undefined : "{}"
    });
    return { status: respuesta.status, cuerpo: await respuesta.text() };
  } finally {
    servidor.close();
  }
};

test("el router del chat tiene las once rutas medidas", () => {
  assert.equal(rutas().length, 11, rutas().join("\n"));
});

for (const linea of rutas()) {
  const permiso = ESCRITURA.has(linea) ? "chat.escribir" : "chat.leer";
  test(`${linea}: sin ${permiso} -> 403`, async () => {
    const otros = ["chat.leer", "chat.escribir", "mi_cuenta.leer"].filter((p) => p !== permiso);
    const { status, cuerpo } = await pedir(otros, linea);
    assert.equal(status, 403, cuerpo);
  });
}

test("sin token -> 401 antes de mirar permisos", async () => {
  const app = express();
  app.use(chatRouter);
  const servidor = app.listen(0);
  try {
    const r = await fetch(`http://127.0.0.1:${servidor.address().port}/conversations/1`);
    assert.equal(r.status, 401);
  } finally {
    servidor.close();
  }
});
