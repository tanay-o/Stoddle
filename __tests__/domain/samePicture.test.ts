// SPDX-License-Identifier: AGPL-3.0-or-later
import { alike } from '../../src/domain/samePicture';

const flat = (r: number, g: number, b: number) =>
  Array.from({ length: 32 }, () => [r, g, b, 255]).flat();

test('one cover at two sizes is alike, two covers are not', () => {
  expect(alike(flat(200, 30, 30), flat(206, 26, 33))).toBe(true);
  expect(alike(flat(200, 30, 30), flat(30, 60, 200))).toBe(false);
});

test('nothing read, or pictures of other sizes, are never alike', () => {
  expect(alike([], [])).toBe(false);
  expect(alike(flat(1, 1, 1), [1, 1, 1, 255])).toBe(false);
});
