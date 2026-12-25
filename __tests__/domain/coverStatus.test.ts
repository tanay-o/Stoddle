// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  bindingReasonText,
  bindings,
  coverOrder,
  coverPaused,
  shownOnShelf,
  NOT_FOUND_PAUSE_MS,
} from '../../src/domain/coverStatus';
import { PILE_PREVIEW } from '../../src/domain/library';
import type { BookStatus, LibraryBook } from '../../src/domain/library';

const book = (id: string, isbn: string | null = '9780000000001') => ({
  id,
  title: id,
  author: '',
  isbn,
  importKey: null,
});

test('every book without a cover is a binding, with why', () => {
  expect(
    bindings(
      [book('a'), book('b'), book('c'), book('d'), book('e')],
      { a: 'data:image/jpeg;base64,A' },
      { b: 'notFound', c: 'unreachable', d: 'notFound' },
    ).map(b => [b.id, b.reason]),
  ).toEqual([
    ['b', 'notFound'],
    ['c', 'unreachable'],
    ['d', 'notFound'],
    ['e', 'waiting'],
  ]);
});

test('"not found" never blames the ISBN, and a slow cover is not "not found" (2026-12-16)', () => {
  expect(bindingReasonText('notFound', false)).toBe(
    'Open Library has no cover for this one yet. Stoddle looks again tomorrow.',
  );
  expect(bindingReasonText('unreachable', false)).toBe(
    "Open Library didn't answer. Stoddle keeps trying.",
  );
});

test('waiting says Never when lookups are off', () => {
  expect(bindingReasonText('waiting', false)).toBe('Waiting its turn.');
  expect(bindingReasonText('waiting', true)).toBe(
    'Internet lookups is set to Never.',
  );
});

test('a reached limit says which one, and that Stoddle tries again (2026-12-16)', () => {
  expect(bindingReasonText('limited', false)).toBe(
    'Open Library asked for a short break. Stoddle tries again in a few minutes.',
  );
  expect(bindingReasonText('isbnLimited', false)).toBe(
    'Open Library asked for a short break. Stoddle tries again in a few minutes.',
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

test('a book with no ISBN that found nothing says to add one (2026-12-16)', () => {
  const [noIsbn, imported] = bindings(
    [book('a', null), { ...book('b', null), importKey: '9780141439549' }],
    {},
    { a: 'notFound', b: 'notFound' },
  );
  expect(noIsbn.reason).toBe('noIsbn');
  // An ISBN that came with an import counts.
  expect(imported.reason).toBe('notFound');
  expect(bindingReasonText('noIsbn', false)).toBe(
    'Open Library has no cover under this title. Adding the ISBN in Edit book may help.',
  );
});

test('of the Stoddle picks shelf, only what shows without See all comes first (2026-12-26)', () => {
  const picks = Array.from({ length: 14 }, (_, i) => ({
    ...shelfBook(`p${String(i).padStart(2, '0')}`, 'want', 1),
    pick: true,
    stoddle: 'shelf' as const,
  }));
  const own = shelfBook('own', 'want', 1);
  const shown = shownOnShelf([...picks, own]).map(b => b.id);
  expect(shown).toHaveLength(11);
  expect(shown).toContain('own');
  expect(shown).not.toContain('p10');
  // The other four still get theirs, after everything Shelf shows.
  expect(
    coverOrder([...picks, own])
      .map(b => b.id)
      .slice(11),
  ).toEqual(expect.arrayContaining(['p10', 'p11', 'p12', 'p13']));
});

test('Reading now is shown whole, however long (2026-12-26)', () => {
  const reading = Array.from({ length: PILE_PREVIEW + 5 }, (_, i) =>
    shelfBook(`r${i}`, 'reading', 100 - i),
  );
  expect(shownOnShelf(reading)).toHaveLength(PILE_PREVIEW + 5);
});
