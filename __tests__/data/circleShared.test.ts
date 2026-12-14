// SPDX-License-Identifier: AGPL-3.0-or-later
import { listShared, putShared } from '../../src/data/circleShared';
import { removeCircle } from '../../src/data/circles';
import { wipeDb } from '../../src/data/schema';
import { migratedMemoryDb } from '../../test-support/memoryDb';

const quote = (key: string, by: string, at: number) => ({
  key,
  by,
  book: 'main',
  kind: 'quote' as const,
  text: `Quote ${key}`,
  page: 10,
  at,
});

test('what members share is kept per circle, oldest first, once each', async () => {
  const db = await migratedMemoryDb();
  await putShared(db, 'c1', [
    quote('s2', 'off1bo', 2),
    quote('s1', 'off1ada', 1),
  ]);
  await putShared(db, 'c1', [quote('s1', 'off1ada', 1)]);
  await putShared(db, 'c2', [quote('s9', 'off1ada', 3)]);
  expect((await listShared(db, 'c1')).map(c => c.key)).toEqual(['s1', 's2']);
  expect(await listShared(db, 'c2')).toHaveLength(1);
});

test('it stays when the giver is gone; it goes only when this phone leaves the circle, or is wiped', async () => {
  const db = await migratedMemoryDb();
  await putShared(db, 'c1', [quote('s1', 'off1bo', 1)]);
  await putShared(db, 'c1', []);
  expect(await listShared(db, 'c1')).toHaveLength(1);
  await removeCircle(db, 'c1');
  expect(await listShared(db, 'c1')).toEqual([]);
  await putShared(db, 'c2', [quote('s1', 'off1bo', 1)]);
  await wipeDb(db);
  expect(await listShared(db, 'c2')).toEqual([]);
});
