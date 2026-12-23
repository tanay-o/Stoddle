// SPDX-License-Identifier: AGPL-3.0-or-later
import { rsvpKey } from '../../src/domain/docs';
import { DEFAULT_NOTIFICATIONS } from '../../src/domain/notificationPrefs';
import {
  loanReminders,
  meetupReminders,
  readingReminders,
} from '../../src/domain/reminders';
import type { CircleEvent } from '../../src/domain/types';
import { localDate, localMinutes, localTime } from '../../src/domain/week';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const NOW = Date.parse('2026-12-01T10:00:00Z');
const ME = 'demo1me';

const event = (over: Partial<CircleEvent> = {}): CircleEvent => ({
  id: 'e1',
  title: 'Part two',
  place: 'Library',
  startsAt: NOW + 5 * HOUR,
  endsAt: NOW + 6 * HOUR,
  hostAddress: 'demo1ana',
  ...over,
});

const meetups = (
  events: CircleEvent[],
  responses: Record<string, string> = {},
  prefs = DEFAULT_NOTIFICATIONS,
) =>
  meetupReminders({
    circles: [{ circleId: 'c1', circleName: 'Book Club', events, responses }],
    me: ME,
    now: NOW,
    timeZone: 'UTC',
    prefs,
  });

test('a meetup reminds one hour before it starts', () => {
  expect(meetups([event()])).toEqual([
    {
      id: 'meetup:c1:e1:0',
      channel: 'meetups',
      title: 'Part two',
      body: 'In 1 hour · Library · Book Club',
      threadId: 'meetups',
      target: {
        type: 'meetup',
        circleId: 'c1',
        eventId: 'e1',
        known: 'meetup-known:c1:e1',
      },
      at: NOW + 4 * HOUR,
    },
  ]);
});

test('an empty place is left out', () => {
  expect(meetups([event({ place: '' })])[0]?.body).toBe(
    'In 1 hour · Book Club',
  );
});

test('each coming occurrence reminds, except one I answered no to', () => {
  const weekly = event({
    recurrence: { everyDays: 7, until: '2026-12-15' },
  });
  const got = meetups([weekly], { [rsvpKey('e1', 1, ME)]: 'no' });
  expect(got.map(r => r.id)).toEqual(['meetup:c1:e1:0', 'meetup:c1:e1:2']);
});

test('no reminder for a cancelled meetup, or one whose reminder time has passed', () => {
  expect(meetups([event({ cancelled: true })])).toEqual([]);
  expect(
    meetups([event({ startsAt: NOW + HOUR, endsAt: NOW + 2 * HOUR })]),
  ).toEqual([]);
});

test('only the 32 soonest are scheduled', () => {
  const many = Array.from({ length: 40 }, (_, i) =>
    event({
      id: `e${i}`,
      startsAt: NOW + (50 - i) * HOUR,
      endsAt: NOW + (51 - i) * HOUR,
    }),
  );
  const got = meetups(many);
  expect(got).toHaveLength(32);
  expect(got[0]?.id).toBe('meetup:c1:e39:0');
});

test('with Meetups off there are none', () => {
  expect(
    meetups([event()], {}, { ...DEFAULT_NOTIFICATIONS, meetups: false }),
  ).toEqual([]);
});

const reading = (over: Partial<Parameters<typeof readingReminders>[0]> = {}) =>
  readingReminders({
    now: NOW,
    timeZone: 'UTC',
    prefs: { ...DEFAULT_NOTIFICATIONS, readingReminder: true },
    loggedToday: false,
    ...over,
  });

test('the reading reminder covers the next 14 days at its time', () => {
  const got = reading();
  expect(got).toHaveLength(14);
  expect(got[0]).toEqual({
    id: 'reading:2026-12-01',
    channel: 'reminder',
    title: 'A quiet moment to read',
    body: 'Pick up where you left off.',
    threadId: 'reading',
    target: { type: 'log' },
    at: Date.parse('2026-12-01T20:00:00Z'),
  });
  expect(got[13]?.id).toBe('reading:2026-12-14');
});

test('today is skipped once you have logged, or once its time has passed', () => {
  expect(reading({ loggedToday: true })[0]?.id).toBe('reading:2026-12-02');
  expect(reading({ now: Date.parse('2026-12-01T20:00:00Z') })[0]?.id).toBe(
    'reading:2026-12-02',
  );
});

test('with the reading reminder off there are none', () => {
  expect(reading({ prefs: DEFAULT_NOTIFICATIONS })).toEqual([]);
});

test('it stays at 8 pm when the clocks change', () => {
  const zone = 'Europe/London';
  const got = reading({
    now: Date.parse('2027-03-26T09:00:00Z'),
    timeZone: zone,
  });
  expect(got.map(r => localMinutes(r.at, zone))).toEqual(Array(14).fill(1200));
  expect(got.map(r => `reading:${localDate(r.at, zone)}`)).toEqual(
    got.map(r => r.id),
  );
  expect((got[2]?.at ?? 0) - (got[1]?.at ?? 0)).toBe(DAY - HOUR);
});

describe('loanReminders', () => {
  const TZ = 'Asia/Kolkata';
  const now = Date.UTC(2026, 0, 1, 6);
  const day = 86_400_000;
  const base = {
    id: 'L1',
    bookId: 'b1',
    peer: { address: 'off1ana', name: 'Ana', emoji: '', colour: '' },
    profileId: 'p1',
    edition: {
      isbn: '1',
      title: 'Middlemarch',
      author: 'G',
      totalPages: 9,
      published: null,
      publisher: null,
      coverId: null,
    },
    state: 'active' as const,
    progress: null,
    progressAt: null,
    extras: null,
    coverFileId: null,
    restored: false,
    createdAt: 0,
    closedAt: null,
  };
  test('lender a few days before, borrower a week before, at 10:00 local; none past or closed', () => {
    const returnBy = now + 30 * day;
    const out = loanReminders({
      loans: [
        { ...base, role: 'lender', returnBy },
        { ...base, id: 'L2', role: 'borrower', returnBy },
        { ...base, id: 'L3', role: 'lender', returnBy: now + day },
        { ...base, id: 'L4', role: 'lender', returnBy, state: 'returned' },
        { ...base, id: 'L5', role: 'lender', returnBy: null },
      ],
      now,
      timeZone: TZ,
    });
    expect(out.map(r => r.id)).toEqual(['loan:L1', 'loan:L2']);
    const fmt = (at: number) =>
      new Intl.DateTimeFormat('en-CA', {
        timeZone: TZ,
        dateStyle: 'short',
        timeStyle: 'short',
        hour12: false,
      }).format(at);
    expect(fmt(out[0].at)).toBe(
      fmt(localTime(localDate(returnBy - 3 * day, TZ), 600, TZ)),
    );
    expect(out[0]).toMatchObject({
      channel: 'reminder',
      title: 'Middlemarch is due back soon',
    });
    expect(out[1].body).toBe('Ana lent it to you. It goes back in a week.');
    expect(out.every(r => !/overdue/i.test(r.title + r.body))).toBe(true);
  });
});
