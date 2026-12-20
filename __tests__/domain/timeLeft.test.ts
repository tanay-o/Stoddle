// SPDX-License-Identifier: AGPL-3.0-or-later
import { steadyTimeLeft, timeLeftMs, timeLeftText } from '../../src/domain/timeLeft';

const every = (gap: number, count: number) =>
  Array.from({ length: count }, (_, i) => i * gap);

test('too little to go on gives no time', () => {
  expect(timeLeftMs([], 40, 0)).toBeNull();
  expect(timeLeftMs(every(1000, 3), 40, 2000)).toBeNull();
  expect(timeLeftMs(every(1000, 5), 0, 4000)).toBe(0);
});

test('a steady pace is carried on over the books left', () => {
  expect(timeLeftMs(every(1000, 10), 30, 9000)).toBe(30_000);
});

test('only the recent pace counts, and a pause makes it longer', () => {
  const slowing = [...every(100, 20), 2900, 3900, 4900, 5900, 6900, 7900, 8900, 9900, 10900, 11900, 12900, 13900];
  expect(timeLeftMs(slowing, 10, 13_900)).toBe(10_000);
  expect(timeLeftMs(every(1000, 10), 10, 59_000)!).toBeGreaterThan(40_000);
});

test('is said in round figures', () => {
  expect(timeLeftText(1)).toBe('5 sec');
  expect(timeLeftText(28_000)).toBe('30 sec');
  expect(timeLeftText(58_000)).toBe('1 min');
  expect(timeLeftText(100_000)).toBe('2 min');
});

test('does not hop up and down by a little', () => {
  expect(steadyTimeLeft(null, 30_000)).toBe(30_000);
  expect(steadyTimeLeft(30_000, 34_000)).toBe(30_000);
  expect(steadyTimeLeft(30_000, 60_000)).toBe(60_000);
  expect(steadyTimeLeft(30_000, 25_000)).toBe(25_000);
});
