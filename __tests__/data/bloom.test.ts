// SPDX-License-Identifier: AGPL-3.0-or-later
import { addBloom, listBloom } from '../../src/data/bloom';
import type { BloomRow } from '../../src/domain/bloom';
import { migratedMemoryDb } from '../../test-support/memoryDb';

const row = (key: string, amount: number, createdAt: number): BloomRow => ({
  key,
  amount,
  kind: 'welcome',
  ref: null,
  day: '2026-11-21',
  createdAt,
});

test('adding the same key twice keeps one row and reports nothing the second time', async () => {
  const db = await migratedMemoryDb();
  const first = await addBloom(db, [row('welcome', 50, 1)]);
  expect(first).toHaveLength(1);
  expect(await addBloom(db, [row('welcome', 50, 2)])).toEqual([]);
  expect(await listBloom(db)).toEqual([row('welcome', 50, 1)]);
});

test('the ledger lists oldest first', async () => {
  const db = await migratedMemoryDb();
  await addBloom(db, [row('b', 2, 20), row('a', 1, 10)]);
  expect((await listBloom(db)).map(r => r.key)).toEqual(['a', 'b']);
});
