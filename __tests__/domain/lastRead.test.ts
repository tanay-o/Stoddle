// SPDX-License-Identifier: AGPL-3.0-or-later
import { lastRead } from '../../src/domain/lastRead';

const tz = 'Europe/London';
const now = Date.UTC(2026, 10, 21, 12);
const day = 24 * 60 * 60 * 1000;

describe('lastRead', () => {
  it('is never for a book with no sessions', () => {
    expect(lastRead([], now, tz)).toEqual({ kind: 'never' });
  });

  it('counts calendar days from the latest session', () => {
    expect(lastRead([now - 5 * day, now - 60_000], now, tz)).toEqual({
      kind: 'today',
    });
    expect(lastRead([now - day], now, tz)).toEqual({ kind: 'yesterday' });
    expect(lastRead([now - 3 * day], now, tz)).toEqual({
      kind: 'days',
      days: 3,
    });
  });

  it('gives the date from a week on', () => {
    expect(lastRead([now - 10 * day], now, tz)).toEqual({
      kind: 'date',
      date: '2026-11-11',
    });
  });

  it('uses the reader’s time zone for the day', () => {
    // 23:30 on the 20th in London is the 21st in Tokyo.
    const late = Date.UTC(2026, 10, 20, 23, 30);
    expect(lastRead([late], now, tz)).toEqual({ kind: 'yesterday' });
    expect(lastRead([late], now, 'Asia/Tokyo')).toEqual({ kind: 'today' });
  });
});
