// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Search (F25, 1.2): which of your own books match what you typed, which results you already have,
 * and when the results end. Pure; the requests live in `data/bookLookup.ts`.
 */
import { SEARCH_PAGE_SIZE } from './bookLookup';
import type { SearchHit } from './bookLookup';
import { copyOnShelf } from './circleBooks';
import type { ShelfCopy } from './circleBooks';
import { normalise } from './importCsv';
import { toIsbn13 } from './isbn';

/** At most this many pages of results, 100 books: past that, a more exact title finds it sooner. */
export const MAX_SEARCH_PAGES = 20;

/**
 * How many pages come as the list nears its end, 20 books: then it waits for a tap on Show more,
 * which brings as many again (user's decision 2026-12-26).
 */
export const PAGES_A_TAP = 4;

/** How many of your own books show before Show all. */
export const SHELF_MATCHES = 5;

/**
 * Your books that match: every word typed is somewhere in the title or the author, in any script,
 * or the ISBN is theirs. Titles that start with what was typed come first.
 */
export function shelfMatches<
  B extends { title: string; author: string; isbn: string | null },
>(books: readonly B[], query: string): B[] {
  const isbn = toIsbn13(query);
  if (isbn) return books.filter(b => b.isbn && toIsbn13(b.isbn) === isbn);
  const typed = normalise(query);
  if (typed === '') return [];
  const words = typed.split(' ');
  const starts: B[] = [];
  const others: B[] = [];
  for (const book of books) {
    const title = normalise(book.title);
    const text = `${title} ${normalise(book.author)}`;
    if (!words.every(word => text.includes(word))) continue;
    (title.startsWith(typed) ? starts : others).push(book);
  }
  return [...starts, ...others];
}

/**
 * Your copy of a result, or null: by its Open Library ID, else by its title and author, whatever
 * the page count (Open Library gives the middle one of every edition's).
 */
export function ownCopy<B extends ShelfCopy & { olWork?: string | null }>(
  books: B[],
  hit: SearchHit,
): B | null {
  const byWork =
    hit.workId && books.find(b => !b.borrowed && b.olWork === hit.workId);
  if (byWork) return byWork;
  const { title, author, isbn, totalPages } = hit;
  return (
    copyOnShelf(books, {
      title,
      author,
      totalPages: totalPages ?? 0,
      ...(isbn ? { isbn } : {}),
    })?.book ?? null
  );
}

/** What tells one result from another. */
export function hitKey(hit: SearchHit): string {
  return hit.workId ?? `${normalise(hit.title)}|${normalise(hit.author)}`;
}

/** The results with a new page's under them, each book once. */
export function addHits(
  hits: readonly SearchHit[],
  more: readonly SearchHit[],
): SearchHit[] {
  const seen = new Set(hits.map(hitKey));
  const out = [...hits];
  for (const hit of more) {
    const key = hitKey(hit);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(hit);
  }
  return out;
}

/** Whether `page` (from 1), which gave `count` books, is the last of `total` to ask for. */
export function isLastPage(
  page: number,
  count: number,
  total: number,
): boolean {
  return (
    count === 0 || page >= MAX_SEARCH_PAGES || page * SEARCH_PAGE_SIZE >= total
  );
}
