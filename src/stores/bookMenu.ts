// SPDX-License-Identifier: AGPL-3.0-or-later
/** The book whose Edit menu is open over whatever page its cover was held on (1.2), or null. */
import { create } from 'zustand';

interface BookMenuState {
  bookId: string | null;
  show(bookId: string): void;
  close(): void;
}

export const useBookMenu = create<BookMenuState>()(set => ({
  bookId: null,
  show: bookId => set({ bookId }),
  close: () => set({ bookId: null }),
}));
