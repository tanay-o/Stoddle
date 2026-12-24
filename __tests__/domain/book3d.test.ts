// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  BOOK,
  blockPoints,
  bookModel,
  bookPartAt,
  dragPages,
  leafTurn,
  partTapped,
  bookThickness,
  coverPoints,
  drawOrder,
  facing,
  leafPoints,
  project,
  shade,
  sideTone,
  wearOf,
  wornOutline,
} from '../../src/domain/book3d';
import type { BookModel, Grid } from '../../src/domain/book3d';

const rest = { turn: BOOK.rest, tilt: BOOK.tilt, scale: 1, x: 0, y: 0 };
const flat = { ...rest, turn: 0, tilt: 0 };
const dune = bookModel({ pages: 544, condition: 'read', seed: 'dune' });

/** The point at column `i`, row `j` of a grid. */
const at = (points: number[], grid: Grid, i: number, j: number) => {
  const k = (i * (grid.rows + 1) + j) * 3;
  return { x: points[k], y: points[k + 1], z: points[k + 2] };
};
/** Which parts of the cover have triangles facing the reader. */
function seen(model: BookModel, turn: number) {
  const { cover } = model;
  const index = facing(
    project(coverPoints(model, 0), { ...rest, turn }),
    cover,
    true,
  );
  const parts = new Set<string>();
  for (let k = 0; k < index.length; k += 3) {
    // A triangle belongs to the part its middle is in.
    const columns = [0, 1, 2].map(n =>
      Math.floor(index[k + n] / (cover.rows + 1)),
    );
    const middle = (Math.min(...columns) + Math.max(...columns)) / 2;
    parts.add(
      middle < model.spineFrom
        ? 'back'
        : middle < model.spineTo
        ? 'spine'
        : 'front',
    );
  }
  return parts;
}

test('thickness follows the page count, within limits', () => {
  expect(bookThickness(544)).toBeGreaterThan(bookThickness(127));
  expect(bookThickness(1)).toBe(bookThickness(60));
  expect(bookThickness(9000)).toBe(bookThickness(1400));
  // No page count: as a book of 300 pages.
  expect(bookThickness(0)).toBe(bookThickness(300));
});

test('wear follows the condition, and no copy is quite perfect', () => {
  expect(wearOf('new')).toBeGreaterThan(0);
  expect(wearOf(null)).toBeGreaterThan(wearOf('new'));
  expect(wearOf('good')).toBeGreaterThan(wearOf(null));
  expect(wearOf('read')).toBe(1);
});

test('closed, the front is before the pages and the back behind them', () => {
  const points = coverPoints(dune, 0);
  const middle = dune.cover.rows / 2;
  const hinge = at(points, dune.cover, dune.spineTo, middle);
  const back = at(points, dune.cover, dune.spineFrom, middle);
  expect(hinge.z - back.z).toBeCloseTo(dune.depth, 0);
  const edge = at(points, dune.cover, dune.cover.cols, middle);
  expect(edge.x - hinge.x).toBeGreaterThan(BOOK.width * 0.97);
  // Every page layer is between the two covers' hinges.
  const block = blockPoints(dune);
  for (let k = 2; k < block.length; k += 3) {
    expect(block[k]).toBeLessThan(dune.depth / 2);
    expect(block[k]).toBeGreaterThan(-dune.depth / 2);
  }
});

test('at rest it shows its front and spine; turned, its back or its pages', () => {
  expect(seen(dune, BOOK.rest)).toEqual(new Set(['front', 'spine']));
  expect(seen(dune, 152)).toEqual(new Set(['back', 'spine']));
  expect(seen(dune, -40)).not.toContain('spine');
});

test('a worn copy bends where a new one is nearly flat, the same way each time', () => {
  const bend = (condition: 'new' | 'read') => {
    const model = bookModel({ pages: 300, condition, seed: 'emma' });
    const points = coverPoints(model, 0);
    const { cover, spineTo } = model;
    let most = 0;
    for (let i = spineTo; i <= cover.cols; i++)
      for (let j = 0; j <= cover.rows; j++)
        most = Math.max(most, at(points, cover, i, j).z - model.depth / 2);
    return most;
  };
  expect(bend('read')).toBeGreaterThan(4);
  expect(bend('new')).toBeLessThan(2);
  const again = bookModel({ pages: 544, condition: 'read', seed: 'dune' });
  expect(coverPoints(again, 0)).toEqual(coverPoints(dune, 0));
  const other = bookModel({ pages: 544, condition: 'read', seed: 'emma' });
  expect(blockPoints(other)).not.toEqual(blockPoints(dune));
});

test('the page edges are uneven', () => {
  const block = blockPoints(dune);
  const edges = new Set<number>();
  for (let i = 0; i <= dune.block.cols; i++)
    edges.add(at(block, dune.block, i, dune.block.rows / 2).x);
  expect(edges.size).toBeGreaterThan(dune.block.cols / 2);
});

test('open, the front lies to the left of the spine, still held at the hinge', () => {
  const middle = dune.cover.rows / 2;
  const closed = coverPoints(dune, 0);
  const open = coverPoints(dune, BOOK.open);
  const hinge = at(closed, dune.cover, dune.spineTo, middle);
  expect(at(open, dune.cover, dune.spineTo, middle).x).toBeCloseTo(hinge.x, 0);
  expect(at(open, dune.cover, dune.cover.cols, middle).x).toBeLessThan(
    hinge.x - BOOK.width * 0.9,
  );
  // The back stays where it was.
  expect(at(open, dune.cover, 0, middle)).toEqual(
    at(closed, dune.cover, 0, middle),
  );
});

test('pages lie in order on the right, and the other way round once turned', () => {
  const depthOf = (i: number, turn: number) =>
    at(
      leafPoints(dune, i, turn, BOOK.open),
      dune.leaf,
      dune.leaf.cols / 2,
      dune.leaf.rows / 2,
    ).z;
  expect(depthOf(0, 0)).toBeGreaterThan(depthOf(1, 0));
  expect(depthOf(1, BOOK.turned)).toBeGreaterThan(depthOf(0, BOOK.turned));
});

test('a page keeps its width as it turns', () => {
  const { leaf } = dune;
  for (const turn of [0, 45, 90, 135, BOOK.turned]) {
    const points = leafPoints(dune, 0, turn, BOOK.open);
    let length = 0;
    for (let i = 0; i < leaf.cols; i++) {
      const a = at(points, leaf, i, 4);
      const b = at(points, leaf, i + 1, 4);
      length += Math.hypot(b.x - a.x, b.z - a.z);
    }
    expect(length / (BOOK.width - 4)).toBeCloseTo(1, 1);
  }
});

test('what is under a finger: the cover, the page edges, or nothing', () => {
  expect(bookPartAt(dune, flat, 0, 0)).toBe('cover');
  expect(bookPartAt(dune, flat, 200, 0)).toBeNull();
  // Turned to the right-hand edge, the pages show beside the front.
  const turned = { ...rest, turn: -60 };
  const parts = new Set<string | null>();
  for (let x = -120; x <= 120; x += 4)
    parts.add(bookPartAt(dune, turned, x, 0));
  expect(parts).toEqual(new Set(['cover', 'pages', null]));
});

test('a side turned from the light is darker', () => {
  const points = coverPoints(dune, 0);
  const light = shade(points, dune.cover, rest);
  const { rows } = dune.cover;
  const of = (i: number) => light[i * (rows + 1) + rows / 2];
  const front = of(dune.spineTo + 5);
  const away = shade(points, dune.cover, { ...rest, turn: 75 });
  expect(front).toBeGreaterThan(away[(dune.spineTo + 5) * (rows + 1) + 5]);
  for (const value of light) {
    expect(value).toBeGreaterThan(0);
    expect(value).toBeLessThanOrEqual(1);
  }
});

test('closed, its outside is drawn over the pages; open flat, under them', () => {
  expect(drawOrder(0)).toEqual(['inside', 'pages', 'outside']);
  expect(drawOrder(60)).toEqual(['inside', 'pages', 'outside']);
  // Past upright the spine's outside would show through the gutter.
  expect(drawOrder(BOOK.open)).toEqual(['outside', 'inside', 'pages']);
});

test('a cut edge is ragged but stays inside the sheet, more so when worn', () => {
  const strays = (wear: number) => {
    const numbers = (
      wornOutline(180, 264, wear, 'dune').match(/[\d.]+/g) ?? []
    ).map(Number);
    let most = 0;
    for (let k = 0; k < numbers.length; k += 2) {
      const [x, y] = [numbers[k], numbers[k + 1]];
      const inset = Math.min(x, 180 - x, y, 264 - y);
      expect(inset).toBeGreaterThanOrEqual(0);
      most = Math.max(most, inset);
    }
    return most;
  };
  expect(strays(1)).toBeGreaterThan(strays(0.05));
  expect(strays(0.05)).toBeGreaterThan(0);
  expect(wornOutline(180, 264, 1, 'dune')).toMatch(/^M.*Z$/);
});

test('a side with no photo takes the cover’s colour, with words that show on it', () => {
  const navy = [10, 20, 60, 255, 14, 24, 64, 255];
  expect(sideTone(navy)).toEqual({ side: [12, 22, 62], pale: true });
  expect(sideTone([240, 230, 210, 255])).toEqual({
    side: [240, 230, 210],
    pale: false,
  });
  expect(sideTone([])).toEqual({ side: [0, 0, 0], pale: true });
});

test('a photographed spine makes the book as thick as it really is', () => {
  const make = (spine: { width: number; height: number } | null) =>
    bookModel({ pages: 300, spine, condition: null, seed: 'emma' }).depth;
  expect(make(null)).toBe(bookThickness(300));
  expect(make({ width: 150, height: 900 })).toBeCloseTo(
    (150 / 900) * BOOK.height,
  );
});

test('pages turn one after the other, and all lie back as the book closes', () => {
  expect([0, 1, 2].map(i => leafTurn(i, 1, 1))).toEqual([BOOK.turned, 0, 0]);
  expect(leafTurn(1, 1.5, 1)).toBeCloseTo(BOOK.turned / 2);
  expect(leafTurn(0, 1, 0)).toBe(0);
});

test('a drag turns one page at most, and never past the first or last', () => {
  expect(dragPages(1, 4, -150, 300)).toBeCloseTo(1.5);
  expect(dragPages(1, 4, 150, 300)).toBeCloseTo(0.5);
  expect(dragPages(1, 4, -900, 300)).toBe(2);
  expect(dragPages(0, 4, 200, 300)).toBe(0);
  expect(dragPages(3, 4, -200, 300)).toBe(3);
});

test('a finger beside the thin page edges still opens the pages', () => {
  const turned = { ...rest, turn: -60 };
  let edge = -120;
  while (bookPartAt(dune, turned, edge, 0) !== 'pages') edge += 1;
  let end = edge;
  while (bookPartAt(dune, turned, end, 0) === 'pages') end += 1;
  expect(partTapped(dune, turned, end + 6, 0)).toBe('pages');
  expect(partTapped(dune, flat, 0, 0)).toBe('cover');
});

test('the inside of the open cover is lit as the side you see, not the one behind it', () => {
  const open = coverPoints(dune, BOOK.open);
  const pose = { ...flat, turn: 0 };
  const at3 = (dune.cover.cols - 4) * (dune.cover.rows + 1) + 5;
  const outside = shade(open, dune.cover, pose)[at3];
  const inside = shade(open, dune.cover, pose, false)[at3];
  expect(outside).toBeCloseTo(0.7, 1);
  expect(inside).toBeGreaterThan(0.9);
});
