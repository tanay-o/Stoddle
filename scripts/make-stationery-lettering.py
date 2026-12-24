#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-or-later
"""Writes the words printed on the stationery packages as outlines, to src/ui/stationeryLettering.ts.

Skia can't use the app's fonts by name on Android, and these few words never change. Needs fonttools.
Its fonts, Vollkorn and Young Serif, left the app in 1.2: they are in assets/fonts at commit 9e357aa.
Run it from the repository's folder after changing a word:  python3 scripts/make-stationery-lettering.py
"""
from pathlib import Path

from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

WORDS = [
    ("pouch", "Notes & tabs", "YoungSerif-Regular", 10, "centre"),
    ("bagTop", "Paper", "YoungSerif-Regular", 19, "centre"),
    ("bagBottom", "strips", "YoungSerif-Regular", 19, "centre"),
    ("labelTop", "Cut with pinking shears", "Vollkorn-SemiBold", 6.4, "left"),
    ("labelBottom", "18 colours", "Vollkorn-SemiBold", 6.4, "left"),
]


def outline(text, font_name, size, align):
    font = TTFont(f"assets/fonts/{font_name}.ttf")
    glyphs, cmap = font.getGlyphSet(), font.getBestCmap()
    scale = size / font["head"].unitsPerEm
    names = [cmap[ord(c)] for c in text]
    x = -sum(glyphs[n].width for n in names) * scale / 2 if align == "centre" else 0
    pen = SVGPathPen(glyphs, ntos=lambda n: f"{n:.2f}".rstrip("0").rstrip("."))
    for name in names:
        glyphs[name].draw(TransformPen(pen, (scale, 0, 0, -scale, x, 0)))
        x += glyphs[name].width * scale
    return pen.getCommands()


lines = [
    "// SPDX-License-Identifier: AGPL-3.0-or-later",
    "/** Words on the stationery packages, as outlines from their first line's left or middle. Made by scripts/make-stationery-lettering.py. */",
    "export const stationeryLettering = {",
]
for key, text, font, size, align in WORDS:
    lines += [f"  /** {text} */", f"  {key}:", f"    '{outline(text, font, size, align)}',"]
lines.append("} as const;")
Path("src/ui/stationeryLettering.ts").write_text("\n".join(lines) + "\n")
