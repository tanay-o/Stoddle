// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  bindingReasonText,
  bindings,
  coverOrder,
  coverPaused,
  NOT_FOUND_PAUSE_MS,
} from '../../src/domain/coverStatus';
import { PILE_PREVIEW } from '../../src/domain/library';
import type { BookStatus, LibraryBook } from '../../src/domain/library';

const book = (id: string) => ({ id, title: id, author: '' });

test('every book without a cover is a binding, with why', () => {
  expect(
    bindings(
      [book('a'), book('b'), book('c'), book('d'), book('e')],
      { a: 'data:image/jpeg;base64,A' },
      { b: 'notFound', c: 'unreachable', d: 'notFound' },
      new Set(['d']),
    ).map(b => [b.id, b.reason]),
  ).toEqual([
    ['b', 'notFound'],
    ['c', 'unreachable'],
    ['d', 'takenOff'],
    ['e', 'waiting'],
  ]);
});

test('waiting says Never when lookups are off', () => {
  expect(bindingReasonText('waiting', false)).toBe('Waiting to be looked up.');
  expect(bindingReasonText('waiting', true)).toBe(
    'Internet lookups is set to Never.',
  );
});

const shelfBook = (
  id: string,
  status: BookStatus,
  addedAt: number,
): LibraryBook => ({
  id,
  isbn: null,
  title: id,
  author: '',
  totalPages: 100,
  binding: null,
  status,
  addedAt,
  finishedAt: null,
  pageFloor: 0,
  startedAt: null,
  rating: null,
  review: null,
  stoppedPage: null,
  dnfReason: null,
  importKey: null,
});

test("covers follow Shelf: Reading now, Reading next, Want to read, Finished, Didn't finish (2026-12-16)", () => {
  const books = [
    shelfBook('dnf', 'dnf', 5),
    shelfBook('finished', 'finished', 4),
    shelfBook('want', 'want', 3),
    shelfBook('next', 'next', 2),
    shelfBook('reading', 'reading', 1),
  ];
  expect(coverOrder(books).map(b => b.id)).toEqual([
    'reading',
    'next',
    'want',
    'finished',
    'dnf',
  ]);
});

test('the books each pile shows come before the rest of every pile', () => {
  const want = Array.from({ length: PILE_PREVIEW + 2 }, (_, i) =>
    shelfBook(`want${i}`, 'want', 100 - i),
  );
  const finished = [shelfBook('finished', 'finished', 1)];
  const order = coverOrder([...want, ...finished]).map(b => b.id);
  // Newest first on Want to read, as Shelf shows it; the 11th and 12th wait for Finished.
  expect(order.slice(0, PILE_PREVIEW)).toEqual(
    want.slice(0, PILE_PREVIEW).map(b => b.id),
  );
  expect(order[PILE_PREVIEW]).toBe('finished');
  expect(order.slice(PILE_PREVIEW + 1)).toEqual(['want10', 'want11']);
});

test('a book Open Library had no cover for waits a day; one never tried does not', () => {
  expect(coverPaused(undefined, 1000)).toBe(false);
  expect(coverPaused(1000, 1000 + NOT_FOUND_PAUSE_MS - 1)).toBe(true);
  expect(coverPaused(1000, 1000 + NOT_FOUND_PAUSE_MS)).toBe(false);
});
