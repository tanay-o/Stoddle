// SPDX-License-Identifier: AGPL-3.0-or-later
import { cleanWord, searchUrl, sortWords } from '../../src/domain/words';
import type { BookWord } from '../../src/domain/words';

describe('book words', () => {
  it('trims the word and meaning, and blank meaning is none', () => {
    expect(
      cleanWord({ word: '  Sonder ', meaning: '  ', page: 12 }, 300),
    ).toEqual({
      ok: true,
      word: { word: 'Sonder', meaning: null, page: 12 },
    });
  });
  it('needs a word', () => {
    expect(cleanWord({ word: '   ', meaning: 'x', page: null }, 300)).toEqual({
      ok: false,
      error: 'WORD_REQUIRED',
    });
  });
  it('keeps the page within the book', () => {
    expect(cleanWord({ word: 'a', meaning: null, page: 301 }, 300)).toEqual({
      ok: false,
      error: 'PAGE_OUT_OF_RANGE',
    });
    expect(cleanWord({ word: 'a', meaning: null, page: 0 }, 300)).toEqual({
      ok: false,
      error: 'PAGE_OUT_OF_RANGE',
    });
  });
  it('caps a long word and meaning', () => {
    const r = cleanWord(
      { word: 'w'.repeat(200), meaning: 'm'.repeat(2000), page: null },
      300,
    );
    expect(r.ok && r.word.word.length).toBe(80);
    expect(r.ok && r.word.meaning?.length).toBe(1000);
  });
  it('builds a web search for a definition', () => {
    expect(searchUrl('sonder & co')).toBe(
      'https://www.google.com/search?q=define%20sonder%20%26%20co',
    );
  });
  it('sorts newest first', () => {
    const w = (id: string, createdAt: number): BookWord => ({
      id,
      bookId: 'b',
      word: id,
      meaning: null,
      page: null,
      createdAt,
    });
    expect(sortWords([w('a', 1), w('b', 3), w('c', 2)]).map(x => x.id)).toEqual(
      ['b', 'c', 'a'],
    );
  });
});
