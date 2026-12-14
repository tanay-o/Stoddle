// SPDX-License-Identifier: AGPL-3.0-or-later
import { coversAllowed, parseInternet } from '../../src/domain/look';

test('covers are looked up with no question unless Internet is Never (2026-12-05)', () => {
  expect(coversAllowed('ask')).toBe(true);
  expect(coversAllowed('always')).toBe(true);
  expect(coversAllowed('never')).toBe(false);
});

test('an unknown saved choice reads as Ask Each Time', () => {
  expect(parseInternet('sometimes')).toBe('ask');
  expect(parseInternet(null)).toBe('ask');
  expect(parseInternet('never')).toBe('never');
});
