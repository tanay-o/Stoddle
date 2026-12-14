// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The moments worth celebrating, as they happen. Stores call `celebrate`; the app's root plays
 * the haptic and, for milestones, the confetti, as Settings allows.
 */
import { create } from 'zustand';

import type { CelebrationKind } from '../domain/celebrations';

interface CelebrateState {
  kind: CelebrationKind | null;
  /** Goes up by one on each celebration, so the same kind twice still plays twice. */
  count: number;
}

export const useCelebrate = create<CelebrateState>()(() => ({
  kind: null,
  count: 0,
}));

export function celebrate(kind: CelebrationKind): void {
  useCelebrate.setState(state => ({ kind, count: state.count + 1 }));
}
