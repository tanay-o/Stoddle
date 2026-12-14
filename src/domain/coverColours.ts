// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A cover's main colours, for the rims of the book's gems: the pixels are grouped into coarse
 * colour boxes, and the fullest boxes give their average colour, most common first. Colours almost
 * alike count as one.
 */

/** How many levels each channel is cut into. */
const LEVELS = 8;
/** Colours closer than this (in RGB distance) are the same colour. */
const ALIKE = 40;
/** At most this many pixels are read, spread evenly over the picture. */
const SAMPLES = 4000;

function hex(r: number, g: number, b: number): string {
  return `#${[r, g, b]
    .map(v => Math.round(v).toString(16).padStart(2, '0'))
    .join('')}`;
}

/** Up to `count` main colours of an RGBA picture, `width` by `height`, as #rrggbb. */
export function mainColours(
  pixels: Uint8Array,
  width: number,
  height: number,
  count: number,
): string[] {
  const total = width * height;
  if (total <= 0 || pixels.length < total * 4) return [];
  const step = Math.max(1, Math.floor(total / SAMPLES));
  const boxes = new Map<
    number,
    { n: number; r: number; g: number; b: number }
  >();
  const size = 256 / LEVELS;
  for (let i = 0; i < total; i += step) {
    const at = i * 4;
    if (pixels[at + 3] < 128) continue;
    const [r, g, b] = [pixels[at], pixels[at + 1], pixels[at + 2]];
    const key =
      Math.floor(r / size) * LEVELS * LEVELS +
      Math.floor(g / size) * LEVELS +
      Math.floor(b / size);
    const box = boxes.get(key) ?? { n: 0, r: 0, g: 0, b: 0 };
    box.n += 1;
    box.r += r;
    box.g += g;
    box.b += b;
    boxes.set(key, box);
  }
  const ranked = [...boxes.values()]
    .sort((a, b) => b.n - a.n)
    .map(box => [box.r / box.n, box.g / box.n, box.b / box.n]);
  const picked: number[][] = [];
  for (const colour of ranked) {
    const alike = picked.some(
      p =>
        Math.hypot(p[0] - colour[0], p[1] - colour[1], p[2] - colour[2]) <
        ALIKE,
    );
    if (!alike) picked.push(colour);
    if (picked.length === count) break;
  }
  return picked.map(([r, g, b]) => hex(r, g, b));
}

const ALPHABET =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** Standard base64 to bytes; anything outside the alphabet (padding, spaces) is skipped. */
export function fromBase64(text: string): Uint8Array {
  const out: number[] = [];
  let buffer = 0;
  let bits = 0;
  for (const char of text) {
    const value = ALPHABET.indexOf(char);
    if (value < 0) continue;
    buffer = buffer * 64 + value;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out.push(Math.floor(buffer / 2 ** bits) % 256);
      buffer %= 2 ** bits;
    }
  }
  return Uint8Array.from(out);
}
