// SPDX-License-Identifier: AGPL-3.0-or-later
/** A book's genres and subjects (1.2). `fixtures/subjects.json` is as Open Library gave them. */
import {
  bookGenres,
  bookSubjects,
  pickedFor,
} from '../../src/domain/bookGenres';
import { PICKS_CATALOG } from '../../src/domain/picksCatalog';
import books from '../fixtures/subjects.json';

const real = (title: string) => {
  const book = books.find(b => b.title === title)!;
  const genres = bookGenres(book);
  return { genres, subjects: bookSubjects(book.subjects, genres, title) };
};

test.each([
  ['Pride and Prejudice', ['Romance', 'Classics', 'Literary']],
  ['Frankenstein', ['Horror', 'Sci-fi', 'Classics']],
  ['Dune', ['Sci-fi']],
  ['The Hating Game', ['Romance']],
  ['Blankets', ['Graphic novels']],
  ['A Brief History of Time', ['Science']],
  ['Silent Spring', ['Science']],
  ['Educated', ['Biography']],
  ['The Intelligent Investor', ['Business']],
  ['Leaves of Grass', ['Poetry', 'Classics']],
])('%s is %j', (title, genres) => {
  expect(real(title).genres).toEqual(genres);
});

test('never more than three genres, and four subjects', () => {
  for (const { title } of books) {
    const { genres, subjects } = real(title);
    expect(genres.length).toBeLessThanOrEqual(3);
    expect(subjects.length).toBeLessThanOrEqual(4);
    expect(subjects.length).toBeGreaterThan(0);
  }
});

test('subjects are words a reader would say: no codes, prizes, grades or repeats', () => {
  expect(real('Pride and Prejudice').subjects).toEqual([
    'Families',
    'Sisters',
    'Interpersonal relations',
    'Manners',
  ]);
  for (const { title } of books)
    for (const subject of real(title).subjects) {
      expect(subject).not.toMatch(
        /fiction|reading level|bestseller|staff picks|[\d/:=]/i,
      );
      expect(subject.toLowerCase()).not.toBe(title.toLowerCase());
    }
});

test('one thing said several ways is one label, first, and written as a reader would', () => {
  expect(
    bookSubjects([
      'Terminally ill',
      'Cancer—Fiction',
      'Cancer, fiction',
      'Fiction',
      'great britain, fiction',
      'SOCIAL SCIENCES',
      'Cancer',
    ]),
  ).toEqual(['Cancer', 'Terminally ill', 'Great Britain', 'Social sciences']);
});

test('a book nothing fits has no genre, not a guess', () => {
  expect(bookGenres({ subjects: [] })).toEqual([]);
  expect(
    bookGenres({ subjects: ['Fiction', 'Fishers', 'Friendship'] }),
  ).toEqual([]);
});

test('a made-up story is not history or a biography, and a true one is not a romance', () => {
  expect(
    bookGenres({ subjects: ['Fiction', 'History', 'Historical fiction'] }),
  ).toEqual(['Historical']);
  expect(
    bookGenres({
      subjects: ['Nonfiction', 'Biography', 'Biographies', 'Romance'],
    }),
  ).toEqual(['Biography']);
});

test('an old story is a classic, and an old manual is not', () => {
  expect(
    bookGenres({ subjects: ['Fiction', 'Ghost stories'], published: '1898' }),
  ).toEqual(['Horror', 'Classics']);
  expect(
    bookGenres({ subjects: ['Business', 'Nonfiction'], published: '1898' }),
  ).toEqual(['Business']);
});

test('a Stoddle pick has the genres it was picked for, whatever its subjects say', () => {
  for (const pick of PICKS_CATALOG) {
    const known = pickedFor(pick.workId);
    expect(known).toContain(pick.genre);
    expect(bookGenres({ subjects: [], known })).toEqual(
      expect.arrayContaining(known.slice(0, 1)),
    );
  }
  expect(pickedFor(null)).toEqual([]);
  expect(pickedFor('OL1W')).toEqual([]);
});
