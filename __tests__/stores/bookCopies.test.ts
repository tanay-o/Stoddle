// SPDX-License-Identifier: AGPL-3.0-or-later
/** Your copy in the stores (1.2, F27): photographing it, its story, and putting its cover on. */
import { getCopy } from '../../src/data/bookCopies';
import { putCover } from '../../src/data/library';
import type { Db } from '../../src/data/schema';
import { listUnlocks } from '../../src/data/unlocks';
import { FakeMeshNetwork } from '../../src/mesh/FakeMeshService';
import { useBookCopies, wearCover } from '../../src/stores/bookCopies';
import { useLibrary } from '../../src/stores/library';
import { configureServices } from '../../src/stores/services';
import { useUnlocks } from '../../src/stores/unlocks';
import { migratedMemoryDb } from '../../test-support/memoryDb';

let db: Db;
let id: string;
const library = () => useLibrary.getState();
const copies = () => useBookCopies.getState();
const keptImages = async () => (await listUnlocks(db)).map(u => u.image);

beforeEach(async () => {
  db = await migratedMemoryDb();
  configureServices({
    mesh: new FakeMeshNetwork().createDevice('me'),
    db: Promise.resolve(db),
  });
  useUnlocks.getState().reset();
  const added = await library().addBook({
    title: 'Dune',
    author: 'Frank Herbert',
    totalPages: 412,
    status: 'reading',
  });
  if (!added.ok) throw new Error('not added');
  id = added.id;
  await putCover(db, id, 'data:first');
  await library().setOwned(id, true);
  await library().refresh();
});

test('loading a book’s copy brings its front', async () => {
  await copies().load(id);
  expect(copies().copies[id]).toMatchObject({ front: 'data:first' });
});

test('another cover goes on, the copy keeps its own, and it goes back on', async () => {
  await wearCover(id, 'data:other');
  expect(library().covers[id]).toBe('data:other');
  await copies().load(id);
  expect(copies().copies[id]?.front).toBe('data:first');
  await wearCover(id, 'data:first');
  expect(library().covers[id]).toBe('data:first');
  // Neither cover is lost.
  expect((await keptImages()).sort()).toEqual(['data:first', 'data:other']);
});

test('photographing the front puts it on a book that wears its copy', async () => {
  await copies().setSide(id, 'front', 'data:photo');
  expect(copies().copies[id]).toMatchObject({
    front: 'data:photo',
    frontSource: 'photo',
  });
  expect(library().covers[id]).toBe('data:photo');
  expect(await keptImages()).toContain('data:first');
});

test('photographing the front leaves another cover on', async () => {
  await wearCover(id, 'data:other');
  await copies().setSide(id, 'front', 'data:photo');
  expect(library().covers[id]).toBe('data:other');
  expect((await getCopy(db, id))?.front).toBe('data:photo');
});

test('retaking the front replaces the photo instead of keeping both', async () => {
  await copies().setSide(id, 'front', 'data:blurry');
  await copies().setSide(id, 'front', 'data:sharp');
  expect(library().covers[id]).toBe('data:sharp');
  expect(await keptImages()).not.toContain('data:blurry');
});

test('the spine and back leave the worn cover alone', async () => {
  await copies().setSide(id, 'spine', 'data:spine');
  await copies().setSide(id, 'back', 'data:back');
  expect(copies().copies[id]).toMatchObject({
    front: 'data:first',
    spine: 'data:spine',
    back: 'data:back',
  });
  expect(library().covers[id]).toBe('data:first');
});

test('where it came from is cleaned, and its condition kept', async () => {
  await copies().setStory(id, { cameFrom: '  The market  ' });
  await copies().setStory(id, { condition: 'read' });
  expect(await getCopy(db, id)).toMatchObject({
    cameFrom: 'The market',
    condition: 'read',
  });
  await copies().setStory(id, { cameFrom: ' ' });
  expect(copies().copies[id]).toMatchObject({
    cameFrom: null,
    condition: 'read',
  });
});
