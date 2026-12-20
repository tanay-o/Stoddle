// SPDX-License-Identifier: AGPL-3.0-or-later
/** An import's time left, for the Importing page and Shelf's line (1.1). */
import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import {
  steadyTimeLeft,
  timeLeftMs,
  timeLeftText,
} from '../../domain/timeLeft';
import { useImporting } from '../../stores/importing';
import type { Importing } from '../../stores/importing';
import { useSyncHealth } from '../../stores/syncHealth';

/** Nothing new for this long: the reader may open the app anyway. */
export const STALLED_AFTER_MS = 20_000;

/** Whether the covers are held up: the phone is offline, or nothing has come for a while. */
export function useHeldUp(now: Importing, time: number) {
  const offline = useSyncHealth(state => state.connection === 'offline');
  return { offline, stuck: offline || time - now.movedAt > STALLED_AFTER_MS };
}

/** Time off screen is neither a hold-up nor the usual pace. */
export function useResume(): void {
  useEffect(() => {
    let away = false;
    const sub = AppState.addEventListener('change', state => {
      if (state === 'background') away = true;
      else if (state === 'active' && away) {
        away = false;
        useImporting.getState().resume();
      }
    });
    return () => sub.remove();
  }, []);
}

/** "1 more cover", "78 more covers". */
export const moreCovers = (count: number) =>
  `${count} more ${count === 1 ? 'cover' : 'covers'}`;

/** Shelf's line while the rest of an import's covers come, or null. */
export function moreCoversLine(
  restLeft: number,
  ms: number | null,
  stuck = false,
): string | null {
  if (restLeft === 0) return null;
  if (stuck) return `${moreCovers(restLeft)} still to come`;
  const line = `Getting ${moreCovers(restLeft)}`;
  return ms === null ? line : `${line}, about ${timeLeftText(ms)} left`;
}

/** The time, every second while `on`. */
export function useClock(on: boolean): number {
  const [time, setTime] = useState(() => Date.now());
  useEffect(() => {
    if (!on) return;
    const timer = setInterval(() => setTime(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [on]);
  return time;
}

/** The time left for `left` more covers, steadied, or null while it can't be told. */
export function useTimeLeft(
  now: Importing | null,
  left: number,
  time: number,
): number | null {
  const shown = useRef<number | null>(null);
  const ms = now
    ? timeLeftMs(now.finishes, left, Math.max(time, now.movedAt))
    : null;
  shown.current = ms === null ? null : steadyTimeLeft(shown.current, ms);
  return shown.current;
}
