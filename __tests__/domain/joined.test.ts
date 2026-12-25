// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  editionToJoin,
  joinCopies,
  joinsSomething,
  knownIsbns,
  parseJoined,
  readJoined,
} from '../../src/domain/joined';
import type { JoinedCopy } from '../../src/domain/joined';

const A = '9780099908401';
const B = '9780684801223';
const copy = (
  isbn: string | null,
  totalPages: number,
  more: { importKey?: string | null; joined?: JoinedCopy[] } = {},
) => ({ isbn, totalPages, importKey: null, ...more });

test('the other copy’s ISBN, pages and day are kept beside the book’s own', () => {
  expect(joinCopies(copy(A, 99), copy(B, 127), 5)).toEqual({
    isbn: A,
    joined: [{ isbn: B, pages: 127, joinedAt: 5 }],
  });
});

test('a book without an ISBN takes the other’s, and its old copy is the one listed', () => {
  expect(joinCopies(copy(null, 99), copy(B, 127), 5)).toEqual({
    isbn: B,
    joined: [{ isbn: null, pages: 99, joinedAt: 5 }],
  });
  // An import's ISBN isn't lost under a scanned one.
  expect(
    joinCopies(copy(null, 99, { importKey: A }), copy(B, 127), 5).joined,
  ).toEqual([{ isbn: A, pages: 99, joinedAt: 5 }]);
});

test('what was joined into either copy before stays, each ISBN once', () => {
  const before = { isbn: B, pages: 127, joinedAt: 1 };
  expect(
    joinCopies(
      copy(A, 99, { joined: [before] }),
      copy(B, 127, { joined: [{ isbn: null, pages: 80, joinedAt: 2 }] }),
      5,
    ).joined,
  ).toEqual([before, { isbn: null, pages: 80, joinedAt: 2 }]);
});

test('an edition is worth joining only when it says something new', () => {
  const book = copy(A, 99, { joined: [{ isbn: B, pages: 127, joinedAt: 1 }] });
  expect(knownIsbns(book)).toEqual([A, B]);
  expect(joinsSomething(book, { isbn: B, pages: 300 })).toBe(false);
  expect(joinsSomething(book, { isbn: '9780441172719', pages: 0 })).toBe(true);
  expect(joinsSomething(book, { isbn: null, pages: 127 })).toBe(false);
  expect(joinsSomething(book, { isbn: null, pages: 0 })).toBe(false);
  expect(joinsSomething(book, { isbn: null, pages: 200 })).toBe(true);
});

test('joining an edition never replaces an ISBN the book has', () => {
  const imported = copy(null, 99, { importKey: A });
  expect(
    joinCopies(imported, editionToJoin(imported, { isbn: B, pages: 127 }), 5),
  ).toEqual({ isbn: null, joined: [{ isbn: B, pages: 127, joinedAt: 5 }] });
  const none = copy(null, 99);
  expect(
    joinCopies(none, editionToJoin(none, { isbn: B, pages: 127 }), 5).isbn,
  ).toBe(B);
});

test('odd saved text is left out, never thrown', () => {
  expect(parseJoined('{')).toEqual([]);
  expect(readJoined('x')).toEqual([]);
  expect(
    readJoined([
      null,
      { isbn: A },
      { isbn: 'abc', pages: 12.7, joinedAt: 3 },
      { isbn: A, pages: -4, joinedAt: 3 },
    ]),
  ).toEqual([
    { isbn: null, pages: 12, joinedAt: 3 },
    { isbn: A, pages: 0, joinedAt: 3 },
  ]);
});
