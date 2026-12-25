// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  copyOnShelf,
  doubledBooks,
  matchLibraryBook,
  pairKey,
  readsCircleBook,
} from '../../src/domain/circleBooks';
import {
  MAIN_BOOK,
  bookCollections,
  circleBooksFromDoc,
  editedBookMeta,
  highestLoggedPage,
  nextAddedAt,
  readingOf,
} from '../../src/domain/circleBooks';
import { memberLogFromDoc, planLogWrites } from '../../src/domain/memberDoc';
import { emptyLog, logSession } from '../../src/domain/stats';
import type {
  CircleBook,
  StoredCircleBook,
} from '../../src/domain/circleBooks';
import type { BookMeta } from '../../src/domain/types';

const TZ = 'Europe/London';
const NOW = Date.UTC(2026, 10, 12, 18);

const meta = (title: string): BookMeta => ({
  title,
  author: 'A',
  totalPages: 300,
  wordsPerPage: 275,
  startDate: '2026-11-01',
  targetFinish: '2026-12-01',
});

const text = (value: unknown) => ({
  kind: 'text',
  value: JSON.stringify(value),
});
const stored = (value: StoredCircleBook) => text(value);

describe('circle books', () => {
  it('keeps the main book in the 0.8 collections and keys others by id', () => {
    expect(bookCollections(MAIN_BOOK)).toEqual({
      now: 'now',
      sessions: 'sessions',
      weeks: 'weeks',
      days: 'days',
    });
    expect(bookCollections('01ABC')).toEqual({
      now: 'now.01ABC',
      sessions: 'sessions.01ABC',
      weeks: 'weeks.01ABC',
      days: 'days.01ABC',
    });
  });

  it('reads the main book from meta, then the added books oldest first', () => {
    const doc = {
      meta: {
        book: text(meta('Dune')),
        palette: { kind: 'text', value: 'moss' },
      },
      books: {
        b2: stored({ book: meta('Emma'), addedAt: 20 }),
        b1: stored({ book: meta('Ulysses'), binding: 'plum', addedAt: 10 }),
        junk: text({ nope: true }),
      },
    };
    const books = circleBooksFromDoc(doc);
    expect(books.map(b => [b.id, b.book.title, b.binding])).toEqual([
      ['main', 'Dune', 'moss'],
      ['b1', 'Ulysses', 'plum'],
      ['b2', 'Emma', expect.any(String)],
    ]);
  });

  it('has no main book until the circle’s book has synced', () => {
    const doc = { books: { b1: stored({ book: meta('Emma'), addedAt: 1 }) } };
    expect(circleBooksFromDoc(doc).map(b => b.id)).toEqual(['b1']);
    expect(circleBooksFromDoc(null)).toEqual([]);
  });

  it('reads and writes an added book’s log in its own collections', () => {
    const session = {
      id: 's',
      startPage: 0,
      endPage: 20,
      minutes: 30,
      endedAt: NOW,
      source: 'manual' as const,
    };
    const after = logSession(emptyLog(), session, NOW, TZ);
    const writes = planLogWrites(emptyLog(), after, NOW, 'b1');
    expect(writes.map(w => `${w.op} ${w.coll}`)).toEqual([
      'push sessions.b1',
      'set weeks.b1',
      'set days.b1',
      'set now.b1',
      'set now',
    ]);
    // The member's freshness stays in the shared `now`, which Members reads.
    expect(writes[writes.length - 1]).toMatchObject({
      coll: 'now',
      key: 'updatedAt',
    });
    const doc = {
      'sessions.b1': [text(session)],
      'now.b1': { page: { kind: 'int', value: 20 } },
      sessions: [],
    };
    expect(memberLogFromDoc(doc, 'b1').page).toBe(20);
    expect(memberLogFromDoc(doc).sessions).toEqual([]);
  });
});

describe('editing a circle book', () => {
  const edit = {
    title: ' Dune Messiah ',
    author: 'Frank Herbert',
    totalPages: 330,
    startDate: '2026-11-02',
    targetFinish: '2026-12-20',
  };

  it('changes what the admin edited and keeps the words per page and unknown fields', () => {
    const before = {
      ...meta('Dune'),
      isbn: '9780441172719',
      wordsPerPage: 310,
      chapters: 48,
    } as BookMeta;
    const after = editedBookMeta(before, edit);
    expect(after).toEqual({
      title: 'Dune Messiah',
      author: 'Frank Herbert',
      totalPages: 330,
      wordsPerPage: 310,
      startDate: '2026-11-02',
      targetFinish: '2026-12-20',
      chapters: 48,
    });
  });

  it('sets a new ISBN, or clears it when the edit has none', () => {
    const before = { ...meta('Dune'), isbn: '9780441172719' };
    expect(
      editedBookMeta(before, { ...edit, isbn: '9780593098233' }).isbn,
    ).toBe('9780593098233');
    expect('isbn' in editedBookMeta(before, edit)).toBe(false);
  });

  it('finds the furthest page anyone has logged, from pages, floors and sessions', () => {
    const empty = emptyLog();
    expect(highestLoggedPage([])).toBe(0);
    expect(
      highestLoggedPage([
        { ...empty, page: 40 },
        { ...empty, pageFloor: 120, page: 0 },
        {
          ...empty,
          sessions: [
            {
              id: 's',
              startPage: 0,
              endPage: 90,
              minutes: 30,
              endedAt: NOW,
              source: 'manual',
            },
          ],
        },
      ]),
    ).toBe(120);
  });
});

describe('nextAddedAt', () => {
  const book = (addedAt: number) =>
    ({ id: String(addedAt), addedAt } as Pick<CircleBook, 'id' | 'addedAt'>);

  it('is now when every book was added earlier', () => {
    expect(nextAddedAt([book(0), book(100)], 500)).toBe(500);
  });

  it('comes after the newest book when two are added in the same millisecond', () => {
    expect(nextAddedAt([book(0), book(500)], 500)).toBe(501);
  });

  it('comes after the newest book when the clock went back', () => {
    expect(nextAddedAt([book(900)], 500)).toBe(901);
  });
});

describe('matchLibraryBook and readsCircleBook', () => {
  const shelf = (
    id: string,
    title: string,
    author: string,
    totalPages: number,
    isbn: string | null = null,
  ) => ({ id, title, author, totalPages, isbn });
  const books = [
    shelf('a', ' Dune', 'Frank Herbert', 600),
    shelf('b', 'Dune', 'Frank Herbert', 412, '9780441172719'),
  ];
  const dune = { title: 'dune ', author: 'frank herbert', totalPages: 600 };
  test('the same title, author and pages is the same book, whatever the case and spaces', () => {
    expect(matchLibraryBook(books, [], 'c1', dune)).toEqual({
      kind: 'same',
      book: books[0],
    });
  });
  test('the same ISBN and pages is the same book, whatever it is called', () => {
    expect(
      matchLibraryBook(books, [], 'c1', {
        title: 'Dune (Penguin)',
        author: 'F. Herbert',
        isbn: '0441172717',
        totalPages: 412,
      }),
    ).toEqual({ kind: 'same', book: books[1] });
  });
  test('a different or missing page count asks, with the ISBN copy first', () => {
    expect(
      matchLibraryBook(books, [], 'c1', {
        ...dune,
        isbn: '9780441172719',
        totalPages: 500,
      }),
    ).toEqual({ kind: 'ask', book: books[1] });
    const noPages = shelf('c', 'Emma', 'Jane Austen', 0);
    expect(
      matchLibraryBook([noPages], [], 'c1', {
        title: 'Emma',
        author: 'Jane Austen',
        totalPages: 400,
      }),
    ).toEqual({ kind: 'ask', book: noPages });
  });
  test('another author, or a book already linked to that circle, is no match', () => {
    expect(
      matchLibraryBook(books, [], 'c1', { ...dune, author: 'Someone Else' }),
    ).toBeNull();
    const links = books.map(b => ({ bookId: b.id, circleId: 'c1' }));
    expect(matchLibraryBook(books, links, 'c1', dune)).toBeNull();
    expect(matchLibraryBook(books, links, 'c2', dune)?.book.id).toBe('a');
    // Your own copy before a friend's, which will do when it is the only one.
    const lent = { ...books[0]!, id: 'lent', borrowed: true };
    expect(matchLibraryBook([lent, ...books], [], 'c1', dune)?.book.id).toBe('a');
    expect(matchLibraryBook([lent], [], 'c1', dune)?.book.id).toBe('lent');
  });
  test('titles in other scripts are told apart', () => {
    const hindi = shelf('h', 'गोदान', 'प्रेमचंद', 300);
    expect(
      matchLibraryBook([hindi], [], 'c1', {
        title: 'गबन',
        author: 'प्रेमचंद',
        totalPages: 300,
      }),
    ).toBeNull();
  });
  test('you read a circle book once you have logged or have a page in it', () => {
    const empty = { sessions: [], weeks: {}, days: {}, pageFloor: 0, page: 0 };
    expect(readsCircleBook(null)).toBe(false);
    expect(readsCircleBook(empty)).toBe(false);
    expect(readsCircleBook({ ...empty, page: 12 })).toBe(true);
  });
});

describe('readingOf', () => {
  const session = (endPage: number, endedAt: number) => ({
    id: `s${endedAt}`,
    startPage: 0,
    endPage,
    minutes: 10,
    endedAt,
    source: 'manual' as const,
  });
  const log = (page: number, sessions: ReturnType<typeof session>[] = []) => ({
    ...emptyLog(),
    page,
    sessions,
  });
  const books = [{ id: 'main' }, { id: 'b2' }, { id: 'b3' }];

  test('a member reads the books they logged, in book order', () => {
    const reading = readingOf(books, {
      off1anna: {
        b2: log(40, [session(40, 2000)]),
        main: log(120, [session(100, 1000), session(120, 3000)]),
        b3: log(0),
      },
    });
    expect(reading.off1anna).toEqual({
      bookIds: ['main', 'b2'],
      pages: { main: 120, b2: 40 },
      lastEnded: { main: 3000, b2: 2000 },
    });
  });

  test('a page above 0 without kept sessions still counts', () => {
    const reading = readingOf(books, { off1zoe: { b3: log(15) } });
    expect(reading.off1zoe.bookIds).toEqual(['b3']);
    expect(reading.off1zoe.lastEnded.b3).toBeNull();
  });

  test('an empty log reads nothing', () => {
    const reading = readingOf(books, { off1bo: { main: log(0) } });
    expect(reading.off1bo).toEqual({ bookIds: [], pages: {}, lastEnded: {} });
  });

  test("a book that isn't the circle's is ignored", () => {
    const reading = readingOf(books, { off1bo: { gone: log(9) } });
    expect(reading.off1bo.bookIds).toEqual([]);
  });
});

describe('doubled books on the shelf', () => {
  const ISBN = '9780441172719';
  const OTHER = '9780141439587';
  const copy = (id: string, over: object = {}) => ({
    id,
    title: 'Dune',
    author: 'Frank Herbert',
    totalPages: 412,
    isbn: null as string | null,
    importKey: null as string | null,
    ...over,
  });
  const none = { links: [], onLoan: new Set<string>(), kept: new Set<string>() };
  const doubled = (a: object, b: object, over: object = {}) =>
    doubledBooks([copy('a', a), copy('b', b)], { ...none, ...over }).length > 0;

  test.each([
    ['the same ISBN, whatever the title', { isbn: ISBN }, { isbn: ISBN, title: 'Dune (Penguin)' }, true],
    ['the same title, author and pages', {}, { title: ' DUNE! ' }, true],
    ['page counts that differ, one scanned', { isbn: ISBN }, { totalPages: 400 }, true],
    ['page counts that differ, none scanned', {}, { totalPages: 0 }, true],
    ['two editions', { isbn: ISBN }, { isbn: OTHER }, false],
    ['an import with the same ISBN', { isbn: ISBN }, { importKey: ISBN, title: 'ISBN 1' }, true],
    ['an import of another edition', { isbn: ISBN }, { importKey: OTHER }, true],
    ['another author', {}, { author: 'Someone Else' }, false],
    ['no titles', { title: '' }, { title: '!' }, false],
    ['a friend’s copy, lent now or before', { isbn: ISBN }, { isbn: ISBN, borrowed: true }, false],
  ])('%s', (_name, a, b, expected) => {
    expect(doubled(a, b)).toBe(expected);
  });

  test('a kept pair, two open loans and one circle for both are not offered', () => {
    expect(doubled({}, {}, { kept: new Set([pairKey('b', 'a')]) })).toBe(false);
    expect(doubled({}, {}, { onLoan: new Set(['a']) })).toBe(true);
    expect(doubled({}, {}, { onLoan: new Set(['a', 'b']) })).toBe(false);
    const link = (bookId: string, circleId: string) => ({ bookId, circleId });
    expect(doubled({}, {}, { links: [link('a', 'c1'), link('b', 'c2')] })).toBe(true);
    expect(doubled({}, {}, { links: [link('a', 'c1'), link('b', 'c1')] })).toBe(false);
  });

  test('three copies are three pairs, each once', () => {
    const books = [copy('a', { isbn: ISBN }), copy('b', { isbn: ISBN }), copy('c')];
    expect(doubledBooks(books, none).map(p => p.map(b => b.id))).toEqual([
      ['a', 'b'],
      ['a', 'c'],
      ['b', 'c'],
    ]);
  });

  test('a book being added finds your copy, and asks when it may be another', () => {
    const scanned = copy('a', { isbn: ISBN });
    const typed = copy('b', { totalPages: 400 });
    const input = { title: 'dune', author: 'frank herbert', totalPages: 412 };
    expect(copyOnShelf([copy('l', { isbn: ISBN, borrowed: true })], { ...input, isbn: ISBN })).toBeNull();
    const find = (books: ReturnType<typeof copy>[], over: object = {}) => {
      const found = copyOnShelf(books, { ...input, ...over });
      return found && [found.kind, found.book.id];
    };
    expect(find([scanned], { isbn: ISBN, totalPages: 999 })).toEqual(['same', 'a']);
    expect(find([scanned])).toEqual(['same', 'a']);
    expect(find([typed])).toEqual(['ask', 'b']);
    // Another edition with the same page count is not a sure match.
    expect(find([scanned], { isbn: OTHER })).toEqual(['ask', 'a']);
    expect(find([scanned, typed], { isbn: OTHER })).toEqual(['ask', 'b']);
    expect(find([scanned], { title: 'Emma' })).toBeNull();
  });
});
