// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The reading timer (0.14.0). Once started it runs until you pause it, save, discard, or set the
 * minutes by hand (1.1): the page put away, the phone locked, another app and this app being
 * closed all count. Only when it began is kept, so nothing has to run for it to count.
 */
import { MAX_SESSION_MINUTES } from './minuteOptions';

const MAX_MS = MAX_SESSION_MINUTES * 60_000;

export interface ReadingTimer {
  /** The library book being read. */
  bookId: string;
  /** When the current run began, or null while paused. */
  runningSince: number | null;
  /** Time from earlier runs, before the last pause. */
  accumulatedMs: number;
}

/** The time read so far, at most the longest session (24 hours). */
export function elapsedMs(
  timer: Pick<ReadingTimer, 'runningSince' | 'accumulatedMs'>,
  now: number,
): number {
  const run =
    timer.runningSince === null ? 0 : Math.max(0, now - timer.runningSince);
  return Math.min(MAX_MS, timer.accumulatedMs + run);
}

/** A timer read back at launch, without what builds up to 1.0.0 kept about being away. */
export function savedTimer(saved: ReadingTimer): ReadingTimer {
  const { bookId, runningSince, accumulatedMs } = saved;
  return { bookId, runningSince, accumulatedMs };
}
