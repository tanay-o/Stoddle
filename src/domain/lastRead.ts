// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The book's Last read tile: how long since its last session, in days on the reader's calendar.
 */
import { daysBetween, localDate } from './week';

export type LastRead =
  | { kind: 'never' }
  | { kind: 'today' }
  | { kind: 'yesterday' }
  | { kind: 'days'; days: number }
  /** A week or more ago: shown as its date. */
  | { kind: 'date'; date: string };

/** From the session ends of one book, in any order. */
export function lastRead(
  endedAts: number[],
  now: number,
  timeZone: string,
): LastRead {
  if (endedAts.length === 0) return { kind: 'never' };
  const last = Math.max(...endedAts);
  const date = localDate(last, timeZone);
  const days = daysBetween(date, localDate(now, timeZone));
  if (days <= 0) return { kind: 'today' };
  if (days === 1) return { kind: 'yesterday' };
  if (days < 7) return { kind: 'days', days };
  return { kind: 'date', date };
}
