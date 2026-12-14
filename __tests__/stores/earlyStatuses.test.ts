// SPDX-License-Identifier: AGPL-3.0-or-later
import { EARLY_STATUS_MS, EarlyStatuses } from '../../src/stores/earlyStatuses';

test('keeps the most telling status, hands it over once, and forgets ids nobody claims', () => {
  const early = new EarlyStatuses();
  early.hold('a', 'delivered', 0);
  early.hold('a', 'sent', 1);
  early.hold('hello', 'sent', 2);
  expect(early.take('a')).toBe('delivered');
  expect(early.take('a')).toBeUndefined();
  early.hold('b', 'sent', EARLY_STATUS_MS + 10);
  expect(early.size).toBe(1);
  expect(early.take('hello')).toBeUndefined();
});
