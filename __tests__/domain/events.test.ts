// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  canRsvpGoing,
  checkInStatus,
  checkedIn,
  endSeries,
  eventsAttended,
  inEventMode,
  isCheckInOpen,
  isSeriesChange,
  listOccurrences,
  rsvpCounts,
  upcomingOccurrences,
} from '../../src/domain/events';
import type { CircleEvent } from '../../src/domain/types';

const NY = 'America/New_York';
const HOUR = 3_600_000;
const MINUTE = 60_000;

const oneOff: CircleEvent = {
  id: 'e1',
  title: 'Meetup',
  place: 'Cafe',
  startsAt: Date.UTC(2026, 10, 15, 18),
  endsAt: Date.UTC(2026, 10, 15, 20),
  hostAddress: 'off1host',
};

const weekly: CircleEvent = {
  ...oneOff,
  startsAt: Date.UTC(2026, 9, 25, 23),
  endsAt: Date.UTC(2026, 9, 26, 1),
  recurrence: { everyDays: 7, until: '2026-11-08' },
};

describe('listOccurrences', () => {
  it('gives a one-off event a single occurrence 0', () => {
    expect(listOccurrences(oneOff, 'UTC')).toEqual([
      { n: 0, startsAt: oneOff.startsAt, endsAt: oneOff.endsAt },
    ]);
  });

  it('expands repeats up to and including the until date', () => {
    expect(listOccurrences(weekly, NY).map(o => o.n)).toEqual([0, 1, 2]);
  });

  it('keeps 7 pm local across a daylight-saving change', () => {
    const [, afterChange] = listOccurrences(weekly, NY);
    expect(afterChange?.startsAt).toBe(Date.UTC(2026, 10, 2, 0));
    expect(afterChange?.endsAt).toBe(Date.UTC(2026, 10, 2, 2));
  });
});

describe('check-in', () => {
  const during = oneOff.startsAt + HOUR;
  const open = { 'e1.0.off1host.open': oneOff.startsAt };

  it('opens only when the host has opened it for that occurrence', () => {
    expect(isCheckInOpen(open, oneOff, 0)).toBe(true);
    expect(isCheckInOpen(open, oneOff, 1)).toBe(false);
    expect(isCheckInOpen({ 'e1.0.off1host.open': 0 }, oneOff, 0)).toBe(false);
    expect(isCheckInOpen({}, oneOff, 0)).toBe(false);
  });

  it('ignores an open key written by someone other than the host', () => {
    expect(
      isCheckInOpen({ 'e1.0.off1other.open': oneOff.startsAt }, oneOff, 0),
    ).toBe(false);
  });

  describe('checkInStatus explains the button', () => {
    const status = (
      now: number,
      hostNearAt: number | null,
      responses: Record<string, string | number>,
      me = 'off1me',
    ) => checkInStatus(oneOff, 0, { now, hostNearAt, responses, me }, 'UTC');

    it('walks through the states of a meetup', () => {
      expect(status(oneOff.startsAt - MINUTE, oneOff.startsAt, open)).toBe(
        'not_started',
      );
      expect(status(during, during, {})).toBe('not_open');
      expect(status(during, null, open)).toBe('host_away');
      expect(status(during, during, open)).toBe('ready');
      expect(
        status(during, during, { ...open, 'e1.0.off1me.in': during }),
      ).toBe('checked_in');
      expect(status(oneOff.endsAt + 1, null, open)).toBe('ended');
      expect(
        checkInStatus(
          { ...oneOff, cancelled: true },
          0,
          { now: during, hostNearAt: during, responses: open, me: 'off1me' },
          'UTC',
        ),
      ).toBe('cancelled');
    });

    it('treats the host as present at their own meetup', () => {
      expect(status(during, null, open, 'off1host')).toBe('ready');
    });
  });
});

describe('who came', () => {
  const responses = {
    'e1.0.off1a.in': 1_000,
    'e1.0.off1b.in': 500,
    'e1.0.off1b': 'going',
    'e1.1.off1a.in': 2_000,
    'e2.0.off1a.in': 3_000,
    'e1.0.off1host.open': 400,
  };

  it('lists the members checked in to one occurrence, earliest first', () => {
    expect(checkedIn(responses, 'e1', 0)).toEqual([
      { address: 'off1b', at: 500 },
      { address: 'off1a', at: 1_000 },
    ]);
  });

  it('counts every check-in of a member across events', () => {
    expect(eventsAttended(responses, 'off1a')).toBe(3);
    expect(eventsAttended(responses, 'off1b')).toBe(1);
    expect(eventsAttended(responses, 'off1host')).toBe(0);
  });
});

describe('event mode', () => {
  const occurrence = { n: 0, startsAt: oneOff.startsAt, endsAt: oneOff.endsAt };

  it('runs from 30 minutes before the start to the end', () => {
    expect(inEventMode(occurrence, oneOff.startsAt - 30 * MINUTE - 1)).toBe(
      false,
    );
    expect(inEventMode(occurrence, oneOff.startsAt - 30 * MINUTE)).toBe(true);
    expect(inEventMode(occurrence, oneOff.endsAt)).toBe(true);
    expect(inEventMode(occurrence, oneOff.endsAt + 1)).toBe(false);
  });
});

describe('upcomingOccurrences', () => {
  const now = Date.UTC(2026, 10, 1, 12);
  const daily: CircleEvent = {
    ...oneOff,
    id: 'daily',
    startsAt: Date.UTC(2026, 9, 30, 18),
    endsAt: Date.UTC(2026, 9, 30, 19),
    recurrence: { everyDays: 1, until: '2026-12-31' },
  };
  const later: CircleEvent = {
    ...oneOff,
    id: 'later',
    startsAt: Date.UTC(2026, 10, 1, 13),
    endsAt: Date.UTC(2026, 10, 1, 14),
  };
  const past: CircleEvent = {
    ...oneOff,
    id: 'past',
    startsAt: Date.UTC(2026, 9, 1),
    endsAt: Date.UTC(2026, 9, 1, 1),
  };
  const cancelled: CircleEvent = { ...daily, id: 'off', cancelled: true };

  const list = upcomingOccurrences(
    [
      { circleId: 'r1', events: [daily, past] },
      { circleId: 'r2', events: [later, cancelled] },
    ],
    now,
    'UTC',
  );

  it('merges circles, soonest first, and drops what has ended', () => {
    expect(list.map(i => `${i.event.id}#${i.occurrence.n}`)).toEqual([
      'later#0',
      'daily#2',
      'off#2',
      'daily#3',
      'daily#4',
    ]);
    expect(list[0].circleId).toBe('r2');
  });

  it('shows at most the next 3 of a repeat, and only the next one of a cancelled series', () => {
    expect(list.filter(i => i.event.id === 'daily')).toHaveLength(3);
    expect(list.filter(i => i.event.id === 'off')).toHaveLength(1);
  });

  it('includes a meetup that is happening now', () => {
    const during = upcomingOccurrences(
      [{ circleId: 'r', events: [later] }],
      later.startsAt + 1,
      'UTC',
    );
    expect(during).toHaveLength(1);
  });
});

describe('changing a series', () => {
  const now = Date.UTC(2026, 10, 3, 12);

  it('is a series change when a repeat moves its start or interval', () => {
    expect(
      isSeriesChange(weekly, {
        ...weekly,
        title: 'New name',
        place: 'Library',
      }),
    ).toBe(false);
    expect(
      isSeriesChange(weekly, {
        ...weekly,
        startsAt: weekly.startsAt + HOUR,
        endsAt: weekly.endsAt + HOUR,
      }),
    ).toBe(true);
    expect(
      isSeriesChange(weekly, {
        ...weekly,
        recurrence: { everyDays: 14, until: '2026-11-08' },
      }),
    ).toBe(true);
    expect(isSeriesChange(weekly, { ...weekly, recurrence: undefined })).toBe(
      true,
    );
    expect(
      isSeriesChange(oneOff, { ...oneOff, startsAt: oneOff.startsAt + HOUR }),
    ).toBe(false);
  });

  it('ends the old series at its last meetup that has started', () => {
    expect(endSeries(weekly, now, NY)).toEqual({
      ...weekly,
      recurrence: { everyDays: 7, until: '2026-11-01' },
    });
  });

  it('cancels the old series when none of it has started', () => {
    expect(endSeries(weekly, weekly.startsAt - 1, NY)).toEqual({
      ...weekly,
      cancelled: true,
    });
  });
});

describe('RSVP counts', () => {
  const responses: Record<string, string | number> = {
    'e1.0.off1a': 'going',
    'e1.0.off1b': 'going',
    'e1.0.off1c': 'maybe',
    'e1.0.off1d': 'no',
    'e1.1.off1a': 'going',
    'e1.0.off1a.in': 1234,
    'e1.0.off1host.open': 1000,
    'e2.0.off1z': 'going',
  };

  it('counts one occurrence only and ignores check-ins', () => {
    expect(rsvpCounts(responses, 'e1', 0)).toEqual({
      going: 2,
      maybe: 1,
      no: 1,
    });
    expect(rsvpCounts(responses, 'e1', 1)).toEqual({
      going: 1,
      maybe: 0,
      no: 0,
    });
  });

  it('blocks going at capacity for that occurrence', () => {
    expect(
      canRsvpGoing({ ...oneOff, capacity: 2 }, 0, responses, 'off1new'),
    ).toBe(false);
    expect(
      canRsvpGoing({ ...oneOff, capacity: 2 }, 1, responses, 'off1new'),
    ).toBe(true);
  });

  it('lets someone already going stay going at capacity', () => {
    expect(
      canRsvpGoing({ ...oneOff, capacity: 2 }, 0, responses, 'off1a'),
    ).toBe(true);
  });

  it('never blocks an event with no capacity', () => {
    expect(canRsvpGoing(oneOff, 0, responses, 'off1new')).toBe(true);
  });
});
