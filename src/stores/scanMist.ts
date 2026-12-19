// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The book scanner's hold on the mist behind the dial (1.1): its colour, and how high it rises. Set
 * while the scanner shows, null everywhere else, when the mist tells of nearby sync as usual.
 */
import { create } from 'zustand';

import type { MistTone } from '../domain/syncHealth';

export interface ScanMist {
  tone: MistTone;
  /** Where the mist's top goes, in points from the window's top; null for its usual height. */
  top: number | null;
}

interface ScanMistState {
  mist: ScanMist | null;
  show(mist: ScanMist): void;
  clear(): void;
}

export const useScanMist = create<ScanMistState>()(set => ({
  mist: null,
  show: mist => set({ mist }),
  clear: () => set({ mist: null }),
}));
