// SPDX-License-Identifier: AGPL-3.0-or-later
import { daysBetween } from './week';

export type ReadingPhase = 'before' | 'during' | 'after';

export interface ReadingWindow {
  phase: ReadingPhase;
  /** 1-based day of the schedule, clamped to 1..totalDays. */
  day: number;
  /** Days from start to target finish, both included. */
  totalDays: number;
  /** Share of the schedule's days that have passed, 0..1. */
  elapsed: number;
}

/** Where `today` falls in a circle's reading schedule. All dates are `YYYY-MM-DD`. */
export function readingWindow(
  startDate: string,
  targetFinish: string,
  today: string,
): ReadingWindow {
  const totalDays = Math.max(daysBetween(startDate, targetFinish) + 1, 1);
  const raw = daysBetween(startDate, today) + 1;
  const phase: ReadingPhase =
    raw < 1 ? 'before' : raw > totalDays ? 'after' : 'during';
  const day = Math.min(Math.max(raw, 1), totalDays);
  const elapsed =
    phase === 'before' ? 0 : phase === 'after' ? 1 : day / totalDays;
  return { phase, day, totalDays, elapsed };
}
