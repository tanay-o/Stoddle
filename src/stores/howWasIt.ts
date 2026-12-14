// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * "How was it?" (1.0.0): asked once a new session is saved from Log reading. The page has closed
 * by then, so the question waits here for `HowWasItCard`. A cover unlock the save earned opens
 * after it, so the card isn't buried under it.
 */
import { create } from 'zustand';

import type { SessionNotes } from '../domain/sessionNotes';
import type { Session } from '../domain/types';

export interface HowWasItRequest {
  bookId: string;
  /** The session just saved. */
  session: Session;
  /** Its notes as saved: the answers are added to them. */
  notes: SessionNotes;
  /** The save earned a cover unlock, which opens once the card closes. */
  unlock: boolean;
}

interface HowWasItState {
  request: HowWasItRequest | null;
  ask(request: HowWasItRequest): void;
  /** The card closed, answered or skipped. */
  done(): void;
}

export const useHowWasIt = create<HowWasItState>()(set => ({
  request: null,
  ask: request => set({ request }),
  done: () => set({ request: null }),
}));
