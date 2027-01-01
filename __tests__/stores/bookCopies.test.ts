// SPDX-License-Identifier: AGPL-3.0-or-later
/** Your copy in the stores (1.2, F27): photographing it, its story, and putting its cover on. */
import { getCopy } from '../../src/data/bookCopies';
import { KV_DEMO_MADE } from '../../src/data/demoMark';
import { kvSet } from '../../src/data/kv';
import { putCover } from '../../src/data/library';
import type { CopySide } from '../../src/domain/bookCopy';
import type { Db } from '../../src/data/schema';
import { listUnlocks } from '../../src/data/unlocks';
import { FakeMeshNetwork } from '../../src/mesh/FakeMeshService';
import { useBloom } from '../../src/stores/bloom';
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

describe('Bloom for photographing the whole book', () => {
  const photograph = async (...sides: CopySide[]) => {
    for (const side of sides) await copies().setSide(id, side, `data:${side}`);
  };
  const balance = async () => {
    await useBloom.getState().refresh();
    return useBloom.getState().balance;
  };
  let before: number;
  beforeEach(async () => {
    before = await balance();
    useBloom.getState().takeNote();
  });

  test.each([[['front', 'spine', 'back']], [['spine', 'back', 'front']]] as [
    CopySide[],
  ][])('%p: the last one pays 20, and shows it', async sides => {
    await photograph(...sides.slice(0, 2));
    expect(await balance()).toBe(before);
    await photograph(sides[2]!);
    expect(await balance()).toBe(before + 20);
    expect(useBloom.getState().takeNote()).toEqual({ amount: 20, reason: '' });
  });

  test('taking one again pays nothing, nor does the next launch', async () => {
    await photograph('front', 'spine', 'back', 'back', 'front');
    await library().refresh();
    expect(await balance()).toBe(before + 20);
  });

  test('a guessed front is no photo', async () => {
    await photograph('spine', 'back');
    await library().refresh();
    expect(await balance()).toBe(before);
  });

  test('a book you don’t own pays once you do', async () => {
    await library().setOwned(id, false);
    await photograph('front', 'spine', 'back');
    expect(await balance()).toBe(before);
    await library().setOwned(id, true);
    await library().refresh();
    expect(await balance()).toBe(before + 20);
  });

  test('a book of a demo made before never pays', async () => {
    await kvSet(db, KV_DEMO_MADE, JSON.stringify({ books: [id] }));
    await photograph('front', 'spine', 'back');
    await library().refresh();
    expect(await balance()).toBe(before);
  });
});
