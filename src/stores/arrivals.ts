// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * What a friend sends, as it arrives while Stoddle is open (1.2, user's request 2026-12-27): a book
 * offered or given back, a page, a message. `count` goes up once for each, and `App.tsx` plays the
 * haptic. Things arriving close together, such as a backlog when two phones meet, count once.
 * Callers tell only of what is new and saved, so repeats and blocked people never get here.
 */
import { AppState } from 'react-native';
import { create } from 'zustand';

/** Nothing for this long, and the next arrival is felt again. */
export const ARRIVAL_QUIET_MS = 4000;

let last = -Infinity;

export const useArrivals = create<{ count: number }>()(() => ({ count: 0 }));

export function noteArrival(now = Date.now()): void {
  const alone = now - last >= ARRIVAL_QUIET_MS;
  last = now;
  if (alone && AppState.currentState === 'active')
    useArrivals.setState(state => ({ count: state.count + 1 }));
}

/** For tests: as if nothing had arrived yet. */
export function resetArrivals(): void {
  last = -Infinity;
  useArrivals.setState({ count: 0 });
}
