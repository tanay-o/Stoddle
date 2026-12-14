// SPDX-License-Identifier: AGPL-3.0-or-later
import { deleteBook, insertBook, listBooks } from '../../src/data/library';
import {
  addToList,
  createList,
  deleteList,
  dropFromList,
  listLists,
  listMembers,
  renameList,
} from '../../src/data/lists';
import type { LibraryBook } from '../../src/domain/library';
import { migratedMemoryDb } from '../../test-support/memoryDb';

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

test('a new list goes last, keeps its name, and can be renamed', async () => {
  const db = await migratedMemoryDb();
  await createList(db, { id: 'l1', name: 'Summer', createdAt: 10 });
  await createList(db, { id: 'l2', name: 'Classics', createdAt: 11 });
  await renameList(db, 'l1', 'Summer 2026');
  expect(await listLists(db)).toEqual([
    { id: 'l1', name: 'Summer 2026', createdAt: 10, position: 0 },
    { id: 'l2', name: 'Classics', createdAt: 11, position: 1 },
  ]);
});

test('a book goes on a list once, newest first (added again, it moves to the top), and can come off', async () => {
  const db = await migratedMemoryDb();
  await insertBook(db, book('a'));
  await insertBook(db, book('b'));
  await createList(db, { id: 'l1', name: 'Summer', createdAt: 10 });
  await addToList(db, 'l1', 'a', 20);
  await addToList(db, 'l1', 'b', 30);
  await addToList(db, 'l1', 'a', 40);
  expect(await listMembers(db)).toEqual({ l1: ['a', 'b'] });
  await dropFromList(db, 'l1', 'a');
  expect(await listMembers(db)).toEqual({ l1: ['b'] });
});

test('deleting a list never deletes its books', async () => {
  const db = await migratedMemoryDb();
  await insertBook(db, book('a'));
  await createList(db, { id: 'l1', name: 'Summer', createdAt: 10 });
  await addToList(db, 'l1', 'a', 20);
  await deleteList(db, 'l1');
  expect(await listLists(db)).toEqual([]);
  expect(await listMembers(db)).toEqual({});
  expect((await listBooks(db)).map(b => b.id)).toEqual(['a']);
});

test('removing a book from the library takes it off every list', async () => {
  const db = await migratedMemoryDb();
  await insertBook(db, book('a'));
  await insertBook(db, book('b'));
  await createList(db, { id: 'l1', name: 'Summer', createdAt: 10 });
  await addToList(db, 'l1', 'a', 20);
  await addToList(db, 'l1', 'b', 21);
  await deleteBook(db, 'a');
  expect(await listMembers(db)).toEqual({ l1: ['b'] });
});
