// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  pickableQuotes,
  pickableWords,
  pickedOf,
  picksLine,
} from '../../src/domain/bookPicks';
import { copyPages } from '../../src/domain/copyPages';
import { NO_NOTES } from '../../src/domain/sessionNotes';

const quotes = pickableQuotes(
  [
    { id: 's1', notes: { ...NO_NOTES, quote: 'With a session', quotePage: 4 } },
    { id: 's2', notes: NO_NOTES },
  ],
  [
    { id: 'q1', bookId: 'b', text: 'No page', page: null, createdAt: 1 },
    { id: 'q2', bookId: 'b', text: 'Later', page: 90, createdAt: 2 },
  ],
);
const words = pickableWords([
  {
    id: 'w1',
    bookId: 'b',
    word: 'Ornithopter',
    meaning: 'It flaps',
    page: 12,
    createdAt: 1,
  },
]);
const pick = (kind: any, ref: string) => ({
  bookId: 'b',
  kind,
  ref,
  createdAt: 1,
});

test('quotes kept on their own and with a session are one list, by page', () => {
  expect(quotes.map(q => q.ref)).toEqual(['s1', 'q2', 'q1']);
});

test('a pick of something since deleted shows nothing', () => {
  expect(
    pickedOf(quotes, [pick('quote', 'q2'), pick('quote', 'gone')]),
  ).toEqual([quotes[1]]);
});

test('picked ones are pages among the others, and can be taken out', () => {
  const pages = copyPages(null, [], [], [...quotes, ...words]);
  expect(pages.map(p => [p.kind, p.page, p.pick?.ref])).toEqual([
    ['from', null, undefined],
    ['quote', 4, 's1'],
    ['word', 12, 'w1'],
    ['quote', 90, 'q2'],
    ['quote', null, 'q1'],
    ['empty', null, undefined],
  ]);
  expect(pages[1]).toMatchObject({
    who: 'A quote you picked',
    heading: 'You kept this',
    sub: 'Page 4',
  });
  expect(pages[2]).toMatchObject({
    heading: 'You looked this up',
    word: 'Ornithopter',
    text: 'It flaps',
  });
});

test('what is in the book is said in one line', () => {
  expect(picksLine([])).toBeNull();
  expect(picksLine([...quotes, ...words])).toBe(
    '3 quotes and 1 word are pages in the book',
  );
  expect(picksLine(words)).toBe('1 word is a page in the book');
});
