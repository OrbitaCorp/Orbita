"""Pasa la tipografía de Órbita (Geist) a trazos, para escribir el nombre y el precio en la imagen que arma Orbi.

El servidor (Cloud Run) no tiene ninguna fuente instalada, así que un <text> en el SVG saldría vacío. Con los trazos
el texto es un dibujo más y sale igual en todos lados.

    cd apps/api && python scripts/image-studio/placa-tipografia.py     (necesita: pip install fonttools brotli)
"""
import json
from pathlib import Path
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.svgPathPen import SVGPathPen

RAIZ = Path(__file__).resolve().parents[2]
FUENTE = RAIZ.parent / "web" / "public" / "fonts" / "geist-latin.woff2"
DESTINO = RAIZ / "src" / "image-studio" / "placa-tipografia.generated.ts"
CARACTERES = [chr(c) for c in list(range(0x20, 0x7F)) + list(range(0xA1, 0x100)) + [0x2013, 0x2014, 0x2018, 0x2019, 0x201C, 0x201D, 0x2022, 0x2026]]

salida = {}
for nombre, peso in (("normal", 400), ("negrita", 700)):
    f = instantiateVariableFont(TTFont(FUENTE), {"wght": peso})
    glifos, mapa = f.getGlyphSet(), f.getBestCmap()
    trazos = {}
    for c in CARACTERES:
        if ord(c) not in mapa:
            continue
        g = glifos[mapa[ord(c)]]
        pen = SVGPathPen(glifos, ntos=lambda n: str(round(n)))
        g.draw(pen)
        trazos[c] = [round(g.width), pen.getCommands()]
    salida[nombre] = trazos
    unidades = f["head"].unitsPerEm

DESTINO.write_text(
    "// GENERADO por scripts/image-studio/placa-tipografia.py: no editar a mano. Geist (SIL Open Font License 1.1) en trazos.\n"
    "// Cada carácter: [ancho, trazo SVG], en unidades de la fuente.\n"
    "/* eslint-disable */\n"
    f"export const UNIDADES = {unidades};\n"
    "export const TIPOGRAFIA: Record<'normal' | 'negrita', Record<string, [number, string]>> = "
    + json.dumps(salida, ensure_ascii=True, separators=(",", ":")) + ";\n",
    encoding="utf-8", newline="\n",
)
print(DESTINO.name, DESTINO.stat().st_size, {k: len(v) for k, v in salida.items()})
