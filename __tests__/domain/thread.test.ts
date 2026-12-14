// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  THREAD_GAP_MS,
  inboxTime,
  threadLayout,
  threadTime,
} from '../../src/domain/thread';

const TZ = 'Europe/London';
const MIN = 60_000;
const msg = (id: string, sender: string, ts: number) => ({ id, sender, ts });

describe('threadLayout', () => {
  const t0 = Date.UTC(2026, 10, 25, 9, 0);

  test('runs of one sender group together; the last bubble of a run has the tail', () => {
    const layout = threadLayout(
      [
        msg('a', 'ann', t0),
        msg('b', 'ann', t0 + MIN),
        msg('c', 'me', t0 + 2 * MIN),
        msg('d', 'ann', t0 + 3 * MIN),
      ],
      'me',
    );
    expect(layout.map(l => [l.id, l.first, l.tail])).toEqual([
      ['a', true, false],
      ['b', false, true],
      ['c', true, true],
      ['d', true, true],
    ]);
  });

  test('a time line opens the thread and comes after every gap over 15 minutes, which also breaks a run', () => {
    expect(THREAD_GAP_MS).toBe(15 * MIN);
    const layout = threadLayout(
      [
        msg('a', 'ann', t0),
        msg('b', 'ann', t0 + 15 * MIN),
        msg('c', 'ann', t0 + 31 * MIN),
      ],
      'me',
    );
    expect(layout.map(l => [l.id, l.timeBreak, l.first, l.tail])).toEqual([
      ['a', true, true, false],
      ['b', false, false, true],
      ['c', true, true, true],
    ]);
  });

  test('the status shows only under your newest message', () => {
    const layout = threadLayout(
      [msg('a', 'me', t0), msg('b', 'ann', t0 + MIN), msg('c', 'me', t0 + 2 * MIN), msg('d', 'ann', t0 + 3 * MIN)],
      'me',
    );
    expect(layout.filter(l => l.status).map(l => l.id)).toEqual(['c']);
  });

  test('an empty thread has no layout', () => {
    expect(threadLayout([], 'me')).toEqual([]);
  });
});

describe('inboxTime', () => {
  const now = Date.UTC(2026, 10, 25, 15, 0); // Wednesday
  test('today shows the time, yesterday says so, this week the day, older the date', () => {
    expect(inboxTime(Date.UTC(2026, 10, 25, 9, 5), now, TZ)).toBe('09:05');
    expect(inboxTime(Date.UTC(2026, 10, 24, 9, 5), now, TZ)).toBe('Yesterday');
    expect(inboxTime(Date.UTC(2026, 10, 22, 9, 5), now, TZ)).toBe('Sunday');
    expect(inboxTime(Date.UTC(2026, 10, 12, 9, 5), now, TZ)).toBe('12 Nov');
  });
});

describe('threadTime', () => {
  const now = Date.UTC(2026, 10, 25, 15, 0);
  test('says the day in words, then the time', () => {
    expect(threadTime(Date.UTC(2026, 10, 25, 9, 5), now, TZ)).toBe('Today 09:05');
    expect(threadTime(Date.UTC(2026, 10, 24, 18, 30), now, TZ)).toBe('Yesterday 18:30');
    expect(threadTime(Date.UTC(2026, 10, 12, 18, 30), now, TZ)).toBe('12 Nov 18:30');
  });
});
