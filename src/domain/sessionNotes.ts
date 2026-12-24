// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * What a session in your library can hold besides its pages and minutes: where you stopped, how
 * it felt, a thought and a quote. Kept on this phone only; a circle gets the pages and minutes.
 */

import { inQuotes } from './quotes';
import type { BookQuote } from './quotes';

/** How a session felt: one word, or none. */
export const FEELINGS = [
  'gripped',
  'enjoying',
  'calm',
  'slow',
  'lost',
] as const;

export type Feeling = (typeof FEELINGS)[number];

export function isFeeling(value: unknown): value is Feeling {
  return FEELINGS.some(feeling => feeling === value);
}

export interface SessionNotes {
  /** Where you stopped, such as a chapter. */
  chapter: string | null;
  feeling: Feeling | null;
  /** A thought. */
  note: string | null;
  quote: string | null;
  /** The quote's page; only with a quote. */
  quotePage: number | null;
}

export const NO_NOTES: SessionNotes = {
  chapter: null,
  feeling: null,
  note: null,
  quote: null,
  quotePage: null,
};

export type NotesError = 'QUOTE_PAGE_OUT_OF_RANGE';

const text = (value: string | null | undefined): string | null => {
  const trimmed = value?.trim() ?? '';
  return trimmed === '' ? null : trimmed;
};

/**
 * Notes as typed, tidied: blank text is none, and a quote page needs a quote and a page within
 * the book.
 */
export function cleanNotes(
  input: Partial<Record<keyof SessionNotes, unknown>>,
  totalPages: number,
): { ok: true; notes: SessionNotes } | { ok: false; error: NotesError } {
  const quote = text(typeof input.quote === 'string' ? input.quote : null);
  const page = input.quotePage;
  let quotePage: number | null = null;
  if (quote !== null && page !== null && page !== undefined) {
    if (
      typeof page !== 'number' ||
      !Number.isInteger(page) ||
      page < 0 ||
      page > totalPages
    )
      return { ok: false, error: 'QUOTE_PAGE_OUT_OF_RANGE' };
    quotePage = page;
  }
  return {
    ok: true,
    notes: {
      chapter: text(typeof input.chapter === 'string' ? input.chapter : null),
      feeling: isFeeling(input.feeling) ? input.feeling : null,
      note: text(typeof input.note === 'string' ? input.note : null),
      quote,
      quotePage,
    },
  };
}

export function hasNotes(notes: SessionNotes): boolean {
  return (
    notes.chapter !== null ||
    notes.feeling !== null ||
    notes.note !== null ||
    notes.quote !== null
  );
}

/** One line for a session in the history: the quote, else the thought, else where you stopped. */
export function notesLine(notes: SessionNotes): string | null {
  if (notes.quote !== null) return inQuotes(notes.quote);
  return notes.note ?? notes.chapter;
}

export const FEELING_LABELS: Record<Feeling, string> = {
  gripped: 'Gripped',
  enjoying: 'Enjoying',
  calm: 'Calm',
  slow: 'Slow going',
  lost: 'Lost',
};

/**
 * One saved quote or thought in a book's list. One saved with a session is edited there; a quote
 * kept on its own (1.1) is edited by itself.
 */
export interface SavedLine {
  sessionId?: string;
  quoteId?: string;
  endedAt: number;
  title: string;
  detail: string | null;
}

interface NotedSession {
  id: string;
  endedAt: number;
  notes: SessionNotes;
}

const newestFirst = (lines: (SavedLine | null)[]): SavedLine[] =>
  lines
    .filter((line): line is SavedLine => line !== null)
    .sort((a, b) => b.endedAt - a.endedAt);

const onPage = (page: number | null) => (page === null ? null : `p. ${page}`);

/** A book's quotes, newest first: those saved with its sessions, and those kept on their own. */
export function savedQuotes(
  sessions: NotedSession[],
  own: BookQuote[],
): SavedLine[] {
  return newestFirst([
    ...own.map(q => ({
      quoteId: q.id,
      endedAt: q.createdAt,
      title: inQuotes(q.text),
      detail: onPage(q.page),
    })),
    ...sessions.map(({ id, endedAt, notes }) =>
      notes.quote === null
        ? null
        : {
            sessionId: id,
            endedAt,
            title: inQuotes(notes.quote),
            detail: onPage(notes.quotePage),
          },
    ),
  ]);
}

/**
 * The notes saved with a book's sessions, newest first: the thought, with where you stopped and
 * how it felt under it. Without a thought, the first of those leads.
 */
export function savedThoughts(sessions: NotedSession[]): SavedLine[] {
  return newestFirst(
    sessions.map(({ id, endedAt, notes }) => {
      const [title, ...rest] = [
        notes.note,
        notes.chapter,
        notes.feeling === null ? null : FEELING_LABELS[notes.feeling],
      ].filter((part): part is string => part !== null);
      return title === undefined
        ? null
        : {
            sessionId: id,
            endedAt,
            title,
            detail: rest.join(' · ') || null,
          };
    }),
  );
}

/**
 * The answers of "How was it?" (1.0.0), put into a session's notes just after it is saved. The
 * quote and thought already saved stay.
 */
export function withHowItWent(
  notes: SessionNotes,
  answer: { feeling: Feeling | null; chapter: string },
): SessionNotes {
  const chapter = answer.chapter.trim();
  return {
    ...notes,
    feeling: answer.feeling,
    chapter: chapter === '' ? null : chapter,
  };
}
