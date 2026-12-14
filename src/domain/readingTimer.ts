// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Which time the reading timer counts (0.14.0). It counts while the Log reading screen shows,
 * while the phone is locked from that screen, and while you're in an app opened from it (the
 * dictionary or a web search). Other screens of this app and apps you switch to don't count.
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
  /** Paused because the Log screen went away: it resumes when the screen is back. */
  pausedBy?: 'away';
  /** When the app went to the background with the timer running. */
  awaySince?: number;
  /** It went because the Log screen opened another app. */
  awayLaunched?: boolean;
  /** The last moment it was known to be running on screen. */
  seenAt?: number;
}

export function elapsedMs(
  timer: Pick<ReadingTimer, 'runningSince' | 'accumulatedMs'>,
  now: number,
): number {
  return (
    timer.accumulatedMs +
    (timer.runningSince === null ? 0 : Math.max(0, now - timer.runningSince))
  );
}

/** The timer paused at `at` for being away, without what it knew about being away. */
function stoppedAt(timer: ReadingTimer, at: number): ReadingTimer {
  return {
    bookId: timer.bookId,
    runningSince: null,
    accumulatedMs: Math.min(MAX_MS, elapsedMs(timer, at)),
    pausedBy: 'away',
  };
}

/** The Log screen went out of view inside the app. */
export function hideTimer(timer: ReadingTimer, now: number): ReadingTimer {
  return timer.runningSince === null ? timer : stoppedAt(timer, now);
}

/** The Log screen is back. A pause you made stays. */
export function showTimer(timer: ReadingTimer, now: number): ReadingTimer {
  if (timer.pausedBy !== 'away') return timer;
  return {
    bookId: timer.bookId,
    runningSince: now,
    accumulatedMs: timer.accumulatedMs,
    seenAt: now,
  };
}

/** The app went to the background; whether that time counts is decided on return. */
export function leaveApp(
  timer: ReadingTimer,
  now: number,
  launched: boolean,
): ReadingTimer {
  if (timer.runningSince === null || timer.awaySince !== undefined)
    return timer;
  return { ...timer, awaySince: now, awayLaunched: launched };
}

export function returnToApp(
  timer: ReadingTimer,
  now: number,
  locked: boolean,
): ReadingTimer {
  const since = timer.awaySince;
  if (since === undefined || timer.runningSince === null) return timer;
  const counts = locked || timer.awayLaunched === true;
  const total = Math.min(MAX_MS, elapsedMs(timer, counts ? now : since));
  return {
    bookId: timer.bookId,
    runningSince: now,
    accumulatedMs: total,
    seenAt: now,
  };
}

/** A saved timer at launch: the app was closed while it ran, or while paused. */
export function restoreAfterKill(
  timer: ReadingTimer,
  now: number,
  locked: boolean,
): ReadingTimer {
  if (timer.runningSince === null) return timer;
  if (timer.awaySince !== undefined) {
    const counts = locked || timer.awayLaunched === true;
    return stoppedAt(timer, counts ? now : timer.awaySince);
  }
  return stoppedAt(timer, timer.seenAt ?? timer.runningSince);
}
