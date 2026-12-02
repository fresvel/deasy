#!/usr/bin/env python3
"""Las ilustraciones de Deasy: de sus colecciones a componentes con tokens.

La colección es Icons8 Flat Color Icons. La única excepción es Material Icon Theme, y sólo
para los iconos de FORMATO de archivo (PDF, Word, Excel, PowerPoint), que Icons8 no trae
(decisión del dueño, 2026-12-01). Un nombre sin prefijo es de Icons8; `material:pdf`, de la otra.

    ilustraciones.py lista [--buscar PALABRA] [--fuente material]  qué hay en la colección
    ilustraciones.py hoja NOMBRE... [--salida F.png] hoja de contacto para elegir
    ilustraciones.py anadir NOMBRE...                añade imágenes y regenera
    ilustraciones.py generar                         regenera todas las que ya hay
    ilustraciones.py comprobar                       regenera en memoria y falla si difiere

Opciones comunes: --desde DIR lee los SVG de una copia local de la colección en vez de
descargarlos del commit fijado.

Qué escribe, y nada más:
  frontend/src/shared/components/ilustraciones/Ilus<Nombre>.vue   uno por imagen
  frontend/src/shared/styles/surfaces.css                         sólo entre sus dos marcadores

Qué imágenes hay lo dicen los propios componentes (la cabecera de cada uno nombra su icono), así
que no hay una segunda lista que mantener. El registro `index.js` (qué tarjeta lleva qué imagen)
lo escribe una persona: el script no lo toca.
"""
import argparse
import colorsys
import json
import os
import re
import shutil
import subprocess
import sys
import urllib.request
from pathlib import Path

REPO = Path(__file__).resolve().parents[4]
FRONT = REPO / "frontend"
DIR_COMP = FRONT / "src/shared/components/ilustraciones"
CSS = FRONT / "src/shared/styles/surfaces.css"
TOKENS = FRONT / "src/shared/styles/tokens.css"

# Cada fuente, fijada a un commit. `escala` lleva su lienzo al de 48×48 de Icons8.
FUENTES = {
    "icons8": {
        "titulo": "Icons8 Flat Color Icons",
        "repo": "icons8/flat-color-icons",
        "commit": "1bf90d5ff118bc6690120ff9fdfe234565b7e414",
        "carpeta": "svg",
        "lienzo": "0 0 48 48",
        "escala": 1,
    },
    "material": {
        "titulo": "Material Icon Theme",
        "repo": "material-extensions/vscode-material-icon-theme",
        "commit": "6a3f046ad2834aa5ab5f13691e4cb888c80c8045",
        "carpeta": "icons",
        "lienzo": "0 0 24 24",
        "escala": 2,
        # El naranja de PowerPoint cae a 14°, justo del lado rojo del corte de 15°, y saldría
        # igual que el PDF. Se fija su familia aquí y no moviendo el corte: moverlo cambia cuatro
        # ilustraciones de Icons8 que ya están en uso.
        "familias": {"#e64a19": "orange"},
    },
    # La campana de notificaciones (dueño, 2026-12-01: «busca una campana svg libre y la adaptes»):
    # Icons8 no tiene campana. Fluent Emoji, variante Flat (sin degradados), MIT. Cada emoji vive en
    # su carpeta: `assets/Bell/Flat/bell_flat.svg` se pide como `fluent:bell`.
    "fluent": {
        "titulo": "Fluent Emoji (Flat)",
        "repo": "microsoft/fluentui-emoji",
        "commit": "1ffb34c752ecf5d402f04cfb4b392c77f57c54bc",
        "carpeta": "assets",
        "lienzo": "0 0 32 32",
        "escala": 1.5,
        "ruta": lambda icono: f"assets/{icono.replace('_', ' ').capitalize()}/Flat/{icono}_flat.svg",
        # El triángulo de advertencia (dueño, 2026-12-02: «como el de la sesión pero amarillo»). Su
        # ámbar cae a 37°, un grado del lado naranja del corte de 38°, y saldría melocotón. Se fija
        # su familia SÓLO para esa imagen: la campana usa el mismo hex y ya está aprobada en naranja.
        "familias_de": {"warning": {"#ffb02e": "warning"}},
    },
}
RAIZ_CACHE = Path(os.environ.get("XDG_CACHE_HOME", Path.home() / ".cache")) / "deasy-ilustraciones"


def familias_de(nombre):
    """Los colores cuya familia fija la fuente, más los que fija para esa imagen en concreto."""
    fuente, icono = partir(nombre)
    f = FUENTES[fuente]
    return {**f.get("familias", {}), **f.get("familias_de", {}).get(icono, {})}


def partir(nombre):
    """`material:pdf` -> ("material", "pdf"); `upload` -> ("icons8", "upload")."""
    fuente, _, icono = nombre.rpartition(":")
    fuente = fuente or "icons8"
    if fuente not in FUENTES:
        fallar(f"«{fuente}» no es una fuente: {', '.join(FUENTES)}")
    return fuente, icono


def cache_de(fuente):
    return RAIZ_CACHE / FUENTES[fuente]["commit"]

MARCA_INICIO = "    /* ilustraciones:inicio — generado por el skill deasy-ilustraciones; no se edita a mano */"
MARCA_FIN = "    /* ilustraciones:fin */"

# Las familias de la paleta a las que puede ir un color, en el orden en que se emiten las clases.
FAMILIAS = ["brand", "gray", "success", "error", "warning", "orange", "blue-light"]
# El escalón más claro admitido por familia: por debajo, la forma se pierde sobre el fondo
# azul claro de la tarjeta.
MINIMO = {"brand": 200, "gray": 200}
PROHIBIDO = re.compile(
    r"<script|<image|foreignObject|<style|\son\w+=|href|url\(|style=|Gradient|filter|stroke=\"#|opacity",
    re.I,
)


def fallar(msg):
    print(f"✖ {msg}", file=sys.stderr)
    sys.exit(1)


# ── la colección ─────────────────────────────────────────────────────────────────────────────

def leer_svg(nombre, desde=None):
    fuente, icono = partir(nombre)
    f = FUENTES[fuente]
    if desde:
        ruta = Path(desde) / f"{icono}.svg"
        if not ruta.exists():
            fallar(f"«{nombre}» no está en {desde}")
        return ruta.read_text()
    cache = cache_de(fuente)
    ruta = cache / f"{icono}.svg"
    if not ruta.exists():
        camino = f["ruta"](icono) if "ruta" in f else f"{f['carpeta']}/{icono}.svg"
        url = f"https://raw.githubusercontent.com/{f['repo']}/{f['commit']}/{camino.replace(' ', '%20')}"
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "curl"}), timeout=30) as r:
                datos = r.read().decode()
        except Exception as e:  # noqa: BLE001 — se informa y se sale
            fallar(f"no se pudo descargar «{nombre}» ({e}). ¿Existe? Pruébalo con `lista --buscar`")
        cache.mkdir(parents=True, exist_ok=True)
        ruta.write_text(datos)
    return ruta.read_text()


def nombres_de_la_coleccion(desde=None, fuente="icons8"):
    """Los nombres tal como se piden: sin prefijo los de Icons8, con `fuente:` los demás."""
    pre = "" if fuente == "icons8" else f"{fuente}:"
    if desde:
        return sorted(pre + p.stem for p in Path(desde).glob("*.svg"))
    f, cache = FUENTES[fuente], cache_de(fuente)
    indice = cache / "_indice.json"
    if not indice.exists():
        url = f"https://api.github.com/repos/{f['repo']}/git/trees/{f['commit']}?recursive=1"
        with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "curl"}), timeout=30) as r:
            arbol = json.load(r)
        carpeta = f["carpeta"] + "/"
        if "ruta" in f:  # una carpeta por imagen: assets/<Nombre>/Flat/<nombre>_flat.svg
            nombres = sorted(t["path"].rsplit("/", 1)[1][:-len("_flat.svg")] for t in arbol["tree"]
                             if t["path"].startswith(carpeta) and t["path"].endswith("/Flat/" + t["path"].rsplit("/", 1)[1])
                             and t["path"].endswith("_flat.svg"))
            cache.mkdir(parents=True, exist_ok=True)
            indice.write_text(json.dumps(nombres))
            return [pre + n for n in nombres]
        nombres = sorted(t["path"][len(carpeta):-4] for t in arbol["tree"]
                         if t["path"].startswith(carpeta) and t["path"].endswith(".svg") and "/" not in t["path"][len(carpeta):])
        cache.mkdir(parents=True, exist_ok=True)
        indice.write_text(json.dumps(nombres))
    return [pre + n for n in json.loads(indice.read_text())]


# ── del color al token ───────────────────────────────────────────────────────────────────────

def paleta():
    texto = TOKENS.read_text()
    pal = {}
    for fam in FAMILIAS:
        for m in re.finditer(r"--color-%s-(\d+):\s*(#[0-9a-fA-F]{6})" % fam, texto):
            pal[(fam, int(m.group(1)))] = m.group(2)
    return pal


def rgb(h):
    h = h.lstrip("#")
    if len(h) == 3:
        h = "".join(c * 2 for c in h)
    return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))


def luminosidad(h):
    """L* de CIELAB: es lo que se conserva al cambiar de color, para que la forma se siga leyendo."""
    r, g, b = [(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4) for c in rgb(h)]
    y = 0.2126 * r + 0.7152 * g + 0.0722 * b
    return 116 * (y ** (1 / 3) if y > 0.008856 else 7.787 * y + 16 / 116) - 16


def token(h, pal, familia=None):
    """La familia la decide el tono (o la fuente, si la fija); el escalón, el que más se parece en
    luminosidad."""
    r, g, b = rgb(h)
    tono = colorsys.rgb_to_hls(r, g, b)[0] * 360
    croma = max(r, g, b) - min(r, g, b)
    if croma < 0.06 and luminosidad(h) > 96:
        return "white"
    if croma < 0.16:
        fam = "gray"
    elif tono < 15 or tono >= 345:
        fam = "error"
    elif tono < 38:
        fam = "orange"
    elif tono < 68:
        fam = "warning"
    elif tono < 185:
        fam = "success"
    elif tono < 205:
        fam = "blue-light"
    elif tono < 300:
        fam = "brand"
    else:
        fam = "error"
    fam = familia or fam
    escalones = [(s, hx) for (f, s), hx in pal.items() if f == fam and 950 > s >= MINIMO.get(fam, 100)]
    return f"{fam}-{min(escalones, key=lambda t: abs(luminosidad(t[1]) - luminosidad(h)))[0]}"


def hex_de(t, pal):
    if t == "white":
        return "#ffffff"
    fam, paso = t.rsplit("-", 1)
    return pal[(fam, int(paso))]


def orden_token(t):
    if t == "white":
        return (99, 0)
    fam, paso = t.rsplit("-", 1)
    return (FAMILIAS.index(fam), int(paso))


# ── los componentes ──────────────────────────────────────────────────────────────────────────

def componente_de(nombre):
    return "Ilus" + "".join(p.capitalize() for p in re.split(r"[_:-]", nombre))


def nombres_actuales():
    """Los iconos que ya hay, leídos de la cabecera de cada componente, en orden de creación."""
    nombres = []
    for f in sorted(DIR_COMP.glob("Ilus*.vue")):
        m = re.search(r"Ilustración «([^»]+)»", f.read_text())
        if not m:
            fallar(f"{f.name} no dice de qué icono sale: no lo escribió este script")
        nombres.append(m.group(1))
    return nombres


def construir(nombre, pal, usados, desde=None):
    s = leer_svg(nombre, desde)
    malo = PROHIBIDO.findall(s)
    if malo:
        fallar(f"«{nombre}» trae {sorted(set(malo))}: no se puede pasar a tokens sin perder algo")
    f = FUENTES[partir(nombre)[0]]
    vb = re.search(r'viewBox="([^"]+)"', s)
    if not vb or vb.group(1) != f["lienzo"]:
        fallar(f"«{nombre}» no tiene el lienzo {f['lienzo']} de su colección")
    cuerpo = s[s.index(">", s.index("<svg")) + 1:s.rindex("</svg>")].strip("\n")
    if f["escala"] != 1:
        # Se lleva al lienzo de 48 entero: un solo grupo escalado, sin tocar la geometría.
        cuerpo = f'<g transform="scale({f["escala"]})">\n{cuerpo}\n</g>'


    def a_clase(m):
        t = token(m.group(1), pal, familias_de(nombre).get(m.group(1).lower()))
        usados.add(t)
        return f'class="deasy-ilus-{t}"'

    # Fluent escribe el negro y el blanco por su nombre; son los dos únicos colores con nombre que
    # se aceptan, y pasan a token como cualquier otro.
    cuerpo = cuerpo.replace('fill="black"', 'fill="#000000"').replace('fill="white"', 'fill="#ffffff"')
    cuerpo = re.sub(r'fill="(#[0-9A-Fa-f]{3,6})"', a_clase, cuerpo)
    if "#" in cuerpo or "fill=" in cuerpo:
        fallar(f"«{nombre}» conserva un color sin convertir")
    lineas = [l.strip() for l in cuerpo.split("\n") if l.strip()]
    nivel, salida = 0, []
    for l in lineas:
        if l.startswith("</"):
            nivel -= 1
        salida.append("    " + "  " * nivel + l)
        if l.startswith("<g") and not l.endswith("/>") and "</g>" not in l:
            nivel += 1
    return (
        f"""<!-- Ilustración «{nombre}» de {f['titulo']} (MIT), ver frontend/NOTICE. La geometría es la
     original; los colores no: cada relleno es una clase `deasy-ilus-*` de surfaces.css, que lee
     de un token. -->
<template>
  <svg class="deasy-ilus" viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
"""
        + "\n".join(salida)
        + "\n  </svg>\n</template>\n"
    )


def renderizar(nombres, desde=None):
    """Lo que el script escribiría: {ruta: contenido}, sin tocar el disco."""
    pal, usados, ficheros = paleta(), set(), {}
    for n in nombres:
        ficheros[DIR_COMP / f"{componente_de(n)}.vue"] = construir(n, pal, usados, desde)
    css = CSS.read_text()
    if MARCA_INICIO not in css or MARCA_FIN not in css:
        fallar(f"{CSS.relative_to(REPO)} no tiene los marcadores ilustraciones:inicio / ilustraciones:fin")
    bloque = "\n".join(f"    .deasy-ilus-{t} {{ fill: var(--color-{t}); }}" for t in sorted(usados, key=orden_token))
    a = css.index(MARCA_INICIO) + len(MARCA_INICIO)
    b = css.index(MARCA_FIN)
    ficheros[CSS] = css[:a] + "\n" + bloque + "\n" + css[b:]
    return ficheros


def escribir(nombres, desde=None):
    ficheros = renderizar(nombres, desde)
    for f in DIR_COMP.glob("Ilus*.vue"):
        if f not in ficheros:
            f.unlink()
    for ruta, contenido in ficheros.items():
        ruta.write_text(contenido)
    clases = sum(1 for l in ficheros[CSS].split("\n") if l.startswith("    .deasy-ilus-"))
    print(f"✔ {len(nombres)} ilustraciones, {clases} clases de color")


# ── la hoja de contacto ──────────────────────────────────────────────────────────────────────

def hoja(nombres, salida, desde=None):
    """Los candidatos sobre el fondo de la tarjeta, a tamaño parecido al real, con su nombre."""
    pal = paleta()
    fondo = re.search(r"--color-brand-50:\s*(#[0-9a-fA-F]{6})", TOKENS.read_text()).group(1)
    col, celda = 8, 130
    filas = (len(nombres) + col - 1) // col
    partes = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{col * celda}" height="{filas * celda}">'
              f'<rect width="100%" height="100%" fill="{fondo}"/>']
    for i, n in enumerate(nombres):
        s = leer_svg(n, desde)
        # Se pinta con los colores YA convertidos a token: es lo que se verá en la aplicación.
        fams = familias_de(n)
        s = re.sub(r'fill="(#[0-9A-Fa-f]{3,6})"',
                   lambda m: f'fill="{hex_de(token(m.group(1), pal, fams.get(m.group(1).lower())), pal)}"', s)
        cuerpo = s[s.index(">", s.index("<svg")) + 1:s.rindex("</svg>")]
        x, y = (i % col) * celda, (i // col) * celda
        escala = 1.67 * FUENTES[partir(n)[0]]["escala"]
        partes.append(f'<g transform="translate({x + 25},{y + 10}) scale({escala})">{cuerpo}</g>'
                      f'<text x="{x + celda / 2}" y="{y + 115}" font-size="12" text-anchor="middle" '
                      f'font-family="sans-serif">{n}</text>')
    partes.append("</svg>")
    salida = Path(salida)
    svg = salida.with_suffix(".svg")
    svg.write_text("\n".join(partes))
    if shutil.which("rsvg-convert"):
        subprocess.run(["rsvg-convert", str(svg), "-o", str(salida.with_suffix(".png"))], check=True)
        print(f"✔ {salida.with_suffix('.png')}")
    else:
        print(f"✔ {svg} (sin rsvg-convert no hay PNG)")


# ── la entrada ───────────────────────────────────────────────────────────────────────────────

def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--desde", help="copia local de la carpeta svg/ de la colección")
    sub = ap.add_subparsers(dest="orden", required=True)
    p = sub.add_parser("lista")
    p.add_argument("--buscar", default="")
    p.add_argument("--fuente", default="icons8", choices=list(FUENTES))
    p = sub.add_parser("hoja")
    p.add_argument("nombres", nargs="+")
    p.add_argument("--salida", default="ilustraciones-hoja.png")
    p = sub.add_parser("anadir")
    p.add_argument("nombres", nargs="+")
    sub.add_parser("generar")
    sub.add_parser("comprobar")
    a = ap.parse_args()

    if a.orden == "lista":
        todos = nombres_de_la_coleccion(a.desde, a.fuente)
        ya = set(nombres_actuales())
        for n in todos:
            if a.buscar.lower() in n:
                print(("● " if n in ya else "  ") + n)
        print(f"\n{len(todos)} en la colección; ● = ya está en Deasy")
    elif a.orden == "hoja":
        hoja(a.nombres, a.salida, a.desde)
    elif a.orden == "anadir":
        actuales = nombres_actuales()
        nuevos = [n for n in a.nombres if n not in actuales]
        if not nuevos:
            print("Nada que añadir: todas están ya.")
            return
        escribir(actuales + nuevos, a.desde)
        for n in nuevos:
            print(f"  + {componente_de(n)} — regístrala en ilustraciones/index.js")
    elif a.orden == "generar":
        escribir(nombres_actuales(), a.desde)
    elif a.orden == "comprobar":
        distintos = [r for r, c in renderizar(nombres_actuales(), a.desde).items() if r.read_text() != c]
        if distintos:
            fallar("difieren del generador: " + ", ".join(str(r.relative_to(REPO)) for r in distintos))
        print("✔ las ilustraciones son las que da el generador")


if __name__ == "__main__":
    main()
