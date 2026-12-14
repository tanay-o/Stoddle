// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  elapsedMs,
  hideTimer,
  leaveApp,
  restoreAfterKill,
  returnToApp,
  showTimer,
} from '../../src/domain/readingTimer';
import type { ReadingTimer } from '../../src/domain/readingTimer';

const MIN = 60_000;
const running: ReadingTimer = {
  bookId: 'b1',
  runningSince: 0,
  accumulatedMs: 0,
};

test('leaving the Log screen pauses, and coming back resumes', () => {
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
  expect(leaveApp(paused, 3 * MIN, false)).toEqual(paused);
});

test('time with the phone locked counts', () => {
  const away = leaveApp(running, 5 * MIN, false);
  const back = returnToApp(away, 25 * MIN, true);
  expect(elapsedMs(back, 25 * MIN)).toBe(25 * MIN);
  expect(back.awaySince).toBeUndefined();
});

test('time in another app you switched to does not count', () => {
  const away = leaveApp(running, 5 * MIN, false);
  const back = returnToApp(away, 25 * MIN, false);
  expect(elapsedMs(back, 25 * MIN)).toBe(5 * MIN);
  expect(elapsedMs(back, 26 * MIN)).toBe(6 * MIN);
});

test('time in an app opened from the Log screen counts', () => {
  const away = leaveApp(running, 5 * MIN, true);
  expect(elapsedMs(returnToApp(away, 9 * MIN, false), 9 * MIN)).toBe(9 * MIN);
});

test('counted time stops at 24 hours', () => {
  const away = leaveApp(running, MIN, false);
  const back = returnToApp(away, 3000 * MIN, true);
  expect(elapsedMs(back, 3000 * MIN)).toBe(1440 * MIN);
});

test('after a kill, closed time counts only if the phone was locked', () => {
  const away = leaveApp(running, 5 * MIN, false);
  const open = restoreAfterKill(away, 50 * MIN, false);
  expect(open.runningSince).toBeNull();
  expect(elapsedMs(open, 99 * MIN)).toBe(5 * MIN);
  expect(elapsedMs(restoreAfterKill(away, 50 * MIN, true), 99 * MIN)).toBe(
    50 * MIN,
  );
});

test('killed on screen, it counts up to when it was last seen', () => {
  const seen = { ...running, seenAt: 7 * MIN };
  const restored = restoreAfterKill(seen, 90 * MIN, false);
  expect(elapsedMs(restored, 90 * MIN)).toBe(7 * MIN);
  expect(restored.pausedBy).toBe('away');
});

test('a timer saved by an older build, never seen, counts nothing more', () => {
  const restored = restoreAfterKill(
    { ...running, accumulatedMs: 3 * MIN },
    90 * MIN,
    false,
  );
  expect(elapsedMs(restored, 90 * MIN)).toBe(3 * MIN);
});
