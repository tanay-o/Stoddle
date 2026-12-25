// SPDX-License-Identifier: AGPL-3.0-or-later
import { readPastedList } from '../../src/domain/importAny';
import type { LibraryBook } from '../../src/domain/library';
import {
  booksToAdd,
  copiesToJoin,
  joinState,
  joinsIsbn,
  pasteList,
  pickMatch,
  settle,
  sureMatch,
  toImport,
  withoutAnswer,
} from '../../src/domain/pastedList';

const hit = (title: string, author: string, more = {}) => ({
  title,
  author,
  totalPages: 200,
  coverId: 7,
  ...more,
});
const read = (text: string) =>
  readPastedList(text, 'Europe/London', 5).map(b => [
    b.title,
    b.author,
    b.isbn,
  ]);
const listOf = (text: string, library: LibraryBook[] = []) => {
  const pasted = pasteList(text, library, 'Europe/London', 5);
  if (!pasted.ok) throw new Error(pasted.error);
  return pasted.books;
};
const dune = {
  id: 'd',
  title: 'Dune',
  author: 'Frank Herbert',
  isbn: null,
  importKey: 'title:dune|frank herbert',
  status: 'reading',
} as LibraryBook;

test('reads titles, "Title by Author" and ISBNs, one per line', () => {
  expect(
    read(
      'Piranesi by Susanna Clarke\n- Kindred\n\n978-0-441-17271-9\nश्यामची आई\nPiranesi',
    ),
  ).toEqual([
    ['Piranesi', 'Susanna Clarke', null],
    ['Kindred', '', null],
    ['ISBN 9780441172719', '', '9780441172719'],
    ['श्यामची आई', '', null],
  ]);
});

test('a comma stays in the title; cells copied from a spreadsheet are a table', () => {
  expect(
    read('Eats, Shoots & Leaves\nThe Lion, the Witch and the Wardrobe').map(
      b => b[0],
    ),
  ).toEqual(['Eats, Shoots & Leaves', 'The Lion, the Witch and the Wardrobe']);
  expect(read('Dune\tFrank Herbert\nKindred\tOctavia Butler')).toEqual([
    ['Dune', 'Frank Herbert', null],
    ['Kindred', 'Octavia Butler', null],
  ]);
  expect(read('Title,Author\nDune,Frank Herbert')).toEqual([
    ['Dune', 'Frank Herbert', null],
  ]);
});

test('nothing pasted, and a Stoddle export, are refused', () => {
  expect(pasteList('  \n', [], 'UTC', 0)).toEqual({
    ok: false,
    error: 'EMPTY',
  });
  expect(pasteList('{"format":"stoddle-export"}', [], 'UTC', 0)).toEqual({
    ok: false,
    error: 'STODDLE_EXPORT',
  });
});

test('a book already here says so from the start and is not added', () => {
  const books = listOf('Dune\nKindred', [dune]);
  expect(books.map(b => [b.state, b.hereId])).toEqual([
    ['here', 'd'],
    ['waiting', null],
  ]);
  expect(booksToAdd(books)).toHaveLength(1);
});

test('only a sure match is taken: the title, and the author when one was typed', () => {
  expect(
    sureMatch(
      [hit('Dune Messiah', 'Frank Herbert'), hit('Dune', 'Frank Herbert')],
      'Dune',
      '',
    )?.title,
  ).toBe('Dune');
  expect(
    sureMatch([hit('Dune', 'Someone Else')], 'Dune', 'Frank Herbert'),
  ).toBeNull();
  // Titles in other scripts are compared whole: none of them has a Latin letter to compare.
  expect(sureMatch([hit('गोदान', 'प्रेमचंद')], 'श्यामची आई', '')).toBeNull();
  expect(
    sureMatch([hit('श्यामची आई', 'साने गुरुजी')], 'श्यामची आई', '')?.author,
  ).toBe('साने गुरुजी');
});

test('a found book is saved as Open Library names it, on the shelf chosen', () => {
  const [kindred] = listOf('kindred');
  const found = {
    ...settle(kindred, [hit('Kindred', 'Octavia E. Butler')], []),
    status: 'finished' as const,
  };
  expect(found.state).toBe('found');
  expect(toImport(found)).toMatchObject({
    title: 'Kindred',
    author: 'Octavia E. Butler',
    totalPages: 200,
    status: 'finished',
    startedAt: null,
    finishedAt: null,
    importKey: 'title:kindred|octavia e butler',
  });
});

test('a book found by its ISBN keeps the ISBN, and gets its name', () => {
  const [book] = listOf('9780441172719');
  expect(
    toImport(settle(book, [hit('Dune', 'Frank Herbert')], [])),
  ).toMatchObject({
    title: 'Dune',
    isbn: '9780441172719',
    importKey: '9780441172719',
  });
});

test('not found, or never asked about, stays as typed and can still be added', () => {
  const [one, two] = listOf(
    'Notes from a Monsoon Kitchen\nKindred by Octavia Butler',
  );
  const missing = settle(one, [hit('Something Else', 'X')], []);
  expect(missing).toMatchObject({ state: 'notFound', match: null });
  expect(missing.matches).toHaveLength(1);
  expect(withoutAnswer(two).state).toBe('typed');
  expect(booksToAdd([missing, withoutAnswer(two)]).map(b => b.title)).toEqual([
    'Notes from a Monsoon Kitchen',
    'Kindred',
  ]);
});

test('another match can be chosen, or the book left out', () => {
  const [book] = listOf('Emma');
  const found = settle(
    book,
    [hit('Emma', 'Jane Austen'), hit('Emma', 'Kate Beaton')],
    [],
  );
  expect(toImport(pickMatch(found, found.matches[1], []))).toMatchObject({
    author: 'Kate Beaton',
  });
  expect(toImport(pickMatch(found, null, []))).toMatchObject({
    title: 'Emma',
    author: '',
  });
  expect(booksToAdd([{ ...found, out: true }])).toEqual([]);
});

test('a book that turns out to be here once found is not added either', () => {
  const [book] = listOf('9780441172719');
  expect(settle(book, [hit('Dune', 'Frank Herbert')], [dune])).toMatchObject({
    state: 'here',
    hereId: 'd',
  });
});

describe('joining with the copy on the shelf', () => {
  const mine = {
    ...dune,
    isbn: '9780441172719',
    importKey: null,
    totalPages: 412,
  } as LibraryBook;
  const other = '9780340960196';
  const pasted = (library: LibraryBook[]) =>
    settle(listOf(other)[0], [hit('Dune', 'Frank Herbert')], library);

  test('an edition with an ISBN of its own is offered, and joined when chosen', () => {
    const book = pasted([mine]);
    expect(book).toMatchObject({ state: 'here', hereId: 'd' });
    expect(joinState(book, mine)).toBe('offered');
    expect(joinsIsbn(book, mine)).toBe(true);
    expect(copiesToJoin([book])).toEqual([]);
    const joined = { ...book, joins: true };
    expect(joinState(joined, mine)).toBe('chosen');
    expect(copiesToJoin([joined])).toEqual([
      { bookId: 'd', isbn: other, pages: 200 },
    ]);
    expect(booksToAdd([joined])).toEqual([]);
  });

  test('one joined before is known by its ISBN and says so', () => {
    const joined = {
      ...mine,
      title: 'Dune (deluxe)',
      joined: [{ isbn: other, pages: 200, joinedAt: 1 }],
    };
    const [book] = listOf(other, [joined]);
    expect(book).toMatchObject({ state: 'here', hereId: 'd' });
    expect(joinState(book, joined)).toBe('before');
  });

  test("a friend's copy is never joined, and another match takes the join back", () => {
    const book = pasted([mine]);
    expect(joinState(book, { ...mine, borrowed: true })).toBeNull();
    expect(pickMatch({ ...book, joins: true }, null, [mine]).joins).toBe(false);
  });
});
