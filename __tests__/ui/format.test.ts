// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  dateFromIso,
  dayLabel,
  formatMeetupTime,
  formatTime,
  formatDuration,
  formatMinutes,
  formatDate,
  initials,
  isoFromDate,
  timeAgo,
} from '../../src/ui/format';

describe('dates', () => {
  test('round-trips a calendar day', () => {
    for (const day of [
      '2026-01-01',
      '2026-03-29',
      '2026-10-25',
      '2026-12-31',
    ]) {
      expect(isoFromDate(dateFromIso(day))).toBe(day);
    }
  });

  test('formats with and without the year', () => {
    expect(formatDate('2026-11-10')).toContain('2026');
    expect(formatDate('2026-11-10', false)).not.toContain('2026');
    expect(formatDate('2026-11-10')).toContain('10');
  });
});

describe('timeAgo', () => {
  const now = Date.UTC(2026, 10, 11, 12);
  test.each([
    [now - 20_000, 'just now'],
    [now - 5 * 60_000, '5 min ago'],
    [now - 3 * 3_600_000, '3 hr ago'],
    [now - 26 * 3_600_000, 'yesterday'],
    [now - 3 * 86_400_000, '3 days ago'],
  ])('%p', (at, text) => {
    expect(timeAgo(at, now)).toBe(text);
  });
});

describe('initials', () => {
  test.each([
    ['Ada', 'A'],
    ['ada lovelace', 'AL'],
    ['  Grace  Brewster Hopper ', 'GH'],
    ['', '?'],
  ])('%p', (name, text) => {
    expect(initials(name)).toBe(text);
  });
});

describe('formatDuration', () => {
  test.each([
    [0, '0:00'],
    [59_999, '0:59'],
    [61_000, '1:01'],
    [3_600_000, '1:00:00'],
    [3_725_000, '1:02:05'],
    [-5, '0:00'],
  ])('%p', (ms, text) => {
    expect(formatDuration(ms)).toBe(text);
  });
});

describe('meetup times', () => {
  const now = new Date(2026, 10, 20, 9, 0).getTime();

  test('names today and tomorrow, and dates the rest', () => {
    expect(dayLabel(new Date(2026, 10, 20, 19).getTime(), now)).toBe('Today');
    expect(dayLabel(new Date(2026, 10, 21, 0, 30).getTime(), now)).toBe(
      'Tomorrow',
    );
    expect(dayLabel(new Date(2026, 10, 22, 19).getTime(), now)).toContain('22');
  });

  test('gives the day and the start and end times', () => {
    const start = new Date(2026, 10, 20, 19, 0).getTime();
    const end = new Date(2026, 10, 20, 21, 30).getTime();
    expect(
      formatMeetupTime(start, end).endsWith(
        `, ${formatTime(start)}–${formatTime(end)}`,
      ),
    ).toBe(true);
    expect(formatMeetupTime(start, end)).toContain('20');
    expect(formatTime(end)).toMatch(/30/);
  });
});

test('a one-day schedule says day, not days', () => {
  const { daysToRead } = require('../../src/ui/format');
  expect(daysToRead(1)).toBe('1 day to read the book.');
  expect(daysToRead(28)).toBe('28 days to read the book.');
});

test('reading time reads in hours and minutes', () => {
  expect(formatMinutes(45)).toBe('45 min');
  expect(formatMinutes(180)).toBe('3 h');
  expect(formatMinutes(195)).toBe('3 h 15 min');
});
