#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-or-later
"""Makes the app's font files from the published ones, for both platforms.

Vollkorn is changed in three ways, which its licence (OFL, no reserved name) allows:
  - small caps and other unused alternates go, every character stays, so the fonts fit in 1 MB;
  - level (lining) figures are the default, as its own are old-style and drop below the line;
  - its line box is moved so text sits in the middle of buttons and rows, not about 3 pt high.
Young Serif is copied as it is.

The fonts of a copy's own pages (1.2, F27) have open licences without reserved names too:
  - EB Garamond Italic, for what is printed, and Caveat, for what is written by hand, are cut from
    the published variable fonts at their regular weight;
  - Tiro Devanagari Hindi Italic and Kalam stand in for them in Hindi, so only their Hindi stays.

  scripts/make-fonts.py <folder with the published files>

Needs fontTools. The published files, whose checksums are below, are
  fonts/ttf/Vollkorn-{Regular,Italic,SemiBold}.ttf in github.com/FAlthausen/Vollkorn-Typeface at 38ab7a8
  ofl/youngserif/YoungSerif-Regular.ttf in github.com/google/fonts at 51aae4a
  and, there at ba5b6e5, ofl/ebgaramond/EBGaramond-Italic[wght].ttf, ofl/caveat/Caveat[wght].ttf,
  ofl/kalam/Kalam-Regular.ttf and ofl/tirodevanagarihindi/TiroDevanagariHindi-Italic.ttf
"""
import hashlib
import shutil
import sys
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

CHECKSUMS = {
    'Vollkorn-Regular.ttf': 'e31e2437f6c4ebd67d6bbbfa730ba077dbeb10deda42784fbac02559bcbfee45',
    'Vollkorn-Italic.ttf': '6b6befba6011682be28b200331c37babb944f0aa510e8181cf26eab3d4828004',
    'Vollkorn-SemiBold.ttf': '3166baf621f9bf762b9e869aa1b736496502b51f0d0036142c2c988059a45fdd',
    'YoungSerif-Regular.ttf': '42bb2602364b28569fdce5eeb6ab3d81cf8090ba81b211f1229ed69f33155523',
    'EBGaramond-Italic[wght].ttf': 'bba2c4499c93c9612b90b9825d32b07da52fce2fe57562a1eb6b833553f93c4e',
    'Caveat[wght].ttf': '0bdb6b660482d31531b3945849fba5916b3ef8695da7024a9e6b9ee3c4157988',
    'Kalam-Regular.ttf': '57cecb63d4608019371954274ae1d8c397764debd5b19d4a33c1efa4dc923c0b',
    'TiroDevanagariHindi-Italic.ttf': 'eed07aca7291e34fa2c4f3e48be325b261f60516ecf835610fee30dade0f78ec',
}
# The file each becomes, named for its PostScript name so both platforms find it.
PAGES = {
    'EBGaramond-Italic[wght].ttf': 'EBGaramond-Italic.ttf',
    'Caveat[wght].ttf': 'Caveat-Regular.ttf',
    'Kalam-Regular.ttf': 'Kalam-Regular.ttf',
    'TiroDevanagariHindi-Italic.ttf': 'TiroDevaHindi-Italic.ttf',
}
# Hindi and the marks it is written with, for the two fonts that only stand in.
HINDI = {*range(0x0900, 0x0980), *range(0xA8E0, 0xA900), 0x20B9, 0x200C, 0x200D, 0x25CC}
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


def page_font(source: Path, target: Path) -> None:
    font = TTFont(source, recalcTimestamp=False)
    characters = set(font.getBestCmap())
    if 'fvar' in font:
        font = instancer.instantiateVariableFont(font, {'wght': 400}, updateFontNames=False)
        features = FEATURES
    else:
        characters &= HINDI
        # Joined letters need every rule of the script.
        features = ['*']
    options = subset.Options(layout_features=features, name_IDs=['*'], notdef_outline=True)
    cutter = subset.Subsetter(options)
    cutter.populate(unicodes=characters)
    cutter.subset(font)
    assert set(font.getBestCmap()) == characters, 'lost characters'
    assert font['name'].getDebugName(6) == target.stem, 'the file is not named for the font'
    font.save(target)


def main() -> None:
    source = Path(sys.argv[1])
    for name, checksum in CHECKSUMS.items():
        file = source / name
        if hashlib.sha256(file.read_bytes()).hexdigest() != checksum:
            sys.exit(f'{name} is not the published file this script was written for')
        if name in PAGES:
            name = PAGES[name]
            page_font(file, ios / name)
        elif name.startswith('Vollkorn'):
            vollkorn(file, ios / name)
        else:
            shutil.copyfile(file, ios / name)
        shutil.copyfile(ios / name, android / name)


if __name__ == '__main__':
    main()
