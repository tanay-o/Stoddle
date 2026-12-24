// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The colour behind Reading now while the book in its middle is one you own (1.2, user's request,
 * 2026-12-25): the cover's own colour, laid on the paper as strongly as the words over it allow.
 */

/** What is read on it, and how clearly each must be. */
export interface GroundInks {
  paper: string;
  /** Its words: 7 to 1. */
  ink: string;
  /** Its icons and lines: 3 to 1. */
  accent: string;
}

const WORDS = 7;
const LINES = 3;
/** How much paper is in it, so it sits with the page, and the most vivid it gets. */
const PAPER = 0.22;
const VIVID = 0.66;
const STEP = 0.01;
/** Below this difference between its strongest and weakest channel, a colour is a grey. */
const GREY = 38;

type Rgb = [number, number, number];

const toRgb = (hex: string): Rgb => [
  parseInt(hex.slice(1, 3), 16),
  parseInt(hex.slice(3, 5), 16),
  parseInt(hex.slice(5, 7), 16),
];
const toHex = (rgb: Rgb): string =>
  `#${rgb.map(v => Math.round(v).toString(16).padStart(2, '0')).join('')}`;

const light = (rgb: Rgb): number => {
  const [r, g, b] = rgb.map(v => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** How clearly one colour reads on another, from 1 to 21. */
export function contrast(one: string, other: string): number {
  const [a, b] = [light(toRgb(one)), light(toRgb(other))];
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

/** The cover's colour: its most common one, or the next that isn't a grey, black or white. */
export function coverColour(colours: readonly string[]): string | null {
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

/**
 * The ground for these cover colours, or null with none: the cover's hue, as near to how light or
 * dark the cover is as its words can be read on.
 */
export function coverGround(
  colours: readonly string[],
  { paper, ink, accent }: GroundInks,
): string | null {
  const colour = coverColour(colours);
  if (!colour) return null;
  const page = toRgb(paper);
  const [hue, vivid, own] = toHsl(toRgb(colour));
  // Dark words need it lighter, pale ones darker.
  const way = light(toRgb(ink)) < light(page) ? 1 : -1;
  for (let at = own; at >= 0 && at <= 1; at += way * STEP) {
    const mixed = toHex(
      fromHsl(hue, Math.min(VIVID, vivid), at).map(
        (v, i) => v + (page[i] - v) * PAPER,
      ) as unknown as Rgb,
    );
    if (contrast(ink, mixed) >= WORDS && contrast(accent, mixed) >= LINES)
      return mixed;
  }
  return null;
}
