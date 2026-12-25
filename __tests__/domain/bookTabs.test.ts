// SPDX-License-Identifier: AGPL-3.0-or-later
import { BOOK, blockPoints, bookModel } from '../../src/domain/book3d';
import {
  bookTabs,
  edgeShows,
  flatTabs,
  notePlace,
  tabPoints,
} from '../../src/domain/bookTabs';
import type { Stuck } from '../../src/domain/stuck';

const tab = (id: string, at = 0.5): Stuck => ({
  id,
  item: { kind: 'tab', colour: 'neon-Pink' },
  side: 'right',
  at,
});
const strip = (id: string, side: 'top' | 'bottom' = 'top'): Stuck => ({
  id,
  item: { kind: 'strip', colour: 'normal-Blue' },
  side,
  at: 0.5,
});
/** A note 66 wide and 63.4 tall, by its middle, on a page 176 × 258. */
const noteAt = (x: number, y: number): Stuck => ({
  id: 'n',
  item: { kind: 'note', colour: 'normal-Yellow', shape: 'heart' },
  x,
  y,
});
const note = noteAt(80, 80);
const page = (id: string, n: number, ...stuck: Stuck[]) => ({
  id,
  page: n,
  stuck,
});
const pose = { turn: 0, tilt: 0, scale: 1, x: 0, y: 0 };

test('tabs and strips stick out at the depth of their page, a note inside its page doesn’t', () => {
  const tabs = bookTabs(
    [page('a', 20, tab('1'), note), page('b', 300, strip('2'))],
    400,
  );
  expect(tabs.map(t => [t.id, t.depth])).toEqual([
    ['2', 0.75],
    ['1', 0.05],
  ]);
});

test('a page past the end, or a length not known, still has its place', () => {
  expect(bookTabs([page('a', 900, tab('1'))], 400)[0].depth).toBeLessThan(1);
  const spread = bookTabs(
    [page('a', 5, tab('1')), page('b', 9, tab('2')), page('c', 200, tab('3'))],
    0,
  );
  expect(spread.map(t => t.depth)).toEqual([0.75, 0.5, 0.25]);
});

test('they start at the page edge and go outward, nearer the front for an early page', () => {
  const model = bookModel({ pages: 400, condition: 'good', seed: 'emma' });
  const block = blockPoints(model, 0);
  const [late, early] = bookTabs(
    [page('a', 40, tab('1')), page('b', 360, tab('2'))],
    400,
  ).map(t => tabPoints(model, block, t));
  // Corner 0 is on the edge and corner 1 out from it.
  expect(early[3] - early[0]).toBeCloseTo(17);
  expect(early[0]).toBeGreaterThan(BOOK.width / 2 - 10);
  expect(early[0]).toBeLessThan(BOOK.width / 2);
  expect(early[2]).toBeGreaterThan(late[2]);
  // In the middle of the edge.
  expect((early[1] + early[7]) / 2).toBeCloseTo(0, 0);

  const [top] = bookTabs([page('a', 40, strip('1'))], 400).map(t =>
    tabPoints(model, block, t),
  );
  expect(top[4] - top[1]).toBeCloseTo(-20);
  const [foot] = bookTabs([page('a', 40, strip('1', 'bottom'))], 400).map(t =>
    tabPoints(model, block, t),
  );
  expect(foot[4] - foot[1]).toBeCloseTo(20);
  expect(foot[1]).toBeGreaterThan(0);
  expect(top[1]).toBeLessThan(0);
});

test('what sticks out is before the book only where you see its page edges', () => {
  expect(edgeShows('right', pose)).toBe(false);
  expect(edgeShows('right', { ...pose, turn: BOOK.rest })).toBe(false);
  expect(edgeShows('right', { ...pose, turn: -60 })).toBe(true);
  expect(edgeShows('right', { ...pose, turn: -120 })).toBe(true);
  expect(edgeShows('right', { ...pose, turn: 120 })).toBe(false);
  expect(edgeShows('top', { ...pose, tilt: 30 })).toBe(true);
  expect(edgeShows('bottom', { ...pose, tilt: 30 })).toBe(false);
});

test('round a flat cover they are where the 3D book has them', () => {
  const tabs = bookTabs([page('a', 40, tab('1'), strip('2'))], 400);
  const [right, top] = flatTabs(tabs, { width: 90, height: 132 });
  // Half size: a tab goes 17 past the paper, which ends 4 before the cover does.
  expect(right.left + right.width).toBeCloseTo(90 + (17 - 4) / 2);
  expect(right.top + right.height / 2).toBeCloseTo(66);
  expect(top.top).toBeCloseTo((3 - 20) / 2);
  expect(top.height + top.top).toBeGreaterThan(0);
});

test('a note sticks out by what hangs over the free edges of its page', () => {
  const out = (x: number, y: number) =>
    bookTabs([page('a', 40, noteAt(x, y))], 400).map(t => [
      t.side,
      Math.round(t.start),
      Math.round(t.long),
      Math.round(t.out),
    ]);
  expect(out(160, 100)).toEqual([['right', 68, 63, 17]]);
  expect(out(80, 20)).toEqual([['top', 47, 66, 12]]);
  expect(out(80, 250)).toEqual([['bottom', 47, 66, 24]]);
  // Over the hinge there is only the spine.
  expect(out(20, 100)).toEqual([]);
  // Over a corner: the fore edge has the corner itself, the top stops at the page's end.
  expect(out(160, 20)).toEqual([
    ['right', -12, 63, 17],
    ['top', 127, 49, 12],
  ]);
  expect(out(20, 20)).toEqual([['top', 0, 53, 12]]);
});

test('a note over a corner goes straight on past the end of its edge', () => {
  const model = bookModel({ pages: 400, condition: 'new', seed: 'emma' });
  const block = blockPoints(model, 0);
  const [right] = bookTabs([page('a', 40, noteAt(160, 20))], 400);
  const p = tabPoints(model, block, right);
  expect(p[1]).toBeCloseTo(-258 / 2 - 11.7, 0);
  expect(Math.abs(p[0] - p[6])).toBeLessThan(3);
});

test('a note is drawn from its own outline onto the corners it has in the book', () => {
  const place = (x: number, y: number, m: number[]) => [
    m[0] * x + m[1] * y + m[2],
    m[3] * x + m[4] * y + m[5],
  ];
  const [right] = bookTabs([page('a', 40, noteAt(160, 100))], 400);
  // At the edge and out from it at its start, then the same at its end.
  const right4 = notePlace(right, [10, 20, 27, 20, 10, 83.4, 27, 83.4]);
  expect(place(66 - 17, 0, right4)[0]).toBeCloseTo(10);
  expect(place(66, 63.4, right4)[0]).toBeCloseTo(27);
  expect(place(66, 63.4, right4)[1]).toBeCloseTo(83.4);
  const [top] = bookTabs([page('a', 40, noteAt(20, 20))], 400);
  const { out, long } = top;
  const top4 = notePlace(top, [0, 50, 0, 50 - out, long, 50, long, 50 - out]);
  // 13 points of it are over the hinge, and not drawn.
  expect(place(13, out, top4)[0]).toBeCloseTo(0);
  expect(place(13, out, top4)[1]).toBeCloseTo(50);
  expect(place(66, 0, top4)[0]).toBeCloseTo(long);
  expect(place(66, 0, top4)[1]).toBeCloseTo(50 - out);
});

test('beside a flat cover a note shows the part of its outline that is there', () => {
  const tabs = bookTabs([page('a', 40, noteAt(160, 100))], 400);
  const [flat] = flatTabs(tabs, { width: 180, height: 264 });
  expect(flat.left + flat.width).toBeCloseTo(160 + 33);
  expect(flat.top).toBeCloseTo(3 + 100 - 31.7);
  expect(flat.height).toBeCloseTo(63.4);
  // Its right-hand part, all the way down.
  const [x, y, w, h] = flat.view!;
  expect(x + w).toBeCloseTo(1);
  expect(w * 66).toBeCloseTo(flat.width);
  expect([y, h]).toEqual([0, 1]);
});
