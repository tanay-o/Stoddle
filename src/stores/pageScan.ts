// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The page scanner (1.1, F12): which book it is open for, if any. It opens over whatever asked,
 * Log reading included, which isn't a navigation screen. Open it with `usePageScanner`, which asks
 * first when the book isn't marked as owned.
 */
import { create } from 'zustand';

import type { OwnPage } from '../domain/bookPages';

export interface PageScanRequest {
  bookId: string;
  /** `page`: a page's number, quotes and words. `total`: the last page, for the page count. */
  what: 'page' | 'total';
  /** The page the dial waits on until a number is read; 0 when there is none. */
  page: number;
  /** Opened from Log reading, whose disc rolls away for it. */
  overLog?: boolean;
  /**
   * Opened from inside your copy (1.2, F24): the scanner closes once the page is added, and says
   * which it is.
   */
  toCopy?: (page: OwnPage) => void;
  /** Done, or Use 435: the number on the dial. Not called when there is none. */
  onNumber?: (value: number) => void;
  /** Type it in: the scanner has closed. */
  onType?: () => void;
}

interface PageScanState {
  open: PageScanRequest | null;
  show(request: PageScanRequest): void;
  close(): void;
}

export const usePageScan = create<PageScanState>()(set => ({
  open: null,
  show: open => set({ open }),
  close: () => set({ open: null }),
}));
