// SPDX-License-Identifier: AGPL-3.0-or-later
import { palettes } from '../../src/ui/theme';
import { tierColor } from '../../src/ui/tiers';

/** WCAG relative luminance of #RRGGBB. */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map(i => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

test.each(['light', 'dark'] as const)(
  'each tier reads on paper in %s, and the four differ',
  scheme => {
    const p = palettes[scheme];
    const tiers = (['common', 'uncommon', 'rare', 'legendary'] as const).map(
      t => tierColor(p, t),
    );
    expect(new Set(tiers).size).toBe(4);
    for (const colour of tiers)
      expect(contrast(colour, p.paper)).toBeGreaterThanOrEqual(3);
    expect(tierColor(p, 'legendary')).toBe(p.gilt);
    expect(tierColor(p, 'rare')).toBe(p.buckram);
  },
);
