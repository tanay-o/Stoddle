// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Sharper fronts for the 3D book (2026-12-30): Open Library's large picture of the cover it wears,
 * fetched once when the book is opened, as covers are. Asked by the cover's own id, or by the
 * book's ISBN; one that turns out to be another picture is not used.
 */
import { create } from 'zustand';

import { bookLookup } from '../data/bookLookup';
import {
  coverIdOfImage,
  getSharpFront,
  markOf,
  putSharpFront,
} from '../data/sharpFronts';
import type { SharpFront } from '../data/sharpFronts';
import { coversAllowed } from '../domain/look';
import { useAppearance } from './appearance';
import { useLibrary } from './library';
import { services } from './services';

const db = () => services().db;

interface SharpFrontsState {
  /** Those read so far, by book; null for a book with none. */
  fronts: Record<string, SharpFront | null>;
  load(bookId: string): Promise<void>;
  /**
   * Fetches the large picture of `front`, unless it is here or was looked for already. `same` tells
   * whether two pictures show one cover.
   */
  fetch(
    bookId: string,
    front: string,
    same: (a: string, b: string) => boolean,
  ): Promise<void>;
}

/** Books being fetched, and those that failed this launch: tried again at the next. */
const tried = new Set<string>();

export const useSharpFronts = create<SharpFrontsState>()((set, get) => ({
  fronts: {},

  async load(bookId) {
    const front = await getSharpFront(await db(), bookId);
    set(state => ({ fronts: { ...state.fronts, [bookId]: front } }));
  },

  async fetch(bookId, front, same) {
    const worn = markOf(front);
    const key = `${bookId}/${worn}`;
    if (tried.has(key)) return;
    if (!coversAllowed(useAppearance.getState().internet)) return;
    await get().load(bookId);
    if (get().fronts[bookId]?.worn === worn || tried.has(key)) return;
    tried.add(key);
    const lookup = bookLookup();
    if (!(await lookup.online().catch(() => false))) {
      tried.delete(key);
      return;
    }
    const database = await db();
    const book = useLibrary.getState().books.find(b => b.id === bookId);
    const coverId = await coverIdOfImage(database, bookId, front);
    const ask =
      coverId !== null ? { coverId } : book?.isbn ? { isbn: book.isbn } : null;
    if (!ask) return;
    const large = await lookup.largeCover(ask);
    // The book may have gone meanwhile.
    if (!useLibrary.getState().books.some(b => b.id === bookId)) return;
    const image =
      large !== null && large.length > front.length && same(large, front)
        ? large
        : null;
    await putSharpFront(database, bookId, { worn, image });
    await get().load(bookId);
  },
}));

/** The sharper picture of `front`, else `front` itself. */
export function sharpOf(
  kept: SharpFront | null | undefined,
  front: string,
): string {
  return kept?.image && kept.worn === markOf(front) ? kept.image : front;
}

/** Tests start with nothing tried. */
export function resetSharpFronts(): void {
  tried.clear();
  useSharpFronts.setState({ fronts: {} });
}
