// SPDX-License-Identifier: AGPL-3.0-or-later
/** Photographing a book (1.2, F27): the frame, the corners and the straightened shape. */
import { BOOK, bookThickness, spineThickness } from '../../src/domain/book3d';
import {
  findCorners,
  frameFor,
  inPhoto,
  mapping,
  moveCorner,
  straightSize,
} from '../../src/domain/bookCorners';
import type { Pixels, Quad } from '../../src/domain/bookCorners';

const through = (m: number[], x: number, y: number) => {
  const w = m[6] * x + m[7] * y + m[8];
  return [(m[0] * x + m[1] * y + m[2]) / w, (m[3] * x + m[4] * y + m[5]) / w];
};

describe('the frame', () => {
  const wide = (q: Quad) => q[2] - q[0];
  const tall = (q: Quad) => q[7] - q[1];

  test('is a cover’s shape for the front and back, in the middle', () => {
    const frame = frameFor('front', 300, 300, 400);
    expect((wide(frame) * 300) / (tall(frame) * 400)).toBeCloseTo(
      BOOK.width / BOOK.height,
    );
    expect(frame[0] + frame[2]).toBeCloseTo(1);
    expect(frame[1] + frame[7]).toBeCloseTo(1);
    expect(frameFor('back', 300, 300, 400)).toEqual(frame);
  });

  test('is wider for a thicker spine, and never too thin to aim with', () => {
    const thin = frameFor('spine', 40, 300, 400);
    const thick = frameFor('spine', 1200, 300, 400);
    expect(wide(thick)).toBeGreaterThan(wide(thin) * 2);
    expect(wide(thin) * 300).toBeGreaterThanOrEqual(24);
  });

  test('fits a wide, short view', () => {
    const frame = frameFor('front', 300, 300, 200);
    expect(Math.min(...frame)).toBeGreaterThan(0);
    expect(Math.max(...frame)).toBeLessThan(1);
  });
});

test('a place in the view is found in the photo behind it, which fills the view', () => {
  // A photo as tall as the view and twice as wide: a quarter is hidden on each side.
  expect(inPhoto([0, 0, 1, 0, 1, 1, 0, 1], 100, 100, 200, 100)).toEqual([
    0.25, 0, 0.75, 0, 0.75, 1, 0.25, 1,
  ]);
});

test('the mapping sends each corner to its place', () => {
  const from = [10, 20, 110, 30, 120, 220, 5, 200];
  const to = [0, 0, 60, 0, 60, 90, 0, 90];
  const m = mapping(from, to)!;
  for (let i = 0; i < 4; i++) {
    const [x, y] = through(m, from[i * 2], from[i * 2 + 1]);
    expect(x).toBeCloseTo(to[i * 2]);
    expect(y).toBeCloseTo(to[i * 2 + 1]);
  }
});

test('corners on one line have no mapping', () => {
  expect(
    mapping([0, 0, 1, 0, 2, 0, 3, 0], [0, 0, 1, 0, 1, 1, 0, 1]),
  ).toBeNull();
});

describe('the straightened size', () => {
  test('keeps the book’s own shape', () => {
    // A quarter of a 1200 × 1600 photo wide, half of it tall: 300 × 800.
    const { width, height } = straightSize(
      [0.1, 0.1, 0.35, 0.1, 0.35, 0.6, 0.1, 0.6],
      1200,
      1600,
    );
    expect(width / height).toBeCloseTo(300 / 800, 2);
  });

  test('is never larger than a kept cover, nor thinner than a pixel', () => {
    const all = straightSize([0, 0, 1, 0, 1, 1, 0, 1], 4000, 3000);
    expect(all.width).toBeLessThanOrEqual(600);
    expect(all.height).toBeLessThanOrEqual(900);
    const none = straightSize([0.5, 0, 0.5, 0, 0.5, 1, 0.5, 1], 1000, 1000);
    expect(none.width).toBeGreaterThanOrEqual(1);
  });
});

test('a corner moves alone and stays in the photo', () => {
  const quad = [0.1, 0.1, 0.9, 0.1, 0.9, 0.9, 0.1, 0.9];
  expect(moveCorner(quad, 2, 0.05, -0.1)).toEqual([
    0.1, 0.1, 0.9, 0.1, 0.9500000000000001, 0.8, 0.1, 0.9,
  ]);
  expect(moveCorner(quad, 0, -5, -5).slice(0, 2)).toEqual([0, 0]);
  expect(moveCorner(quad, 2, 5, 5).slice(4, 6)).toEqual([1, 1]);
});

describe('a spine’s own width sets how thick the book is', () => {
  test('a photographed spine wins over the page count', () => {
    expect(spineThickness(100, 900, 300)).toBeCloseTo(
      (100 / 900) * BOOK.height,
    );
  });
  test('within what a book can be, and the page count when there is no photo', () => {
    expect(spineThickness(900, 900, 300)).toBe(bookThickness(9000));
    expect(spineThickness(2, 900, 300)).toBe(bookThickness(1));
    expect(spineThickness(0, 0, 300)).toBe(bookThickness(300));
  });
});

/** A photo drawn from a rule: the colour at each point. */
function photo(
  width: number,
  height: number,
  colour: (x: number, y: number) => [number, number, number],
): Pixels {
  const data = new Uint8Array(width * height * 4);
  let seed = 7;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const [r, g, b] = colour(x, y);
      seed = (seed * 16807) % 2147483647;
      const grain = ((seed % 100) / 100 - 0.5) * 8;
      data.set([r + grain, g + grain, b + grain, 255], (y * width + x) * 4);
    }
  return { data, width, height };
}
const inside = (q: Quad, x: number, y: number) => {
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    const cross =
      (q[j * 2] - q[i * 2]) * (y - q[i * 2 + 1]) -
      (q[j * 2 + 1] - q[i * 2 + 1]) * (x - q[i * 2]);
    if (cross < 0) return false;
  }
  return true;
};
/** How far the worst corner is from where it should be, as a part of the photo's width. */
const off = (found: Quad, real: Quad) =>
  Math.max(
    ...[0, 1, 2, 3].map(i =>
      Math.hypot(
        found[i * 2] - real[i * 2],
        ((found[i * 2 + 1] - real[i * 2 + 1]) * 4) / 3,
      ),
    ),
  );
const pixels = (q: Quad) => q.map((v, i) => v * (i % 2 ? 480 : 360));

describe('finding the corners', () => {
  const frame = frameFor('front', 300, 360, 480);
  const crooked = [0.17, 0.08, 0.86, 0.11, 0.88, 0.93, 0.13, 0.9];
  const book = pixels(crooked);

  test('a book a little crooked in the frame is found', () => {
    const found = findCorners(
      photo(360, 480, (x, y) =>
        inside(book, x, y)
          ? // Bands across the cover, as a title and a picture make.
            y % 90 < 30
            ? [220, 200, 160]
            : [40, 30, 60]
          : [150, 110, 80],
      ),
      frame,
    );
    expect(found).not.toBeNull();
    expect(off(found!, crooked)).toBeLessThan(0.01);
  });

  test('a cover the table’s brightness is told apart by its colour', () => {
    const found = findCorners(
      photo(360, 480, (x, y) =>
        inside(book, x, y) ? [150, 60, 60] : [60, 104, 60],
      ),
      frame,
    );
    expect(off(found!, crooked)).toBeLessThan(0.01);
  });

  test('a thin spine is found, not the cover beside it', () => {
    const spine = [0.43, 0.07, 0.56, 0.06, 0.57, 0.94, 0.42, 0.93];
    const strip = pixels(spine);
    const guide = frameFor('spine', 540, 360, 480);
    const found = findCorners(
      photo(360, 480, (x, y) =>
        inside(strip, x, y)
          ? [30, 40, 90]
          : inside(
              [strip[2], strip[3], 236, 34, 240, 446, strip[4], strip[5]],
              x,
              y,
            )
          ? [70, 62, 55]
          : [180, 150, 110],
      ),
      guide,
    );
    expect(found).not.toBeNull();
    expect(off(found!, spine)).toBeLessThan(0.015);
  });

  test('nothing to see leaves the frame to the reader', () => {
    expect(
      findCorners(
        photo(360, 480, () => [90, 80, 70]),
        frame,
      ),
    ).toBeNull();
    // A dark book on a dark table.
    expect(
      findCorners(
        photo(360, 480, (x, y) =>
          inside(book, x, y) ? [22, 20, 20] : [25, 23, 22],
        ),
        frame,
      ),
    ).toBeNull();
  });
});
