// SPDX-License-Identifier: AGPL-3.0-or-later
import { BOOK, blockPoints, bookModel } from '../../src/domain/book3d';
import {
  bookTabs,
  edgeShows,
  flatTabs,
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
const note: Stuck = {
  id: 'n',
  item: { kind: 'note', colour: 'normal-Yellow', shape: 'square' },
  x: 80,
  y: 80,
};
const page = (id: string, n: number, ...stuck: Stuck[]) => ({
  id,
  page: n,
  stuck,
});
const pose = { turn: 0, tilt: 0, scale: 1, x: 0, y: 0 };

test('tabs and strips stick out at the depth of their page, notes don’t', () => {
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
