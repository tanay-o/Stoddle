// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  DAY_MS,
  daysLabel,
  decodeFriendSignal,
  dueForReview,
  encodeFriendSignal,
  friendState,
  lapseLabel,
  lapsesAt,
  renewed,
} from '../../src/domain/friends';
import type { Friend, FriendSignal } from '../../src/domain/friends';

const friend = (patch: Partial<Friend> = {}): Friend => ({
  address: 'off1peer',
  profileId: 'p1',
  days: 1,
  since: 0,
  lapsesAt: DAY_MS,
  lastReviewed: 0,
  state: 'active',
  card: null,
  ...patch,
});

test('lapsesAt adds whole days', () => {
  expect(lapsesAt(0, 1)).toBe(86_400_000);
  expect(lapsesAt(5, 30)).toBe(5 + 30 * 86_400_000);
});

test('friendState lapses exactly at lapsesAt', () => {
  expect(friendState(friend(), DAY_MS - 1)).toBe('active');
  expect(friendState(friend(), DAY_MS)).toBe('lapsed');
  expect(friendState(friend({ state: 'pending_out' }), DAY_MS * 5)).toBe('pending_out');
});

test('review is due after 182 days', () => {
  const f = friend({ days: 365, lapsesAt: lapsesAt(0, 365) });
  expect(dueForReview(f, 181 * DAY_MS)).toBe(false);
  expect(dueForReview(f, 182 * DAY_MS)).toBe(true);
  expect(dueForReview(friend({ state: 'lapsed' }), 400 * DAY_MS)).toBe(false);
});

test('renewed starts a new term', () => {
  const now = 10 * DAY_MS;
  expect(renewed(friend({ state: 'lapsed' }), 7, now)).toEqual(
    friend({ days: 7, since: now, lapsesAt: now + 7 * DAY_MS, lastReviewed: now, state: 'active' }),
  );
});

test('daysLabel', () => {
  expect(daysLabel(1)).toBe('1 day');
  expect(daysLabel(7)).toBe('1 week');
  expect(daysLabel(30)).toBe('1 month');
  expect(daysLabel(182)).toBe('6 months');
  expect(daysLabel(45)).toBe('45 days');
});

test('lapseLabel uses calendar days in the time zone', () => {
  const zone = 'Asia/Kolkata';
  const now = Date.UTC(2026, 11, 3, 6, 0); // 3 Dec 11:30 IST
  const tonight = Date.UTC(2026, 11, 3, 18, 0); // 3 Dec 23:30 IST
  expect(lapseLabel(tonight, now, zone)).toBe('Ends today');
  expect(lapseLabel(tonight + DAY_MS, now, zone)).toBe('Ends tomorrow');
  expect(lapseLabel(tonight + 3 * DAY_MS, now, zone)).toBe('Ends 6 Dec');
  expect(lapseLabel(now - 2 * DAY_MS, now, zone)).toBe('Ended 1 Dec');
});

test('decodeFriendSignal rejects malformed', () => {
  for (const body of [
    'hi',
    '',
    '{"rc":"friend","t":"zzz"}',
    '{"rc":"friend","t":"ask"}',
    '{"rc":"friend","t":"ask","days":0,"card":{}}',
    '{"rc":"friend","t":"ask","days":400,"card":{}}',
    '{"rc":"friend","t":"card","card":"x"}',
    '{"v":1,"text":"hi","page":0}',
    'null',
  ])
    expect(decodeFriendSignal(body)).toBeNull();
});

test('each signal round-trips', () => {
  const signals: FriendSignal[] = [
    { rc: 'friend', t: 'ask', days: 30, card: { name: 'Ana' } },
    { rc: 'friend', t: 'yes', days: 30, card: { name: 'Bo' } },
    { rc: 'friend', t: 'no' },
    { rc: 'friend', t: 'card', card: { name: 'Ana', genres: '[]' } },
    { rc: 'friend', t: 'renew', days: 7 },
    { rc: 'friend', t: 'end' },
  ];
  for (const s of signals) expect(decodeFriendSignal(encodeFriendSignal(s))).toEqual(s);
});
