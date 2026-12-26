// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Photographing a book (1.2, F27): what its page is open for, if anything. Like the page scanner it
 * opens over whatever asked. Open it with `features/scan/openBookPhoto`.
 */
import { create } from 'zustand';

import type { CopySide } from '../domain/bookCopy';

export interface BookPhotoRequest {
  /** The sides to photograph, one after the other. */
  take: readonly CopySide[];
  /** All of a copy's sides, with tabs and a last look together; else one cover. */
  copy: boolean;
  /** Skip shows on the front too, not only on the spine and back. */
  skipFront?: boolean;
  /** One of its pages rather than its cover. */
  page?: boolean;
  /** The sides there are already, straight, as `data:` URIs. */
  have: Partial<Record<CopySide, string>>;
  /** The book's page count, for the width of the spine's frame. */
  pages: number;
  /** A photo already chosen from the library: it opens on its corners. */
  chosen?: string;
  /** A side is done: straightened, as a `data:` URI. */
  onPhoto: (side: CopySide, image: string) => Promise<void>;
  /** The page has closed, whatever was kept. */
  onClose: () => void;
}

interface BookPhotoState {
  open: BookPhotoRequest | null;
  show(request: BookPhotoRequest): void;
  close(): void;
}

export const useBookPhoto = create<BookPhotoState>()((set, get) => ({
  open: null,
  show(request) {
    const before = get().open;
    set({ open: request });
    before?.onClose();
  },
  close() {
    const before = get().open;
    set({ open: null });
    before?.onClose();
  },
}));
