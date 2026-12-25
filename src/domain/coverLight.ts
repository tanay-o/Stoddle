// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The faint light a book you own gives off in the middle of Reading now (1.2, user's request,
 * 2026-12-25): its cover's own colour, neither so dark nor so pale that it wouldn't show.
 */

type Rgb = [number, number, number];

/** Below this difference between its strongest and weakest channel, a colour is a grey. */
const GREY = 38;
/** How light the colour is made, from 0 to 1. */
const DARKEST = 0.42;
const PALEST = 0.62;

const toRgb = (hex: string): Rgb => [
  parseInt(hex.slice(1, 3), 16),
  parseInt(hex.slice(3, 5), 16),
  parseInt(hex.slice(5, 7), 16),
];
const toHex = (rgb: Rgb): string =>
  `#${rgb.map(v => Math.round(v).toString(16).padStart(2, '0')).join('')}`;

/** The cover's colour: its most common one, or the next that isn't a grey, black or white. */
function coverColour(colours: readonly string[]): string | null {
  const real = colours.find(hex => {
    const rgb = toRgb(hex);
    return Math.max(...rgb) - Math.min(...rgb) >= GREY;
  });
  return real ?? colours[0] ?? null;
}

/** A colour's hue, how vivid it is and how light, the last two from 0 to 1. */
function toHsl(rgb: Rgb): [number, number, number] {
  const [r, g, b] = rgb.map(v => v / 255);
  const high = Math.max(r, g, b);
  const low = Math.min(r, g, b);
  const wide = high - low;
  const lightness = (high + low) / 2;
  if (wide === 0) return [0, 0, lightness];
  const sector =
    high === r
      ? (g - b) / wide + 6
      : high === g
      ? (b - r) / wide + 2
      : (r - g) / wide + 4;
  return [
    (sector * 60) % 360,
    wide / (1 - Math.abs(2 * lightness - 1)),
    lightness,
  ];
}

function fromHsl(hue: number, vivid: number, lightness: number): Rgb {
  const reach = vivid * Math.min(lightness, 1 - lightness);
  const channel = (n: number) => {
    const k = (n + hue / 30) % 12;
    return 255 * (lightness - reach * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
  };
  return [channel(0), channel(8), channel(4)];
}

/** The light for these cover colours, or null with none. */
export function coverLight(colours: readonly string[]): string | null {
  const colour = coverColour(colours);
  if (!colour) return null;
  const [hue, vivid, own] = toHsl(toRgb(colour));
  return toHex(fromHsl(hue, vivid, Math.max(DARKEST, Math.min(PALEST, own))));
}
