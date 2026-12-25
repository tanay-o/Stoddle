// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  cleanQuote,
  MAX_QUOTE,
  sortQuotes,
  inQuotes,
} from '../../src/domain/quotes';
import { NO_NOTES, savedQuotes } from '../../src/domain/sessionNotes';

test('a quote is tidied and needs text', () => {
  expect(cleanQuote({ text: '  Fear.  ', page: 8 }, 300)).toEqual({
    ok: true,
    quote: { text: 'Fear.', page: 8 },
  });
  expect(cleanQuote({ text: '  ', page: null }, 300)).toEqual({
    ok: false,
    error: 'QUOTE_REQUIRED',
  });
});

test('a page is within the book, and any page goes when the book has no page count', () => {
  for (const page of [0, 301, 1.5])
    expect(cleanQuote({ text: 'A', page }, 300)).toEqual({
      ok: false,
      error: 'PAGE_OUT_OF_RANGE',
    });
  expect(cleanQuote({ text: 'A', page: 900 }, 0).ok).toBe(true);
});

test('a very long quote is refused, never cut', () => {
  expect(cleanQuote({ text: 'a'.repeat(MAX_QUOTE + 1), page: 1 }, 9)).toEqual({
    ok: false,
    error: 'QUOTE_TOO_LONG',
  });
});

test('newest first', () => {
  const q = (id: string, createdAt: number) => ({
    id,
    bookId: 'b',
    text: id,
    page: null,
    createdAt,
  });
  expect(sortQuotes([q('a', 1), q('b', 2)]).map(x => x.id)).toEqual(['b', 'a']);
});

test("a book's list holds its sessions' quotes and its own, newest first", () => {
  const sessions = [
    { id: 's1', endedAt: 5, notes: { ...NO_NOTES, quote: 'Logged' } },
  ];
  const own = [
    { id: 'q1', bookId: 'b', text: 'Scanned', page: 12, createdAt: 9 },
    { id: 'q2', bookId: 'b', text: 'Older', page: null, createdAt: 1 },
  ];
  expect(savedQuotes(sessions, own)).toEqual([
    { quoteId: 'q1', endedAt: 9, title: '“Scanned”', detail: 'p. 12' },
    { sessionId: 's1', endedAt: 5, title: '“Logged”', detail: null },
    { quoteId: 'q2', endedAt: 1, title: '“Older”', detail: null },
  ]);
});

test('a quote gets quotation marks once', () => {
  expect(inQuotes('Call me')).toBe('“Call me”');
  expect(inQuotes('“Is he?”\n“Oh!”')).toBe('“Is he?”\n“Oh!”');
  expect(inQuotes('"No," he said')).toBe('“"No," he said”');
});
