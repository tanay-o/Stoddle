// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Your copy of a book you own (1.2, F27). Copies hold pictures, so one is read when its book opens
 * rather than all of them at launch.
 */
import { useEffect } from 'react';
import { create } from 'zustand';

import {
  getCopy,
  photographedBooks,
  setCopySide,
  setCopyStory,
} from '../data/bookCopies';
import { cleanCameFrom } from '../domain/bookCopy';
import type { BookCopy, CopyCondition, CopySide } from '../domain/bookCopy';
import { earnBloom } from './bloom';
import { useLibrary } from './library';
import { services } from './services';
import { useUnlocks } from './unlocks';

const db = () => services().db;

/** Pays once a book for its front, spine and back. Never in the way of the photo just kept. */
async function earnPhotos(bookId: string): Promise<void> {
  try {
    if ((await photographedBooks(await db())).includes(bookId))
      await earnBloom({ kind: 'photos', bookId });
  } catch (error) {
    console.warn('[bloom]', error);
  }
}

/** Puts a cover on a book everywhere. The one it wore stays among its covers unless `keep` is off. */
export async function wearCover(
  bookId: string,
  image: string,
  keep = true,
): Promise<void> {
  const { books, covers, editBook } = useLibrary.getState();
  const book = books.find(b => b.id === bookId);
  const worn = covers[bookId];
  if (!book || worn === image) return;
  if (worn && keep) await useUnlocks.getState().keepWorn(bookId, worn);
  await editBook(
    bookId,
    {
      title: book.title,
      author: book.author,
      totalPages: book.totalPages,
      binding: book.binding,
    },
    image,
  );
}

interface BookCopiesState {
  /** The copies read so far, by book id; null for a book looked up that has none. */
  copies: Record<string, BookCopy | null>;
  load(bookId: string): Promise<void>;
  /**
   * Keeps a photo of one side. A new front goes on the book too when the book wears its copy, and
   * a retaken one replaces the photo before it.
   */
  setSide(bookId: string, side: CopySide, image: string): Promise<void>;
  /** Changes where the copy came from, its condition, or both. */
  setStory(
    bookId: string,
    story: { cameFrom?: string; condition?: CopyCondition | null },
  ): Promise<void>;
}

export const useBookCopies = create<BookCopiesState>()((set, get) => ({
  copies: {},

  async load(bookId) {
    const copy = await getCopy(await db(), bookId);
    set(state => ({ copies: { ...state.copies, [bookId]: copy } }));
  },

  async setSide(bookId, side, image) {
    const database = await db();
    const before = await getCopy(database, bookId);
    await setCopySide(database, bookId, side, image, Date.now());
    // Before the cover goes on: that refreshes the library, whose quiet back-pay would pay it first.
    await earnPhotos(bookId);
    if (side === 'front') {
      const worn = useLibrary.getState().covers[bookId];
      if (!worn || worn === before?.front)
        await wearCover(bookId, image, before?.frontSource !== 'photo');
    }
    await get().load(bookId);
  },

  async setStory(bookId, { cameFrom, condition }) {
    await setCopyStory(
      await db(),
      bookId,
      {
        ...(cameFrom === undefined
          ? {}
          : { cameFrom: cleanCameFrom(cameFrom) }),
        ...(condition === undefined ? {} : { condition }),
      },
      Date.now(),
    );
    await get().load(bookId);
  },
}));

/** A book's copy, read again when it is marked as owned or its cover changes; null until read. */
export function useBookCopy(bookId: string): BookCopy | null {
  const copy = useBookCopies(state => state.copies[bookId] ?? null);
  const owned = useLibrary(
    state => state.books.find(b => b.id === bookId)?.owned ?? false,
  );
  const cover = useLibrary(state => state.covers[bookId]);
  useEffect(() => {
    if (!owned) return;
    useBookCopies
      .getState()
      .load(bookId)
      .catch(error => console.warn('[copy]', error));
  }, [bookId, owned, cover]);
  return owned ? copy : null;
}
