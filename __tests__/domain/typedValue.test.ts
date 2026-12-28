// SPDX-License-Identifier: AGPL-3.0-or-later
import { wholeIn } from '../../src/domain/typedValue';

test('a typed whole number counts only inside its range', () => {
  expect(wholeIn('7', 1, 9)).toBe(7);
  expect(wholeIn('1', 1, 9)).toBe(1);
  expect(wholeIn('9', 1, 9)).toBe(9);
  expect(wholeIn('', 1, 9)).toBeNull();
  expect(wholeIn('abc', 1, 9)).toBeNull();
  expect(wholeIn('2.5', 1, 9)).toBeNull();
  expect(wholeIn('0', 1, 9)).toBeNull();
  expect(wholeIn('10', 1, 9)).toBeNull();
});
