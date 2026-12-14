// SPDX-License-Identifier: AGPL-3.0-or-later
import { formatBytes } from '../../src/domain/storageSize';

test('sizes read as people say them', () => {
  expect(formatBytes(0)).toBe('0 KB');
  expect(formatBytes(900)).toBe('1 KB');
  expect(formatBytes(350 * 1024)).toBe('350 KB');
  expect(formatBytes(12.44 * 1024 * 1024)).toBe('12.4 MB');
  expect(formatBytes(1.5 * 1024 ** 3)).toBe('1.5 GB');
});
