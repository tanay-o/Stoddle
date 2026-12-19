// SPDX-License-Identifier: AGPL-3.0-or-later
import { parseRsvpKey } from './docs';
import type { BookMeta, Schedule, Session, WeekRollup } from './types';
import { addDays, daysBetween, isoWeek, isoWeekOfDate, localDate } from './week';

const DAY_MS = 86_400_000;
const RETAINED_WEEKS_DAYS = 56;
const RETAINED_DAY_ENTRIES = 730;

export const sessionPages = (session: Session): number => session.endPage - session.startPage;

export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[middle] ?? null;
  return ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2;
}

/** Pages per hour: the median over the last 7 days, ignoring sessions under 5 minutes. */
export function speed(sessions: Session[], now: number): number | null {
  const recent = sessions.filter((s) => s.endedAt >= now - 7 * DAY_MS && s.minutes >= 5);
  return median(recent.map((s) => sessionPages(s) / (s.minutes / 60)));
}

export function estimatedWpm(pagesPerHour: number | null, wordsPerPage: number): number | null {
  return pagesPerHour === null ? null : Math.round((pagesPerHour * wordsPerPage) / 60);
}

export function currentPage(sessions: Session[], pageFloor: number): number {
  return Math.max(pageFloor, ...sessions.map((s) => s.endPage));
}

export function progress(page: number, totalPages: number): number {
  return Math.min(1, Math.max(0, page / totalPages));
}

function minutesInWeek(sessions: Session[], week: string, timeZone: string): number {
  return sessions.filter((s) => isoWeek(s.endedAt, timeZone) === week).reduce((sum, s) => sum + s.minutes, 0);
}

export function minutesThisWeek(sessions: Session[], now: number, timeZone: string): number {
  return minutesInWeek(sessions, isoWeek(now, timeZone), timeZone);
}

export function minutesLastWeek(sessions: Session[], now: number, timeZone: string): number {
  return minutesInWeek(sessions, isoWeekOfDate(addDays(localDate(now, timeZone), -7)), timeZone);
}

/** The last 8 ISO weeks of minutes, oldest first, for the weekly chart. */
export function weeklyMinutes(
  weeks: Record<string, WeekRollup>,
  now: number,
  timeZone: string,
): { week: string; minutes: number }[] {
  const today = localDate(now, timeZone);
  const bars: { week: string; minutes: number }[] = [];
  for (let back = 7; back >= 0; back--) {
    const week = isoWeekOfDate(addDays(today, -7 * back));
    bars.push({ week, minutes: weeks[week]?.minutes ?? 0 });
  }
  return bars;
}

export function streak(days: Record<string, number>, now: number, timeZone: string): number {
  const read = (date: string) => (days[date] ?? 0) > 0;
  const today = localDate(now, timeZone);
  let cursor = read(today) ? today : addDays(today, -1);
  let count = 0;
  while (read(cursor)) {
    count++;
    cursor = addDays(cursor, -1);
  }
  return count;
}

export function pace(sessions: Session[], now: number): number {
  const pages = sessions
    .filter((s) => s.endedAt >= now - 14 * DAY_MS)
    .reduce((sum, s) => sum + sessionPages(s), 0);
  return pages / 14;
}

export function projectedFinish(
  page: number,
  pagesPerDay: number,
  book: Pick<BookMeta, 'totalPages'>,
  now: number,
  timeZone: string,
): string | null {
  if (pagesPerDay <= 0) return null;
  const remaining = Math.max(0, book.totalPages - page);
  return addDays(localDate(now, timeZone), Math.ceil(remaining / pagesPerDay));
}

export function expectedPage(book: BookMeta, schedule: Schedule, now: number, timeZone: string): number {
  const today = localDate(now, timeZone);
  const milestones = [...schedule.milestones].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const start = { date: book.startDate, page: 0 };
  let points: { date: string; page: number }[];
  if (milestones.length === 0) {
    points = [start, { date: book.targetFinish, page: book.totalPages }];
  } else {
    const firstDate = milestones[0]?.date ?? book.startDate;
    points = firstDate > book.startDate ? [start, ...milestones] : milestones;
  }

  let previous = points[0] ?? start;
  if (today <= previous.date) return previous.page;
  for (const next of points.slice(1)) {
    if (today <= next.date) {
      const span = daysBetween(previous.date, next.date);
      if (span === 0) return next.page;
      return previous.page + ((next.page - previous.page) * daysBetween(previous.date, today)) / span;
    }
    previous = next;
  }
  return previous.page;
}

export function onSchedule(page: number, expected: number, totalPages: number): boolean {
  return page >= expected - 0.05 * totalPages;
}

export function groupCompletion(progresses: number[]): number {
  if (progresses.length === 0) return 0;
  return progresses.reduce((sum, p) => sum + p, 0) / progresses.length;
}

export function membersOnSchedule(statuses: boolean[]): number {
  return statuses.filter(Boolean).length;
}

export function mostImproved(
  members: { address: string; minutesThisWeek: number; minutesLastWeek: number }[],
): string | null {
  let best: { address: string; gain: number } | null = null;
  for (const member of members) {
    const gain = member.minutesThisWeek - member.minutesLastWeek;
    if (!best || gain > best.gain || (gain === best.gain && member.address < best.address)) {
      best = { address: member.address, gain };
    }
  }
  return best ? best.address : null;
}

export function eventsAttended(rsvpKeys: string[], address: string): number {
  return rsvpKeys.filter((key) => {
    const parsed = parseRsvpKey(key);
    return parsed !== null && parsed.checkIn && parsed.address === address;
  }).length;
}

/** One member's reading record, as stored in their `p.<address>` doc. */
export interface MemberLog {
  sessions: Session[];
  weeks: Record<string, WeekRollup>;
  days: Record<string, number>;
  pageFloor: number;
  page: number;
}

export function emptyLog(): MemberLog {
  return { sessions: [], weeks: {}, days: {}, pageFloor: 0, page: 0 };
}

/** The oldest ISO week whose sessions a circle log keeps. */
export function oldestRetainedWeek(now: number, timeZone: string): string {
  return isoWeekOfDate(addDays(localDate(now, timeZone), -RETAINED_WEEKS_DAYS));
}

export function logSession(log: MemberLog, session: Session, now: number, timeZone: string): MemberLog {
  const today = localDate(now, timeZone);
  const week = isoWeek(session.endedAt, timeZone);
  const date = localDate(session.endedAt, timeZone);
  const rollup = log.weeks[week] ?? { minutes: 0, pages: 0, sessions: 0 };

  const oldestWeek = oldestRetainedWeek(now, timeZone);
  const all = [...log.sessions, session];
  const sessions = all.filter((s) => isoWeek(s.endedAt, timeZone) >= oldestWeek);
  const pruned = all.filter((s) => isoWeek(s.endedAt, timeZone) < oldestWeek);
  const pageFloor = Math.max(log.pageFloor, ...pruned.map((s) => s.endPage));

  const oldestDay = addDays(today, -RETAINED_DAY_ENTRIES);
  const days = Object.fromEntries(
    Object.entries({ ...log.days, [date]: (log.days[date] ?? 0) + session.minutes }).filter(([d]) => d >= oldestDay),
  );

  return {
    sessions,
    weeks: {
      ...log.weeks,
      [week]: {
        minutes: rollup.minutes + session.minutes,
        pages: rollup.pages + sessionPages(session),
        sessions: rollup.sessions + 1,
      },
    },
    days,
    pageFloor,
    page: currentPage(sessions, pageFloor),
  };
}

function recompute(log: MemberLog, sessions: Session[], changed: Session[], timeZone: string): MemberLog {
  const weeks = { ...log.weeks };
  const days = { ...log.days };
  for (const session of changed) {
    const week = isoWeek(session.endedAt, timeZone);
    const date = localDate(session.endedAt, timeZone);
    const inWeek = sessions.filter((s) => isoWeek(s.endedAt, timeZone) === week);
    weeks[week] = {
      minutes: inWeek.reduce((sum, s) => sum + s.minutes, 0),
      pages: inWeek.reduce((sum, s) => sum + sessionPages(s), 0),
      sessions: inWeek.length,
    };
    days[date] = sessions
      .filter((s) => localDate(s.endedAt, timeZone) === date)
      .reduce((sum, s) => sum + s.minutes, 0);
  }
  return { ...log, sessions, weeks, days, page: currentPage(sessions, log.pageFloor) };
}

export function editSession(log: MemberLog, updated: Session, timeZone: string): MemberLog {
  const original = log.sessions.find((s) => s.id === updated.id);
  if (!original) return log;
  const sessions = log.sessions.map((s) => (s.id === updated.id ? updated : s));
  return recompute(log, sessions, [original, updated], timeZone);
}

export function deleteSession(log: MemberLog, id: string, timeZone: string): MemberLog {
  const original = log.sessions.find((s) => s.id === id);
  if (!original) return log;
  return recompute(log, log.sessions.filter((s) => s.id !== id), [original], timeZone);
}

/** Minutes of reading left at `pagesPerHour`, rounded up; null without a speed. */
export function minutesLeft(page: number, totalPages: number, pagesPerHour: number | null): number | null {
  if (pagesPerHour === null || pagesPerHour <= 0) return null;
  return Math.ceil((Math.max(0, totalPages - page) / pagesPerHour) * 60);
}
