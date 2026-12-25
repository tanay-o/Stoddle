#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-or-later
"""Makes the app's font files from the published ones, for both platforms.

Montserrat is published as two variable fonts. The app needs three static files, as neither
platform picks a weight from a variable font by name: Regular, SemiBold and Italic are cut from
them, without the alternates the app doesn't use. Every character stays. Its licence (OFL, no
reserved name) allows this. Philosopher Bold, and Shrikhand for the goals' numbers (1.2), are copied
as they are.

The fonts of a copy's own pages (1.2, F27) have open licences without reserved names too:
  - EB Garamond Italic, for what is printed, and Caveat, for what is written by hand, are cut from
    the published variable fonts at their regular weight;
  - Tiro Devanagari Hindi Italic and Kalam stand in for them in Hindi, so only their Hindi stays.

  scripts/make-fonts.py <folder with the published files>

Needs fontTools. The published files, whose checksums are below, are in github.com/google/fonts at
ba5b6e5: ofl/montserrat/Montserrat[wght].ttf, ofl/montserrat/Montserrat-Italic[wght].ttf,
ofl/philosopher/Philosopher-Bold.ttf, ofl/shrikhand/Shrikhand-Regular.ttf,
ofl/ebgaramond/EBGaramond-Italic[wght].ttf,
ofl/caveat/Caveat[wght].ttf, ofl/kalam/Kalam-Regular.ttf and
ofl/tirodevanagarihindi/TiroDevanagariHindi-Italic.ttf.
"""
import hashlib
import shutil
import sys
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

CHECKSUMS = {
    'Montserrat[wght].ttf': '0f7b311b2f3279e4eef9b2f968bcdbab6e28f4daeb1f049f4f278a902bcd82f7',
    'Montserrat-Italic[wght].ttf': '51607f316bc020e59f03cbf51543eecffbea501c0b31d73e5b82927c5cca442c',
    'Philosopher-Bold.ttf': '2277c78b95657274b949f40b64b58d18fe7bbe0ec968c104d38906ec700024ea',
    'Shrikhand-Regular.ttf': '8ba32f6d6a96fb8dbc92fc1acfbc4d2123d5348063d89b2c3dd784e7afcb81af',
    'EBGaramond-Italic[wght].ttf': 'bba2c4499c93c9612b90b9825d32b07da52fce2fe57562a1eb6b833553f93c4e',
    'Caveat[wght].ttf': '0bdb6b660482d31531b3945849fba5916b3ef8695da7024a9e6b9ee3c4157988',
    'Kalam-Regular.ttf': '57cecb63d4608019371954274ae1d8c397764debd5b19d4a33c1efa4dc923c0b',
    'TiroDevanagariHindi-Italic.ttf': 'eed07aca7291e34fa2c4f3e48be325b261f60516ecf835610fee30dade0f78ec',
}
# Each file the app bundles, named for its PostScript name: where it comes from, and its weight.
FACES = {
    'Montserrat-Regular': ('Montserrat[wght].ttf', 400),
    'Montserrat-SemiBold': ('Montserrat[wght].ttf', 600),
    'Montserrat-Italic': ('Montserrat-Italic[wght].ttf', 400),
}
# Bundled as published.
WHOLE = ['Philosopher-Bold', 'Shrikhand-Regular']
# The file each becomes, named for its PostScript name so both platforms find it.
PAGES = {
    'EBGaramond-Italic[wght].ttf': 'EBGaramond-Italic.ttf',
    'Caveat[wght].ttf': 'Caveat-Regular.ttf',
    'Kalam-Regular.ttf': 'Kalam-Regular.ttf',
    'TiroDevanagariHindi-Italic.ttf': 'TiroDevaHindi-Italic.ttf',
}
# Hindi and the marks it is written with, for the two fonts that only stand in.
HINDI = {*range(0x0900, 0x0980), *range(0xA8E0, 0xA900), 0x20B9, 0x200C, 0x200D, 0x25CC}
FEATURES = 'kern mark mkmk ccmp locl liga lnum pnum tnum'.split()
PAGE_FEATURES = 'kern mark mkmk ccmp locl liga rlig calt lnum onum pnum tnum'.split()

root = Path(__file__).resolve().parent.parent
ios = root / 'assets/fonts'
android = root / 'android/app/src/main/assets/fonts'


def montserrat(source: Path, weight: int, name: str) -> None:
    font = TTFont(source, recalcTimestamp=False)
    characters = set(font.getBestCmap())
    font = instancer.instantiateVariableFont(font, {'wght': weight}, updateFontNames=True)
    font['name'].setName(name, 6, 3, 1, 0x409)

    options = subset.Options(layout_features=FEATURES, name_IDs=['*'], notdef_outline=True)
    cutter = subset.Subsetter(options)
    cutter.populate(unicodes=characters)
    cutter.subset(font)
    assert set(font.getBestCmap()) == characters, 'lost characters'
    assert font['name'].getDebugName(6) == name
    font.save(ios / f'{name}.ttf')


def page_font(source: Path, target: Path) -> None:
    font = TTFont(source, recalcTimestamp=False)
    characters = set(font.getBestCmap())
    if 'fvar' in font:
        font = instancer.instantiateVariableFont(font, {'wght': 400}, updateFontNames=False)
        features = PAGE_FEATURES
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
        if hashlib.sha256((source / name).read_bytes()).hexdigest() != checksum:
            sys.exit(f'{name} is not the published file this script was written for')
    for name, (file, weight) in FACES.items():
        montserrat(source / file, weight, name)
    for name in WHOLE:
        shutil.copyfile(source / f'{name}.ttf', ios / f'{name}.ttf')
    for file, name in PAGES.items():
        page_font(source / file, ios / name)
    for name in [*FACES, *WHOLE, *(Path(name).stem for name in PAGES.values())]:
        shutil.copyfile(ios / f'{name}.ttf', android / f'{name}.ttf')


if __name__ == '__main__':
    main()
