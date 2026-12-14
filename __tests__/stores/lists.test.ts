// SPDX-License-Identifier: AGPL-3.0-or-later
import { insertBook } from '../../src/data/library';
import type { Db } from '../../src/data/schema';
import type { LibraryBook } from '../../src/domain/library';
import { FakeMeshNetwork } from '../../src/mesh/FakeMeshService';
import { useLibrary } from '../../src/stores/library';
import { useLists } from '../../src/stores/lists';
import { configureServices } from '../../src/stores/services';
import { migratedMemoryDb } from '../../test-support/memoryDb';

let db: Db;

const book = (id: string): LibraryBook => ({
  id,
  isbn: null,
  title: `Book ${id}`,
  author: 'Someone',
  totalPages: 300,
  binding: 'oxblood',
  status: 'want',
  addedAt: 1,
  finishedAt: null,
  pageFloor: 0,
  startedAt: null,
  rating: null,
  review: null,
  stoppedPage: null,
  dnfReason: null,
  importKey: null,
});

beforeEach(async () => {
  db = await migratedMemoryDb();
  configureServices({
    mesh: new FakeMeshNetwork().createDevice('off1me'),
    db: Promise.resolve(db),
  });
  useLists.getState().reset();
});

test('a list with an empty name is refused; a good one is made and named clean', async () => {
  expect(await useLists.getState().create('   ')).toBeNull();
  const id = await useLists.getState().create(' Summer  reads ');
  expect(useLists.getState().lists).toEqual([
    expect.objectContaining({ id, name: 'Summer reads', position: 0 }),
  ]);
});

test('removing a book from the library takes it off its lists, and the list stays', async () => {
  await insertBook(db, book('a'));
  const id = (await useLists.getState().create('Summer'))!;
  await useLists.getState().add(id, 'a');
  expect(useLists.getState().members).toEqual({ [id]: ['a'] });
  await useLibrary.getState().remove('a');
  expect(useLists.getState().members).toEqual({});
  expect(useLists.getState().lists).toHaveLength(1);
});
