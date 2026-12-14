// SPDX-License-Identifier: AGPL-3.0-or-later
import { COUNT_UP_MS, countUp } from '../../src/domain/countUp';

test('counts from 0 to the number over half a second, fast then slow, in whole steps', () => {
  expect(COUNT_UP_MS).toBe(500);
  expect(countUp(145, 0)).toBe(0);
  expect(countUp(145, 250)).toBeGreaterThan(145 / 2);
  expect(countUp(145, 250)).toBeLessThan(145);
  expect(Number.isInteger(countUp(145, 123))).toBe(true);
  expect(countUp(145, 500)).toBe(145);
  expect(countUp(145, 9000)).toBe(145);
});

test('a balance below zero or of zero shows at once', () => {
  expect(countUp(0, 100)).toBe(0);
  expect(countUp(-20, 100)).toBe(-20);
});
