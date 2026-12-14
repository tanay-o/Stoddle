// SPDX-License-Identifier: AGPL-3.0-or-later
import { rewardFor } from '../../src/domain/bloom';
import type { BloomRow } from '../../src/domain/bloom';

const NOW = Date.parse('2026-11-28T12:00:00Z');
const pay = (id: string, minutes: number, ledger: BloomRow[]) =>
  rewardFor({ kind: 'timed', sessionId: id, minutes }, ledger, NOW, 'UTC');

test('timed reading earns 1 Bloom every 10 minutes', () => {
  expect(pay('a', 9, [])).toBeNull();
  expect(pay('a', 25, [])?.amount).toBe(2);
  expect(pay('a', 300, [])?.amount).toBe(10);
});

test('at most 10 a day, and a session pays once', () => {
  const first = pay('a', 70, [])!;
  expect(pay('a', 70, [first])).toBeNull();
  const second = pay('b', 70, [first])!;
  expect(second.amount).toBe(3);
  expect(pay('c', 70, [first, second])).toBeNull();
});

test('it stays inside the everyday limit of 40', () => {
  const used: BloomRow = {
    key: 'x',
    amount: 38,
    kind: 'chat',
    ref: null,
    day: '2026-11-28',
    createdAt: NOW,
  };
  expect(pay('a', 100, [used])?.amount).toBe(2);
});
