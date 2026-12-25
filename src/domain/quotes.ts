// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Quotes kept from a book on their own (1.1), such as from a scanned page: the text and its page.
 * A quote logged with a session stays with the session (`sessionNotes.ts`). Kept on this phone.
 */
import { SHARED_TEXT_MAX } from './contributions';

export interface BookQuote {
  id: string;
  bookId: string;
  text: string;
  page: number | null;
  /** Epoch ms. */
  createdAt: number;
  /** Still being typed (1.2): it is in no list but Drafts, and is never lent or shared. */
  draft?: true;
}

export type QuoteInput = Pick<BookQuote, 'text' | 'page'>;

export type QuoteError =
  | 'QUOTE_REQUIRED'
  | 'QUOTE_TOO_LONG'
  | 'PAGE_OUT_OF_RANGE';

/** The most a circle takes (`SHARED_TEXT_MAX`), so any quote kept can be shared. */
export const MAX_QUOTE = SHARED_TEXT_MAX;

/** A quote, tidied: it needs text, and a page within the book where the page count is known. */
export function cleanQuote(
  input: QuoteInput,
  totalPages: number,
): { ok: true; quote: QuoteInput } | { ok: false; error: QuoteError } {
  const text = input.text.trim();
  if (text === '') return { ok: false, error: 'QUOTE_REQUIRED' };
  if (text.length > MAX_QUOTE) return { ok: false, error: 'QUOTE_TOO_LONG' };
  const { page } = input;
  if (
    page !== null &&
    (!Number.isInteger(page) ||
      page < 1 ||
      (totalPages > 0 && page > totalPages))
  )
    return { ok: false, error: 'PAGE_OUT_OF_RANGE' };
  return { ok: true, quote: { text, page } };
}

/** Newest first. */
export function sortQuotes(quotes: BookQuote[]): BookQuote[] {
  return [...quotes].sort((a, b) => b.createdAt - a.createdAt);
}

/** A quote in quotation marks, unless it was written with its own, as talk in a book is. */
export function inQuotes(text: string): string {
  return /^["“].*["”]$/s.test(text) ? text : `“${text}”`;
}
