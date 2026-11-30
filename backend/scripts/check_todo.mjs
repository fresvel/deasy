#!/usr/bin/env node
// Todas las puertas obligatorias del backend en un solo comando: `npm run check:todo`.
//
// La lista es la del job `backend-checks` de `.github/workflows/cd-multienv.yml`. Si añades o
// quitas un paso allí, cámbialo aquí también: en CI cada puerta sigue siendo un paso separado, y
// este fichero es su equivalente local.
//
// No se detiene en la primera que falle: corre todas, imprime una línea por puerta y, al final, la
// salida completa solo de las que fallaron. Sale con 1 si alguna falla.
//
// Tres puertas del job viven en `scripts/` de la raíz del repo y leen también `frontend/`. El
// contenedor del backend solo monta `backend/`, así que allí no existen: salen como «omitida», con
// el comando para lanzarlas desde el anfitrión. Donde la raíz sí está (el anfitrión, CI) corren.
//
// No incluye `test:unit` ni `test:char:run`.
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const BACKEND = join(dirname(fileURLToPath(import.meta.url)), "..");
const RAIZ = join(BACKEND, "..");

const npm = (nombre) => ({ nombre, comando: "npm", args: ["run", "--silent", nombre], cwd: BACKEND });
const deRaiz = (ruta) => ({ nombre: ruta, comando: process.execPath, args: [ruta], cwd: RAIZ, requiere: join(RAIZ, ruta) });

const PUERTAS = [
  npm("check:imports"),
  npm("check:sql-comments"),
  npm("check:sql-aliases"),
  npm("check:instancias"),
  npm("check:rutas"),
  deRaiz("scripts/docs/check-mapa-tablas.mjs"),
  deRaiz("scripts/check-fk-buscador.mjs"),
  deRaiz("scripts/check-categorias-admin.mjs"),
];

const correr = (puerta) =>
  new Promise((resolver) => {
    if (puerta.requiere && !existsSync(puerta.requiere)) {
      resolver({ puerta, estado: "omitida" });
      return;
    }
    const inicio = performance.now();
    const trozos = [];
    const hijo = spawn(puerta.comando, puerta.args, { cwd: puerta.cwd, stdio: ["ignore", "pipe", "pipe"] });
    hijo.stdout.on("data", (d) => trozos.push(d));
    hijo.stderr.on("data", (d) => trozos.push(d));
    const cerrar = (codigo, extra = "") =>
      resolver({
        puerta,
        estado: codigo === 0 ? "pasa" : "falla",
        codigo,
        segundos: (performance.now() - inicio) / 1000,
        salida: Buffer.concat(trozos).toString("utf8") + extra,
      });
    hijo.on("error", (e) => cerrar(127, `no se pudo lanzar: ${e.message}\n`));
    hijo.on("close", (codigo, senal) => cerrar(codigo ?? 1, senal ? `terminada por ${senal}\n` : ""));
  });

const resultados = await Promise.all(PUERTAS.map(correr));

const ancho = Math.max(...PUERTAS.map((p) => p.nombre.length));
const MARCA = { pasa: "✔", falla: "✖", omitida: "–" };
for (const r of resultados) {
  const detalle =
    r.estado === "omitida"
      ? "(la raíz del repo no está montada aquí; en el anfitrión: node " + r.puerta.nombre + ")"
      : `${r.segundos.toFixed(1)}s`;
  console.log(`${MARCA[r.estado]} ${r.puerta.nombre.padEnd(ancho)}  ${r.estado.padEnd(7)}  ${detalle}`);
}

const cuenta = (estado) => resultados.filter((r) => r.estado === estado).length;
const fallidas = resultados.filter((r) => r.estado === "falla");
const omitidas = cuenta("omitida");
console.log(
  `\n${cuenta("pasa")} pasan · ${fallidas.length} fallan` + (omitidas ? ` · ${omitidas} omitidas` : "")
);

for (const r of fallidas) {
  console.log(`\n── ${r.puerta.nombre} (código ${r.codigo}) ${"─".repeat(40)}`);
  console.log(r.salida.trimEnd());
}

process.exit(fallidas.length ? 1 : 0);
