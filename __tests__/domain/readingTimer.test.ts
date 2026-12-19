// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  elapsedMs,
  hideTimer,
  restoreTimer,
  showTimer,
} from '../../src/domain/readingTimer';
import type { ReadingTimer } from '../../src/domain/readingTimer';

const MIN = 60_000;
const running: ReadingTimer = {
  bookId: 'b1',
  runningSince: 0,
  accumulatedMs: 0,
};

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

test('leaving the page pauses, and coming back resumes', () => {
  const hidden = hideTimer(running, 5 * MIN);
  expect(elapsedMs(hidden, 60 * MIN)).toBe(5 * MIN);
  const shown = showTimer(hidden, 60 * MIN);
  expect(elapsedMs(shown, 62 * MIN)).toBe(7 * MIN);
});

test('a pause you made stays paused', () => {
  const paused: ReadingTimer = {
    bookId: 'b1',
    runningSince: null,
    accumulatedMs: MIN,
  };
  expect(showTimer(hideTimer(paused, 2 * MIN), 3 * MIN)).toEqual(paused);
  expect(restoreTimer(paused, 3 * MIN)).toEqual(paused);
});

test('closed by the phone while locked, the time until launch counts, then it waits', () => {
  const back = restoreTimer(running, 50 * MIN);
  expect(back).toEqual({
    bookId: 'b1',
    runningSince: null,
    accumulatedMs: 50 * MIN,
    pausedBy: 'away',
  });
  expect(elapsedMs(showTimer(back, 60 * MIN), 61 * MIN)).toBe(51 * MIN);
});
