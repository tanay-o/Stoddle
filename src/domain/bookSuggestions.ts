// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Members suggest a book (F18, 2026-12-30). A member writes it in their own document, under the id
 * the circle's book will have: an admin adds it by writing the book under that id, so two admins
 * adding it apart add it once. Declining writes the id in the circle's document, which only admins
 * write. An added book beats a decline.
 */
import { BOOKS_COLLECTION, isBookMeta, sameShelfBook } from './circleBooks';
import { asJson, asNumber, collection, isObject, unwrap } from './docJson';
import { PROFILE_COLLECTION } from './docs';
import { readSize } from './editionFacts';
import type { PrintedSize } from './editionFacts';
import { toIsbn13 } from './isbn';
import { DEFAULT_WORDS_PER_PAGE } from './library';
import type { BookMeta } from './types';
import { validateCircleBook } from './validate';
import type { CircleBookError, CircleBookInput } from './validate';

/** In the suggester's document: `{ book, at }` by id, with the book's printed `size` where known. */
export const SUGGESTED_COLLECTION = 'suggested';
/** In the circle's document, written by admins: when each id was declined. */
export const DECLINED_COLLECTION = 'declined';

/** How many of one member's suggestions wait at a time, which keeps their document small. */
export const MAX_WAITING = 3;
/** The longest title or author that travels. */
export const SUGGESTED_TEXT_MAX = 200;

export interface BookSuggestion {
  id: string;
  /** Who suggested it. */
  by: string;
  /** Their name as their own document has it, or ''. */
  name: string;
  book: BookMeta;
  /** How large the printed book is, where the suggester's phone knew it (2026-12-31). */
  size?: PrintedSize;
  at: number;
  state: 'waiting' | 'declined';
}

const ULID = /^[0-9A-HJKMNP-TV-Z]{26}$/;

/** The book as it is sent. */
export function clearedBook(input: CircleBookInput): BookMeta {
  const isbn = input.isbn ? toIsbn13(input.isbn) : null;
  const short = (text: string) =>
    text.trim().slice(0, SUGGESTED_TEXT_MAX).trim();
  return {
    title: short(input.title),
    author: short(input.author),
    ...(isbn ? { isbn } : {}),
    totalPages: input.totalPages,
    wordsPerPage: DEFAULT_WORDS_PER_PAGE,
    startDate: input.startDate,
    targetFinish: input.targetFinish,
  };
}

function bookIn(value: unknown): BookMeta | null {
  if (!isBookMeta(value)) return null;
  if (
    value.title.length > SUGGESTED_TEXT_MAX ||
    value.author.length > SUGGESTED_TEXT_MAX ||
    (value.isbn !== undefined && typeof value.isbn !== 'string')
  )
    return null;
  return validateCircleBook(value).length === 0 ? clearedBook(value) : null;
}

/**
 * Every suggestion that isn't in the circle yet, oldest first, from the documents of its members.
 * What can't be read is left out, and so is anything past a member's first three waiting.
 */
export function suggestionsFromDocs(
  room: unknown,
  members: readonly { address: string; doc: unknown }[],
): BookSuggestion[] {
  const added = collection(room, BOOKS_COLLECTION);
  const declined = collection(room, DECLINED_COLLECTION);
  const found = new Map<string, BookSuggestion>();
  for (const { address, doc } of members) {
    const held = collection(doc, SUGGESTED_COLLECTION);
    if (!isObject(held)) continue;
    const profile = collection(doc, PROFILE_COLLECTION);
    const name = isObject(profile) ? unwrap(profile.name) : null;
    const mine: BookSuggestion[] = [];
    for (const [id, raw] of Object.entries(held)) {
      if (!ULID.test(id) || (isObject(added) && id in added)) continue;
      const value = asJson(raw);
      const book = isObject(value) ? bookIn(value.book) : null;
      const at = isObject(value) ? asNumber(value.at) : null;
      if (!book || at === null) continue;
      const size = isObject(value) ? readSize(value.size) : null;
      mine.push({
        id,
        by: address,
        name: typeof name === 'string' ? name : '',
        book,
        ...(size ? { size } : {}),
        at,
        state: isObject(declined) && id in declined ? 'declined' : 'waiting',
      });
    }
    let waiting = 0;
    for (const one of mine.sort(inOrder))
      if (one.state === 'declined' || ++waiting <= MAX_WAITING)
        if (!found.has(one.id)) found.set(one.id, one);
  }
  return [...found.values()].sort(inOrder);
}

const inOrder = (a: BookSuggestion, b: BookSuggestion) =>
  a.at - b.at || (a.id < b.id ? -1 : 1);

export type SuggestProblem = 'ALREADY_HERE' | 'ALREADY_SUGGESTED' | 'TOO_MANY';
export type SuggestError = CircleBookError | SuggestProblem;

const asCopy = (id: string, book: BookMeta) => ({
  ...book,
  id,
  isbn: book.isbn ?? null,
});

/** Why this book can't be suggested by `me` now, or null. */
export function suggestionProblem(
  book: BookMeta,
  me: string,
  books: readonly { id: string; book: BookMeta }[],
  suggestions: readonly BookSuggestion[],
): SuggestProblem | null {
  const same = (one: { id: string; book: BookMeta }) =>
    sameShelfBook(asCopy(one.id, one.book), asCopy('', book));
  const waiting = suggestions.filter(s => s.state === 'waiting');
  if (books.some(same)) return 'ALREADY_HERE';
  if (waiting.some(same)) return 'ALREADY_SUGGESTED';
  return waiting.filter(s => s.by === me).length >= MAX_WAITING
    ? 'TOO_MANY'
    : null;
}
