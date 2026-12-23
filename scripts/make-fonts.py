#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-or-later
"""Makes the app's font files from the published ones, for both platforms.

Montserrat is published as two variable fonts. The app needs three static files, as neither
platform picks a weight from a variable font by name: Regular, SemiBold and Italic are cut from
them, without the alternates the app doesn't use. Every character stays. Its licence (OFL, no
reserved name) allows this. Philosopher Bold is copied as it is.

  scripts/make-fonts.py <folder with the published files>

Needs fontTools. The published files, whose checksums are below, are in github.com/google/fonts at
ba5b6e5: ofl/montserrat/Montserrat[wght].ttf, ofl/montserrat/Montserrat-Italic[wght].ttf and
ofl/philosopher/Philosopher-Bold.ttf.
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
}
# Each file the app bundles, named for its PostScript name: where it comes from, and its weight.
FACES = {
    'Montserrat-Regular': ('Montserrat[wght].ttf', 400),
    'Montserrat-SemiBold': ('Montserrat[wght].ttf', 600),
    'Montserrat-Italic': ('Montserrat-Italic[wght].ttf', 400),
}
FEATURES = 'kern mark mkmk ccmp locl liga lnum pnum tnum'.split()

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


def main() -> None:
    source = Path(sys.argv[1])
    for name, checksum in CHECKSUMS.items():
        if hashlib.sha256((source / name).read_bytes()).hexdigest() != checksum:
            sys.exit(f'{name} is not the published file this script was written for')
    for name, (file, weight) in FACES.items():
        montserrat(source / file, weight, name)
    shutil.copyfile(source / 'Philosopher-Bold.ttf', ios / 'Philosopher-Bold.ttf')
    for name in [*FACES, 'Philosopher-Bold']:
        shutil.copyfile(ios / f'{name}.ttf', android / f'{name}.ttf')


if __name__ == '__main__':
    main()
