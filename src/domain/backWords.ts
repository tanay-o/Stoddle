// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * What is printed on the back of a 3D book the reader hasn't photographed (2026-12-30): its genre,
 * its description, its publisher and its barcode. Only what is known: no price and no praise.
 */
import type { BookDetails } from './bookLookup';
import { bookGenres, pickedFor } from './bookGenres';
import { readableSubjects } from './bookLookup';
import { toIsbn13 } from './isbn';

/** Each is empty when it isn't known. */
export interface BackWords {
  genre: string;
  about: string;
  publisher: string;
  isbn: string;
}
export const NO_WORDS: BackWords = {
  genre: '',
  about: '',
  publisher: '',
  isbn: '',
};

export function backWords(
  book: { isbn: string | null; olWork?: string | null },
  details: BookDetails | undefined,
): BackWords {
  return {
    genre:
      bookGenres({
        subjects: readableSubjects(details?.subjects),
        published: details?.published,
        known: pickedFor(book.olWork),
      })[0] ?? '',
    about: (details?.description ?? '').replace(/\s+/g, ' ').trim(),
    publisher: details?.edition?.publisher ?? details?.publisher ?? '',
    isbn: (book.isbn && toIsbn13(book.isbn)) || '',
  };
}

/** The text's sentences, in any script it may be in. A single initial or title ends none. */
export function sentencesOf(text: string): string[] {
  const parts = text.split(/(?<=[.!?।。！？…]["”’')]*)\s+/u).filter(Boolean);
  const out: string[] = [];
  for (const part of parts) {
    const last = out[out.length - 1];
    if (last && /(^|[\s(“"])(\p{L}|Mr|Mrs|Ms|Dr|St|Jr|vs|No)\.$/u.test(last))
      out[out.length - 1] = `${last} ${part}`;
    else out.push(part);
  }
  return out;
}

/**
 * As much of the text as `fits`, ending at the end of a sentence. When not even the first one does,
 * as many of its words as fit, with an ellipsis.
 */
export function cutToFit(
  text: string,
  fits: (part: string) => boolean,
): string {
  if (text === '' || fits(text)) return text;
  const most = (parts: string[], end: string): string => {
    let from = 0;
    let to = parts.length;
    // The most that fits: longer never fits where shorter doesn't.
    while (from < to) {
      const middle = Math.ceil((from + to) / 2);
      if (fits(parts.slice(0, middle).join(' ') + end)) from = middle;
      else to = middle - 1;
    }
    return from === 0 ? '' : parts.slice(0, from).join(' ') + end;
  };
  return most(sentencesOf(text), '') || most(text.split(' '), '…');
}

/** "ISBN 978-0441104024", over the bars. */
export const isbnLine = (isbn: string): string =>
  `ISBN ${isbn.slice(0, 3)}-${isbn.slice(3)}`;
