// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  MAX_SEARCH_PAGES,
  addHits,
  hitKey,
  isLastPage,
  ownCopy,
  shelfMatches,
} from '../../src/domain/bookSearch';
import type { SearchHit } from '../../src/domain/bookLookup';

const hit = (over: Partial<SearchHit> = {}): SearchHit => ({
  title: 'Dune',
  author: 'Frank Herbert',
  totalPages: 604,
  coverId: 7,
  workId: 'OL893414W',
  year: '1965',
  ...over,
});
const book = (id: string, title: string, author: string, over = {}) => ({
  id,
  title,
  author,
  isbn: null as string | null,
  totalPages: 300,
  ...over,
});

describe('your shelf', () => {
  const books = [
    book('1', 'Children of Dune', 'Frank Herbert'),
    book('2', 'Dune', 'Frank Herbert', { isbn: '9780441172719' }),
    book('3', 'गोदान', 'मुंशी प्रेमचंद'),
    book('4', 'श्यामची आई', 'साने गुरुजी'),
    book('5', 'Les Misérables', 'Victor Hugo'),
  ];
  const ids = (query: string) => shelfMatches(books, query).map(b => b.id);

  it('matches every word, in the title or the author, titles that start with it first', () => {
    expect(ids('dun')).toEqual(['2', '1']);
    expect(ids('herbert children')).toEqual(['1']);
    expect(ids('dune austen')).toEqual([]);
  });

  it('matches any script, and Latin letters without their accents', () => {
    expect(ids('गोदान')).toEqual(['3']);
    expect(ids('प्रेमचंद')).toEqual(['3']);
    expect(ids('श्यामची')).toEqual(['4']);
    expect(ids('miserables')).toEqual(['5']);
  });

  it('matches an ISBN however it is written, ISBN-10 too', () => {
    expect(ids('978-0-441-17271-9')).toEqual(['2']);
    expect(ids('0441172717')).toEqual(['2']);
  });

  it('matches nothing with nothing typed', () => {
    expect(ids('')).toEqual([]);
    expect(ids(' ?! ')).toEqual([]);
  });
});

describe('a book you have', () => {
  it('is found by its Open Library ID, whatever it is called', () => {
    const mine = book('1', 'Der Wüstenplanet', 'Herbert', {
      olWork: 'OL893414W',
    });
    expect(ownCopy([mine], hit())).toBe(mine);
  });

  it('is found by its title and author, whatever its page count', () => {
    const mine = book('1', 'Dune', 'Frank Herbert', { totalPages: 412 });
    expect(ownCopy([mine], hit())).toBe(mine);
    expect(ownCopy([mine], hit({ totalPages: null }))).toBe(mine);
  });

  it('is not another author’s book of the same title', () => {
    const mine = book('1', 'Dune', 'Frank Herbert');
    expect(
      ownCopy([mine], hit({ author: 'Brian Herbert', workId: 'OL1W' })),
    ).toBeNull();
  });
});

describe('results', () => {
  it('drops a book already listed', () => {
    const first = [hit(), hit({ title: 'Dune Messiah', workId: 'OL2W' })];
    const next = [hit(), hit({ title: 'Children of Dune', workId: 'OL3W' })];
    expect(addHits(first, next).map(h => h.title)).toEqual([
      'Dune',
      'Dune Messiah',
      'Children of Dune',
    ]);
  });

  it('tells books with no Open Library ID apart by title and author', () => {
    expect(hitKey(hit({ workId: null }))).not.toBe(
      hitKey(hit({ workId: null, author: 'Brian Herbert' })),
    );
  });

  it('ends at the last result, on an empty page, or at 100 books', () => {
    expect(isLastPage(1, 5, 11)).toBe(false);
    expect(isLastPage(3, 1, 11)).toBe(true);
    expect(isLastPage(2, 5, 10)).toBe(true);
    expect(isLastPage(1, 0, 50)).toBe(true);
    expect(MAX_SEARCH_PAGES).toBe(20);
    expect(isLastPage(MAX_SEARCH_PAGES, 5, 5000)).toBe(true);
  });
});
