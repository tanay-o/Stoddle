// SPDX-License-Identifier: AGPL-3.0-or-later
import { BOOK, asTurned, project } from '../../src/domain/book3d';
import { bookFlight } from '../../src/domain/coverFlight';

const from = { x: 40, y: 200, width: 88, height: 129 };
const to = { x: 100, y: 120, width: BOOK.width, height: BOOK.height };
/** The corners of its front, on the screen. */
const front = (depth: number, p: number, turn: number) => {
  const [x, y, z] = [BOOK.width / 2, BOOK.height / 2, depth / 2];
  return project([-x, -y, z, x, y, z], bookFlight(from, to, p, turn, depth));
};

test.each([9, 22, 100])(
  'a book %s thick starts with its front exactly over the cover on Shelf',
  depth => {
    const [left, top, right, foot] = front(depth, 0, BOOK.rest);
    expect(left).toBeCloseTo(40, 0);
    expect(right).toBeCloseTo(128, 0);
    expect(top).toBeCloseTo(200, 0);
    expect(foot).toBeCloseTo(329, 0);
  },
);

test('it lands in its place, turned as the book there is', () => {
  expect(bookFlight(from, to, 1, BOOK.rest, 22)).toEqual({
    turn: BOOK.rest,
    tilt: BOOK.tilt,
    scale: 1,
    x: 190,
    y: 252,
    wide: 1,
  });
});

test('a book of its own shape and size keeps both all the way', () => {
  const wide = 1.4;
  const on = { x: 40, y: 200, width: 100, height: (100 * 264) / (180 * wide) };
  const page = {
    x: 90,
    y: 120,
    width: 220,
    height: (220 * 264) / (180 * wide),
  };
  const at = (p: number) => bookFlight(on, page, p, 0, 20, wide);
  const [x, y] = [BOOK.width / 2, BOOK.height / 2];
  const [left, , right] = project([-x, -y, 10, x, y, 10], at(0));
  expect(right! - left!).toBeCloseTo(100);
  expect(at(0).wide).toBe(wide);
  expect(at(1).wide).toBe(wide);
  expect(at(1).scale).toBeCloseTo(page.height / BOOK.height);
});

test('it goes back from however it was turned, the short way round', () => {
  expect(asTurned(500)).toBe(140);
  expect(asTurned(-200)).toBe(160);
  expect(bookFlight(from, to, 0.5, asTurned(500), 22).turn).toBe(70);
  expect(bookFlight(from, to, 0, asTurned(500), 22).turn).toBe(0);
});
