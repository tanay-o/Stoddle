// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  NO_NOTES,
  cleanNotes,
  hasNotes,
  notesLine,
  savedQuotes,
  savedThoughts,
  withHowItWent,
} from '../../src/domain/sessionNotes';

describe('session notes', () => {
  it('trims what you typed and keeps blank as none', () => {
    expect(
      cleanNotes(
        { chapter: '  Ch. 4 ', feeling: 'slow', note: '   ', quote: '' },
        300,
      ),
    ).toEqual({
      ok: true,
      notes: { ...NO_NOTES, chapter: 'Ch. 4', feeling: 'slow' },
    });
  });

  it('drops an unknown feeling', () => {
    const result = cleanNotes({ feeling: 'meh' }, 300);
    expect(result.ok && result.notes.feeling).toBeNull();
  });

  it('keeps a quote page only with a quote, and within the book', () => {
    expect(cleanNotes({ quotePage: 5 }, 300)).toEqual({
      ok: true,
      notes: NO_NOTES,
    });
    expect(cleanNotes({ quote: 'Yes', quotePage: 5 }, 300)).toMatchObject({
      ok: true,
      notes: { quote: 'Yes', quotePage: 5 },
    });
    expect(cleanNotes({ quote: 'Yes', quotePage: 301 }, 300)).toEqual({
      ok: false,
      error: 'QUOTE_PAGE_OUT_OF_RANGE',
    });
    expect(cleanNotes({ quote: 'Yes', quotePage: 1.5 }, 300).ok).toBe(false);
  });

  it('says whether there is anything, and picks one line for the history', () => {
    expect(hasNotes(NO_NOTES)).toBe(false);
    expect(notesLine(NO_NOTES)).toBeNull();
    expect(notesLine({ ...NO_NOTES, chapter: 'Ch. 4' })).toBe('Ch. 4');
    expect(notesLine({ ...NO_NOTES, chapter: 'Ch. 4', note: 'Hm' })).toBe('Hm');
    expect(
      notesLine({ ...NO_NOTES, note: 'Hm', quote: 'Fear is the mind-killer.' }),
    ).toBe('“Fear is the mind-killer.”');
    expect(hasNotes({ ...NO_NOTES, feeling: 'calm' })).toBe(true);
  });
});

describe('saved quotes and thoughts', () => {
  const session = (
    id: string,
    endedAt: number,
    over: Partial<typeof NO_NOTES> = {},
  ) => ({ id, endedAt, notes: { ...NO_NOTES, ...over } });
  const sessions = [
    session('a', 1, { quote: 'Old', quotePage: 7, note: 'First thought' }),
    session('b', 3, { chapter: 'Chapter 9', feeling: 'gripped' }),
    session('c', 2, { quote: 'New', chapter: 'Chapter 2', note: 'Second' }),
    session('d', 4),
  ];

  test('quotes come newest first, with their page, and only from sessions with one', () => {
    expect(savedQuotes(sessions, [])).toEqual([
      { sessionId: 'c', endedAt: 2, title: '“New”', detail: null },
      { sessionId: 'a', endedAt: 1, title: '“Old”', detail: 'p. 7' },
    ]);
  });

  test('a thought leads; without one, where you stopped, else how it felt', () => {
    expect(savedThoughts(sessions)).toEqual([
      {
        sessionId: 'b',
        endedAt: 3,
        title: 'Chapter 9',
        detail: 'Gripped',
      },
      { sessionId: 'c', endedAt: 2, title: 'Second', detail: 'Chapter 2' },
      { sessionId: 'a', endedAt: 1, title: 'First thought', detail: null },
    ]);
    expect(savedThoughts([session('e', 1, { feeling: 'calm' })])).toEqual([
      { sessionId: 'e', endedAt: 1, title: 'Calm', detail: null },
    ]);
  });
});

describe('withHowItWent', () => {
  it('sets the feeling and where you stopped, keeping the quote and thought', () => {
    expect(
      withHowItWent(
        { ...NO_NOTES, quote: 'Q', note: 'T' },
        { feeling: 'calm', chapter: ' Ch 3 ' },
      ),
    ).toEqual({
      chapter: 'Ch 3',
      feeling: 'calm',
      note: 'T',
      quote: 'Q',
      quotePage: null,
    });
  });

  it('keeps a blank chapter as none', () => {
    expect(
      withHowItWent(NO_NOTES, { feeling: null, chapter: '  ' }).chapter,
    ).toBeNull();
  });
});
