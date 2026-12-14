// SPDX-License-Identifier: AGPL-3.0-or-later
import { encode } from 'jpeg-js';

import {
  coverColours,
  coverColoursLater,
  knownCoverColours,
} from '../../src/data/coverColours';

const ALPHABET =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function toBase64(bytes: number[]): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const [a, b = 0, c = 0] = bytes.slice(i, i + 3);
    const n = a * 65536 + b * 256 + c;
    const chars = [18, 12, 6, 0].map(
      shift => ALPHABET[Math.floor(n / 2 ** shift) % 64],
    );
    const kept = i + 1 >= bytes.length ? 2 : i + 2 >= bytes.length ? 3 : 4;
    out += chars.slice(0, kept).join('') + '='.repeat(4 - kept);
  }
  return out;
}

function jpegUri(r: number, g: number, b: number): string {
  const width = 16;
  const height = 24;
  const data = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++) data.set([r, g, b, 255], i * 4);
  const jpeg = Array.from(
    encode({ data, width, height } as never, 90).data as Uint8Array,
  );
  return `data:image/jpeg;base64,${toBase64(jpeg)}`;
}

test('a JPEG cover gives its main colour', () => {
  const [colour] = coverColours(jpegUri(200, 40, 40));
  const [r, g, b] = [1, 3, 5].map(i => parseInt(colour.slice(i, i + 2), 16));
  expect(Math.abs(r - 200)).toBeLessThan(12);
  expect(Math.abs(g - 40)).toBeLessThan(12);
  expect(Math.abs(b - 40)).toBeLessThan(12);
});

test('anything that is not a readable JPEG gives no colours', () => {
  expect(coverColours('data:image/png;base64,iVBORw0KGgo=')).toEqual([]);
  expect(coverColours('data:image/jpeg;base64,AAAA')).toEqual([]);
  expect(coverColours(undefined)).toEqual([]);
});

// Decoding a cover in JS takes long enough to stall a screen that opens; screens ask for what is
// already known and get the rest later, off the opening frame.
test('known colours come only from the cache; later ones decode off the opening frame', async () => {
  const uri = jpegUri(40, 200, 40);
  expect(knownCoverColours(uri)).toBeNull();
  const later = coverColoursLater(uri);
  expect(knownCoverColours(uri)).toBeNull();
  const colours = await later;
  expect(colours.length).toBeGreaterThan(0);
  expect(knownCoverColours(uri)).toEqual(colours);
  expect(knownCoverColours(undefined)).toEqual([]);
});
