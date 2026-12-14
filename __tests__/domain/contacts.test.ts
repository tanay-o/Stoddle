// SPDX-License-Identifier: AGPL-3.0-or-later
import { contactSections, RECENT_NEARBY_MS } from '../../src/domain/contacts';
import type { ContactInput } from '../../src/domain/contacts';
import type { Friend, FriendState } from '../../src/domain/friends';
import type { Person } from '../../src/domain/people';

const NOW = 1_000_000_000_000;
const DAY = 86_400_000;

const person = (address: string, over: Partial<Person> = {}): Person => ({
  address,
  name: null,
  look: { symbol: null, colour: null },
  about: '',
  firstSeen: NOW - 30 * DAY,
  lastNear: null,
  nearCount: 0,
  lastMessage: null,
  ...over,
});

const friend = (
  address: string,
  state: FriendState,
  lapses = NOW + DAY,
): Friend => ({
  address,
  profileId: 'p1',
  days: 30,
  since: NOW - DAY,
  lapsesAt: lapses,
  lastReviewed: NOW - DAY,
  state,
  card: null,
});

const ada = person('off1ada', {
  name: 'Ada',
  lastNear: NOW - 60_000,
  nearCount: 4,
});
const bea = person('off1bea', { name: 'Bea' });
const cal = person('off1cal', { name: 'Cal' });
const dot = person('off1dot', { name: 'Dot', lastMessage: NOW - DAY });

const base: ContactInput = {
  people: [ada, bea, cal, dot],
  present: ['off1ada'],
  friends: [friend('off1ada', 'active'), friend('off1bea', 'active')],
  circlesOf: new Map([
    ['off1bea', ['Sunday Readers']],
    ['off1cal', ['Sunday Readers', 'Night Owls']],
  ]),
  blocked: [],
  me: 'off1me',
  query: '',
  tab: 'all',
  now: NOW,
};

const shape = (input: ContactInput) =>
  contactSections(input).map(s => [s.key, s.title, s.rows.map(r => r.address)]);

test('all: nearby, friends, circles, met in that order', () => {
  expect(shape(base)).toEqual([
    ['nearby', 'Nearby now', ['off1ada']],
    ['friends', 'Friends', ['off1bea']],
    ['circles', 'In your circles', ['off1cal']],
    ['met', 'Met before', ['off1dot']],
  ]);
  const rows = contactSections(base).flatMap(s => s.rows);
  expect(rows.find(r => r.address === 'off1ada')).toMatchObject({
    title: 'Ada',
    subtitle: 'Nearby now · friend',
    nearby: true,
  });
  expect(rows.find(r => r.address === 'off1bea')?.subtitle).toBe('Friends');
  expect(rows.find(r => r.address === 'off1cal')?.subtitle).toBe(
    'Sunday Readers, Night Owls',
  );
  expect(rows.find(r => r.address === 'off1dot')?.subtitle).toBe(
    'Messaged you',
  );
});

test('each person appears once', () => {
  const all = contactSections(base).flatMap(s => s.rows.map(r => r.address));
  expect(new Set(all).size).toBe(all.length);
  expect(all.filter(a => a === 'off1ada')).toHaveLength(1);
});

test('blocked and me are left out', () => {
  const input = {
    ...base,
    people: [...base.people, person('off1me', { name: 'Me' })],
    present: ['off1ada', 'off1me'],
    blocked: ['off1ada', 'off1cal'],
  };
  const all = contactSections(input).flatMap(s => s.rows.map(r => r.address));
  expect(all).toEqual(['off1bea', 'off1dot']);
});

test('nearby tab: now, then seen within 7 days only', () => {
  const recent = person('off1rec', { name: 'Rec', lastNear: NOW - 2 * DAY });
  const old = person('off1old', { name: 'Old', lastNear: NOW - 8 * DAY });
  expect(RECENT_NEARBY_MS).toBe(7 * DAY);
  expect(
    shape({ ...base, people: [...base.people, recent, old], tab: 'nearby' }),
  ).toEqual([
    ['nearby', 'Nearby now', ['off1ada']],
    ['recent', 'Seen nearby lately', ['off1rec']],
  ]);
});

test('friends tab lists only active friends', () => {
  const input = {
    ...base,
    friends: [
      friend('off1ada', 'active'),
      friend('off1bea', 'active', NOW - 1),
      friend('off1cal', 'pending_in'),
      friend('off1dot', 'pending_out'),
    ],
    tab: 'friends' as const,
  };
  expect(shape(input)).toEqual([['friends', 'Friends', ['off1ada']]]);
});

test('circles tab groups by circle name', () => {
  expect(shape({ ...base, tab: 'circles' })).toEqual([
    ['circles', 'Night Owls', ['off1cal']],
    ['circles', 'Sunday Readers', ['off1bea', 'off1cal']],
  ]);
});

test('query matches name or address', () => {
  expect(shape({ ...base, query: 'cal' })).toEqual([
    ['circles', 'In your circles', ['off1cal']],
  ]);
  expect(shape({ ...base, query: 'off1do' })).toEqual([
    ['met', 'Met before', ['off1dot']],
  ]);
});

test('an unnamed phone reads "Someone nearby · …"', () => {
  const address = 'off1stranger0000000000';
  const rows = contactSections({
    ...base,
    people: [],
    present: [address],
    friends: [],
  }).flatMap(s => s.rows);
  expect(rows).toEqual([
    {
      address,
      title: 'Someone nearby · off1stra…0000',
      subtitle: 'Nearby now',
      nearby: true,
    },
  ]);
});

test('empty sections are dropped', () => {
  expect(
    shape({
      ...base,
      people: [dot],
      present: [],
      friends: [],
      circlesOf: new Map(),
    }),
  ).toEqual([['met', 'Met before', ['off1dot']]]);
});
