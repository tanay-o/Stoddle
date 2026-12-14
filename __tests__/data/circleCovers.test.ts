// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  circleCoverBytes,
  deleteCircleCover,
  deleteCircleCoversFor,
  listCircleCovers,
  putCircleCover,
  setCircleCoverHash,
} from '../../src/data/circleCovers';
import { migratedMemoryDb } from '../../test-support/memoryDb';

test('circle covers round-trip per circle, and a new ISBN replaces the cover', async () => {
  const db = await migratedMemoryDb();
  await putCircleCover(db, 'c1', 'main', { isbn: '9780441172719', image: 'data:a' });
  await putCircleCover(db, 'c1', 'b2', { isbn: '9780593098233', image: 'data:b' });
  await putCircleCover(db, 'c2', 'main', { isbn: '9780441172719', image: 'data:c' });
  await putCircleCover(db, 'c1', 'main', { isbn: '9780441013593', image: 'data:d' });
  expect(await listCircleCovers(db, 'c1')).toEqual({
    main: { isbn: '9780441013593', image: 'data:d' },
    b2: { isbn: '9780593098233', image: 'data:b' },
  });
  await deleteCircleCover(db, 'c1', 'b2');
  expect(Object.keys(await listCircleCovers(db, 'c1'))).toEqual(['main']);
  await deleteCircleCoversFor(db, 'c1');
  expect(await listCircleCovers(db, 'c1')).toEqual({});
  expect(await listCircleCovers(db, 'c2')).toEqual({
    main: { isbn: '9780441172719', image: 'data:c' },
  });
});

test('a cover held for members is found by its hash, as base64 bytes (2026-12-05)', async () => {
  const db = await migratedMemoryDb();
  await putCircleCover(db, 'c1', 'main', {
    isbn: 'title:Dune/Frank Herbert',
    image: 'data:image/jpeg;base64,/9j/AAAA',
  });
  expect(await circleCoverBytes(db, 'c1', 'h1')).toBeNull();
  await setCircleCoverHash(db, 'c1', 'main', 'h1');
  expect(await circleCoverBytes(db, 'c1', 'h1')).toBe('/9j/AAAA');
  expect(await circleCoverBytes(db, 'c2', 'h1')).toBeNull();
  expect((await listCircleCovers(db, 'c1')).main.hash).toBe('h1');
});
