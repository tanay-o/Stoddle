// SPDX-License-Identifier: AGPL-3.0-or-later
const DAY_MS = 86_400_000;

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatter(timeZone: string): Intl.DateTimeFormat {
  let existing = formatters.get(timeZone);
  if (!existing) {
    existing = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    formatters.set(timeZone, existing);
  }
  return existing;
}

interface WallClock {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

function wallClock(epochMs: number, timeZone: string): WallClock {
  const parts: Record<string, number> = {};
  for (const part of formatter(timeZone).formatToParts(epochMs)) {
    if (part.type !== 'literal') parts[part.type] = Number(part.value);
  }
  return {
    year: parts.year ?? 0,
    month: parts.month ?? 0,
    day: parts.day ?? 0,
    hour: parts.hour ?? 0,
    minute: parts.minute ?? 0,
    second: parts.second ?? 0,
  };
}

function dateToUtc(date: string): number {
  const [year = 0, month = 1, day = 1] = date.split('-').map(Number);
  return Date.UTC(year, month - 1, day);
}

/** The calendar date of an instant in a time zone, as YYYY-MM-DD. */
export function localDate(epochMs: number, timeZone: string): string {
  const { year, month, day } = wallClock(epochMs, timeZone);
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(
    2,
    '0',
  )}`;
}

export function addDays(date: string, days: number): string {
  return new Date(dateToUtc(date) + days * DAY_MS).toISOString().slice(0, 10);
}

/** Whole days from one date to a later one; negative if `to` is earlier. */
export function daysBetween(from: string, to: string): number {
  return Math.round((dateToUtc(to) - dateToUtc(from)) / DAY_MS);
}

export function isoWeekOfDate(date: string): string {
  const utc = dateToUtc(date);
  const mondayBasedDay = (new Date(utc).getUTCDay() + 6) % 7;
  const thursday = utc + (3 - mondayBasedDay) * DAY_MS;
  const year = new Date(thursday).getUTCFullYear();
  const week = 1 + Math.floor((thursday - Date.UTC(year, 0, 1)) / (7 * DAY_MS));
  return `${year}-W${String(week).padStart(2, '0')}`;
}

export function isoWeek(epochMs: number, timeZone: string): string {
  return isoWeekOfDate(localDate(epochMs, timeZone));
}

function utcOffset(epochMs: number, timeZone: string): number {
  const { year, month, day, hour, minute, second } = wallClock(
    epochMs,
    timeZone,
  );
  return (
    Date.UTC(year, month - 1, day, hour, minute, second) -
    Math.floor(epochMs / 1000) * 1000
  );
}

/** Moves an instant by calendar days, keeping its wall-clock time across daylight-saving changes. */
export function addLocalDays(
  epochMs: number,
  days: number,
  timeZone: string,
): number {
  const { year, month, day, hour, minute, second } = wallClock(
    epochMs,
    timeZone,
  );
  const targetWall = Date.UTC(
    year,
    month - 1,
    day + days,
    hour,
    minute,
    second,
  );
  const firstGuess = targetWall - utcOffset(targetWall, timeZone);
  return targetWall - utcOffset(firstGuess, timeZone);
}

/** The instant of a local wall-clock time (minutes after midnight) on a date, in a time zone. */
export function localTime(
  date: string,
  minutes: number,
  timeZone: string,
): number {
  const targetWall = dateToUtc(date) + minutes * 60_000;
  const firstGuess = targetWall - utcOffset(targetWall, timeZone);
  return targetWall - utcOffset(firstGuess, timeZone);
}

/** Minutes after local midnight of an instant. */
export function localMinutes(epochMs: number, timeZone: string): number {
  const { hour, minute } = wallClock(epochMs, timeZone);
  return hour * 60 + minute;
}
