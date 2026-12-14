// SPDX-License-Identifier: AGPL-3.0-or-later
import { hostNearAt } from '../../src/domain/presence';

const MINUTE = 60_000;
const now = 1_000_000_000;

test('a phone linked right now counts as near now', () => {
  expect(
    hostNearAt({ present: ['off1host'], lostAt: {} }, 'off1host', now),
  ).toBe(now);
});

test('a phone that left counts as near when it left, for 5 minutes', () => {
  const lostAt = { off1host: now - 5 * MINUTE };
  expect(hostNearAt({ present: [], lostAt }, 'off1host', now)).toBe(
    now - 5 * MINUTE,
  );
  expect(hostNearAt({ present: [], lostAt }, 'off1host', now + 1)).toBeNull();
});

test('a phone never seen is not near', () => {
  expect(
    hostNearAt({ present: ['off1other'], lostAt: {} }, 'off1host', now),
  ).toBeNull();
});
