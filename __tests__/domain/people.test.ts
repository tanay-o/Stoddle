// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  NEAR_THROTTLE_MS,
  cleanName,
  filterPeople,
  lastMet,
  personTitle,
  shouldRecordNear,
} from '../../src/domain/people';
import type { Person } from '../../src/domain/people';

const person = (address: string, over: Partial<Person> = {}): Person => ({
  address,
  name: null,
  look: { symbol: null, colour: null },
  about: '',
  firstSeen: 100,
  lastNear: null,
  nearCount: 0,
  lastMessage: null,
  ...over,
});

const ada = person('off1ada', { name: 'Ada', lastMessage: 500 });
const stranger = person('off1zzz', { lastNear: 900, nearCount: 3 });
const zoe = person('off1zoe', { name: 'Zoë', firstSeen: 300 });
const all = [ada, stranger, zoe];
const inCircle = (address: string) => address === 'off1zoe';

test('a stranger is someone nearby', () => {
  expect(personTitle(stranger)).toBe('Someone nearby');
  expect(personTitle(ada)).toBe('Ada');
});

test('the last time you met is the latest of any meeting', () => {
  expect(lastMet(ada)).toBe(500);
  expect(lastMet(stranger)).toBe(900);
  expect(lastMet(zoe)).toBe(300);
});

test('filters, most recently met first', () => {
  const ids = (list: Person[]) => list.map(p => p.address);
  expect(ids(filterPeople(all, 'all', '', inCircle))).toEqual([
    'off1zzz',
    'off1ada',
    'off1zoe',
  ]);
  expect(ids(filterPeople(all, 'circles', '', inCircle))).toEqual(['off1zoe']);
  expect(ids(filterPeople(all, 'messaged', '', inCircle))).toEqual(['off1ada']);
  expect(ids(filterPeople(all, 'nearby', '', inCircle))).toEqual(['off1zzz']);
});

test('search matches names without accents, and addresses', () => {
  expect(filterPeople(all, 'all', 'zoe', inCircle)).toEqual([zoe]);
  expect(filterPeople(all, 'all', 'OFF1ZZ', inCircle)).toEqual([stranger]);
  expect(filterPeople(all, 'all', 'nobody', inCircle)).toEqual([]);
});

test('a phone that stays nearby is written down at most every five minutes', () => {
  expect(shouldRecordNear(undefined, 0)).toBe(true);
  expect(shouldRecordNear(1000, 1000 + NEAR_THROTTLE_MS - 1)).toBe(false);
  expect(shouldRecordNear(1000, 1000 + NEAR_THROTTLE_MS)).toBe(true);
});

test('names are trimmed, folded and capped', () => {
  expect(cleanName('  Ada   Lovelace ')).toBe('Ada Lovelace');
  expect(cleanName('   ')).toBeNull();
  expect(cleanName(null)).toBeNull();
  expect(cleanName('x'.repeat(80))).toHaveLength(60);
});
