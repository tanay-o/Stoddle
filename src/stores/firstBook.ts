// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The book in the reader's hand, added in setup (1.2): onto Reading now, or their own copy when it is
 * on the shelf already, which gains only what it lacked and keeps its place unless it was waiting to
 * be read.
 */
import { copyOnShelf } from '../domain/circleBooks';
import type { LibraryBook } from '../domain/library';
import { keepFoundCover, pagesNeeded, useLibrary } from './library';
import { adoptScan } from './loans';

export interface HeldBook {
  title: string;
  author: string;
  totalPages: number;
  isbn?: string;
  cover?: string;
  /** Filled in by a lookup the reader agreed to: its details come with it. */
  lookedUp?: boolean;
}

/** Their own copy of it, if they have one; `ask` when it may be another edition. */
export const ownCopy = (held: HeldBook) =>
  copyOnShelf(useLibrary.getState().books, held);

/** Null when it can't be added as it is. */
export async function shelveNew(held: HeldBook): Promise<string | null> {
  const { lookedUp, ...input } = held;
  const result = await useLibrary.getState().addBook(input);
  if (!result.ok) return null;
  if (lookedUp)
    useLibrary
      .getState()
      .fetchDetails(result.id)
      .catch(error => console.warn('[lookup]', error));
  return result.id;
}

export async function shelveOwn(
  mine: LibraryBook,
  held: HeldBook,
): Promise<string> {
  const library = useLibrary.getState();
  if (mine.totalPages === 0 && held.totalPages >= pagesNeeded(mine.id))
    await library.setPages(mine.id, held.totalPages);
  if (held.isbn && !mine.isbn) await adoptScan(mine.id, held.isbn);
  if (held.cover) await keepFoundCover(mine.id, held.cover);
  if (mine.status === 'want' || mine.status === 'next')
    await library.move(mine.id, 'reading');
  return mine.id;
}
