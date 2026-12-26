// SPDX-License-Identifier: AGPL-3.0-or-later
import { BINDING_NAMES } from '../../src/domain/bindings';
import { THEMES } from '../../src/domain/look';
import {
  CEREMONY,
  FIGURES,
  accents,
  discRings,
  fonts,
  gradients,
  pageFonts,
  paletteFor,
  palettes,
  pictureColours,
  themes,
  type,
  waitingColours,
} from '../../src/ui/theme';
import type { Scheme } from '../../src/ui/theme';

/** WCAG 2.1 relative luminance of a #RRGGBB colour. */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map(i => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const SCHEMES: Scheme[] = ['light', 'dark'];
const AA = 4.5;

describe.each(BINDING_NAMES)('the %s accent', name => {
  test.each(SCHEMES)('meets AA in %s', scheme => {
    const p = paletteFor(scheme, name);
    expect(contrast(p.buckram, p.paper)).toBeGreaterThanOrEqual(AA);
    expect(contrast(p.buckram, p.leaf)).toBeGreaterThanOrEqual(AA);
    expect(contrast(p.onAccent, p.buckram)).toBeGreaterThanOrEqual(AA);
    expect(contrast(p.onAccent, p.buckramPressed)).toBeGreaterThanOrEqual(AA);
    expect(contrast(p.buckram, p.buckramSoft)).toBeGreaterThanOrEqual(AA);
    expect(contrast(p.buckram, p.buckramSoftPressed)).toBeGreaterThanOrEqual(
      AA,
    );
  });
});

test.each(SCHEMES)(
  'the bloom colour meets AA on paper and leaf in %s',
  scheme => {
    const p = palettes[scheme];
    expect(contrast(p.bloom, p.paper)).toBeGreaterThanOrEqual(AA);
    expect(contrast(p.bloom, p.leaf)).toBeGreaterThanOrEqual(AA);
  },
);

describe.each(BINDING_NAMES)('Bloom’s bubbles with the %s accent', name => {
  test.each(SCHEMES)('read over every colour of the sky in %s', scheme => {
    const p = paletteFor(scheme, name);
    const sky = gradients.bloomSky[scheme];
    for (const colour of [...sky.base, ...sky.blobs]) {
      const bubble = over(p.bubble, colour);
      for (const text of [p.ink, p.faded, p.bloom, p.buckram])
        expect(contrast(text, bubble)).toBeGreaterThanOrEqual(AA);
    }
  });
});

test.each(SCHEMES)('the Settings icons show on a row in %s', scheme => {
  // An icon is a graphic: AA asks 3 to 1.
  for (const theme of Object.keys(themes) as (keyof typeof themes)[]) {
    const p = paletteFor(scheme, 'buckram', theme);
    expect(contrast(p.buckram, p.leaf)).toBeGreaterThanOrEqual(3);
  }
});

test('buckram is the palette as it always was', () => {
  for (const scheme of SCHEMES) {
    expect(paletteFor(scheme, 'buckram')).toEqual(palettes[scheme]);
  }
});

test('an accent only changes the accent tokens', () => {
  const moss = paletteFor('light', 'moss');
  expect(moss.paper).toBe(palettes.light.paper);
  expect(moss.ink).toBe(palettes.light.ink);
  expect(moss.buckram).toBe(accents.moss.light.buckram);
});

test('palettes are the same objects each time, so sheets cache on them', () => {
  expect(paletteFor('dark', 'plum')).toBe(paletteFor('dark', 'plum'));
});

test('Montserrat sets every text style but the headlines and the goals’ figures, bold ones in its semibold face', () => {
  const {
    ceremony,
    ceremonySmall,
    display,
    headline1,
    headline2,
    goalNumber,
    goalResult,
    yearCard,
    yearDial,
    ...text
  } = type;
  for (const style of [
    ceremony,
    ceremonySmall,
    display,
    headline1,
    headline2,
  ]) {
    expect(style.fontFamily).toBe(CEREMONY);
    expect(style).not.toHaveProperty('fontWeight');
  }
  for (const style of [goalNumber, goalResult, yearCard, yearDial])
    expect(style.fontFamily).toBe(FIGURES);
  for (const style of Object.values(text)) {
    expect([fonts.regular, fonts.italic, fonts.semiBold]).toContain(
      style.fontFamily,
    );
    // Android ignores fontWeight on a bundled font, so weight comes from the face.
    expect(style).not.toHaveProperty('fontWeight');
  }
  expect(type.headline.fontFamily).toBe(fonts.semiBold);
  expect(type.body.fontFamily).toBe(fonts.regular);
  expect(type.quote.fontFamily).toBe(fonts.italic);
  expect(fonts.regular).toBe('Montserrat-Regular');
  expect(CEREMONY).toBe('Philosopher-Bold');
  // Montserrat's letters are taller and wider than Vollkorn's were, so it is set smaller on the same lines.
  expect(type.title2).toMatchObject({ fontSize: 21, lineHeight: 29 });
  expect(type.caption).toMatchObject({ fontSize: 12, lineHeight: 16 });
});

test('the app’s fonts and those of a copy’s pages are bundled on both platforms, and no others', () => {
  const fs = require('fs');
  const plist: string = fs.readFileSync('ios/Stoddle/Info.plist', 'utf8');
  const pbxproj: string = fs.readFileSync(
    'ios/Stoddle.xcodeproj/project.pbxproj',
    'utf8',
  );
  for (const face of [
    fonts.regular,
    fonts.italic,
    fonts.semiBold,
    CEREMONY,
    FIGURES,
    ...Object.values(pageFonts).flatMap(({ family, hindi }) => [family, hindi]),
  ]) {
    const file = `${face}.ttf`;
    expect(fs.existsSync(`assets/fonts/${file}`)).toBe(true);
    expect(fs.existsSync(`android/app/src/main/assets/fonts/${file}`)).toBe(
      true,
    );
    expect(
      fs
        .readFileSync(`android/app/src/main/assets/fonts/${file}`)
        .equals(fs.readFileSync(`assets/fonts/${file}`)),
    ).toBe(true);
    expect(plist).toContain(`<string>${file}</string>`);
    expect(pbxproj).toContain(`/* ${file} in Resources */,`);
  }
  for (const gone of [
    'EBGaramond-Regular',
    'AtkinsonHyperlegible',
    'Literata',
    'Unifraktur',
    'Vollkorn',
    'YoungSerif',
  ]) {
    expect(plist).not.toContain(gone);
    expect(pbxproj).not.toContain(gone);
    expect(fs.readdirSync('assets/fonts').join()).not.toContain(gone);
    expect(
      fs.readdirSync('android/app/src/main/assets/fonts').join(),
    ).not.toContain(gone);
  }
});

/** `rgba` laid over the opaque `#RRGGBB` under it, as #RRGGBB. */
function over(rgba: string, under: string): string {
  const [r, g, b, a] = rgba.match(/[\d.]+/g)!.map(Number);
  const mix = (top: number, i: number) =>
    Math.round(top * a + parseInt(under.slice(i, i + 2), 16) * (1 - a))
      .toString(16)
      .padStart(2, '0');
  return `#${mix(r, 1)}${mix(g, 3)}${mix(b, 5)}`;
}

describe.each(THEMES)('the Log reading rings in %s', theme => {
  test.each(SCHEMES)('read in %s, whatever accent is worn', scheme => {
    for (const cloth of BINDING_NAMES) {
      const p = paletteFor(scheme, cloth, theme, true);
      const [r, g, b] = [1, 3, 5].map(i =>
        parseInt(p.buckram.slice(i, i + 2), 16),
      );
      const tints = [discRings.pagesTint, discRings.minutesTint].map(a =>
        over(`rgba(${r}, ${g}, ${b}, ${a})`, p.leaf),
      );
      for (const tint of tints)
        expect(contrast(p.ink, tint)).toBeGreaterThanOrEqual(AA);
      expect(tints[0]).not.toBe(tints[1]);
    }
  });
});

test.each(SCHEMES)('the dial name reads on the warm dim in %s', scheme => {
  const p = palettes[scheme];
  expect(p.dim).toMatch(/^rgba\(/);
  // title3 is 20 pt, large text: AA for large text is 3.
  expect(contrast(p.onDim, over(p.dim, p.paper))).toBeGreaterThanOrEqual(3);
});

describe('clothTone', () => {
  const { clothTone } = require('../../src/ui/theme');
  test('is the light accent of the binding', () => {
    expect(clothTone('oxblood', 'light')).toBe('#8A3A30');
  });
  test('uses the dark cloth tone in dark mode', () => {
    expect(clothTone('oxblood', 'dark')).toBe('#D69B94');
  });
});

const OTHER_THEMES = THEMES.filter(name => name !== 'oldBook');

describe.each(THEMES)('the %s theme', theme => {
  describe.each(SCHEMES)('in %s', scheme => {
    const p = paletteFor(scheme, 'buckram', theme);

    test('its text meets AA on every surface it sits on', () => {
      for (const surface of [p.paper, p.leaf, p.highlight])
        for (const text of [p.ink, p.faded, p.buckram])
          expect(contrast(text, surface)).toBeGreaterThanOrEqual(AA);
      for (const surface of [p.paper, p.leaf])
        for (const text of [p.faded, p.danger, p.warning, p.success, p.bloom])
          expect(contrast(text, surface)).toBeGreaterThanOrEqual(AA);
      for (const fill of [p.buckram, p.buckramPressed])
        expect(contrast(p.onAccent, fill)).toBeGreaterThanOrEqual(AA);
      for (const soft of [p.buckramSoft, p.buckramSoftPressed])
        expect(contrast(p.buckram, soft)).toBeGreaterThanOrEqual(AA);
    });

    test('every circle’s cloth reads on its surfaces', () => {
      for (const cloth of BINDING_NAMES) {
        const worn = paletteFor(scheme, cloth, theme, true);
        expect(worn.paper).toBe(p.paper);
        expect(worn.buckram).toBe(accents[cloth][scheme].buckram);
        for (const surface of [worn.paper, worn.leaf])
          expect(contrast(worn.buckram, surface)).toBeGreaterThanOrEqual(AA);
        for (const fill of [worn.buckram, worn.buckramPressed])
          expect(contrast(worn.onAccent, fill)).toBeGreaterThanOrEqual(AA);
        expect(contrast(worn.buckram, worn.buckramSoft)).toBeGreaterThanOrEqual(
          AA,
        );
      }
    });

    test('Bloom’s bubbles read over every colour of the sky', () => {
      const sky = gradients.bloomSky[scheme];
      for (const colour of [...sky.base, ...sky.blobs]) {
        const bubble = over(p.bubble, colour);
        for (const text of [p.ink, p.faded, p.bloom, p.buckram])
          expect(contrast(text, bubble)).toBeGreaterThanOrEqual(AA);
      }
    });
  });
});

// Gilt is decoration: a graphic asks 3 to 1. Old book's own gilt predates this.
describe.each(OTHER_THEMES)('the %s theme’s gilt', theme => {
  test.each(SCHEMES)('shows on paper and leaf in %s', scheme => {
    const p = paletteFor(scheme, 'buckram', theme);
    expect(contrast(p.gilt, p.paper)).toBeGreaterThanOrEqual(3);
    expect(contrast(p.gilt, p.leaf)).toBeGreaterThanOrEqual(3);
  });
});

test('another theme brings its own accent, whatever accent is picked', () => {
  const sky = paletteFor('light', 'moss', 'sky');
  expect(sky.paper).toBe('#C4E8FF');
  expect(sky.buckram).toBe('#005CC8');
  expect(sky.highlight).toBe('#F3E8FF');
  expect(sky.buckramSoft).toBe('#F3E8FF');
  expect(paletteFor('dark', 'moss', 'sky').buckram).toBe('#7DB8FF');
});

test('Old book is as it was: its highlight is the leaf and it wears the pick', () => {
  const p = paletteFor('light', 'moss', 'oldBook');
  expect(p.paper).toBe('#EFE6D2');
  expect(p.highlight).toBe(p.leaf);
  expect(p.buckram).toBe(accents.moss.light.buckram);
});

test('each theme has a name, and a cloth is cached apart from the theme', () => {
  expect(THEMES.map(name => themes[name].label)).toEqual([
    'Old book',
    'Sky',
    'Mauve',
    'Sage',
    'Lavender',
  ]);
  expect(paletteFor('light', 'plum', 'sage', true)).not.toBe(
    paletteFor('light', 'plum', 'sage'),
  );
});

test.each(BINDING_NAMES)('initials read on a picture in %s', name => {
  const { onPicture } = palettes.light;
  // Bright, so they pass well past AA; the same in the dark.
  expect(contrast(onPicture, pictureColours[name].fill)).toBeGreaterThanOrEqual(
    7,
  );
  expect(palettes.dark.onPicture).toBe(onPicture);
});

describe('the friends bar’s ring', () => {
  test.each(THEMES)('shows on every page and card in %s', theme => {
    for (const scheme of SCHEMES) {
      const p = paletteFor(scheme, 'buckram', theme);
      for (const colour of Object.values(waitingColours))
        for (const ground of [p.paper, p.leaf])
          expect(contrast(colour, ground)).toBeGreaterThanOrEqual(3);
    }
  });

  test('is never the colour of someone’s picture', () => {
    for (const colour of Object.values(waitingColours))
      for (const { fill } of Object.values(pictureColours)) {
        expect(colour).not.toBe(fill);
        // Deep beside light: the picture is always at least twice as bright.
        expect(contrast(colour, fill)).toBeGreaterThanOrEqual(2);
      }
  });
});
