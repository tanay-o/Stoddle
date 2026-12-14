// SPDX-License-Identifier: AGPL-3.0-or-later
import { historyByDay, visibleHistory } from '../../src/domain/bloomHistory';
import type { BloomRow } from '../../src/domain/bloom';

const row = (key: string, day: string, createdAt: number, amount = 1) =>
  ({ key, day, createdAt, amount, kind: 'chat', ref: null } as BloomRow);

test('history leaves out 0 rows and puts the newest first', () => {
  const rows = [
    row('old', '2026-11-01', 1),
    row('demo', '2026-11-02', 3, 0),
    row('new', '2026-11-02', 2, -20),
  ];
  expect(visibleHistory(rows).map(r => r.key)).toEqual(['new', 'old']);
  expect(rows.map(r => r.key)).toEqual(['old', 'demo', 'new']);
});

test('days are today, yesterday and earlier, newest first', () => {
  const now = Date.parse('2026-11-30T12:00:00Z');
  const days = historyByDay(
    [
      row('a', '2026-11-28', 1),
      row('b', '2026-11-29', 2),
      row('c', '2026-11-30', 3),
      row('d', '2026-11-30', 4),
    ],
    now,
    'UTC',
  );
  expect(days.map(d => [d.day, d.when, d.rows.map(r => r.key)])).toEqual([
    ['2026-11-30', 'today', ['d', 'c']],
    ['2026-11-29', 'yesterday', ['b']],
    ['2026-11-28', 'earlier', ['a']],
  ]);
});

test('yesterday is right the night the clocks go back', () => {
  // 00:30 on 26 October in London, the day after the clocks go back.
  const now = Date.parse('2026-10-26T00:30:00Z');
  const [day] = historyByDay([row('a', '2026-10-25', 1)], now, 'Europe/London');
  expect(day!.when).toBe('yesterday');
});

test('no rows, no days', () => {
  expect(historyByDay([], 0, 'UTC')).toEqual([]);
});
