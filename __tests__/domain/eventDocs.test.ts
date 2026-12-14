// SPDX-License-Identifier: AGPL-3.0-or-later
import { eventsFromDoc, responsesFromDoc } from '../../src/domain/eventDocs';
import type { CircleEvent } from '../../src/domain/types';

const event: CircleEvent = {
  id: 'e1',
  title: 'Meetup',
  place: 'Cafe',
  startsAt: 1000,
  endsAt: 2000,
  hostAddress: 'off1host',
};

describe('eventsFromDoc', () => {
  it('reads typed JSON text values, as the app writes them', () => {
    const doc = {
      items: { e1: { kind: 'text', value: JSON.stringify(event) } },
    };
    expect(eventsFromDoc(doc)).toEqual([event]);
  });

  it('reads plain values and a nested collections object', () => {
    expect(
      eventsFromDoc({ collections: { items: { e1: JSON.stringify(event) } } }),
    ).toEqual([event]);
    expect(eventsFromDoc({ items: { e1: event } })).toEqual([event]);
  });

  it('skips anything that is not an event, and keeps the key as the id', () => {
    const doc = {
      items: {
        e1: JSON.stringify({ ...event, id: 'wrong' }),
        bad: 'not json',
        half: JSON.stringify({ title: 'x' }),
      },
    };
    expect(eventsFromDoc(doc)).toEqual([event]);
    expect(eventsFromDoc(null)).toEqual([]);
  });

  it('keeps the optional fields it understands', () => {
    const full = {
      ...event,
      capacity: 8,
      cancelled: true,
      recurrence: { everyDays: 7, until: '2026-12-01' },
    };
    expect(eventsFromDoc({ items: { e1: JSON.stringify(full) } })).toEqual([
      full,
    ]);
  });
});

describe('responsesFromDoc', () => {
  it('reads RSVPs as text and check-ins as numbers, typed or plain', () => {
    const doc = {
      responses: {
        'e1.0.off1a': { kind: 'text', value: 'going' },
        'e1.0.off1a.in': { kind: 'int', value: 1500 },
        'e1.0.off1b': 'maybe',
        'e1.0.off1host.open': 1200,
      },
    };
    expect(responsesFromDoc(doc)).toEqual({
      'e1.0.off1a': 'going',
      'e1.0.off1a.in': 1500,
      'e1.0.off1b': 'maybe',
      'e1.0.off1host.open': 1200,
    });
  });

  it('drops keys that are not RSVP keys and values of the wrong kind', () => {
    const doc = {
      responses: {
        nonsense: 'going',
        'e1.0.off1a': 'perhaps',
        'e1.0.off1b.in': 'yes',
        'e1.0.off1c': 5,
      },
    };
    expect(responsesFromDoc(doc)).toEqual({});
    expect(responsesFromDoc(undefined)).toEqual({});
  });
});
