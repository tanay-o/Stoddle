// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The Log reading page (0.13.0): which book it is open for, if any. It opens in place over
 * whatever screen asked, from every place you can log reading, through `openLogFor`. Since 0.14.0
 * a page with something in it waits out of view (minimized) while you use the rest of the app.
 */
import { create } from 'zustand';

import type { Rect } from '../domain/coverFlight';
import type { FinishedAnswer, LogDraft } from '../domain/logDraft';
import type { LibrarySession } from './library';

export type LogPageMode =
  /** `finished`: what you said about a book on Finished, asked before the page opens (1.1). */
  | { mode: 'new'; finished?: FinishedAnswer }
  /** Minutes the timer just gave. */
  | { mode: 'timer'; minutes: number }
  | { mode: 'edit'; session: LibrarySession };

export interface LogPageRequest {
  bookId: string;
  as: LogPageMode;
  /** The cover the reader started from, in the window, for the cover to zoom out of. */
  from: Rect | null;
  /** Changes on every open, so opening the same book again starts fresh. */
  at: number;
  /** What a page left open held before the app was closed (1.0.0). */
  draft?: LogDraft;
}

interface LogPageState {
  open: LogPageRequest | null;
  /** The page is out of view, keeping what was typed. */
  minimized: boolean;
  minimize(): void;
  restore(): void;
  /** Set by the open page: whether it holds typing or its book's timer. */
  holds: (() => boolean) | null;
  setHolds(holds: (() => boolean) | null): void;
  show(request: Omit<LogPageRequest, 'at'>): void;
  close(): void;
  /**
   * Set by the open page: leaving it for a tab puts it away (minimized when it holds anything),
   * then runs `proceed`. Null while no page is open.
   */
  leave: ((proceed: () => void) => void) | null;
  setLeave(leave: ((proceed: () => void) => void) | null): void;
  /** The page's disc is up in place of the nav dial (1.0.0). */
  discShown: boolean;
  setDiscShown(shown: boolean): void;
}

export const useLogPage = create<LogPageState>()(set => ({
  open: null,
  minimized: false,
  minimize: () => set({ minimized: true }),
  restore: () => set({ minimized: false }),
  holds: null,
  setHolds: holds => set({ holds }),
  show: request =>
    set({ open: { ...request, at: Date.now() }, minimized: false }),
  close: () => set({ open: null, minimized: false }),
  leave: null,
  setLeave: leave => set({ leave }),
  discShown: false,
  setDiscShown: discShown => set({ discShown }),
}));
