// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  validateCircleBook,
  validateDisplayName,
  validateEvent,
  validateSession,
} from '../../src/domain/validate';
import type { CircleEvent } from '../../src/domain/types';

describe('validateSession', () => {
  const input = { startPage: 10, endPage: 20, minutes: 30 };

  it('accepts a normal session', () => {
    expect(validateSession(input, 300)).toEqual({
      ok: true,
      confirmFast: false,
    });
  });

  it('rejects an end page equal to the start page', () => {
    expect(validateSession({ ...input, endPage: 10 }, 300)).toEqual({
      ok: false,
      errors: ['END_NOT_AFTER_START'],
    });
  });

  it('accepts page 0 and the last page', () => {
    expect(
      validateSession({ startPage: 0, endPage: 300, minutes: 600 }, 300).ok,
    ).toBe(true);
  });

  it('rejects pages outside the book', () => {
    expect(validateSession({ ...input, endPage: 301 }, 300)).toEqual({
      ok: false,
      errors: ['PAGE_OUT_OF_RANGE'],
    });
    expect(validateSession({ ...input, startPage: -1 }, 300)).toEqual({
      ok: false,
      errors: ['PAGE_OUT_OF_RANGE'],
    });
  });

  it('enforces the 1 minute to 24 hour range', () => {
    expect(validateSession({ ...input, minutes: 0 }, 300)).toEqual({
      ok: false,
      errors: ['MINUTES_OUT_OF_RANGE'],
    });
    expect(validateSession({ ...input, minutes: 1441 }, 300)).toEqual({
      ok: false,
      errors: ['MINUTES_OUT_OF_RANGE'],
    });
    expect(validateSession({ ...input, minutes: 1 }, 300).ok).toBe(true);
    expect(validateSession({ ...input, minutes: 1440 }, 300).ok).toBe(true);
  });

  it('does not ask to confirm at exactly 150 pages an hour', () => {
    expect(
      validateSession({ startPage: 0, endPage: 150, minutes: 60 }, 300),
    ).toEqual({ ok: true, confirmFast: false });
  });

  it('asks to confirm above 150 pages an hour', () => {
    expect(
      validateSession({ startPage: 0, endPage: 151, minutes: 60 }, 300),
    ).toEqual({ ok: true, confirmFast: true });
  });
});

describe('validateEvent', () => {
  const event: CircleEvent = {
    id: 'e',
    title: 'Meetup',
    place: 'Cafe',
    startsAt: 1000,
    endsAt: 2000,
    hostAddress: 'off1a',
  };

  it('accepts a simple event', () => {
    expect(validateEvent(event, 'UTC')).toEqual({ ok: true });
  });

  it('rejects an end at or before the start', () => {
    expect(validateEvent({ ...event, endsAt: 1000 }, 'UTC')).toEqual({
      ok: false,
      errors: ['END_NOT_AFTER_START'],
    });
  });

  it('rejects a blank title', () => {
    expect(validateEvent({ ...event, title: '  ' }, 'UTC')).toEqual({
      ok: false,
      errors: ['TITLE_REQUIRED'],
    });
  });

  it('rejects a capacity below 1', () => {
    expect(validateEvent({ ...event, capacity: 0 }, 'UTC')).toEqual({
      ok: false,
      errors: ['CAPACITY_NOT_POSITIVE'],
    });
  });

  it('rejects a missing host', () => {
    expect(validateEvent({ ...event, hostAddress: '' }, 'UTC')).toEqual({
      ok: false,
      errors: ['HOST_REQUIRED'],
    });
  });

  it('rejects a repeat that ends before the first meetup', () => {
    const start = Date.UTC(2026, 10, 20, 18);
    const repeating = { ...event, startsAt: start, endsAt: start + 3_600_000 };
    expect(
      validateEvent(
        { ...repeating, recurrence: { everyDays: 7, until: '2026-11-19' } },
        'UTC',
      ),
    ).toEqual({
      ok: false,
      errors: ['UNTIL_BEFORE_START'],
    });
    expect(
      validateEvent(
        { ...repeating, recurrence: { everyDays: 7, until: '2026-11-20' } },
        'UTC',
      ),
    ).toEqual({ ok: true });
  });

  it('rejects a repeat interval below 1 day', () => {
    expect(
      validateEvent(
        { ...event, recurrence: { everyDays: 0, until: '2027-01-01' } },
        'UTC',
      ),
    ).toEqual({
      ok: false,
      errors: ['INTERVAL_NOT_POSITIVE'],
    });
  });
});

describe('validateDisplayName', () => {
  it('accepts 2 and 32 characters', () => {
    expect(validateDisplayName('ab')).toBe(true);
    expect(validateDisplayName('a'.repeat(32))).toBe(true);
  });

  it('rejects 1 and 33 characters', () => {
    expect(validateDisplayName('a')).toBe(false);
    expect(validateDisplayName('a'.repeat(33))).toBe(false);
  });

  it('ignores surrounding spaces', () => {
    expect(validateDisplayName(' a ')).toBe(false);
  });
});

describe('validateCircleBook', () => {
  const book = {
    title: 'Dune',
    author: 'Frank Herbert',
    totalPages: 600,
    startDate: '2026-11-01',
    targetFinish: '2026-12-31',
  };

  it('accepts a book with no ISBN, or a valid ISBN-10 or 13', () => {
    expect(validateCircleBook(book)).toEqual([]);
    expect(validateCircleBook({ ...book, isbn: '9780441172719' })).toEqual([]);
    expect(validateCircleBook({ ...book, isbn: '0441172717' })).toEqual([]);
  });

  it('refuses an ISBN with a wrong check digit', () => {
    expect(validateCircleBook({ ...book, isbn: '9780441172710' })).toEqual([
      'ISBN_INVALID',
    ]);
  });

  it("refuses an edit that makes the book shorter than someone's furthest page", () => {
    expect(validateCircleBook({ ...book, totalPages: 250 }, 300)).toEqual([
      'PAGES_BELOW_LOGGED',
    ]);
    expect(validateCircleBook({ ...book, totalPages: 300 }, 300)).toEqual([]);
    expect(validateCircleBook({ ...book, totalPages: 0 }, 300)).toEqual([
      'PAGES_NOT_POSITIVE',
    ]);
  });
});
