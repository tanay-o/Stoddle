// SPDX-License-Identifier: AGPL-3.0-or-later
import { typedValue } from '../../src/domain/typedValue';

test('a typed number is kept in range, and nothing typed changes nothing', () => {
  expect(typedValue('', 1, 9)).toBeNull();
  expect(typedValue('abc', 1, 9)).toBeNull();
  expect(typedValue('0', 1, 9)).toBe(1);
  expect(typedValue('99999', 1, 9)).toBe(9);
  expect(typedValue('7', 1, 9)).toBe(7);
});
