// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  contrast,
  coverColour,
  coverGround,
} from '../../src/domain/coverGround';
import { paletteFor, palettes, themes } from '../../src/ui/theme';

test('the colour is the cover’s main one, but not its black, white or grey', () => {
  expect(coverColour(['#8a2020', '#101010'])).toBe('#8a2020');
  expect(coverColour(['#101010', '#e07020'])).toBe('#e07020');
  expect(coverColour(['#101010', '#f0f0f0'])).toBe('#101010');
  expect(coverColour([])).toBeNull();
});

const looks = (['light', 'dark'] as const).flatMap(scheme =>
  (Object.keys(themes) as (keyof typeof themes)[]).map(
    theme => [scheme, theme] as const,
  ),
);

describe.each(looks)('in %s, on %s', (scheme, theme) => {
  const { paper, ink, buckram } = paletteFor(scheme, 'buckram', theme);
  test.each(['#5d2230', '#101010', '#ffffff', '#1fdcff', '#e9c95a', '#2b8a3e'])(
    'a cover of %s gives a ground its words read on',
    colour => {
      const ground = coverGround([colour], { paper, ink, accent: buckram })!;
      expect(contrast(ink, ground)).toBeGreaterThanOrEqual(7);
      expect(contrast(buckram, ground)).toBeGreaterThanOrEqual(3);
      expect(ground).not.toBe(paper.toLowerCase());
    },
  );
});

test('it keeps the cover’s hue: a red cover is redder than the paper, a blue one bluer', () => {
  const { paper, ink, buckram: accent } = palettes.light;
  const channels = (hex: string) =>
    [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16));
  const [r, , b] = channels(coverGround(['#5d2230'], { paper, ink, accent })!);
  const page = channels(paper);
  expect(r - b).toBeGreaterThan(0);
  expect(
    channels(coverGround(['#5d2230'], { paper, ink, accent })!)[1],
  ).toBeLessThan(page[1] - 30);
  const blue = channels(coverGround(['#23395b'], { paper, ink, accent })!);
  expect(blue[2]).toBeGreaterThan(blue[0]);
});

test('no colours, no ground', () => {
  const { paper, ink, buckram: accent } = palettes.light;
  expect(coverGround([], { paper, ink, accent })).toBeNull();
});
