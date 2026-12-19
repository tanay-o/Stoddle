#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-or-later
"""Makes the app's font files from the published ones, for both platforms.

Vollkorn is changed in three ways, which its licence (OFL, no reserved name) allows:
  - small caps and other unused alternates go, every character stays, so the fonts fit in 1 MB;
  - level (lining) figures are the default, as its own are old-style and drop below the line;
  - its line box is moved so text sits in the middle of buttons and rows, not about 3 pt high.
Young Serif is copied as it is.

  scripts/make-fonts.py <folder with the published files>

Needs fontTools. The published files, whose checksums are below, are
  fonts/ttf/Vollkorn-{Regular,Italic,SemiBold}.ttf in github.com/FAlthausen/Vollkorn-Typeface at 38ab7a8
  ofl/youngserif/YoungSerif-Regular.ttf in github.com/google/fonts at 51aae4a
"""
import hashlib
import shutil
import sys
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont

CHECKSUMS = {
    'Vollkorn-Regular.ttf': 'e31e2437f6c4ebd67d6bbbfa730ba077dbeb10deda42784fbac02559bcbfee45',
    'Vollkorn-Italic.ttf': '6b6befba6011682be28b200331c37babb944f0aa510e8181cf26eab3d4828004',
    'Vollkorn-SemiBold.ttf': '3166baf621f9bf762b9e869aa1b736496502b51f0d0036142c2c988059a45fdd',
    'YoungSerif-Regular.ttf': '42bb2602364b28569fdce5eeb6ab3d81cf8090ba81b211f1229ed69f33155523',
}
FEATURES = 'kern mark mkmk ccmp locl liga rlig calt lnum onum pnum tnum'.split()
# The line box, as shares of the font size. Its height stays Vollkorn's own.
ASCENT, DESCENT = 1.1, 0.293

root = Path(__file__).resolve().parent.parent
ios = root / 'assets/fonts'
android = root / 'android/app/src/main/assets/fonts'


def vollkorn(source: Path, target: Path) -> None:
    font = TTFont(source, recalcTimestamp=False)
    characters = set(font.getBestCmap())

    # Digits go straight to the level figures. The font's own tnum then gives the equal-width ones.
    for table in font['cmap'].tables:
        for digit in range(ord('0'), ord('9') + 1):
            if digit in table.cmap:
                table.cmap[digit] = font.getBestCmap()[digit].split('.')[0] + '.lf'

    options = subset.Options(layout_features=FEATURES, name_IDs=['*'], notdef_outline=True)
    cutter = subset.Subsetter(options)
    cutter.populate(unicodes=characters)
    cutter.subset(font)

    em = font['head'].unitsPerEm
    font['hhea'].ascent = font['OS/2'].sTypoAscender = round(ASCENT * em)
    font['hhea'].descent = font['OS/2'].sTypoDescender = -round(DESCENT * em)
    assert set(font.getBestCmap()) == characters, 'lost characters'
    font.save(target)


def main() -> None:
    source = Path(sys.argv[1])
    for name, checksum in CHECKSUMS.items():
        file = source / name
        if hashlib.sha256(file.read_bytes()).hexdigest() != checksum:
            sys.exit(f'{name} is not the published file this script was written for')
        if name.startswith('Vollkorn'):
            vollkorn(file, ios / name)
        else:
            shutil.copyfile(file, ios / name)
        shutil.copyfile(ios / name, android / name)


if __name__ == '__main__':
    main()
