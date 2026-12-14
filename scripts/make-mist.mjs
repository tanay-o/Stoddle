// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Draws the mist behind the nav dial (`src/ui/DialMist.tsx`): four layers of cloud-like noise that
 * gather one over another, and the lighter billows over them. Each is a low dome, tallest in the
 * middle, thick at the bottom edge and thinning all the way up. They are white with alpha only, so
 * the app tints them to the theme. The seeds are fixed: running it again makes the same pictures.
 * One size is enough, as there is nothing sharp in them.
 *
 *   node scripts/make-mist.mjs
 */
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

/** An iPhone 13's mist in points, with room at each side to sway. */
const SCREEN = 390;
const WIDTH = 468;
const HEIGHT = 162;
/** How high the dome is at the screen's sides. */
const SIDES = 122;

/** How thick each layer is at its thickest. Four of them let about 1% through. */
const THICK = 0.72;
const LIGHT = 0.6;

/** `patchy`: how broken up its upper part is. `low`: how far down it keeps. The first come first. */
const LAYERS = [
  { seed: 29, patchy: 0.9, low: 0.45 },
  { seed: 53, patchy: 0.7, low: 0.2 },
  { seed: 71, patchy: 0.35, low: 0.08 },
  { seed: 97, patchy: 0.15, low: 0 },
];

const smooth = t => t * t * (3 - 2 * t);
const clamp = t => Math.min(1, Math.max(0, t));

/** A repeatable random number from 0 to 1 for a grid point. */
function hash(x, y, seed) {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + seed * 1274126177;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function noise(x, y, seed) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const tx = smooth(x - x0);
  const ty = smooth(y - y0);
  const row = j => hash(x0, j, seed) * (1 - tx) + hash(x0 + 1, j, seed) * tx;
  return row(y0) * (1 - ty) + row(y0 + 1) * ty;
}

/** Puffs of three sizes, 0 to 1. Their grids are set apart: lined up, they draw a hard line. */
function puff(x, y, seed) {
  const sum =
    noise(x / 90, y / 60 + 0.1, seed) +
    0.5 * noise(x / 45 + 0.3, y / 30 + 0.4, seed + 1) +
    0.25 * noise(x / 22, y / 15 + 0.7, seed + 2);
  return clamp((sum / 1.75 - 0.22) / 0.56);
}

/** How deep in the dome a point is: 0 at its top, 1 at the screen's bottom edge. */
function depth(x, y) {
  const out = clamp(Math.abs(x - WIDTH / 2) / (SCREEN / 2));
  const top = SIDES + (HEIGHT - SIDES) * Math.cos((out * Math.PI) / 2) ** 1.4;
  return clamp(1 - (HEIGHT - y) / top);
}

function layer({ seed, patchy, low }, x, y) {
  const d = depth(x, y);
  const gap = 1 - puff(x, y, seed);
  const from = low / 2;
  const body = smooth(clamp(((d - from) * 2.9) / (1 - from) - 0.35 * gap));
  return THICK * body * (1 - patchy * 0.6 * gap * (1 - d));
}

function light(x, y) {
  const d = depth(x, y);
  return (
    LIGHT *
    smooth(puff(x, y, 11)) *
    smooth(clamp(d * 3)) *
    smooth(clamp((1 - d) * 2))
  );
}

function crc(bytes) {
  let c = 0xffffffff;
  for (const b of bytes) {
    c ^= b;
    for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1;
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc(body), body.length + 4);
  return out;
}

/** A PNG of grey and alpha. */
function png(width, height, pixel) {
  const row = 1 + width * 2;
  const raw = Buffer.alloc(row * height);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) raw.set(pixel(x, y), y * row + 1 + x * 2);
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width, 0);
  head.writeUInt32BE(height, 4);
  head[8] = 8;
  head[9] = 4;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', head),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const pictures = [
  ...LAYERS.map((one, i) => [`mist-${i + 1}`, (x, y) => layer(one, x, y)]),
  ['mist-light', light],
];
for (const [name, alpha] of pictures)
  writeFileSync(
    new URL(`../src/ui/assets/${name}.png`, import.meta.url),
    png(WIDTH, HEIGHT, (x, y) => [255, Math.round(255 * alpha(x, y))]),
  );
