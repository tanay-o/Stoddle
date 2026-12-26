// SPDX-License-Identifier: AGPL-3.0-or-later
/** Pages added to your own copy (1.2, F24): their order, and reading back what was saved. */
import { LEAF } from '../../src/domain/book3d';
import {
  inBookOrder,
  pageFits,
  photoPlace,
  readMarks,
  readStuck,
} from '../../src/domain/bookPages';
import type { OwnPage } from '../../src/domain/bookPages';
import { NOTE_LETTERS, NOTE_ROOM } from '../../src/domain/stuck';
import type { Stuck, StuckNote } from '../../src/domain/stuck';

const page = (id: string, n: number, createdAt: number): OwnPage => ({
  id,
  bookId: 'b1',
  page: n,
  kind: 'written',
  text: '',
  marks: [],
  stuck: [],
  drawing: [],
  photo: null,
  createdAt,
  updatedAt: createdAt,
});

test('a page number is a whole one in the book; a book of unknown length takes any', () => {
  expect(pageFits(1, 300)).toBe(true);
  expect(pageFits(300, 300)).toBe(true);
  expect(pageFits(301, 300)).toBe(false);
  expect(pageFits(0, 300)).toBe(false);
  expect(pageFits(2.5, 300)).toBe(false);
  expect(pageFits(900, 0)).toBe(true);
});

test('pages are in the order of the book, then as they were added', () => {
  const mixed = [page('c', 9, 1), page('b', 4, 3), page('a', 4, 2)];
  expect(inBookOrder(mixed).map(p => p.id)).toEqual(['a', 'b', 'c']);
  expect(mixed[0]!.id).toBe('c');
});

test('highlights come back as saved, and never reach past the text', () => {
  const marks = [
    { start: 0, end: 4, colour: 'pink' },
    { start: 5, end: 99, colour: 'blue' },
    { start: 3, end: 3, colour: 'green' },
    { start: 0, end: 4, colour: 'beige' },
    { start: 'a', end: 4, colour: 'pink' },
    null,
  ];
  expect(readMarks(JSON.stringify(marks), 'Fear is')).toEqual([
    { start: 0, end: 4, colour: 'pink' },
    { start: 5, end: 7, colour: 'blue' },
  ]);
  expect(readMarks('not json', 'Fear')).toEqual([]);
  expect(readMarks('{}', 'Fear')).toEqual([]);
});

test('what was stuck on comes back in its place; what can’t be drawn is left out', () => {
  const stuck: Stuck[] = [
    {
      id: 'n',
      item: { kind: 'note', colour: 'neon-Pink', shape: 'heart' },
      x: 90,
      y: 100,
    },
    {
      id: 't',
      item: { kind: 'tab', colour: 'normal-Blue' },
      side: 'right',
      at: 0.4,
    },
  ];
  expect(readStuck(JSON.stringify(stuck))).toEqual(stuck);
  expect(
    readStuck([
      { ...stuck[0], item: { ...stuck[0]!.item, shape: 'toString' } },
      { ...stuck[1], item: { kind: 'tab', colour: 'neon-Beige' } },
      { ...stuck[1], side: 'left' },
      { ...stuck[0], x: null },
      { ...stuck[1], id: 7 },
      'tab',
    ]),
  ).toEqual([]);
  // One saved far off the page is brought back to it.
  const [far] = readStuck([{ ...stuck[0], x: 9999, y: 9999 }]);
  expect((far as { x: number }).x).toBeLessThan(LEAF.width + 20);
});

test('a photo lies in the middle of its page, whole, whatever its shape', () => {
  for (const [w, h] of [
    [1100, 1600],
    [1600, 900],
    [500, 2000],
  ]) {
    const at = photoPlace(w!, h!);
    expect(at.x).toBeGreaterThanOrEqual(5);
    expect(at.y).toBeGreaterThanOrEqual(5);
    expect(at.x * 2 + at.width).toBeCloseTo(LEAF.width);
    expect(at.y * 2 + at.height).toBeCloseTo(LEAF.height);
    expect(at.width / at.height).toBeCloseTo(w! / h!);
  }
});

test('what is written on a note comes back, cut to what a note holds', () => {
  const at = {
    id: 'n',
    item: { kind: 'note', colour: 'normal-Yellow', shape: 'square' },
    x: 80,
    y: 80,
  };
  const stroke = { tool: 'pen', colour: 'blue', points: [1, 1, 9, 9] };
  expect(readStuck([{ ...at, text: 'Mud!', drawing: [stroke] }])).toEqual([
    { ...at, text: 'Mud!', drawing: [stroke] },
  ]);
  expect(readStuck([{ ...at, text: 7, drawing: 'no' }])).toEqual([at]);
  const [full] = readStuck([
    {
      ...at,
      text: 'a'.repeat(900),
      drawing: [
        ...Array.from({ length: 500 }, () => stroke),
        { ...stroke, points: [9999, 9999] },
      ],
    },
  ]) as StuckNote[];
  expect(full!.text).toHaveLength(NOTE_LETTERS);
  expect(full!.drawing).toHaveLength(NOTE_ROOM.strokes);
  const [far] = readStuck([
    { ...at, drawing: [{ ...stroke, points: [9999, 9999] }] },
  ]) as StuckNote[];
  expect(far!.drawing![0]!.points[0]).toBeLessThan(NOTE_ROOM.width + 10);
});
