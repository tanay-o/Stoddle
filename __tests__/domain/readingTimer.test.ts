// SPDX-License-Identifier: AGPL-3.0-or-later
import { elapsedMs, savedTimer } from '../../src/domain/readingTimer';
import type { ReadingTimer } from '../../src/domain/readingTimer';

const MIN = 60_000;

test('a started timer counts all the time since, however long it was out of sight', () => {
  expect(elapsedMs({ runningSince: 0, accumulatedMs: 0 }, 95 * MIN)).toBe(
    95 * MIN,
  );
  expect(
    elapsedMs({ runningSince: 10 * MIN, accumulatedMs: 5 * MIN }, 30 * MIN),
  ).toBe(25 * MIN);
});

test('a paused timer stays where it was', () => {
  expect(
    elapsedMs({ runningSince: null, accumulatedMs: 5 * MIN }, 99 * MIN),
  ).toBe(5 * MIN);
});

test('it stops at 24 hours, the longest session', () => {
  expect(elapsedMs({ runningSince: 0, accumulatedMs: 0 }, 3000 * MIN)).toBe(
    1440 * MIN,
  );
});

test('a clock set back takes nothing away', () => {
  expect(
    elapsedMs({ runningSince: 50 * MIN, accumulatedMs: 5 * MIN }, 10 * MIN),
  ).toBe(5 * MIN);
});

test('a timer saved by an older build loses what it knew about being away, not its time', () => {
  expect(
    savedTimer({
      bookId: 'b1',
      runningSince: 2 * MIN,
      accumulatedMs: 3 * MIN,
      awaySince: 4 * MIN,
      awayLaunched: false,
      seenAt: 4 * MIN,
    } as ReadingTimer),
  ).toEqual({ bookId: 'b1', runningSince: 2 * MIN, accumulatedMs: 3 * MIN });
  expect(
    savedTimer({
      bookId: 'b1',
      runningSince: null,
      accumulatedMs: 3 * MIN,
      pausedBy: 'away',
    } as ReadingTimer),
  ).toEqual({ bookId: 'b1', runningSince: null, accumulatedMs: 3 * MIN });
});
