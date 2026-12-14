// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Your three favourite books (0.11.0, edited in Me's Favourites box): the profile's `favourites`,
 * a title and author each, so the same three show in onboarding, What others see and Me. A
 * favourite finds its library book by title and author, ignoring case, accents and punctuation.
 */
import { matchesBook } from './bookLookup';
import { FAVOURITES_MAX } from './profiles';
import type { FavouriteBook } from './profiles';

interface Titled {
  title: string;
  author: string;
}

export function favouriteFromBook(book: Titled): FavouriteBook {
  return { title: book.title, author: book.author };
}

/** Each favourite with its library book, or null when it isn't in the library. */
export function matchFavourites<B extends Titled>(
  favourites: FavouriteBook[],
  books: B[],
): { favourite: FavouriteBook; book: B | null }[] {
  return favourites.map(favourite => ({
    favourite,
    book:
      books.find(b => matchesBook(b, favourite.title, favourite.author)) ??
      null,
  }));
}

/** Adds the book at the end, or takes it off if it is one already; never more than three. */
export function toggleFavourite(
  favourites: FavouriteBook[],
  book: Titled,
): FavouriteBook[] {
  const has = favourites.some(f => matchesBook(book, f.title, f.author));
  if (has) return favourites.filter(f => !matchesBook(book, f.title, f.author));
  if (favourites.length >= FAVOURITES_MAX) return favourites;
  return [...favourites, favouriteFromBook(book)];
}
