// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Quotes and words picked as pages of your copy (1.2, F24). A pick only points at what it shows, so
 * taking one out of the book, or deleting its page, never deletes the quote or the word.
 */
import type { BookQuote } from './quotes';
import type { SessionNotes } from './sessionNotes';
import type { BookWord } from './words';

/** `session`: a quote saved with a reading session. */
export const PICK_KINDS = ['quote', 'session', 'word'] as const;
export type PickKind = (typeof PICK_KINDS)[number];

export interface BookPick {
  bookId: string;
  kind: PickKind;
  /** The id of the quote, the session or the word. */
  ref: string;
  createdAt: number;
}

/** A quote or a word that can go in the book. */
export interface Pickable {
  kind: PickKind;
  ref: string;
  /** The quote, or the word. */
  text: string;
  meaning: string | null;
  page: number | null;
}

export const pickKey = ({ kind, ref }: Pick<BookPick, 'kind' | 'ref'>) =>
  `${kind} ${ref}`;

const byPage = (list: Pickable[]) =>
  list.sort((a, b) => (a.page ?? Infinity) - (b.page ?? Infinity) || 0);

/** A book's quotes, those kept on their own and those saved with its sessions, by page. */
export function pickableQuotes(
  sessions: readonly { id: string; notes: SessionNotes }[],
  quotes: readonly BookQuote[],
): Pickable[] {
  return byPage([
    ...quotes.map(
      ({ id, text, page }): Pickable => ({
        kind: 'quote',
        ref: id,
        text,
        meaning: null,
        page,
      }),
    ),
    ...sessions.flatMap(({ id, notes }): Pickable[] =>
      notes.quote === null
        ? []
        : [
            {
              kind: 'session',
              ref: id,
              text: notes.quote,
              meaning: null,
              page: notes.quotePage,
            },
          ],
    ),
  ]);
}

/** A book's words, by page. */
export const pickableWords = (words: readonly BookWord[]): Pickable[] =>
  byPage(
    words.map(({ id, word, meaning, page }) => ({
      kind: 'word',
      ref: id,
      text: word,
      meaning,
      page,
    })),
  );

/** Those that are picked, for the book. */
export function pickedOf(
  all: readonly Pickable[],
  picks: readonly BookPick[],
): Pickable[] {
  const keys = new Set(picks.map(pickKey));
  return all.filter(one => keys.has(pickKey(one)));
}

/** "2 quotes and 1 word are pages in the book"; null when none are. */
export function picksLine(picked: readonly Pickable[]): string | null {
  const words = picked.filter(p => p.kind === 'word').length;
  const quotes = picked.length - words;
  if (picked.length === 0) return null;
  const parts = [
    quotes > 0 ? `${quotes} ${quotes === 1 ? 'quote' : 'quotes'}` : '',
    words > 0 ? `${words} ${words === 1 ? 'word' : 'words'}` : '',
  ].filter(Boolean);
  return `${parts.join(' and ')} ${
    picked.length === 1 ? 'is a page' : 'are pages'
  } in the book`;
}
