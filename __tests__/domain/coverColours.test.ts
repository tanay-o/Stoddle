// SPDX-License-Identifier: AGPL-3.0-or-later
import { fromBase64, mainColours } from '../../src/domain/coverColours';

/** An RGBA picture of `w` x `h` filled in bands, each [r, g, b, share of the rows]. */
function picture(
  w: number,
  h: number,
  bands: [number, number, number, number][],
): Uint8Array {
  const data = new Uint8Array(w * h * 4);
  let row = 0;
  for (const [r, g, b, share] of bands) {
    const rows = Math.round(h * share);
    for (let y = row; y < Math.min(h, row + rows); y++)
      for (let x = 0; x < w; x++) data.set([r, g, b, 255], (y * w + x) * 4);
    row += rows;
  }
  return data;
}

test('the most common colours first, as #RRGGBB', () => {
  const pixels = picture(20, 40, [
    [200, 30, 30, 0.6],
    [20, 40, 120, 0.3],
    [230, 200, 60, 0.1],
  ]);
  expect(mainColours(pixels, 20, 40, 3)).toEqual([
    '#c81e1e',
    '#142878',
    '#e6c83c',
  ]);
});

test('colours almost alike count as one', () => {
  const pixels = picture(10, 10, [
    [200, 30, 30, 0.5],
    [204, 32, 30, 0.5],
  ]);
  expect(mainColours(pixels, 10, 10, 3)).toHaveLength(1);
});

test('nothing to read gives no colours', () => {
  expect(mainColours(new Uint8Array(0), 0, 0, 3)).toEqual([]);
});

test('base64 reads back to the same bytes, padding or not', () => {
  expect(Array.from(fromBase64('AAEC/w=='))).toEqual([0, 1, 2, 255]);
  expect(Array.from(fromBase64('TWFu'))).toEqual([77, 97, 110]);
  expect(Array.from(fromBase64(''))).toEqual([]);
});
