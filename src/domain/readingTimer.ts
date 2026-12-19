// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The reading timer (0.14.0). It runs while you are on the Log reading page, and leaving the page
 * pauses it until you are back. A phone that locks on the page leaves it running (1.1): nothing
 * asks the phone whether it locked, so a lock can't be missed and its time lost. Only when the run
 * began is kept, so nothing has to run for it to count.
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
  /** Paused because you left the Log reading page: it resumes when you are back. */
  pausedBy?: 'away';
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

/** You left the Log reading page for another screen of the app. */
export function hideTimer(timer: ReadingTimer, now: number): ReadingTimer {
  if (timer.runningSince === null) return timer;
  return {
    bookId: timer.bookId,
    runningSince: null,
    accumulatedMs: elapsedMs(timer, now),
    pausedBy: 'away',
  };
}

/** You are back on the page. A pause you made stays. */
export function showTimer(timer: ReadingTimer, now: number): ReadingTimer {
  if (timer.pausedBy !== 'away') return timer;
  return {
    bookId: timer.bookId,
    runningSince: now,
    accumulatedMs: timer.accumulatedMs,
  };
}

/**
 * A saved timer at launch. One still running was on the page when the phone closed the app, such
 * as while locked: the time until now counts, then it waits for the page to open.
 */
export function restoreTimer(timer: ReadingTimer, now: number): ReadingTimer {
  return hideTimer(timer, now);
}
