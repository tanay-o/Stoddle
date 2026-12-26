// SPDX-License-Identifier: AGPL-3.0-or-later
import { STREAM_FROM, draggedTo, nextCover, streamBooks, streamRows, streamStarts } from '../../src/domain/coverStream';
import type { BookStatus, LibraryBook } from '../../src/domain/library';

const book = (id: string, status: BookStatus, at = 1) =>
  ({ id, status, addedAt: at, finishedAt: status === 'finished' ? at : null, startedAt: null }) as LibraryBook;

test('holds Reading now, Reading next and the last finished, not the rest', () => {
  const books = [
    book('w', 'want'),
    book('r', 'reading'),
    book('n', 'next'),
    book('old', 'finished', 1),
    book('new', 'finished', 9),
    book('d', 'dnf'),
  ];
  expect(streamBooks(books).map(b => b.id)).toEqual(['r', 'n', 'new', 'old']);
});

test('with too few of those, Want to read joins in', () => {
  expect(streamBooks([book('w', 'want'), book('r', 'reading')]).map(b => b.id)).toEqual(['r', 'w']);
});

test('the rows share no book and no cover', () => {
  const covers = { a: 'A', b: 'B', c: 'C', same: 'A', e: 'E' };
  const [top, bottom] = streamRows(['a', 'b', 'same', 'c', 'none', 'e'], covers);
  expect(top).toEqual(['a', 'c']);
  expect(bottom).toEqual(['b', 'e']);
  // A new arrival never moves a book to the other row.
  expect(streamRows(['a', 'b', 'same', 'c', 'none', 'e', 'f'], { ...covers, f: 'F' })[0]).toEqual(['a', 'c', 'f']);
});

test('starts after a few covers, or all of them when there are fewer', () => {
  expect(streamStarts(STREAM_FROM - 1, 20)).toBe(false);
  expect(streamStarts(STREAM_FROM, 20)).toBe(true);
  expect(streamStarts(2, 2)).toBe(true);
  expect(streamStarts(0, 0)).toBe(false);
});

test('each book comes in once before any comes again, and never while still on screen', () => {
  const shown: (string | null)[] = [];
  const take = (ids: string[]) => {
    const next = nextCover(ids, shown, 3);
    shown.push(next);
    return next;
  };
  expect([take(['a']), take(['a', 'b']), take(['a', 'b'])]).toEqual(['a', 'b', null]);
  expect([take(['a', 'b']), take(['a', 'b', 'c']), take(['a', 'b', 'c'])]).toEqual(['a', 'c', 'b']);
  expect(nextCover([], [], 3)).toBeNull();
});

describe('dragging a row', () => {
  test('goes back to books that have passed, and on again as far as it had come', () => {
    expect(draggedTo(900, -200, 390, 900)).toBe(700);
    expect(draggedTo(700, 150, 390, 900)).toBe(850);
    expect(draggedTo(700, 5000, 390, 900)).toBe(900);
  });
  test('stops at the first book, still whole on the screen', () => {
    expect(draggedTo(900, -5000, 390, 900)).toBe(390);
  });
  test('stays where it is until a screen of books has come in', () => {
    expect(draggedTo(200, -100, 390, 200)).toBe(200);
  });
});
