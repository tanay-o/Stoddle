// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  addDays,
  addLocalDays,
  isoWeek,
  isoWeekOfDate,
  localDate,
  localMinutes,
  localTime,
} from '../../src/domain/week';

describe('localDate', () => {
  it('uses the given time zone', () => {
    const instant = Date.UTC(2026, 10, 9, 23, 30);
    expect(localDate(instant, 'UTC')).toBe('2026-11-09');
    expect(localDate(instant, 'Asia/Kolkata')).toBe('2026-11-10');
  });
});

describe('isoWeek', () => {
  it('keeps Sunday 23:59 in the old week', () => {
    expect(isoWeek(Date.UTC(2026, 10, 15, 23, 59), 'UTC')).toBe('2026-W46');
  });

  it('starts a new week on Monday 00:00', () => {
    expect(isoWeek(Date.UTC(2026, 10, 16, 0, 0), 'UTC')).toBe('2026-W47');
  });

  it('can differ between time zones for the same instant', () => {
    const instant = Date.UTC(2026, 10, 16, 2, 0);
    expect(isoWeek(instant, 'UTC')).toBe('2026-W47');
    expect(isoWeek(instant, 'America/New_York')).toBe('2026-W46');
  });
});

describe('isoWeekOfDate', () => {
  it('puts early January in the previous ISO year when needed', () => {
    expect(isoWeekOfDate('2027-01-01')).toBe('2026-W53');
  });

  it('puts late December in the next ISO year when needed', () => {
    expect(isoWeekOfDate('2024-12-30')).toBe('2025-W01');
  });

  it('pads single-digit weeks', () => {
    expect(isoWeekOfDate('2026-01-05')).toBe('2026-W02');
  });
});

describe('addDays', () => {
  it('crosses month and year ends', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });
});

describe('addLocalDays', () => {
  const NY = 'America/New_York';

  it('keeps the wall-clock time when clocks go back', () => {
    const sunday7pm = Date.UTC(2026, 9, 25, 23, 0);
    expect(addLocalDays(sunday7pm, 7, NY)).toBe(Date.UTC(2026, 10, 2, 0, 0));
  });

  it('keeps the wall-clock time when clocks go forward', () => {
    const sunday7pm = Date.UTC(2026, 2, 2, 0, 0);
    expect(addLocalDays(sunday7pm, 7, NY)).toBe(Date.UTC(2026, 2, 8, 23, 0));
  });
});

describe('localTime and localMinutes', () => {
  const NY = 'America/New_York';

  it('turns a local date and time into an instant', () => {
    expect(localTime('2026-11-20', 19 * 60, NY)).toBe(
      Date.UTC(2026, 10, 21, 0, 0),
    );
    expect(localTime('2026-07-20', 19 * 60 + 30, NY)).toBe(
      Date.UTC(2026, 6, 20, 23, 30),
    );
    expect(localTime('2026-11-20', 0, 'UTC')).toBe(Date.UTC(2026, 10, 20));
  });

  it('reads the minutes after local midnight back', () => {
    expect(localMinutes(Date.UTC(2026, 10, 21, 0, 0), NY)).toBe(19 * 60);
    expect(localMinutes(localTime('2026-03-08', 9 * 60 + 15, NY), NY)).toBe(
      9 * 60 + 15,
    );
  });
});
