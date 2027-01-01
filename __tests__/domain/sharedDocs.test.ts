// SPDX-License-Identifier: AGPL-3.0-or-later
import { DOC_NEAR_BYTES, DOC_WHOLE_BYTES } from '../../src/domain/docSizes';
import {
  MOVE_DOWN_TO_BYTES,
  itemBytes,
  oldestToMove,
  placeShared,
  sharedDocName,
  sharerOfDoc,
} from '../../src/domain/sharedDocs';

const KIB = 1024;

test('the further documents are named after their member, with a number', () => {
  expect(sharedDocName('off1me', 'off1me', 2)).toBe('s.off1me.2');
  expect(sharerOfDoc('s.off1me.2')).toEqual({ address: 'off1me', n: 2 });
  for (const other of ['p.off1me', 's.off1me', 's..1', 's.off1me.0', 's.off1me.x', 'rsvp'])
    expect(sharerOfDoc(other)).toBeNull();
});

test("nobody writes another member's", () => {
  expect(() => sharedDocName('off1me', 'off1you', 1)).toThrow('another member');
});

test('an item goes in the member document while there is room, which older phones read', () => {
  expect(placeShared(300, 10 * KIB, [])).toBe(0);
});

test('past that it goes in the first further document with room, else a new one', () => {
  const full = DOC_NEAR_BYTES - 100;
  expect(placeShared(300, full, [])).toBe(1);
  expect(placeShared(300, full, [{ n: 1, bytes: 5 * KIB }])).toBe(1);
  expect(placeShared(300, full, [{ n: 1, bytes: full }])).toBe(2);
  expect(
    placeShared(300, full, [
      { n: 1, bytes: full },
      { n: 3, bytes: full },
    ]),
  ).toBe(4);
});

test('the longest quote, in any script, still leaves its document whole', () => {
  const longest = itemBytes('quote.x', 'क'.repeat(2000));
  expect(longest).toBeGreaterThan(6000);
  expect(DOC_NEAR_BYTES + longest).toBeLessThan(DOC_WHOLE_BYTES);
});

test('the oldest move out first, and no more than it takes', () => {
  const items = [
    { key: 'new', at: 3, bytes: 3 * KIB },
    { key: 'old', at: 1, bytes: 3 * KIB },
    { key: 'mid', at: 2, bytes: 3 * KIB },
  ];
  expect(oldestToMove(items, DOC_NEAR_BYTES)).toEqual([]);
  expect(MOVE_DOWN_TO_BYTES).toBeLessThan(DOC_NEAR_BYTES);
  expect(oldestToMove(items, MOVE_DOWN_TO_BYTES + 5 * KIB)).toEqual([
    'old',
    'mid',
  ]);
  expect(oldestToMove([], 40 * KIB)).toEqual([]);
});
